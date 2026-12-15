import {
  computeNextStreak,
  formatAuditTimestamp,
  formatBonusMinutesLabel,
  getAuditEventLabel,
} from '../meritUtils';

describe('meritUtils', () => {
  it('computes chore streaks across first, same-day, consecutive, and broken days', () => {
    expect(computeNextStreak(0, null, '2026-12-15')).toBe(1);
    expect(computeNextStreak(3, '2026-12-15', '2026-12-15')).toBe(3);
    expect(computeNextStreak(3, '2026-12-14', '2026-12-15')).toBe(4);
    expect(computeNextStreak(5, '2026-12-12', '2026-12-15')).toBe(1);
  });

  it('formats earned bonus screen time labels cleanly', () => {
    expect(formatBonusMinutesLabel(0)).toBe('0m bonus');
    expect(formatBonusMinutesLabel(45)).toBe('+45m earned');
    expect(formatBonusMinutesLabel(60)).toBe('+1h earned');
    expect(formatBonusMinutesLabel(75)).toBe('+1h 15m earned');
  });

  it('maps audit event types and formats timestamps safely', () => {
    expect(getAuditEventLabel('chore_approved')).toBe('Chore Approved');
    expect(getAuditEventLabel('override_failed')).toBe('Failed PIN Attempt');
    expect(formatAuditTimestamp('not-a-date')).toBe('Just now');
    expect(formatAuditTimestamp('2026-12-15T10:30:00.000Z')).not.toBe('Just now');
  });
});
