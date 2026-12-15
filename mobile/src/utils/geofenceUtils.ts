import * as Location from 'expo-location';
import { Platform } from 'react-native';

export interface GeoCoordinates {
  latitude: number;
  longitude: number;
  accuracyMeters?: number | null;
}

const EARTH_RADIUS_METERS = 6371000;

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function calculateHaversineDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(EARTH_RADIUS_METERS * c);
}

export function evaluateGeofencePresence(
  lat: number,
  lng: number,
  homeLat: number,
  homeLng: number,
  radiusMeters = 150
): { distanceMeters: number; isWithinGeofence: boolean } {
  const distanceMeters = calculateHaversineDistanceMeters(lat, lng, homeLat, homeLng);
  return {
    distanceMeters,
    isWithinGeofence: distanceMeters <= Math.max(50, radiusMeters),
  };
}

export function buildMapsDeepLink(lat: number, lng: number, label?: string): string {
  if (Platform.OS === 'ios') {
    const q = encodeURIComponent(label || 'Location');
    return `https://maps.apple.com/?ll=${lat},${lng}&q=${q}`;
  }
  return `https://maps.google.com/?q=${lat},${lng}`;
}

export async function sampleCurrentCoordinates(
  highAccuracy = false,
  timeoutMs = 4000
): Promise<GeoCoordinates | null> {
  try {
    const perm = await Location.getForegroundPermissionsAsync();
    if (!perm.granted) return null;

    const timeoutPromise = new Promise<null>((resolve) => {
      setTimeout(() => resolve(null), timeoutMs);
    });

    const pos = await Promise.race([
      Location.getCurrentPositionAsync({
        accuracy: highAccuracy ? Location.Accuracy.Highest : Location.Accuracy.Balanced,
      }),
      timeoutPromise,
    ]);

    if (pos?.coords) {
      return {
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
        accuracyMeters: pos.coords.accuracy ?? null,
      };
    }

    const lastKnown = await Location.getLastKnownPositionAsync();
    if (lastKnown?.coords) {
      return {
        latitude: lastKnown.coords.latitude,
        longitude: lastKnown.coords.longitude,
        accuracyMeters: lastKnown.coords.accuracy ?? null,
      };
    }
    return null;
  } catch {
    return null;
  }
}
