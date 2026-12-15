import * as Device from 'expo-device';
import {
  AndroidImportance,
  getExpoPushTokenAsync,
  getPermissionsAsync,
  requestPermissionsAsync,
  setNotificationChannelAsync,
} from 'expo-notifications';
import { Platform } from 'react-native';
import { supabase } from '../lib/supabase';
import { colors } from '../theme';

async function configureAndroidChannels(): Promise<void> {
  if (Platform.OS !== 'android') return;

  await setNotificationChannelAsync('default', {
    name: 'Chorpy Alerts',
    importance: AndroidImportance.HIGH,
    vibrationPattern: [0, 200, 150, 200],
    lightColor: colors.primary,
  });

  await setNotificationChannelAsync('emergency-sos', {
    name: 'Emergency SOS Alerts',
    importance: AndroidImportance.MAX,
    vibrationPattern: [0, 350, 200, 350, 200, 350],
    lightColor: colors.danger,
  });
}

/**
 * Requests notification permissions on physical mobile devices and persists
 * the Expo push token to `public.profiles.expo_push_token`.
 */
export async function registerAndSyncPushToken(userId: string): Promise<string | null> {
  const cleanId = userId.trim();
  if (!cleanId || Platform.OS === 'web' || !Device.isDevice) {
    return null;
  }

  try {
    await configureAndroidChannels();

    const current = await getPermissionsAsync();
    let finalStatus = current.status;
    if (finalStatus !== 'granted') {
      const requested = await requestPermissionsAsync();
      finalStatus = requested.status;
    }

    if (finalStatus !== 'granted') {
      return null;
    }

    const projectId = process.env.EXPO_PUBLIC_EAS_PROJECT_ID?.trim() || undefined;
    const tokenResponse = await getExpoPushTokenAsync(
      projectId ? { projectId } : undefined
    );
    const token = tokenResponse.data?.trim();
    if (!token) return null;

    await supabase
      .from('profiles')
      .update({ expo_push_token: token })
      .eq('id', cleanId);

    return token;
  } catch {
    return null;
  }
}

export async function clearPushTokenForUser(userId: string): Promise<void> {
  const cleanId = userId.trim();
  if (!cleanId || Platform.OS === 'web') return;
  try {
    await supabase
      .from('profiles')
      .update({ expo_push_token: null })
      .eq('id', cleanId);
  } catch {
    // Best-effort cleanup during sign-out
  }
}
