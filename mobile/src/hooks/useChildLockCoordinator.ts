import { useCallback, useMemo } from 'react';
import { Chore, UserRole } from '../types';
import { SubmitChoreProofParams } from './useChoreProofActions';
import { ChoreSheetController, useChoreSheetState } from './useChoreSheetState';
import { useChores } from './useChores';
import { useDeviceLock } from './useDeviceLock';
import { useHouseholdMembers } from './useHouseholdMembers';
import { isGuardianRole } from '../utils/roleUtils';

export interface UseChildLockCoordinatorParams {
  userId: string | null;
  realRole: UserRole | null;
  effectiveRole: UserRole;
  householdId: string | null;
  isAuthenticated: boolean;
  isDemoMode: boolean;
}

export interface ChildLockCoordinatorState {
  isLockEligible: boolean;
  isLocked: boolean;
  isRawDeviceLocked: boolean;
  overrideUntilMs: number;
  canDrawOverlays: boolean;
  lockLoading: boolean;
  householdId: string | null;
  childDisplayName: string;
  parentName: string | null;
  parentPhoneNumber: string | null;
  dueOrActiveChildChores: Chore[];
  lockScreenChores: Chore[];
  completedChoresCount: number;
  totalChoresCount: number;
  choresLoading: boolean;
  choresError: string | null;
  isPartial: boolean;
  pendingIds: Record<string, boolean>;
  choreSheet: ChoreSheetController;
  refreshLockState: () => Promise<void>;
  activateTemporaryOverride: (untilMs: number) => void;
  refetchChores: () => Promise<void>;
  submitChoreProof: (params: SubmitChoreProofParams) => Promise<void>;
}

const STATUS_SORT_PRIORITY: Record<Chore['status'], number> = {
  rejected: 0,
  pending: 1,
  awaiting_approval: 2,
  approved: 3,
};

function isSameLocalDay(iso: string, today: Date): boolean {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return false;
  return (
    parsed.getFullYear() === today.getFullYear() &&
    parsed.getMonth() === today.getMonth() &&
    parsed.getDate() === today.getDate()
  );
}

export function useChildLockCoordinator({
  userId,
  realRole,
  effectiveRole,
  householdId,
  isAuthenticated,
  isDemoMode,
}: UseChildLockCoordinatorParams): ChildLockCoordinatorState {
  const isLockEligible = Boolean(
    isAuthenticated && !isDemoMode && realRole === 'child' && effectiveRole === 'child' && userId
  );

  const activeHouseholdId = isLockEligible ? householdId : null;
  const choresState = useChores(activeHouseholdId);
  const membersState = useHouseholdMembers(activeHouseholdId);
  const choreSheet = useChoreSheetState('child');

  const { parentName, parentPhoneNumber, childDisplayName } = useMemo(() => {
    const parents = membersState.members.filter((m) => isGuardianRole(m.role));
    const primaryParent =
      parents.find((m) => Boolean(m.phone_number && m.phone_number.trim().length > 0)) ??
      parents[0] ??
      null;
    const childMember = userId
      ? membersState.members.find((m) => m.id === userId) ?? null
      : null;

    return {
      parentName: primaryParent?.full_name?.trim() || null,
      parentPhoneNumber: primaryParent?.phone_number?.trim() || null,
      childDisplayName:
        childMember?.full_name?.trim() ||
        childMember?.email?.split('@')[0] ||
        'You',
    };
  }, [membersState.members, userId]);

  const {
    dueOrActiveChildChores,
    lockScreenChores,
    completedChoresCount,
    totalChoresCount,
  } = useMemo(() => {
    if (!isLockEligible || !userId) {
      return {
        dueOrActiveChildChores: [] as Chore[],
        lockScreenChores: [] as Chore[],
        completedChoresCount: 0,
        totalChoresCount: 0,
      };
    }

    const today = new Date();
    const completed = choresState.chores.filter(
      (chore) =>
        chore.assigned_child_id === userId &&
        chore.status === 'approved' &&
        isSameLocalDay(chore.updated_at || chore.scheduled_at, today)
    ).length;

    const assigned = choresState.chores.filter(
      (chore) => chore.assigned_child_id === userId && chore.status !== 'approved'
    );

    const sorted = [...assigned].sort((a, b) => {
      const rankDiff = STATUS_SORT_PRIORITY[a.status] - STATUS_SORT_PRIORITY[b.status];
      if (rankDiff !== 0) return rankDiff;
      return Date.parse(a.lock_at || a.scheduled_at) - Date.parse(b.lock_at || b.scheduled_at);
    });

    const actionable = sorted.filter(
      (chore) => chore.status === 'pending' || chore.status === 'rejected'
    );

    return {
      dueOrActiveChildChores: actionable,
      lockScreenChores: sorted,
      completedChoresCount: completed,
      totalChoresCount: completed + sorted.length,
    };
  }, [choresState.chores, isLockEligible, userId]);

  const deviceLock = useDeviceLock({
    userId,
    role: effectiveRole,
    householdId: activeHouseholdId,
    chores: choresState.chores,
    parentPhoneNumber,
    parentName,
    enabled: isLockEligible,
  });

  const submitChoreProof = useCallback(
    async (params: SubmitChoreProofParams) => {
      await choresState.submitChoreProofOptimistic(params);
      await deviceLock.refreshLockState();
    },
    [choresState, deviceLock]
  );

  return {
    isLockEligible,
    isLocked: deviceLock.isLocked,
    isRawDeviceLocked: deviceLock.isRawDeviceLocked,
    overrideUntilMs: deviceLock.overrideUntilMs,
    canDrawOverlays: deviceLock.canDrawOverlays,
    lockLoading: deviceLock.isLoading,
    householdId: activeHouseholdId,
    childDisplayName,
    parentName,
    parentPhoneNumber,
    dueOrActiveChildChores,
    lockScreenChores,
    completedChoresCount,
    totalChoresCount,
    choresLoading: choresState.loading,
    choresError: choresState.error,
    isPartial: choresState.isPartial,
    pendingIds: choresState.pendingIds,
    choreSheet,
    refreshLockState: deviceLock.refreshLockState,
    activateTemporaryOverride: deviceLock.activateTemporaryOverride,
    refetchChores: choresState.refetch,
    submitChoreProof,
  };
}
