import { Linking, Platform } from 'react-native';
import type {
  PermissionStep,
  PermissionStepId,
  ScreenTimePermissionOptions,
  ScreenTimePermissionResponse,
} from 'expo-screen-time';
import { ChorpyDeviceLock, ChorpyDeviceLockConfig } from '../../modules/chorpy-device-lock/src';
import { UserRole } from '../types';
import { getActiveOverrideUntilMs } from './guardianOverrideService';
import {
  buildPermissionOptions,
  getOptionalScreenTimeModule,
  mapPermissionResponse,
} from './nativeScreenTimeBridge';

export interface DeviceProtectionStatus {
  platform: 'android' | 'ios' | 'web' | 'other';
  nativeOverlayModuleAvailable: boolean;
  screenTimeModuleAvailable: boolean;
  canDrawOverlays: boolean;
  screenTimeGranted: boolean;
  steps: PermissionStep[];
  missingRequiredSteps: PermissionStepId[];
  isFullyProtected: boolean;
}

export interface SyncNativeLockParams {
  isLocked: boolean;
  isChildAccount: boolean;
  activeChoreTitle?: string | null;
  parentPhoneNumber?: string | null;
  parentName?: string | null;
  nextLockAtEpochMs?: number | null;
  overrideUntilEpochMs?: number | null;
  householdId?: string | null;
}

type ScreenTimeRequestOptions = ScreenTimePermissionOptions & {
  step?: PermissionStepId;
};

function resolvePlatform(): DeviceProtectionStatus['platform'] {
  if (Platform.OS === 'android' || Platform.OS === 'ios' || Platform.OS === 'web') {
    return Platform.OS;
  }
  return 'other';
}

function buildProtectionPermissionOptions(role: UserRole): ScreenTimePermissionOptions {
  const base = buildPermissionOptions(role);
  return {
    ...base,
    features: ['blocking', 'monitoring', 'usageReports'],
  };
}

export async function getDeviceProtectionStatus(role: UserRole): Promise<DeviceProtectionStatus> {
  const platform = resolvePlatform();
  const nativeOverlayModuleAvailable = ChorpyDeviceLock.isAvailable;
  const canDrawOverlays = ChorpyDeviceLock.canDrawOverlays();
  const screenTimeMod = getOptionalScreenTimeModule();
  const screenTimeModuleAvailable = screenTimeMod !== null;

  let steps: PermissionStep[] = [];
  let screenTimeGranted = false;

  if (screenTimeMod) {
    try {
      const response = await screenTimeMod.getScreenTimePermissionsAsync(
        buildProtectionPermissionOptions(role)
      );
      steps = response.steps ?? [];
      screenTimeGranted = mapPermissionResponse(response).permissionState === 'granted';
    } catch {
      steps = [];
      screenTimeGranted = false;
    }
  }

  const missingRequiredSteps = steps
    .filter((step) => step.required && step.status !== 'granted')
    .map((step) => step.id);

  const isFullyProtected =
    platform === 'android'
      ? canDrawOverlays && (!screenTimeModuleAvailable || screenTimeGranted)
      : platform === 'ios'
      ? screenTimeGranted
      : false;

  return {
    platform,
    nativeOverlayModuleAvailable,
    screenTimeModuleAvailable,
    canDrawOverlays,
    screenTimeGranted,
    steps,
    missingRequiredSteps,
    isFullyProtected,
  };
}

export function openOverlayPermissionSettings(): boolean {
  return ChorpyDeviceLock.openOverlaySettings();
}

export async function requestScreenTimeProtectionStep(
  role: UserRole,
  stepId?: PermissionStepId
): Promise<DeviceProtectionStatus> {
  if (stepId === 'overlay' && Platform.OS === 'android' && ChorpyDeviceLock.isAvailable) {
    ChorpyDeviceLock.openOverlaySettings();
    return getDeviceProtectionStatus(role);
  }

  const screenTimeMod = getOptionalScreenTimeModule();
  if (screenTimeMod) {
    try {
      const opts: ScreenTimeRequestOptions = {
        ...buildProtectionPermissionOptions(role),
        ...(stepId ? { step: stepId } : {}),
      };
      const requester = screenTimeMod.requestScreenTimePermissionsAsync as (
        options?: ScreenTimeRequestOptions
      ) => Promise<ScreenTimePermissionResponse>;
      await requester(opts);
    } catch {
      // Permission request cancelled or unsupported in current build
    }
  }

  return getDeviceProtectionStatus(role);
}

export async function syncNativeLockEnforcement(params: SyncNativeLockParams): Promise<void> {
  let overrideUntilEpochMs = params.overrideUntilEpochMs ?? 0;
  if (params.overrideUntilEpochMs == null && params.householdId) {
    overrideUntilEpochMs = await getActiveOverrideUntilMs(params.householdId);
  }

  const config: ChorpyDeviceLockConfig = {
    isLocked: Boolean(params.isLocked),
    isChildAccount: Boolean(params.isChildAccount),
    activeChoreTitle: (params.activeChoreTitle ?? '').trim(),
    parentPhoneNumber: (params.parentPhoneNumber ?? '').trim(),
    parentName: (params.parentName ?? '').trim(),
    nextLockAtEpochMs: Number.isFinite(params.nextLockAtEpochMs)
      ? Math.max(0, Number(params.nextLockAtEpochMs))
      : 0,
    overrideUntilEpochMs: Number.isFinite(overrideUntilEpochMs)
      ? Math.max(0, Number(overrideUntilEpochMs))
      : 0,
  };

  ChorpyDeviceLock.syncLockConfig(config);

  const screenTimeMod = getOptionalScreenTimeModule();
  if (screenTimeMod && (!config.isChildAccount || !config.isLocked || config.overrideUntilEpochMs > Date.now())) {
    try {
      const modWithUnblock = screenTimeMod as unknown as {
        isBlocked?: () => boolean;
        unblockAll?: () => void;
      };
      if (modWithUnblock.isBlocked?.()) {
        modWithUnblock.unblockAll?.();
      }
    } catch {
      // Ignore if blocking capability is unavailable
    }
  }
}

export function setAppForegroundVisibility(visible: boolean): void {
  ChorpyDeviceLock.setMainActivityVisible(visible);
}

export async function triggerEmergencyDialer(phoneNumber = '911'): Promise<boolean> {
  const sanitized = phoneNumber.replace(/[^0-9+*#,;]/g, '').trim() || '911';
  if (ChorpyDeviceLock.isAvailable) {
    return ChorpyDeviceLock.launchEmergencyDialer(sanitized);
  }
  try {
    const url = `tel:${sanitized}`;
    const supported = await Linking.canOpenURL(url);
    if (!supported) return false;
    await Linking.openURL(url);
    return true;
  } catch {
    return false;
  }
}
