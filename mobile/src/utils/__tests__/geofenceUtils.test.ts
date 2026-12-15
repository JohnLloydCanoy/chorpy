jest.mock('expo-location', () => ({}));

import {
  calculateHaversineDistanceMeters,
  evaluateGeofencePresence,
} from '../geofenceUtils';

describe('geofenceUtils', () => {
  it('returns 0 meters for identical coordinates', () => {
    expect(calculateHaversineDistanceMeters(14.5995, 120.9842, 14.5995, 120.9842)).toBe(0);
  });

  it('evaluates points inside and outside the household geofence radius', () => {
    const homeLat = 14.5995;
    const homeLng = 120.9842;

    const inside = evaluateGeofencePresence(14.5996, 120.9843, homeLat, homeLng, 150);
    expect(inside.isWithinGeofence).toBe(true);
    expect(inside.distanceMeters).toBeLessThan(150);

    const outside = evaluateGeofencePresence(14.605, 120.99, homeLat, homeLng, 150);
    expect(outside.isWithinGeofence).toBe(false);
    expect(outside.distanceMeters).toBeGreaterThan(150);
  });
});
