import AsyncStorage from '@react-native-async-storage/async-storage';

export interface StoredDeviceLockState {
  lastKnownLocked: boolean;
  updatedAt: string;
}

const STORAGE_PREFIX = '@chorpy/device_lock';

export function getDeviceLockStorageKey(userId: string): string {
  return `${STORAGE_PREFIX}:${userId}`;
}

export async function readLastKnownLockState(userId: string): Promise<boolean> {
  try {
    const raw = await AsyncStorage.getItem(getDeviceLockStorageKey(userId));
    if (!raw) return false;
    const parsed = JSON.parse(raw) as Partial<StoredDeviceLockState>;
    return Boolean(parsed.lastKnownLocked);
  } catch {
    return true;
  }
}

export async function writeLastKnownLockState(
  userId: string,
  lastKnownLocked: boolean
): Promise<void> {
  try {
    const payload: StoredDeviceLockState = {
      lastKnownLocked,
      updatedAt: new Date().toISOString(),
    };
    await AsyncStorage.setItem(getDeviceLockStorageKey(userId), JSON.stringify(payload));
  } catch {
    // Ignore local storage quota errors
  }
}
