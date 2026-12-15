import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../lib/supabase';
import { PanicAlert } from '../types';
import { sampleCurrentCoordinates } from '../utils/geofenceUtils';

export interface SendPanicAlertParams {
  householdId: string;
  childId: string;
  childName: string;
  dialedNumber: string;
}

interface PanicAlertInsertPayload {
  household_id: string;
  child_id: string;
  child_name: string;
  dialed_number: string;
  latitude: number | null;
  longitude: number | null;
  accuracy_meters: number | null;
}

interface QueuedPanicAlert {
  id: string;
  queuedAt: string;
  payload: PanicAlertInsertPayload;
}

const PENDING_PANIC_ALERTS_KEY = '@chorpy/pending_panic_alerts_v1';
const MAX_PENDING_PANIC_ALERTS = 20;

let activeFlushPromise: Promise<number> | null = null;

async function readPendingPanicAlerts(): Promise<QueuedPanicAlert[]> {
  try {
    const raw = await AsyncStorage.getItem(PENDING_PANIC_ALERTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as QueuedPanicAlert[]) : [];
  } catch {
    return [];
  }
}

async function writePendingPanicAlerts(queue: QueuedPanicAlert[]): Promise<void> {
  try {
    if (queue.length === 0) {
      await AsyncStorage.removeItem(PENDING_PANIC_ALERTS_KEY);
      return;
    }
    await AsyncStorage.setItem(
      PENDING_PANIC_ALERTS_KEY,
      JSON.stringify(queue.slice(-MAX_PENDING_PANIC_ALERTS))
    );
  } catch {
    // Ignore local storage quota errors
  }
}

async function enqueuePendingPanicAlert(payload: PanicAlertInsertPayload): Promise<void> {
  const queue = await readPendingPanicAlerts();
  queue.push({
    id: `queued-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    queuedAt: new Date().toISOString(),
    payload,
  });
  await writePendingPanicAlerts(queue);
}

async function broadcastPanicAlert(householdId: string, alertRecord: PanicAlert): Promise<void> {
  const channel = supabase.channel(`household:${householdId}:alerts`);
  await channel
    .send({
      type: 'broadcast',
      event: 'sos_panic',
      payload: alertRecord,
    })
    .catch(() => {});
  void supabase.removeChannel(channel);
}

export async function flushPendingPanicAlerts(): Promise<number> {
  if (activeFlushPromise) {
    return activeFlushPromise;
  }

  activeFlushPromise = (async () => {
    const queue = await readPendingPanicAlerts();
    if (queue.length === 0) return 0;

    let flushedCount = 0;
    for (let i = 0; i < queue.length; i += 1) {
      const item = queue[i];
      try {
        const { data, error } = await supabase
          .from('panic_alerts')
          .insert(item.payload)
          .select()
          .single();

        if (error || !data) {
          await writePendingPanicAlerts(queue.slice(i));
          return flushedCount;
        }

        await broadcastPanicAlert(item.payload.household_id, data as PanicAlert);
        flushedCount += 1;
      } catch {
        await writePendingPanicAlerts(queue.slice(i));
        return flushedCount;
      }
    }

    await writePendingPanicAlerts([]);
    return flushedCount;
  })().finally(() => {
    activeFlushPromise = null;
  });

  return activeFlushPromise;
}

export async function sendPanicAlert(params: SendPanicAlertParams): Promise<PanicAlert | null> {
  const coords = await sampleCurrentCoordinates(true, 3500).catch(() => null);
  const payload: PanicAlertInsertPayload = {
    household_id: params.householdId,
    child_id: params.childId,
    child_name: params.childName.trim() || 'Child',
    dialed_number: params.dialedNumber,
    latitude: coords?.latitude ?? null,
    longitude: coords?.longitude ?? null,
    accuracy_meters: coords?.accuracyMeters ?? null,
  };
  const localAlert: PanicAlert = {
    id: `local-${Date.now()}`,
    ...payload,
    acknowledged_at: null,
    created_at: new Date().toISOString(),
  };

  try {
    const { data, error } = await supabase
      .from('panic_alerts')
      .insert(payload)
      .select()
      .single();

    if (error || !data) {
      await enqueuePendingPanicAlert(payload);
      return localAlert;
    }

    const alertRecord = data as PanicAlert;
    await broadcastPanicAlert(params.householdId, alertRecord);
    void flushPendingPanicAlerts();
    return alertRecord;
  } catch {
    await enqueuePendingPanicAlert(payload);
    return localAlert;
  }
}

export async function fetchRecentPanicAlerts(
  householdId: string,
  limit = 10
): Promise<PanicAlert[]> {
  if (!householdId) return [];
  const { data, error } = await supabase
    .from('panic_alerts')
    .select('*')
    .eq('household_id', householdId)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) throw error;
  return (data as PanicAlert[]) ?? [];
}

export async function acknowledgePanicAlert(alertId: string): Promise<void> {
  if (!alertId || alertId.startsWith('local-')) return;
  const { error } = await supabase
    .from('panic_alerts')
    .update({ acknowledged_at: new Date().toISOString() })
    .eq('id', alertId);

  if (error) throw error;
}

export function subscribeToHouseholdPanicAlerts(
  householdId: string,
  onAlert: (alert: PanicAlert) => void
): () => void {
  if (!householdId) return () => {};
  const seenIds = new Set<string>();

  const emitOnce = (alert: PanicAlert | null | undefined) => {
    if (!alert?.id || seenIds.has(alert.id)) return;
    seenIds.add(alert.id);
    onAlert(alert);
  };

  const broadcastChannel = supabase
    .channel(`household:${householdId}:alerts`)
    .on('broadcast', { event: 'sos_panic' }, ({ payload }) => {
      emitOnce(payload as PanicAlert);
    })
    .subscribe();

  const dbChannel = supabase
    .channel(`public:panic_alerts:household:${householdId}`)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'panic_alerts',
        filter: `household_id=eq.${householdId}`,
      },
      (payload) => {
        emitOnce(payload.new as PanicAlert);
      }
    )
    .subscribe();

  return () => {
    void supabase.removeChannel(broadcastChannel);
    void supabase.removeChannel(dbChannel);
  };
}
