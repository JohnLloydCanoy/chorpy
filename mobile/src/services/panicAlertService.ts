import { supabase } from '../lib/supabase';
import { PanicAlert } from '../types';
import { sampleCurrentCoordinates } from '../utils/geofenceUtils';

export interface SendPanicAlertParams {
  householdId: string;
  childId: string;
  childName: string;
  dialedNumber: string;
}

export async function sendPanicAlert(params: SendPanicAlertParams): Promise<PanicAlert | null> {
  try {
    const coords = await sampleCurrentCoordinates(true, 3500);
    const payload = {
      household_id: params.householdId,
      child_id: params.childId,
      child_name: params.childName.trim() || 'Child',
      dialed_number: params.dialedNumber,
      latitude: coords?.latitude ?? null,
      longitude: coords?.longitude ?? null,
      accuracy_meters: coords?.accuracyMeters ?? null,
    };

    const { data } = await supabase
      .from('panic_alerts')
      .insert(payload)
      .select()
      .single();

    const alertRecord: PanicAlert = (data as PanicAlert | null) ?? {
      id: `local-${Date.now()}`,
      ...payload,
      acknowledged_at: null,
      created_at: new Date().toISOString(),
    };

    const channel = supabase.channel(`household:${params.householdId}:alerts`);
    await channel
      .send({
        type: 'broadcast',
        event: 'sos_panic',
        payload: alertRecord,
      })
      .catch(() => {});
    void supabase.removeChannel(channel);

    return alertRecord;
  } catch {
    return null;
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
