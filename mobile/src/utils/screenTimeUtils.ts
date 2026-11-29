import { colors } from '../theme';
import { ScreenTimeSegment } from '../types/screenTime';

export const MAX_DAILY_MINUTES = 1440;
export const DEFAULT_DAILY_LIMIT_MINUTES = 120;

export const SCREEN_TIME_PALETTE: readonly string[] = [
  colors.primary,
  colors.secondary,
  colors.warning,
  colors.success,
  colors.danger,
];

export interface PieRingSlice {
  id: string;
  color: string;
  strokeDasharray: string;
  strokeDashoffset: number;
  rotationDeg: number;
}

/**
 * Returns local calendar date formatted as YYYY-MM-DD.
 */
export function getLocalIsoDate(date: Date = new Date()): string {
  const safeDate = Number.isNaN(date.getTime()) ? new Date() : date;
  const year = safeDate.getFullYear();
  const month = String(safeDate.getMonth() + 1).padStart(2, '0');
  const day = String(safeDate.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Clamps any raw minute input into an integer in [0, 1440].
 */
export function clampScreenTimeMinutes(raw: unknown): number {
  if (typeof raw !== 'number' && typeof raw !== 'string') {
    return 0;
  }
  const numeric = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(numeric) || numeric <= 0) {
    return 0;
  }
  return Math.min(MAX_DAILY_MINUTES, Math.round(numeric));
}

/**
 * Formats integer minutes into compact human-readable duration (e.g. '0m', '45m', '1h 30m').
 */
export function formatMinutesLabel(totalMinutes: number): string {
  const clamped = clampScreenTimeMinutes(totalMinutes);
  if (clamped < 60) {
    return `${clamped}m`;
  }
  const hours = Math.floor(clamped / 60);
  const mins = clamped % 60;
  return mins === 0 ? `${hours}h` : `${hours}h ${mins}m`;
}

function assignIntegerPercentages(items: { minutes: number }[], total: number): number[] {
  if (total <= 0 || items.length === 0) {
    return items.map(() => 0);
  }
  const raw = items.map((item) => (item.minutes / total) * 100);
  const floors = raw.map((val) => Math.floor(val));
  let remainder = 100 - floors.reduce((sum, val) => sum + val, 0);

  const ranked = raw
    .map((val, index) => ({ index, frac: val - floors[index] }))
    .sort((a, b) => b.frac - a.frac);

  for (let i = 0; i < ranked.length && remainder > 0; i++) {
    floors[ranked[i].index] += 1;
    remainder -= 1;
  }
  return floors;
}

/**
 * Normalizes raw/cloud segment payloads into safe, palette-colored segments summing to 100%.
 */
export function normalizeScreenTimeSegments(
  rawSegments: unknown,
  fallbackTotalMinutes = 0
): ScreenTimeSegment[] {
  const parsed: { id: string; label: string; minutes: number; color?: string }[] = [];

  if (Array.isArray(rawSegments)) {
    for (let i = 0; i < rawSegments.length; i++) {
      const entry = rawSegments[i];
      if (!entry || typeof entry !== 'object') continue;
      const record = entry as Record<string, unknown>;
      const minutes = clampScreenTimeMinutes(record.minutes);
      if (minutes <= 0) continue;

      const rawLabel = typeof record.label === 'string' ? record.label.trim() : '';
      const rawId = typeof record.id === 'string' ? record.id.trim() : '';
      const rawColor = typeof record.color === 'string' ? record.color.trim() : '';

      parsed.push({
        id: rawId || `segment-${i}`,
        label: rawLabel || `Category ${i + 1}`,
        minutes,
        color: SCREEN_TIME_PALETTE.includes(rawColor) ? rawColor : undefined,
      });
    }
  }

  if (parsed.length === 0) {
    const safeFallback = clampScreenTimeMinutes(fallbackTotalMinutes);
    if (safeFallback <= 0) return [];
    return [
      {
        id: 'chorpy-wellbeing',
        label: 'Chorpy & Wellbeing',
        minutes: safeFallback,
        color: colors.primary,
        percentage: 100,
      },
    ];
  }

  const total = parsed.reduce((sum, item) => sum + item.minutes, 0);
  const percentages = assignIntegerPercentages(parsed, total);

  return parsed.map((item, idx) => ({
    id: item.id,
    label: item.label,
    minutes: item.minutes,
    color: item.color ?? SCREEN_TIME_PALETTE[idx % SCREEN_TIME_PALETTE.length],
    percentage: percentages[idx],
  }));
}

/**
 * Converts normalized screen-time segments into react-native-svg Circle ring slice descriptors.
 */
export function buildPieRingSlices(
  segments: ScreenTimeSegment[],
  radius: number
): PieRingSlice[] {
  if (!Number.isFinite(radius) || radius <= 0 || segments.length === 0) {
    return [];
  }

  const positive = segments.filter((seg) => seg.minutes > 0);
  const total = positive.reduce((sum, seg) => sum + seg.minutes, 0);
  if (total <= 0) {
    return [];
  }

  const circumference = 2 * Math.PI * radius;
  const slices: PieRingSlice[] = [];
  let cumulativeMinutes = 0;

  for (const seg of positive) {
    const fraction = seg.minutes / total;
    const arcLength = Math.max(0, fraction * circumference);
    const rotationDeg = -90 + (cumulativeMinutes / total) * 360;

    slices.push({
      id: seg.id,
      color: seg.color,
      strokeDasharray: `${arcLength.toFixed(2)} ${circumference.toFixed(2)}`,
      strokeDashoffset: 0,
      rotationDeg,
    });

    cumulativeMinutes += seg.minutes;
  }

  return slices;
}
