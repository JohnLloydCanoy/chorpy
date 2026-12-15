import { Platform } from 'react-native';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { UserRole } from '../types';
import {
  DailyScreenTimeSummary,
  ScreenTimePermissionState,
  ScreenTimeTrackingResult,
} from '../types/screenTime';
import {
  clampScreenTimeMinutes,
  getLocalIsoDate,
  normalizeScreenTimeSegments,
} from '../utils/screenTimeUtils';
import {
  buildPermissionOptions,
  getOptionalScreenTimeModule,
  mapPermissionResponse,
  readNativeMonitorMinutes,
} from './nativeScreenTimeBridge';
import {
  clampDailyLimitMinutes,
  getScreenTimeStorageKey,
  readLocalDailyUsage,
  writeLocalDailyUsage,
} from './screenTimeStorage';

export interface TrackScreenTimeParams {
  userId?: string | null;
  householdId?: string | null;
  role: UserRole;
  sessionDeltaMinutes?: number;
}

function getPlatformValue(): DailyScreenTimeSummary['platform'] {
  if (Platform.OS === 'ios' || Platform.OS === 'android' || Platform.OS === 'web') {
    return Platform.OS;
  }
  return 'unknown';
}

const SUMMARY_SELECT =
  'user_id, household_id, summary_date, total_minutes, daily_limit_minutes, segments, platform, source, updated_at';

function mapSummaryRow(row: Record<string, unknown>): DailyScreenTimeSummary {
  const totalMinutes = clampScreenTimeMinutes(row.total_minutes);
  const platform =
    row.platform === 'ios' || row.platform === 'android' || row.platform === 'web'
      ? row.platform
      : 'unknown';
  return {
    userId: String(row.user_id),
    householdId: row.household_id ? String(row.household_id) : null,
    summaryDate: String(row.summary_date),
    totalMinutes,
    dailyLimitMinutes: clampDailyLimitMinutes(row.daily_limit_minutes),
    segments: normalizeScreenTimeSegments(row.segments, totalMinutes),
    platform,
    source: typeof row.source === 'string' ? row.source : 'expo-screen-time',
    updatedAt: typeof row.updated_at === 'string' ? row.updated_at : new Date().toISOString(),
    hasNativeReport: false,
  };
}

async function resolvePermissionStatus(
  role: UserRole,
  shouldRequest: boolean
): Promise<{
  permissionState: ScreenTimePermissionState;
  canAskAgain: boolean;
  nativeReportSupported: boolean;
}> {
  const mod = getOptionalScreenTimeModule();
  if (!mod) {
    return { permissionState: 'unavailable', canAskAgain: false, nativeReportSupported: false };
  }
  try {
    const opts = buildPermissionOptions(role);
    const response = shouldRequest
      ? await mod.requestScreenTimePermissionsAsync(opts)
      : await mod.getScreenTimePermissionsAsync(opts);
    const { permissionState, canAskAgain } = mapPermissionResponse(response);
    const capabilities = mod.getCapabilities();
    return {
      permissionState,
      canAskAgain,
      nativeReportSupported: Boolean(capabilities?.usageReports),
    };
  } catch {
    return {
      permissionState: shouldRequest ? 'denied' : 'unavailable',
      canAskAgain: false,
      nativeReportSupported: false,
    };
  }
}

export const screenTimeService = {
  isNativeModuleAvailable(): boolean {
    return getOptionalScreenTimeModule() !== null;
  },

  getScreenTimePermissionStatus(role: UserRole) {
    return resolvePermissionStatus(role, false);
  },

  requestScreenTimePermission(role: UserRole) {
    return resolvePermissionStatus(role, true);
  },

  async trackPhoneScreenTime({
    userId,
    householdId,
    role,
    sessionDeltaMinutes = 0,
  }: TrackScreenTimeParams): Promise<ScreenTimeTrackingResult> {
    const summaryDate = getLocalIsoDate();
    const mod = getOptionalScreenTimeModule();
    const status = await resolvePermissionStatus(role, false);
    const storageKey = getScreenTimeStorageKey(userId, summaryDate);
    const current = await readLocalDailyUsage(storageKey);

    const nextChorpy = clampScreenTimeMinutes(
      current.chorpyMinutes + clampScreenTimeMinutes(sessionDeltaMinutes)
    );
    let nextMonitored = current.monitoredMinutes;
    if (mod && status.permissionState === 'granted') {
      nextMonitored = Math.max(nextMonitored, await readNativeMonitorMinutes(mod, summaryDate));
    }

    const totalMinutes = clampScreenTimeMinutes(nextChorpy + nextMonitored);
    const rawSegments =
      totalMinutes > 0
        ? [
            { id: 'chorpy-wellbeing', label: 'Chorpy & Wellbeing', minutes: nextChorpy },
            ...(nextMonitored > 0
              ? [{ id: 'monitored-apps', label: 'Monitored Apps', minutes: nextMonitored }]
              : []),
          ]
        : [];
    const segments = normalizeScreenTimeSegments(rawSegments, totalMinutes);
    const nowIso = new Date().toISOString();

    let dailyLimitMinutes = current.dailyLimitMinutes;
    let syncedToCloud = false;
    let syncError: string | null = null;

    if (userId && householdId && isSupabaseConfigured) {
      try {
        const { data: existing } = await supabase
          .from('screen_time_summaries')
          .select('daily_limit_minutes')
          .eq('user_id', userId)
          .eq('summary_date', summaryDate)
          .maybeSingle();

        if (existing?.daily_limit_minutes != null) {
          dailyLimitMinutes = clampDailyLimitMinutes(existing.daily_limit_minutes);
        }

        const { error: upsertError } = await supabase.from('screen_time_summaries').upsert(
          {
            household_id: householdId,
            user_id: userId,
            summary_date: summaryDate,
            total_minutes: totalMinutes,
            daily_limit_minutes: dailyLimitMinutes,
            segments,
            platform: getPlatformValue(),
            source: 'expo-screen-time',
          },
          { onConflict: 'user_id,summary_date' }
        );
        if (upsertError) syncError = upsertError.message;
        else syncedToCloud = true;
      } catch (err: unknown) {
        syncError = err instanceof Error ? err.message : 'Unable to sync screen time.';
      }
    }

    await writeLocalDailyUsage(storageKey, {
      totalMinutes,
      chorpyMinutes: nextChorpy,
      monitoredMinutes: nextMonitored,
      dailyLimitMinutes,
      updatedAt: nowIso,
    });

    return {
      summary: {
        userId: userId || 'demo',
        householdId: householdId ?? null,
        summaryDate,
        totalMinutes,
        dailyLimitMinutes,
        segments,
        platform: getPlatformValue(),
        source: 'expo-screen-time',
        updatedAt: nowIso,
        hasNativeReport: status.nativeReportSupported && status.permissionState === 'granted',
      },
      permissionState: status.permissionState,
      canAskAgain: status.canAskAgain,
      nativeModuleAvailable: mod !== null,
      nativeReportSupported: status.nativeReportSupported,
      syncedToCloud,
      syncError,
    };
  },

  async fetchHouseholdScreenTimeSummaries(
    householdId: string,
    summaryDate: string
  ): Promise<DailyScreenTimeSummary[]> {
    if (!householdId || !isSupabaseConfigured) return [];
    const { data, error } = await supabase
      .from('screen_time_summaries')
      .select(SUMMARY_SELECT)
      .eq('household_id', householdId)
      .eq('summary_date', summaryDate);

    if (error) throw error;
    if (!Array.isArray(data)) return [];
    return data.map((row) => mapSummaryRow(row as Record<string, unknown>));
  },

  async updateChildDailyLimit(
    householdId: string,
    childId: string,
    dailyLimitMinutes: number,
    summaryDate = getLocalIsoDate()
  ): Promise<DailyScreenTimeSummary> {
    if (!householdId || !childId || !isSupabaseConfigured) {
      throw new Error('Unable to update daily limit right now.');
    }
    const clamped = clampDailyLimitMinutes(dailyLimitMinutes);
    const { data: updated, error: updateError } = await supabase
      .from('screen_time_summaries')
      .update({ daily_limit_minutes: clamped })
      .eq('household_id', householdId)
      .eq('user_id', childId)
      .eq('summary_date', summaryDate)
      .select(SUMMARY_SELECT)
      .maybeSingle();

    if (updateError) throw updateError;
    if (updated) return mapSummaryRow(updated as Record<string, unknown>);

    const { data: inserted, error: insertError } = await supabase
      .from('screen_time_summaries')
      .insert({
        household_id: householdId,
        user_id: childId,
        summary_date: summaryDate,
        total_minutes: 0,
        daily_limit_minutes: clamped,
        segments: [],
        platform: 'unknown',
        source: 'parent-limit',
      })
      .select(SUMMARY_SELECT)
      .single();

    if (insertError) {
      throw new Error(insertError.message || "Child hasn't synced screen time today yet.");
    }
    return mapSummaryRow(inserted as Record<string, unknown>);
  },

  subscribeToHouseholdScreenTime(householdId: string, onChange: () => void): () => void {
    if (!householdId || !isSupabaseConfigured) return () => {};
    const channel = supabase
      .channel(`public:screen_time_summaries:household:${householdId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'screen_time_summaries',
          filter: `household_id=eq.${householdId}`,
        },
        () => {
          onChange();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  },

  subscribeToUserScreenTime(userId: string, onChange: () => void): () => void {
    if (!userId || !isSupabaseConfigured) return () => {};
    const channel = supabase
      .channel(`public:screen_time_summaries:user:${userId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'screen_time_summaries',
          filter: `user_id=eq.${userId}`,
        },
        () => {
          onChange();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  },
};
