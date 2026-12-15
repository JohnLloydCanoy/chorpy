import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import NetInfo, { NetInfoState } from '@react-native-community/netinfo';
import { AppState, AppStateStatus, Platform } from 'react-native';
import { supabase } from '../lib/supabase';
import { readLastKnownLockState, writeLastKnownLockState } from '../services/deviceLockStorage';
import { deviceService } from '../services/deviceService';
import {
  getActiveOverrideUntilMs,
  syncGuardianOverridePinFromCloud,
} from '../services/guardianOverrideService';
import {
  getDeviceProtectionStatus,
  setAppForegroundVisibility,
  syncNativeLockEnforcement,
} from '../services/nativeDeviceLockService';
import { flushPendingPanicAlerts } from '../services/panicAlertService';
import { Chore, LockStatus, UserRole } from '../types';
import { deriveChildChoreLockInfo, getDefaultChildDeviceName } from '../utils/deviceLockUtils';
import { getServerClockOffsetMs } from '../utils/serverClock';

export interface UseDeviceLockParams {
  userId: string | null;
  role: UserRole;
  householdId: string | null;
  chores: Chore[];
  parentPhoneNumber: string | null;
  parentName: string | null;
  enabled: boolean;
}

export interface UseDeviceLockResult {
  isLocked: boolean;
  isRawDeviceLocked: boolean;
  overrideUntilMs: number;
  canDrawOverlays: boolean;
  isLoading: boolean;
  refreshLockState: () => Promise<void>;
  activateTemporaryOverride: (untilMs: number) => void;
}

const SYNC_INTERVAL_MS = 15000;

export function useDeviceLock({
  userId,
  role,
  householdId,
  chores,
  parentPhoneNumber,
  parentName,
  enabled,
}: UseDeviceLockParams): UseDeviceLockResult {
  const isEligible = Boolean(enabled && role === 'child' && userId);

  const [rawLockStatus, setRawLockStatus] = useState<LockStatus>('unlocked');
  const [hydratedUserId, setHydratedUserId] = useState<string | null>(null);
  const [overrideUntilMs, setOverrideUntilMs] = useState<number>(0);
  const [canDrawOverlays, setCanDrawOverlays] = useState<boolean>(Platform.OS !== 'android');
  const [isLoading, setIsLoading] = useState<boolean>(isEligible);
  const [nowTickMs, setNowTickMs] = useState<number>(() => Date.now());

  const isCacheHydrated = !isEligible || (Boolean(userId) && hydratedUserId === userId);
  const isMountedRef = useRef(true);
  const hasServerSyncedRef = useRef(false);
  const wasOfflineRef = useRef(false);
  const registeredForUserRef = useRef<string | null>(null);
  const choresRef = useRef<Chore[]>(chores);

  useEffect(() => { choresRef.current = chores; }, [chores]);
  useEffect(() => {
    isMountedRef.current = true;
    return () => { isMountedRef.current = false; };
  }, []);

  const applyLockStatus = useCallback(
    (nextStatus: LockStatus, persist = true) => {
      hasServerSyncedRef.current = true;
      setRawLockStatus(nextStatus);
      if (persist && userId) {
        void writeLastKnownLockState(userId, nextStatus === 'locked');
      }
    },
    [userId]
  );

  useEffect(() => {
    if (!isEligible || !userId) {
      hasServerSyncedRef.current = false;
      return;
    }
    let active = true;
    hasServerSyncedRef.current = false;
    void readLastKnownLockState(userId).then((cachedLocked) => {
      if (!active || !isMountedRef.current) return;
      if (!hasServerSyncedRef.current) {
        setRawLockStatus(cachedLocked ? 'locked' : 'unlocked');
      }
      setHydratedUserId(userId);
    });
    return () => { active = false; };
  }, [isEligible, userId]);

  const refreshLockState = useCallback(async () => {
    if (!isEligible || !userId) {
      await Promise.resolve();
      if (isMountedRef.current) {
        setRawLockStatus('unlocked');
        setOverrideUntilMs(0);
        setIsLoading(false);
      }
      return;
    }

    try {
      const [protection, activeOverride] = await Promise.all([
        getDeviceProtectionStatus(role),
        householdId ? getActiveOverrideUntilMs(householdId) : Promise.resolve(0),
      ]);
      if (householdId) {
        void syncGuardianOverridePinFromCloud(householdId);
      }
      void flushPendingPanicAlerts();

      if (isMountedRef.current) {
        setNowTickMs(Date.now());
        setCanDrawOverlays(protection.canDrawOverlays);
        setOverrideUntilMs(activeOverride);
      }

      if (registeredForUserRef.current !== userId) {
        await deviceService.ensureChildDeviceRegistered(userId, getDefaultChildDeviceName());
        registeredForUserRef.current = userId;
      }

      const syncedStatus = await deviceService.syncScheduledChoreLock(userId, choresRef.current);
      if (isMountedRef.current) {
        applyLockStatus(syncedStatus);
      }
    } catch {
      // Preserve last known lock state when network is temporarily unavailable
    } finally {
      if (isMountedRef.current) {
        setIsLoading(false);
      }
    }
  }, [applyLockStatus, householdId, isEligible, role, userId]);

  useEffect(() => {
    if (!isEligible || !userId) {
      registeredForUserRef.current = null;
      return;
    }

    let active = true;
    void Promise.resolve().then(() => {
      if (active) {
        void refreshLockState();
      }
    });

    const handleDeviceChange = (payload: { new?: Record<string, unknown> }) => {
      const nextStatus = payload.new?.lock_status;
      if ((nextStatus === 'locked' || nextStatus === 'unlocked') && isMountedRef.current) {
        applyLockStatus(nextStatus);
        setIsLoading(false);
      }
    };

    const channel = supabase
      .channel(`public:devices:child:${userId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'devices', filter: `child_id=eq.${userId}` }, handleDeviceChange)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'devices', filter: `child_id=eq.${userId}` }, handleDeviceChange)
      .subscribe();

    return () => { active = false; void supabase.removeChannel(channel); };
  }, [applyLockStatus, isEligible, refreshLockState, userId]);

  useEffect(() => {
    if (!isEligible || !userId) return;
    let active = true;
    deviceService.syncScheduledChoreLock(userId, chores)
      .then((status) => {
        if (active && isMountedRef.current) { setNowTickMs(Date.now()); applyLockStatus(status); }
      })
      .catch(() => {});
    return () => { active = false; };
  }, [applyLockStatus, chores, isEligible, userId]);

  useEffect(() => {
    if (!isEligible) return;
    const intervalId = setInterval(() => { void refreshLockState(); }, SYNC_INTERVAL_MS);
    return () => clearInterval(intervalId);
  }, [isEligible, refreshLockState]);

  useEffect(() => {
    if (!isEligible || overrideUntilMs <= Date.now()) return;
    const delayMs = Math.max(1000, overrideUntilMs - Date.now() + 250);
    const timerId = setTimeout(() => {
      if (isMountedRef.current) { setOverrideUntilMs(0); setNowTickMs(Date.now()); void refreshLockState(); }
    }, delayMs);
    return () => clearTimeout(timerId);
  }, [isEligible, overrideUntilMs, refreshLockState]);

  useEffect(() => {
    setAppForegroundVisibility(AppState.currentState === 'active');
    const subscription = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      const isActive = nextState === 'active';
      setAppForegroundVisibility(isActive);
      if (isActive && isEligible) void refreshLockState();
    });
    return () => subscription.remove();
  }, [isEligible, refreshLockState]);

  useEffect(() => {
    if (!isEligible) {
      wasOfflineRef.current = false;
      return;
    }
    const unsubscribe = NetInfo.addEventListener((state: NetInfoState) => {
      const isOffline = state.isConnected === false || state.isInternetReachable === false;
      const isOnline = state.isConnected === true && state.isInternetReachable !== false;
      if (isOffline) {
        wasOfflineRef.current = true;
      } else if (isOnline && wasOfflineRef.current) {
        wasOfflineRef.current = false;
        void refreshLockState();
        void flushPendingPanicAlerts();
      }
    });
    return () => unsubscribe();
  }, [isEligible, refreshLockState]);

  const derived = useMemo(
    () => deriveChildChoreLockInfo(chores, userId, isEligible, nowTickMs + getServerClockOffsetMs()),
    [chores, isEligible, nowTickMs, userId]
  );

  const effectiveOverrideUntilMs = isEligible ? overrideUntilMs : 0;
  const isRawDeviceLocked = isEligible && (rawLockStatus === 'locked' || derived.hasLocalDueChore);
  const hasActiveOverride = isEligible && effectiveOverrideUntilMs > nowTickMs;
  const isLocked = isRawDeviceLocked && !hasActiveOverride;

  useEffect(() => {
    if (isEligible && !isCacheHydrated) return;
    if (isEligible && userId && derived.hasLocalDueChore) {
      void writeLastKnownLockState(userId, true);
    }
    void syncNativeLockEnforcement({
      isLocked,
      isChildAccount: isEligible,
      activeChoreTitle: derived.activeChoreTitle,
      parentPhoneNumber,
      parentName,
      nextLockAtEpochMs: derived.nextLockAtEpochMs,
      overrideUntilEpochMs: hasActiveOverride ? effectiveOverrideUntilMs : 0,
      householdId,
    });
  }, [
    derived.activeChoreTitle, derived.hasLocalDueChore, derived.nextLockAtEpochMs,
    effectiveOverrideUntilMs, hasActiveOverride, householdId, isCacheHydrated,
    isEligible, isLocked, parentName, parentPhoneNumber, userId,
  ]);

  const activateTemporaryOverride = useCallback((untilMs: number) => {
    setNowTickMs(Date.now());
    setOverrideUntilMs(untilMs);
  }, []);

  return {
    isLocked,
    isRawDeviceLocked,
    overrideUntilMs: effectiveOverrideUntilMs,
    canDrawOverlays,
    isLoading: isEligible && isLoading,
    refreshLockState,
    activateTemporaryOverride,
  };
}
