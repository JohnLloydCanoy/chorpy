import { supabase } from '../lib/supabase';
import { Household, Profile } from '../types';
import { calibrateServerClock } from '../utils/serverClock';

export interface CreateHouseholdMetadata {
  numChildren?: number;
  numCoParents?: number;
}

const PIN_PATTERN = /^\d{6}$/;

export const householdService = {
  // Verify whether a 6-digit PIN is active (not expired) prior to account signup
  async verifyPin(pin: string): Promise<boolean> {
    const trimmed = pin.trim();
    if (!PIN_PATTERN.test(trimmed)) {
      throw new Error('Invalid or expired Family PIN.');
    }

    const { data, error } = await supabase.rpc('verify_household_pin', {
      p_pin: trimmed,
    });

    if (error) {
      throw new Error(error.message || 'Invalid or expired Family PIN.');
    }

    if (!data) {
      throw new Error('Invalid or expired Family PIN.');
    }

    return true;
  },

  // Parent creates a new household Circle with a 30-minute TTL PIN via server RPC
  async createHousehold(
    name: string,
    _parentUserId: string,
    _metadata?: CreateHouseholdMetadata
  ): Promise<Household> {
    const { data, error } = await supabase.rpc('create_household_with_pin', {
      p_name: name.trim(),
    });

    if (error || !data) {
      throw new Error(error?.message || 'Failed to create family circle.');
    }

    const household = data as Household;
    calibrateServerClock(household.server_now);
    return household;
  },

  // Member joins an active household using a non-expired 6-digit pairing or guardian PIN
  async joinHouseholdWithPin(
    pin: string,
    _childUserId: string,
    requestedRole?: 'co_parent' | 'caregiver'
  ): Promise<Household> {
    const trimmed = pin.trim();
    if (!PIN_PATTERN.test(trimmed)) {
      throw new Error('Invalid or expired Family PIN.');
    }

    const { data, error } = await supabase.rpc('join_household_with_pin', {
      p_pin: trimmed,
      p_requested_role: requestedRole ?? null,
    });

    const payload = data as (Household & { error?: string }) | null;
    if (error || !payload || payload.error) {
      throw new Error(payload?.error || error?.message || 'Invalid or expired Family PIN.');
    }

    calibrateServerClock(payload.server_now);
    return payload;
  },

  // Fetch the authenticated member's linked household + server clock timestamp
  async getMyHousehold(): Promise<Household | null> {
    const { data, error } = await supabase.rpc('get_my_household');
    if (error) throw error;
    const household = (data as Household | null) ?? null;
    calibrateServerClock(household?.server_now);
    return household;
  },

  // Parent regenerates the household pairing PIN with a fresh 30-minute TTL
  async regeneratePin(): Promise<Household> {
    const { data, error } = await supabase.rpc('regenerate_household_pin');
    if (error || !data) {
      throw new Error(error?.message || 'Failed to regenerate Family PIN.');
    }
    const household = data as Household;
    calibrateServerClock(household.server_now);
    return household;
  },

  // Parent/Co-Parent regenerates the guardian invite PIN with a fresh 30-minute TTL
  async regenerateGuardianPin(): Promise<Household> {
    const { data, error } = await supabase.rpc('regenerate_guardian_pin');
    if (error || !data) {
      throw new Error(error?.message || 'Failed to regenerate Guardian PIN.');
    }
    const household = data as Household;
    calibrateServerClock(household.server_now);
    return household;
  },

  // List all members of a household
  async getHouseholdMembers(householdId: string): Promise<Profile[]> {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('household_id', householdId);

    if (error) throw error;
    return data as Profile[];
  },

  // Parent updates household home geofence coordinates and radius
  async updateHouseholdLocation(
    latitude: number,
    longitude: number,
    radiusMeters = 150
  ): Promise<Household> {
    const { data, error } = await supabase.rpc('update_household_location', {
      p_latitude: latitude,
      p_longitude: longitude,
      p_radius_meters: radiusMeters,
    });
    if (error || !data) {
      throw new Error(error?.message || 'Failed to update household home location.');
    }
    const household = data as Household;
    calibrateServerClock(household.server_now);
    return household;
  },

  // Parent/Co-Parent saves the salted SHA-256 Guardian Override PIN hash to the household
  async setOverridePinHash(
    overridePinHash: string
  ): Promise<{ has_override_pin: boolean; override_pin_updated_at: string }> {
    const { data, error } = await supabase.rpc('set_household_override_pin_hash', {
      p_override_pin_hash: overridePinHash,
    });
    if (error || !data) {
      throw new Error(error?.message || 'Failed to sync Guardian Override PIN.');
    }
    return data as { has_override_pin: boolean; override_pin_updated_at: string };
  },
};
