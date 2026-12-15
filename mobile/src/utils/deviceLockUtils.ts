import * as Device from 'expo-device';
import { Platform } from 'react-native';
import { Chore } from '../types';

export interface DerivedChildChoreLockInfo {
  activeChoreTitle: string | null;
  nextLockAtEpochMs: number | null;
  hasLocalDueChore: boolean;
}

export function getDefaultChildDeviceName(): string {
  const hardwareName = [Device.manufacturer, Device.modelName].filter(Boolean).join(' ').trim();
  if (hardwareName) return hardwareName;
  const deviceLabel = Device.deviceName?.trim();
  if (deviceLabel) return deviceLabel;
  if (Platform.OS === 'android') return 'Android Child Device';
  if (Platform.OS === 'ios') return 'iOS Child Device';
  return 'Child Device';
}

export function isChoreDueNow(chore: Chore, nowMs: number): boolean {
  if (chore.lock_mode === 'immediate') return true;
  const lockAtMs = Date.parse(chore.lock_at);
  return Number.isFinite(lockAtMs) && lockAtMs <= nowMs;
}

export function deriveChildChoreLockInfo(
  chores: Chore[],
  userId: string | null,
  isEligible: boolean,
  nowMs: number
): DerivedChildChoreLockInfo {
  if (!isEligible || !userId) {
    return {
      activeChoreTitle: null,
      nextLockAtEpochMs: null,
      hasLocalDueChore: false,
    };
  }

  const childChores = chores.filter((c) => c.assigned_child_id === userId);
  const actionable = childChores.filter(
    (c) => c.status === 'pending' || c.status === 'rejected'
  );
  const dueNow = actionable.filter((c) => isChoreDueNow(c, nowMs));

  let earliestFutureMs: number | null = null;
  for (const chore of actionable) {
    if (chore.lock_mode === 'immediate') continue;
    const ms = Date.parse(chore.lock_at);
    if (Number.isFinite(ms) && ms > nowMs) {
      if (earliestFutureMs === null || ms < earliestFutureMs) {
        earliestFutureMs = ms;
      }
    }
  }

  const awaiting = childChores.filter((c) => c.status === 'awaiting_approval');
  const activeChoreTitle =
    dueNow[0]?.title ?? actionable[0]?.title ?? awaiting[0]?.title ?? null;

  return {
    activeChoreTitle,
    nextLockAtEpochMs: earliestFutureMs,
    hasLocalDueChore: dueNow.length > 0,
  };
}
