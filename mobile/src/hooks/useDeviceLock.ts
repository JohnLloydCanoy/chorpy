import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, AppStateStatus, Platform } from 'react-native';
import { supabase } from '../lib/supabase';
import { deviceService } from '../services/deviceService';
import { getActiveOverrideUntilMs } from '../services/guardianOverrideService';
import {
  getDeviceProtectionStatus,
  setAppForegroundVisibility,
  syncNativeLockEnforcement,
} from '../services/nativeDeviceLockService';
import { Chore, LockStatus, UserRole } from '../types';
import { deriveChildChoreLockInfo, getDefaultChildDeviceName } from '../utils/deviceLockUtils';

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
  const [overrideUntilMs, setOverrideUntilMs] = useState<number>(0);
  const [canDrawOverlays, setCanDrawOverlays] = useState<boolean>(Platform.OS !== 'android');
  const [isLoading, setIsLoading] = useState<boolean>(isEligible);
  const [nowTickMs, setNowTickMs] = useState<number>(() => Date.now());

  const isMountedRef = useRef(true);
  const registeredForUserRef = useRef<string | null>(null);
  const choresRef = useRef<Chore[]>(chores);

  useEffect(() => {
    choresRef.current = chores;
  }, [chores]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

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
        setRawLockStatus(syncedStatus);
      }
    } catch {
      // Preserve last known lock state when network is temporarily unavailable
    } finally {
      if (isMountedRef.current) {
        setIsLoading(false);
      }
    }
  }, [householdId, isEligible, role, userId]);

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
        setRawLockStatus(nextStatus);
        setIsLoading(false);
      }
    };

    const channel = supabase
      .channel(`public:devices:child:${userId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'devices', filter: `child_id=eq.${userId}` },
        handleDeviceChange
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'devices', filter: `child_id=eq.${userId}` },
        handleDeviceChange
      )
      .subscribe();

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [isEligible, refreshLockState, userId]);

  useEffect(() => {
    if (!isEligible || !userId) return;
    let active = true;

    deviceService
      .syncScheduledChoreLock(userId, chores)
      .then((status) => {
        if (active && isMountedRef.current) {
          setNowTickMs(Date.now());
          setRawLockStatus(status);
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [chores, isEligible, userId]);

  useEffect(() => {
    if (!isEligible) return;
    const intervalId = setInterval(() => {
      void refreshLockState();
    }, SYNC_INTERVAL_MS);
    return () => clearInterval(intervalId);
  }, [isEligible, refreshLockState]);

  useEffect(() => {
    if (!isEligible || overrideUntilMs <= Date.now()) return;
    const delayMs = Math.max(1000, overrideUntilMs - Date.now() + 250);
    const timerId = setTimeout(() => {
      if (isMountedRef.current) {
        setOverrideUntilMs(0);
        setNowTickMs(Date.now());
        void refreshLockState();
      }
    }, delayMs);
    return () => clearTimeout(timerId);
  }, [isEligible, overrideUntilMs, refreshLockState]);

  useEffect(() => {
    setAppForegroundVisibility(AppState.currentState === 'active');
    const subscription = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      const isActive = nextState === 'active';
      setAppForegroundVisibility(isActive);
      if (isActive && isEligible) {
        void refreshLockState();
      }
    });
    return () => subscription.remove();
  }, [isEligible, refreshLockState]);

  const derived = useMemo(
    () => deriveChildChoreLockInfo(chores, userId, isEligible, nowTickMs),
    [chores, isEligible, nowTickMs, userId]
  );

  const effectiveOverrideUntilMs = isEligible ? overrideUntilMs : 0;
  const isRawDeviceLocked = isEligible && (rawLockStatus === 'locked' || derived.hasLocalDueChore);
  const hasActiveOverride = isEligible && effectiveOverrideUntilMs > nowTickMs;
  const isLocked = isRawDeviceLocked && !hasActiveOverride;

  useEffect(() => {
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
    derived.activeChoreTitle,
    derived.nextLockAtEpochMs,
    effectiveOverrideUntilMs,
    hasActiveOverride,
    householdId,
    isEligible,
    isLocked,
    parentName,
    parentPhoneNumber,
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
