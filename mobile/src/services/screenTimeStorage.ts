import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  clampScreenTimeMinutes,
  DEFAULT_DAILY_LIMIT_MINUTES,
} from '../utils/screenTimeUtils';

export interface StoredDailyUsage {
  totalMinutes: number;
  chorpyMinutes: number;
  monitoredMinutes: number;
  dailyLimitMinutes: number;
  updatedAt: string;
}

const STORAGE_PREFIX = '@chorpy/screen_time';

export function getScreenTimeStorageKey(
  userId: string | null | undefined,
  summaryDate: string
): string {
  return `${STORAGE_PREFIX}:${userId || 'demo'}:${summaryDate}`;
}

export function clampDailyLimitMinutes(raw: unknown): number {
  const num = Number(raw);
  return Number.isFinite(num) && num >= 15 && num <= 1440
    ? Math.round(num)
    : DEFAULT_DAILY_LIMIT_MINUTES;
}

export async function readLocalDailyUsage(key: string): Promise<StoredDailyUsage> {
  const fallback: StoredDailyUsage = {
    totalMinutes: 0,
    chorpyMinutes: 0,
    monitoredMinutes: 0,
    dailyLimitMinutes: DEFAULT_DAILY_LIMIT_MINUTES,
    updatedAt: new Date().toISOString(),
  };
  try {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<StoredDailyUsage>;
    const chorpyMinutes = clampScreenTimeMinutes(parsed.chorpyMinutes);
    const monitoredMinutes = clampScreenTimeMinutes(parsed.monitoredMinutes);
    return {
      totalMinutes: clampScreenTimeMinutes(parsed.totalMinutes ?? chorpyMinutes + monitoredMinutes),
      chorpyMinutes,
      monitoredMinutes,
      dailyLimitMinutes: clampDailyLimitMinutes(parsed.dailyLimitMinutes),
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : fallback.updatedAt,
    };
  } catch {
    return fallback;
  }
}

export async function writeLocalDailyUsage(key: string, usage: StoredDailyUsage): Promise<void> {
  try {
    await AsyncStorage.setItem(key, JSON.stringify(usage));
  } catch {
    // Ignore local storage quota errors
  }
}
