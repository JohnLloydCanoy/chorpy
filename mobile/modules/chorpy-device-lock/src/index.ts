import { requireOptionalNativeModule } from 'expo-modules-core';
import { Platform } from 'react-native';

export interface ChorpyDeviceLockConfig {
  isLocked: boolean;
  isChildAccount: boolean;
  activeChoreTitle: string;
  parentPhoneNumber: string;
  parentName: string;
  nextLockAtEpochMs: number;
  overrideUntilEpochMs: number;
}

export interface ChorpyDeviceLockBridge {
  readonly isAvailable: boolean;
  canDrawOverlays: () => boolean;
  openOverlaySettings: () => boolean;
  syncLockConfig: (config: ChorpyDeviceLockConfig) => void;
  setMainActivityVisible: (visible: boolean) => void;
  launchEmergencyDialer: (phoneNumber: string) => boolean;
}

interface NativeChorpyDeviceLockModule {
  canDrawOverlays: () => boolean;
  openOverlaySettings: () => boolean;
  syncLockConfig: (config: ChorpyDeviceLockConfig) => void;
  setMainActivityVisible: (visible: boolean) => void;
  launchEmergencyDialer: (phoneNumber: string) => boolean;
}

function getNativeModule(): NativeChorpyDeviceLockModule | null {
  if (Platform.OS !== 'android') return null;
  return requireOptionalNativeModule<NativeChorpyDeviceLockModule>('ChorpyDeviceLock');
}

const nativeMod = getNativeModule();

export const ChorpyDeviceLock: ChorpyDeviceLockBridge = {
  isAvailable: nativeMod !== null,

  canDrawOverlays(): boolean {
    if (!nativeMod) return false;
    try {
      return Boolean(nativeMod.canDrawOverlays());
    } catch {
      return false;
    }
  },

  openOverlaySettings(): boolean {
    if (!nativeMod) return false;
    try {
      return Boolean(nativeMod.openOverlaySettings());
    } catch {
      return false;
    }
  },

  syncLockConfig(config: ChorpyDeviceLockConfig): void {
    if (!nativeMod) return;
    try {
      nativeMod.syncLockConfig(config);
    } catch {
      // Ignore native bridge unavailability in non-Android / Expo Go environments
    }
  },

  setMainActivityVisible(visible: boolean): void {
    if (!nativeMod) return;
    try {
      nativeMod.setMainActivityVisible(visible);
    } catch {
      // Ignore native bridge unavailability
    }
  },

  launchEmergencyDialer(phoneNumber: string): boolean {
    if (!nativeMod) return false;
    try {
      return Boolean(nativeMod.launchEmergencyDialer(phoneNumber));
    } catch {
      return false;
    }
  },
};

export default ChorpyDeviceLock;
