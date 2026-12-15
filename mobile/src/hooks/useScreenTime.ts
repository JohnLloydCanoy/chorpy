import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import { useAuthContext } from '../context/AuthContext';
import { screenTimeService } from '../services/screenTimeService';
import { Profile, UserRole } from '../types';
import { DailyScreenTimeSummary, ScreenTimePermissionState } from '../types/screenTime';
import { getLocalIsoDate } from '../utils/screenTimeUtils';
import { isGuardianRole, isParentOrCoParent } from '../utils/roleUtils';

export interface UseScreenTimeOptions {
  role?: UserRole;
  householdId?: string | null;
  userId?: string;
  childMembers?: Profile[];
}

export function useScreenTime(options: UseScreenTimeOptions = {}) {
  const { user, profile } = useAuthContext();
  const effectiveUserId = options.userId ?? user?.id ?? null;
  const effectiveHouseholdId =
    options.householdId !== undefined ? options.householdId : (profile?.household_id ?? null);
  const effectiveRole: UserRole = options.role ?? profile?.role ?? 'parent';

  const [summariesByUserId, setSummariesByUserId] = useState<
    Record<string, DailyScreenTimeSummary>
  >({});
  const [selectedTargetUserId, setSelectedTargetUserId] = useState<string | null>(null);
  const [permissionState, setPermissionState] = useState<ScreenTimePermissionState>(() =>
    screenTimeService.isNativeModuleAvailable() ? 'undetermined' : 'unavailable'
  );
  const [canAskAgain, setCanAskAgain] = useState<boolean>(false);
  const [nativeModuleAvailable, setNativeModuleAvailable] = useState<boolean>(() =>
    screenTimeService.isNativeModuleAvailable()
  );
  const [nativeReportSupported, setNativeReportSupported] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [isPartial, setIsPartial] = useState<boolean>(false);
  const [limitSaving, setLimitSaving] = useState<boolean>(false);
  const [limitError, setLimitError] = useState<string | null>(null);

  const isMountedRef = useRef(true);
  const inFlightRef = useRef(false);
  const permissionInFlightRef = useRef(false);
  const prevUserIdRef = useRef<string | null>(effectiveUserId);
  const summariesCountRef = useRef<number>(0);
  const summariesRef = useRef<Record<string, DailyScreenTimeSummary>>({});
  const appStateRef = useRef<AppStateStatus>((AppState.currentState as AppStateStatus) || 'active');
  const foregroundStartMsRef = useRef<number | null>(null);

  useEffect(() => {
    summariesRef.current = summariesByUserId;
    summariesCountRef.current = Object.keys(summariesByUserId).length;
  }, [summariesByUserId]);

  useEffect(() => {
    isMountedRef.current = true;
    foregroundStartMsRef.current = Date.now();
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // Reset synced state cleanly on sign-out
  useEffect(() => {
    const wasSignedIn = prevUserIdRef.current !== null;
    prevUserIdRef.current = effectiveUserId;
    if (wasSignedIn && !effectiveUserId) {
      Promise.resolve().then(() => {
        if (!isMountedRef.current) return;
        setSummariesByUserId({});
        setSelectedTargetUserId(null);
        setError(null);
        setIsPartial(false);
      });
    }
  }, [effectiveUserId]);

  const syncHouseholdSummaries = useCallback(async () => {
    if (!isGuardianRole(effectiveRole) || !effectiveHouseholdId) return;
    try {
      const rows = await screenTimeService.fetchHouseholdScreenTimeSummaries(
        effectiveHouseholdId,
        getLocalIsoDate()
      );
      if (!isMountedRef.current) return;
      setSummariesByUserId((prev) => {
        const next = { ...prev };
        for (const row of rows) {
          next[row.userId] = row;
        }
        return next;
      });
    } catch (err: unknown) {
      if (isMountedRef.current) {
        const msg = err instanceof Error ? err.message : 'Unable to fetch family screen time.';
        setError(msg);
        setIsPartial(true);
      }
    }
  }, [effectiveHouseholdId, effectiveRole]);

  const runTracking = useCallback(
    async (sessionDeltaMinutes = 0) => {
      if (inFlightRef.current) return;
      inFlightRef.current = true;

      try {
        const result = await screenTimeService.trackPhoneScreenTime({
          userId: effectiveUserId,
          householdId: effectiveHouseholdId,
          role: effectiveRole,
          sessionDeltaMinutes,
        });

        let cloudRows: DailyScreenTimeSummary[] = [];
        let cloudError: string | null = result.syncError;

        if (isGuardianRole(effectiveRole) && effectiveHouseholdId) {
          try {
            cloudRows = await screenTimeService.fetchHouseholdScreenTimeSummaries(
              effectiveHouseholdId,
              result.summary.summaryDate
            );
          } catch (err: unknown) {
            cloudError =
              cloudError ??
              (err instanceof Error ? err.message : 'Unable to load family screen time.');
          }
        }

        if (!isMountedRef.current) return;

        setSummariesByUserId(() => {
          const next: Record<string, DailyScreenTimeSummary> = {};
          for (const row of cloudRows) {
            next[row.userId] = row;
          }
          next[result.summary.userId] = result.summary;
          return next;
        });
        setPermissionState(result.permissionState);
        setCanAskAgain(result.canAskAgain);
        setNativeModuleAvailable(result.nativeModuleAvailable);
        setNativeReportSupported(result.nativeReportSupported);
        setError(cloudError);
        setIsPartial(Boolean(cloudError) || !result.nativeModuleAvailable);
      } catch (err: unknown) {
        if (isMountedRef.current) {
          setError(err instanceof Error ? err.message : 'Unable to measure screen time.');
          setIsPartial(false);
        }
      } finally {
        inFlightRef.current = false;
        if (isMountedRef.current) {
          setLoading(false);
        }
      }
    },
    [effectiveHouseholdId, effectiveRole, effectiveUserId]
  );

  const refreshScreenTime = useCallback(async () => {
    setLoading((prev) => prev || summariesCountRef.current === 0);
    await runTracking(0);
  }, [runTracking]);

  const requestPermission = useCallback(async () => {
    if (permissionInFlightRef.current) return;
    permissionInFlightRef.current = true;
    try {
      const status = await screenTimeService.requestScreenTimePermission(effectiveRole);
      if (isMountedRef.current) {
        setPermissionState(status.permissionState);
        setCanAskAgain(status.canAskAgain);
        setNativeReportSupported(status.nativeReportSupported);
      }
      await runTracking(0);
    } finally {
      permissionInFlightRef.current = false;
    }
  }, [effectiveRole, runTracking]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void runTracking(0);
    });
    return () => {
      active = false;
    };
  }, [runTracking]);

  useEffect(() => {
    if (isGuardianRole(effectiveRole) && effectiveHouseholdId) {
      return screenTimeService.subscribeToHouseholdScreenTime(effectiveHouseholdId, () => {
        void syncHouseholdSummaries();
      });
    }
    if (effectiveRole === 'child' && effectiveUserId) {
      return screenTimeService.subscribeToUserScreenTime(effectiveUserId, () => {
        void runTracking(0);
      });
    }
    return undefined;
  }, [effectiveHouseholdId, effectiveRole, effectiveUserId, runTracking, syncHouseholdSummaries]);

  const updateChildDailyLimit = useCallback(
    async (childId: string, nextMinutes: number) => {
      if (!isParentOrCoParent(effectiveRole) || !effectiveHouseholdId || !childId) return;
      const clamped = Math.max(15, Math.min(1440, Math.round(nextMinutes)));
      const previousSummary = summariesRef.current[childId];
      const summaryDate = previousSummary?.summaryDate ?? getLocalIsoDate();

      setLimitSaving(true);
      setLimitError(null);
      setSummariesByUserId((prev) => ({
        ...prev,
        [childId]: previousSummary
          ? { ...previousSummary, dailyLimitMinutes: clamped }
          : {
              userId: childId,
              householdId: effectiveHouseholdId,
              summaryDate,
              totalMinutes: 0,
              dailyLimitMinutes: clamped,
              segments: [],
              platform: 'unknown',
              source: 'parent-limit',
              updatedAt: new Date().toISOString(),
              hasNativeReport: false,
            },
      }));

      try {
        const saved = await screenTimeService.updateChildDailyLimit(
          effectiveHouseholdId,
          childId,
          clamped,
          summaryDate
        );
        if (isMountedRef.current) {
          setSummariesByUserId((prev) => ({ ...prev, [childId]: saved }));
        }
      } catch (err: unknown) {
        if (isMountedRef.current) {
          setSummariesByUserId((prev) => {
            const next = { ...prev };
            if (previousSummary) next[childId] = previousSummary;
            else delete next[childId];
            return next;
          });
          setLimitError(err instanceof Error ? err.message : 'Unable to update daily limit.');
        }
      } finally {
        if (isMountedRef.current) {
          setLimitSaving(false);
        }
      }
    },
    [effectiveHouseholdId, effectiveRole]
  );

  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      const prevState = appStateRef.current;
      appStateRef.current = nextState;

      if (prevState === 'active' && nextState !== 'active') {
        const startedAt = foregroundStartMsRef.current ?? Date.now();
        const elapsedMinutes = Math.floor((Date.now() - startedAt) / 60000);
        foregroundStartMsRef.current = Date.now();
        if (elapsedMinutes > 0) {
          void runTracking(elapsedMinutes);
        }
      } else if (prevState !== 'active' && nextState === 'active') {
        foregroundStartMsRef.current = Date.now();
        void runTracking(0);
      }
    });

    return () => {
      sub.remove();
    };
  }, [runTracking]);

  const resolvedTargetUserId = useMemo(() => {
    const ownKey = effectiveUserId ?? 'demo';
    if (!isGuardianRole(effectiveRole)) return ownKey;
    if (!selectedTargetUserId) return ownKey;
    const isKnownChild = options.childMembers?.some((c) => c.id === selectedTargetUserId);
    if (selectedTargetUserId === ownKey || isKnownChild) {
      return selectedTargetUserId;
    }
    return ownKey;
  }, [effectiveRole, effectiveUserId, options.childMembers, selectedTargetUserId]);

  const activeSummary = summariesByUserId[resolvedTargetUserId] ?? null;

  return {
    summariesByUserId,
    selectedTargetUserId: resolvedTargetUserId,
    setSelectedTargetUserId,
    activeSummary,
    permissionState,
    canAskAgain,
    nativeModuleAvailable,
    nativeReportSupported,
    loading,
    error,
    isPartial,
    requestPermission,
    refreshScreenTime,
    updateChildDailyLimit,
    limitSaving,
    limitError,
  };
}
