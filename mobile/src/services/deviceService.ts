import { supabase } from '../lib/supabase';
import { Chore, Device, LockStatus } from '../types';
import { getServerNowMs } from '../utils/serverClock';

function isChoreLockDue(chore: Chore, childId: string, nowMs: number): boolean {
  if (chore.assigned_child_id !== childId) return false;
  if (chore.status !== 'pending' && chore.status !== 'rejected') return false;
  if (chore.lock_mode === 'immediate') return true;
  const lockAtMs = Date.parse(chore.lock_at);
  return Number.isFinite(lockAtMs) && lockAtMs <= nowMs;
}

export const deviceService = {
  // Register a child device to the devices table
  async registerDevice(childId: string, deviceName: string): Promise<Device> {
    const { data, error } = await supabase
      .from('devices')
      .insert({
        child_id: childId,
        device_name: deviceName,
        lock_status: 'unlocked',
        last_seen: new Date().toISOString(),
      })
      .select()
      .single();

    if (error) throw error;
    return data as Device;
  },

  // Update lock status (locked | unlocked)
  async updateLockStatus(deviceId: string, lockStatus: LockStatus): Promise<Device> {
    const { data, error } = await supabase
      .from('devices')
      .update({
        lock_status: lockStatus,
        last_seen: new Date().toISOString(),
      })
      .eq('id', deviceId)
      .select()
      .single();

    if (error) throw error;
    return data as Device;
  },

  // Fetch device details by child ID
  async getDeviceByChildId(childId: string): Promise<Device | null> {
    const { data, error } = await supabase
      .from('devices')
      .select('*')
      .eq('child_id', childId)
      .maybeSingle();

    if (error) throw error;
    return data as Device | null;
  },

  // Fetch latest device records for a list of child IDs
  async getDevicesByChildIds(childIds: string[]): Promise<Device[]> {
    if (childIds.length === 0) return [];
    const { data, error } = await supabase
      .from('devices')
      .select('*')
      .in('child_id', childIds)
      .order('last_seen', { ascending: false });

    if (error) throw error;
    return (data as Device[]) ?? [];
  },

  // Ensure a child account has a registered device row and refresh last_seen
  async ensureChildDeviceRegistered(childId: string, deviceName: string): Promise<Device> {
    const safeName = deviceName.trim() || 'Child Device';
    const existing = await deviceService.getDeviceByChildId(childId);
    if (!existing) {
      return deviceService.registerDevice(childId, safeName);
    }

    const { data, error } = await supabase
      .from('devices')
      .update({
        device_name: safeName,
        last_seen: new Date().toISOString(),
      })
      .eq('id', existing.id)
      .select()
      .single();

    if (error) throw error;
    return data as Device;
  },

  // Escalate child device lock_status to 'locked' when an immediate or due scheduled chore exists
  async syncScheduledChoreLock(childId: string, chores: Chore[]): Promise<LockStatus> {
    const nowMs = getServerNowMs();
    const shouldLock = chores.some((chore) => isChoreLockDue(chore, childId, nowMs));
    const device = await deviceService.getDeviceByChildId(childId);

    if (shouldLock) {
      if (device && device.lock_status !== 'locked') {
        await deviceService.updateLockStatus(device.id, 'locked');
      }
      return 'locked';
    }

    return device?.lock_status ?? 'unlocked';
  },
};
