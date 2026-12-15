import { SupabaseClient } from '@supabase/supabase-js';

export interface PushMessage {
  to: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
  sound?: 'default' | null;
  priority?: 'default' | 'normal' | 'high';
  channelId?: string;
}

interface ExpoPushTicket {
  status: 'ok' | 'error';
  message?: string;
  details?: { error?: string };
}

const EXPO_PUSH_ENDPOINT = 'https://exp.host/--/api/v2/push/send';
const EXPO_TOKEN_REGEX = /^Expo(nent)?PushToken\[[^\]]+\]$/;
const MAX_BATCH_SIZE = 100;

export function isValidExpoPushToken(token: string | null | undefined): token is string {
  return typeof token === 'string' && EXPO_TOKEN_REGEX.test(token.trim());
}

export async function getUserPushToken(
  supabase: SupabaseClient,
  userId: string
): Promise<string | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select('expo_push_token')
    .eq('id', userId)
    .maybeSingle();

  if (error || !data) return null;
  const token = (data as { expo_push_token?: string | null }).expo_push_token;
  return isValidExpoPushToken(token) ? token.trim() : null;
}

export async function getHouseholdGuardianTokens(
  supabase: SupabaseClient,
  householdId: string
): Promise<string[]> {
  const { data, error } = await supabase
    .from('profiles')
    .select('expo_push_token')
    .eq('household_id', householdId)
    .in('role', ['parent', 'co_parent', 'caregiver'])
    .not('expo_push_token', 'is', null);

  if (error || !data) return [];

  const tokens = new Set<string>();
  for (const row of data as { expo_push_token?: string | null }[]) {
    if (isValidExpoPushToken(row.expo_push_token)) {
      tokens.add(row.expo_push_token.trim());
    }
  }
  return Array.from(tokens);
}

async function clearStalePushTokens(
  supabase: SupabaseClient,
  staleTokens: string[]
): Promise<void> {
  if (staleTokens.length === 0) return;
  await supabase
    .from('profiles')
    .update({ expo_push_token: null })
    .in('expo_push_token', staleTokens);
}

export async function sendExpoPushNotifications(
  supabase: SupabaseClient,
  messages: PushMessage[]
): Promise<number> {
  const validMessages = messages.filter((msg) => isValidExpoPushToken(msg.to));
  if (validMessages.length === 0) return 0;

  let sentCount = 0;
  const staleTokens: string[] = [];

  for (let i = 0; i < validMessages.length; i += MAX_BATCH_SIZE) {
    const batch = validMessages.slice(i, i + MAX_BATCH_SIZE);
    const response = await fetch(EXPO_PUSH_ENDPOINT, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Accept-encoding': 'gzip, deflate',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(
        batch.map((msg) => ({
          sound: 'default',
          priority: 'high',
          channelId: 'default',
          ...msg,
        }))
      ),
    });

    if (!response.ok) {
      throw new Error(`Expo Push API returned HTTP ${response.status}`);
    }

    const json = (await response.json()) as { data?: ExpoPushTicket[] };
    const tickets = Array.isArray(json.data) ? json.data : [];

    tickets.forEach((ticket, idx) => {
      if (ticket.status === 'ok') {
        sentCount += 1;
      } else if (ticket.details?.error === 'DeviceNotRegistered') {
        const token = batch[idx]?.to;
        if (token) staleTokens.push(token);
      }
    });
  }

  if (staleTokens.length > 0) {
    await clearStalePushTokens(supabase, staleTokens);
  }

  return sentCount;
}
