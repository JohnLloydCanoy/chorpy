import { SupabaseClient } from '@supabase/supabase-js';
import {
  isValidExpoPushToken,
  PushMessage,
  sendExpoPushNotifications,
} from '../services/pushService';

interface DueChoreRow {
  id: string;
  assigned_child_id: string;
  title: string;
}

interface DeviceRow {
  id: string;
  child_id: string;
  lock_status: string;
}

export interface LockEnforcerResult {
  dueChores: number;
  devicesLocked: number;
  notificationsSent: number;
}

/**
 * Enforces overdue `lock_at` / `immediate` chore schedules on `public.devices`
 * even if the child's mobile app was force-stopped, and notifies locked children.
 */
export async function runLockEnforcer(
  supabase: SupabaseClient
): Promise<LockEnforcerResult> {
  const nowIso = new Date().toISOString();

  const { data: dueChores, error: choresError } = await supabase
    .from('chores')
    .select('id, assigned_child_id, title')
    .in('status', ['pending', 'rejected'])
    .or(`lock_mode.eq.immediate,lock_at.lte.${nowIso}`);

  if (choresError) {
    throw new Error(`Lock enforcer chore query failed: ${choresError.message}`);
  }

  const rows = (dueChores ?? []) as DueChoreRow[];
  if (rows.length === 0) {
    return { dueChores: 0, devicesLocked: 0, notificationsSent: 0 };
  }

  const titlesByChild = new Map<string, string[]>();
  for (const chore of rows) {
    const existing = titlesByChild.get(chore.assigned_child_id) ?? [];
    existing.push(chore.title);
    titlesByChild.set(chore.assigned_child_id, existing);
  }

  const childIds = Array.from(titlesByChild.keys());
  const { data: unlockedDevices, error: devicesError } = await supabase
    .from('devices')
    .select('id, child_id, lock_status')
    .in('child_id', childIds)
    .neq('lock_status', 'locked');

  if (devicesError) {
    throw new Error(`Lock enforcer device query failed: ${devicesError.message}`);
  }

  const toLock = (unlockedDevices ?? []) as DeviceRow[];
  if (toLock.length === 0) {
    return { dueChores: rows.length, devicesLocked: 0, notificationsSent: 0 };
  }

  const deviceIds = toLock.map((d) => d.id);
  const { error: updateError } = await supabase
    .from('devices')
    .update({ lock_status: 'locked', last_seen: nowIso })
    .in('id', deviceIds);

  if (updateError) {
    throw new Error(`Lock enforcer device update failed: ${updateError.message}`);
  }

  const newlyLockedChildIds = Array.from(new Set(toLock.map((d) => d.child_id)));
  const { data: profiles } = await supabase
    .from('profiles')
    .select('id, expo_push_token')
    .in('id', newlyLockedChildIds)
    .not('expo_push_token', 'is', null);

  const messages: PushMessage[] = [];
  for (const profile of (profiles ?? []) as { id: string; expo_push_token?: string | null }[]) {
    if (!isValidExpoPushToken(profile.expo_push_token)) continue;
    const childTitles = titlesByChild.get(profile.id) ?? [];
    const firstTitle = childTitles[0] || 'a pending chore';
    const extraCount = childTitles.length - 1;
    const body =
      extraCount > 0
        ? `Complete "${firstTitle}" and ${extraCount} more chore(s) to unlock your screen.`
        : `Complete "${firstTitle}" and upload photo proof to unlock your screen.`;

    messages.push({
      to: profile.expo_push_token.trim(),
      title: 'Device Locked for Chores',
      body,
      data: { type: 'device_locked', childId: profile.id },
      priority: 'high',
      channelId: 'default',
    });
  }

  const notificationsSent = await sendExpoPushNotifications(supabase, messages);

  return {
    dueChores: rows.length,
    devicesLocked: toLock.length,
    notificationsSent,
  };
}
