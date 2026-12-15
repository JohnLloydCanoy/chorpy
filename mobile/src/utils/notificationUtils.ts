import { Chore, UserRole } from '../types';
import { isGuardianRole } from './roleUtils';
import { formatCompactChoreTiming, formatScheduleTimeLabel } from './choreScheduleUtils';

export type ChoreNotificationTone = 'default' | 'review' | 'success' | 'urgent';

export interface ChoreNotificationItem {
  id: string;
  readKey: string;
  choreId: string;
  chore: Chore;
  categoryLabel: string;
  title: string;
  detailText: string;
  timeLabel: string;
  timestampMs: number;
  tone: ChoreNotificationTone;
  isUrgent: boolean;
  isUnread: boolean;
  isPendingSync: boolean;
}

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

function isSameCalendarDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function hasTimestampChanged(a?: string | null, b?: string | null): boolean {
  const aStr = a || '';
  const bStr = b || '';
  if (aStr === bStr) return false;
  const aMs = Date.parse(aStr);
  const bMs = Date.parse(bStr);
  if (Number.isFinite(aMs) && Number.isFinite(bMs)) {
    return aMs !== bMs;
  }
  return true;
}

export function getChoreNotificationReadKey(chore: Chore): string {
  return `${chore.id}:${chore.updated_at || chore.status}`;
}

export function formatRelativeTime(date: Date, now: Date = new Date()): string {
  const safe = Number.isNaN(date.getTime()) ? now : date;
  const diffMs = now.getTime() - safe.getTime();

  if (diffMs < MINUTE_MS) return 'Just now';
  if (diffMs < HOUR_MS) return `${Math.floor(diffMs / MINUTE_MS)}m ago`;
  if (diffMs < DAY_MS && isSameCalendarDay(safe, now)) {
    return `${Math.floor(diffMs / HOUR_MS)}h ago`;
  }

  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (isSameCalendarDay(safe, yesterday)) return 'Yesterday';

  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(safe);
}

export function formatNotificationTimestamp(date: Date, now: Date = new Date()): string {
  const safe = Number.isNaN(date.getTime()) ? now : date;
  const relative = formatRelativeTime(safe, now);
  const clock = formatScheduleTimeLabel(safe);
  return `${relative} · ${clock}`;
}

/**
 * Summarizes meaningful changes between two versions of the same chore.
 */
export function diffChoreChanges(
  prev: Chore,
  next: Chore,
  memberNameMap: Record<string, string>
): string | null {
  if (prev.status !== next.status) {
    if (next.status === 'approved') return 'Approved';
    if (next.status === 'rejected') return 'Proof rejected — retake required';
    if (next.status === 'awaiting_approval') return 'Photo proof submitted';
  }

  const changedFields: string[] = [];
  if ((prev.title || '') !== (next.title || '')) changedFields.push('Title');
  if ((prev.description || '') !== (next.description || '')) changedFields.push('Instructions');
  if (prev.assigned_child_id !== next.assigned_child_id) changedFields.push('Assignee');
  if (hasTimestampChanged(prev.scheduled_at, next.scheduled_at)) changedFields.push('Schedule');
  if (hasTimestampChanged(prev.lock_at, next.lock_at) || prev.lock_mode !== next.lock_mode) {
    changedFields.push('Lock time');
  }
  if ((prev.proof_image_url || '') !== (next.proof_image_url || '')) {
    changedFields.push('Photo proof');
  }

  if (changedFields.length === 0) return null;
  if (changedFields.length === 1 && changedFields[0] === 'Assignee') {
    return `Assigned to ${memberNameMap[next.assigned_child_id] || 'Assigned Child'}`;
  }
  return `Updated: ${changedFields.join(', ')}`;
}

interface NotificationMeta {
  categoryLabel: string;
  detailText: string;
  tone: ChoreNotificationTone;
  isUrgent: boolean;
}

function resolveNotificationMeta(
  chore: Chore,
  isParent: boolean,
  assignedName: string,
  isEdited: boolean,
  changeSummary?: string
): NotificationMeta {
  if (chore.status === 'approved') {
    return {
      categoryLabel: 'Chore Approved',
      tone: 'success',
      isUrgent: false,
      detailText: isParent ? `Approved for ${assignedName}` : 'Approved! Completed chore',
    };
  }
  if (chore.status === 'rejected') {
    return {
      categoryLabel: 'Proof Rejected',
      tone: 'urgent',
      isUrgent: true,
      detailText: isParent ? `Sent back to ${assignedName}` : 'Retake proof photo & resubmit',
    };
  }
  if (chore.status === 'awaiting_approval') {
    return {
      categoryLabel: 'Proof Submitted',
      tone: 'review',
      isUrgent: false,
      detailText: isParent ? `${assignedName} uploaded photo proof` : 'Waiting for parent approval',
    };
  }
  if (changeSummary || isEdited) {
    return {
      categoryLabel: 'Chore Updated',
      tone: 'review',
      isUrgent: chore.lock_mode === 'immediate',
      detailText:
        changeSummary ||
        (isParent ? `Updated for ${assignedName}` : `Updated · ${formatCompactChoreTiming(chore)}`),
    };
  }
  const isUrgent = chore.lock_mode === 'immediate';
  return {
    categoryLabel: isParent ? 'Created Chore' : 'Task Assigned',
    tone: isUrgent ? 'urgent' : 'default',
    isUrgent,
    detailText: isParent ? `Assigned to ${assignedName}` : formatCompactChoreTiming(chore),
  };
}

/**
 * Maps household chores into live notification entries sorted by most recent activity.
 */
export function buildChoreNotifications(
  chores: Chore[],
  role: UserRole,
  memberNameMap: Record<string, string>,
  lastSeenAt: number,
  readIds: Record<string, boolean>,
  pendingIds: Record<string, boolean>,
  nowMs: number = Date.now(),
  changeSummaryByVersion: Record<string, string> = {}
): ChoreNotificationItem[] {
  const nowDate = new Date(nowMs);
  const sorted = [...chores].sort((a, b) => {
    const aMs = Date.parse(a.updated_at || a.created_at || a.scheduled_at);
    const bMs = Date.parse(b.updated_at || b.created_at || b.scheduled_at);
    return (Number.isNaN(bMs) ? 0 : bMs) - (Number.isNaN(aMs) ? 0 : aMs);
  });

  return sorted.map((chore) => {
    const eventIso = chore.updated_at || chore.created_at || chore.scheduled_at;
    const eventDate = new Date(eventIso);
    const parsedMs = eventDate.getTime();
    const timestampMs = Number.isNaN(parsedMs) ? nowMs : parsedMs;
    const createdMs = Date.parse(chore.created_at || '');
    const updatedMs = Date.parse(chore.updated_at || '');
    const isEdited =
      Number.isFinite(createdMs) && Number.isFinite(updatedMs) && updatedMs - createdMs >= 1000;
    const readKey = getChoreNotificationReadKey(chore);
    const assignedName = memberNameMap[chore.assigned_child_id] || 'Assigned Child';
    const isParent = isGuardianRole(role);
    const meta = resolveNotificationMeta(
      chore,
      isParent,
      assignedName,
      isEdited,
      changeSummaryByVersion[readKey]
    );

    return {
      id: `notif-${chore.id}`,
      readKey,
      choreId: chore.id,
      chore,
      categoryLabel: meta.categoryLabel,
      title: chore.title,
      detailText: meta.detailText,
      timeLabel: formatNotificationTimestamp(eventDate, nowDate),
      timestampMs,
      tone: meta.tone,
      isUrgent: meta.isUrgent,
      isUnread: timestampMs > lastSeenAt && !readIds[readKey],
      isPendingSync: Boolean(pendingIds[chore.id]) || chore.id.startsWith('temp-'),
    };
  });
}
