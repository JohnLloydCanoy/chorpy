import crypto from 'node:crypto';
import { SupabaseClient } from '@supabase/supabase-js';
import {
  getHouseholdGuardianTokens,
  getUserPushToken,
  PushMessage,
  sendExpoPushNotifications,
} from '../services/pushService';

export interface SupabaseWebhookPayload {
  type?: 'INSERT' | 'UPDATE' | 'DELETE';
  table?: string;
  schema?: string;
  record?: Record<string, unknown> | null;
  old_record?: Record<string, unknown> | null;
}

export function verifyWebhookSecret(
  received: string | undefined,
  expected: string
): boolean {
  if (!expected || !received) return false;
  const a = Buffer.from(received.trim(), 'utf8');
  const b = Buffer.from(expected.trim(), 'utf8');
  if (a.length !== b.length || a.length === 0) return false;
  return crypto.timingSafeEqual(a, b);
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

export async function handleSupabaseWebhook(
  supabase: SupabaseClient,
  payload: SupabaseWebhookPayload
): Promise<{ handled: boolean; notificationsSent: number }> {
  const table = payload.table;
  const type = payload.type;
  const record = payload.record ?? null;
  const oldRecord = payload.old_record ?? null;

  if (!record || !table || !type) {
    return { handled: false, notificationsSent: 0 };
  }

  if (table === 'panic_alerts' && type === 'INSERT') {
    const householdId = asString(record.household_id);
    const childName = asString(record.child_name) || 'Your child';
    const dialedNumber = asString(record.dialed_number) || 'emergency services';
    if (!householdId) return { handled: false, notificationsSent: 0 };

    const tokens = await getHouseholdGuardianTokens(supabase, householdId);
    const messages: PushMessage[] = tokens.map((to) => ({
      to,
      title: `Emergency SOS: ${childName}`,
      body: `${childName} pressed Emergency SOS (${dialedNumber}). Open Chorpy to view live GPS location.`,
      data: {
        type: 'panic_alert',
        alertId: asString(record.id),
        householdId,
      },
      priority: 'high',
      channelId: 'emergency-sos',
    }));

    const notificationsSent = await sendExpoPushNotifications(supabase, messages);
    return { handled: true, notificationsSent };
  }

  if (table === 'chores' && type === 'INSERT') {
    const childId = asString(record.assigned_child_id);
    const title = asString(record.title) || 'New Household Chore';
    if (!childId) return { handled: false, notificationsSent: 0 };

    const token = await getUserPushToken(supabase, childId);
    if (!token) return { handled: true, notificationsSent: 0 };

    const notificationsSent = await sendExpoPushNotifications(supabase, [
      {
        to: token,
        title: 'New Chore Assigned',
        body: `"${title}" has been added to your chore list.`,
        data: { type: 'chore_assigned', choreId: asString(record.id) },
      },
    ]);
    return { handled: true, notificationsSent };
  }

  if (table === 'chores' && type === 'UPDATE') {
    const newStatus = asString(record.status);
    const oldStatus = asString(oldRecord?.status);
    const title = asString(record.title) || 'Household Chore';
    const householdId = asString(record.household_id);
    const childId = asString(record.assigned_child_id);

    if (!newStatus || newStatus === oldStatus) {
      return { handled: true, notificationsSent: 0 };
    }

    if (newStatus === 'awaiting_approval' && householdId) {
      const tokens = await getHouseholdGuardianTokens(supabase, householdId);
      const messages: PushMessage[] = tokens.map((to) => ({
        to,
        title: 'Chore Proof Ready for Review',
        body: `Photo proof was uploaded for "${title}". Tap to approve or reject.`,
        data: { type: 'proof_submitted', choreId: asString(record.id) },
      }));
      const notificationsSent = await sendExpoPushNotifications(supabase, messages);
      return { handled: true, notificationsSent };
    }

    if ((newStatus === 'approved' || newStatus === 'rejected') && childId) {
      const token = await getUserPushToken(supabase, childId);
      if (!token) return { handled: true, notificationsSent: 0 };

      const rejectionReason = asString(record.rejection_reason);
      const isApproved = newStatus === 'approved';
      const body = isApproved
        ? `Great job! "${title}" was approved.`
        : rejectionReason
        ? `"${title}" needs another try: ${rejectionReason}`
        : `"${title}" was rejected. Please retake and resubmit photo proof.`;

      const notificationsSent = await sendExpoPushNotifications(supabase, [
        {
          to: token,
          title: isApproved ? 'Chore Approved!' : 'Chore Proof Rejected',
          body,
          data: { type: `chore_${newStatus}`, choreId: asString(record.id) },
        },
      ]);
      return { handled: true, notificationsSent };
    }

    return { handled: true, notificationsSent: 0 };
  }

  return { handled: false, notificationsSent: 0 };
}
