export type HomeViewMode = 'home' | 'calendar';

export type ScreenTimePermissionState =
  | 'granted'
  | 'denied'
  | 'undetermined'
  | 'restricted'
  | 'unavailable';

export interface ScreenTimeSegment {
  id: string;
  label: string;
  minutes: number;
  color: string;
  percentage: number;
}

export interface DailyScreenTimeSummary {
  userId: string;
  householdId: string | null;
  summaryDate: string;
  totalMinutes: number;
  dailyLimitMinutes: number;
  segments: ScreenTimeSegment[];
  platform: 'ios' | 'android' | 'web' | 'unknown';
  source: string;
  updatedAt: string;
  hasNativeReport: boolean;
}

export interface ScreenTimeTrackingResult {
  summary: DailyScreenTimeSummary;
  permissionState: ScreenTimePermissionState;
  canAskAgain: boolean;
  nativeModuleAvailable: boolean;
  nativeReportSupported: boolean;
  syncedToCloud: boolean;
  syncError: string | null;
}
