import { requireOptionalNativeModule } from 'expo-modules-core';
import type {
  EnforcementGap,
  MonitorEvent,
  MonitoringConfiguration,
  ScreenTimeCapabilities,
  ScreenTimePermissionOptions,
  ScreenTimePermissionResponse,
} from 'expo-screen-time';
import { Platform } from 'react-native';
import { UserRole } from '../types';
import { ScreenTimePermissionState } from '../types/screenTime';
import { clampScreenTimeMinutes, getLocalIsoDate } from '../utils/screenTimeUtils';

export interface ExpoScreenTimePackage {
  getScreenTimePermissionsAsync: (
    options?: ScreenTimePermissionOptions
  ) => Promise<ScreenTimePermissionResponse>;
  requestScreenTimePermissionsAsync: (
    options?: ScreenTimePermissionOptions
  ) => Promise<ScreenTimePermissionResponse>;
  getCapabilities: () => ScreenTimeCapabilities;
  getMonitorEvents: (activityName?: string, limit?: number) => Promise<MonitorEvent[]>;
  startMonitoring: (config: MonitoringConfiguration) => Promise<void>;
  getEnforcementGaps: (since?: number) => Promise<EnforcementGap[]>;
}

const DAILY_ACTIVITY_NAME = 'chorpy.daily.screen_time';

export function getOptionalScreenTimeModule(): ExpoScreenTimePackage | null {
  if (Platform.OS === 'web') return null;
  const nativeMod = requireOptionalNativeModule('ExpoScreenTime');
  if (!nativeMod) return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-screen-time') as ExpoScreenTimePackage;
  } catch {
    return null;
  }
}

export function buildPermissionOptions(role: UserRole): ScreenTimePermissionOptions {
  return {
    features: ['usageReports', 'monitoring'],
    member: role === 'child' ? 'child' : 'individual',
  };
}

export function mapPermissionResponse(
  response: ScreenTimePermissionResponse
): { permissionState: ScreenTimePermissionState; canAskAgain: boolean } {
  const hasRestricted = response.steps?.some(
    (step) => step.required && step.status === 'restricted'
  );
  if (response.granted || response.status === 'granted') {
    return { permissionState: 'granted', canAskAgain: response.canAskAgain };
  }
  if (hasRestricted) {
    return { permissionState: 'restricted', canAskAgain: false };
  }
  if (response.status === 'denied') {
    return { permissionState: 'denied', canAskAgain: response.canAskAgain };
  }
  return { permissionState: 'undetermined', canAskAgain: response.canAskAgain };
}

export async function readNativeMonitorMinutes(
  mod: ExpoScreenTimePackage,
  summaryDate: string
): Promise<number> {
  try {
    await mod.startMonitoring({
      activityName: DAILY_ACTIVITY_NAME,
      schedule: {
        intervalStart: { hour: 0, minute: 0 },
        intervalEnd: { hour: 23, minute: 59 },
        repeats: true,
      },
    });
  } catch {
    // Monitoring registration is best-effort when no selectionId is attached
  }
  try {
    const events = await mod.getMonitorEvents(undefined, 50);
    await mod.getEnforcementGaps();
    const todayEvents = events.filter(
      (ev) => getLocalIsoDate(new Date(ev.timestamp)) === summaryDate
    );
    const thresholdHits = todayEvents.filter(
      (ev) => ev.eventType === 'eventDidReachThreshold'
    ).length;
    return clampScreenTimeMinutes(thresholdHits * 15);
  } catch {
    return 0;
  }
}
