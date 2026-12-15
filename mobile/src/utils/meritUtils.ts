import { AuditEventType } from '../types';

export const MERIT_BONUS_MINUTES_PER_CHORE = 15;

const AUDIT_LABELS: Record<AuditEventType, string> = {
  chore_approved: 'Chore Approved',
  chore_rejected: 'Chore Rejected',
  device_locked: 'Device Locked',
  device_unlocked: 'Device Unlocked',
  override_activated: 'Override Unlocked',
  override_failed: 'Failed PIN Attempt',
  override_pin_updated: 'Override PIN Updated',
};

function toUtcDayIndex(isoDate: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) return null;
  const year = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10) - 1;
  const day = Number.parseInt(match[3], 10);
  return Math.floor(Date.UTC(year, month, day) / 86400000);
}

export function computeNextStreak(
  previousStreak: number,
  lastApprovedDate: string | null,
  todayIsoDate: string
): number {
  const safePrev = Math.max(0, Math.floor(previousStreak));
  if (!lastApprovedDate) return 1;
  const lastDay = toUtcDayIndex(lastApprovedDate);
  const todayDay = toUtcDayIndex(todayIsoDate);
  if (lastDay === null || todayDay === null) return 1;
  const diff = todayDay - lastDay;
  if (diff === 0) return Math.max(1, safePrev);
  if (diff === 1) return safePrev + 1;
  return 1;
}

export function formatBonusMinutesLabel(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes));
  if (safe === 0) return '0m bonus';
  if (safe < 60) return `+${safe}m earned`;
  const hours = Math.floor(safe / 60);
  const rem = safe % 60;
  return rem === 0 ? `+${hours}h earned` : `+${hours}h ${rem}m earned`;
}

export function getAuditEventLabel(eventType: AuditEventType): string {
  return AUDIT_LABELS[eventType] ?? 'Security Event';
}

export function formatAuditTimestamp(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return 'Just now';
  const d = new Date(ms);
  const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const date = d.toLocaleDateString([], { month: 'short', day: 'numeric' });
  return `${date} at ${time}`;
}
