import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking, Platform } from 'react-native';
import { Camera } from 'expo-camera';
import * as Location from 'expo-location';
import * as MediaLibrary from 'expo-media-library';
import {
  getDeviceProtectionStatus,
  openOverlayPermissionSettings,
  requestScreenTimeProtectionStep,
} from '../services/nativeDeviceLockService';
import { UserRole } from '../types';

export type ChildPermissionId = 'camera' | 'mediaLibrary' | 'location' | 'overlay' | 'screenTime';

export interface ChildPermissionItem {
  id: ChildPermissionId;
  title: string;
  subtitle: string;
  granted: boolean;
  canAskAgain: boolean;
  required: boolean;
}

export interface UseChildPermissionsGateParams {
  isAuthenticated: boolean;
  isDemoMode: boolean;
  realRole: UserRole | null;
  effectiveRole: UserRole;
}

export function useChildPermissionsGate({
  isAuthenticated,
  isDemoMode,
  realRole,
  effectiveRole,
}: UseChildPermissionsGateParams) {
  const isEligible = Boolean(
    isAuthenticated &&
      !isDemoMode &&
      realRole === 'child' &&
      effectiveRole === 'child' &&
      Platform.OS !== 'web'
  );

  const [items, setItems] = useState<ChildPermissionItem[]>([]);
  const [loading, setLoading] = useState<boolean>(isEligible);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<ChildPermissionId | null>(null);

  const isMountedRef = useRef(true);
  const itemsRef = useRef<ChildPermissionItem[]>([]);

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const refreshPermissions = useCallback(async () => {
    if (!isEligible) return;
    try {
      const [cam, media, loc, protection] = await Promise.all([
        Camera.getCameraPermissionsAsync(),
        MediaLibrary.getPermissionsAsync(),
        Location.getForegroundPermissionsAsync(),
        getDeviceProtectionStatus('child'),
      ]);

      const nextItems: ChildPermissionItem[] = [
        {
          id: 'camera',
          title: 'Camera Access',
          subtitle: 'Required to capture live chore proof photos.',
          granted: cam.granted,
          canAskAgain: cam.canAskAgain ?? true,
          required: true,
        },
        {
          id: 'mediaLibrary',
          title: 'Photo & Media Storage',
          subtitle: 'Required to temporarily process and upload chore proof photos.',
          granted: media.granted,
          canAskAgain: media.canAskAgain ?? true,
          required: true,
        },
        {
          id: 'location',
          title: 'Location Access',
          subtitle: 'Required for safety check-ins and Emergency SOS.',
          granted: loc.granted,
          canAskAgain: loc.canAskAgain ?? true,
          required: true,
        },
      ];

      if (Platform.OS === 'android' && protection.nativeOverlayModuleAvailable) {
        nextItems.push({
          id: 'overlay',
          title: 'Display Over Other Apps',
          subtitle: 'Required to keep the chore lock screen active.',
          granted: protection.canDrawOverlays,
          canAskAgain: false,
          required: true,
        });
      }

      if (protection.screenTimeModuleAvailable) {
        nextItems.push({
          id: 'screenTime',
          title: 'Screen Time & Usage Access',
          subtitle: 'Required to measure daily phone wellbeing limits.',
          granted: protection.screenTimeGranted,
          canAskAgain: false,
          required: true,
        });
      }

      if (isMountedRef.current) {
        setItems(nextItems);
        setError(null);
        setLoading(false);
      }
    } catch (err: unknown) {
      if (isMountedRef.current) {
        setError(err instanceof Error ? err.message : 'Unable to check device permissions.');
        setLoading(false);
      }
    }
  }, [isEligible]);

  useEffect(() => {
    if (!isEligible) return;
    void Promise.resolve().then(() => {
      void refreshPermissions();
    });
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void refreshPermissions();
      }
    });
    return () => sub.remove();
  }, [isEligible, refreshPermissions]);

  const requestPermission = useCallback(
    async (id: ChildPermissionId) => {
      if (!isEligible) return;
      setBusyId(id);
      setError(null);
      try {
        const current = itemsRef.current.find((item) => item.id === id);
        if (id === 'camera') {
          if (current && !current.canAskAgain) {
            await Linking.openSettings();
          } else {
            const res = await Camera.requestCameraPermissionsAsync();
            if (!res.granted && !res.canAskAgain) {
              setItems((prev) =>
                prev.map((item) => (item.id === 'camera' ? { ...item, canAskAgain: false } : item))
              );
            }
          }
        } else if (id === 'mediaLibrary') {
          if (current && !current.canAskAgain) {
            await Linking.openSettings();
          } else {
            const res = await MediaLibrary.requestPermissionsAsync();
            if (!res.granted && !res.canAskAgain) {
              setItems((prev) =>
                prev.map((item) => (item.id === 'mediaLibrary' ? { ...item, canAskAgain: false } : item))
              );
            }
          }
        } else if (id === 'location') {
          if (current && !current.canAskAgain) {
            await Linking.openSettings();
          } else {
            const res = await Location.requestForegroundPermissionsAsync();
            if (!res.granted && !res.canAskAgain) {
              setItems((prev) =>
                prev.map((item) => (item.id === 'location' ? { ...item, canAskAgain: false } : item))
              );
            }
          }
        } else if (id === 'overlay') {
          const opened = openOverlayPermissionSettings();
          if (!opened) {
            await Linking.openSettings();
          }
        } else if (id === 'screenTime') {
          await requestScreenTimeProtectionStep('child');
        }
      } catch (err: unknown) {
        if (isMountedRef.current) {
          setError(err instanceof Error ? err.message : 'Unable to open permission prompt.');
        }
      } finally {
        await refreshPermissions();
        if (isMountedRef.current) {
          setBusyId(null);
        }
      }
    },
    [isEligible, refreshPermissions]
  );

  const isGateBlocking =
    isEligible && !loading && items.some((item) => item.required && !item.granted);

  return {
    isGateBlocking,
    loading: isEligible && loading,
    error,
    items: isEligible ? items : [],
    busyId,
    refreshPermissions,
    requestPermission,
  };
}
