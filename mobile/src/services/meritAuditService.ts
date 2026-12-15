import { supabase } from '../lib/supabase';
import { AuditEventType, ChoreStreak, HouseholdAuditLog } from '../types';

function isMissingRelationError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = (err as { code?: unknown }).code;
  return code === '42P01' || code === 'PGRST205';
}

export async function getHouseholdChoreStreaks(
  householdId: string
): Promise<ChoreStreak[]> {
  const cleanId = householdId.trim();
  if (!cleanId) return [];

  const { data, error } = await supabase
    .from('chore_streaks')
    .select('*')
    .eq('household_id', cleanId);

  if (error) {
    if (isMissingRelationError(error)) return [];
    throw error;
  }

  return (data as ChoreStreak[]) ?? [];
}

export async function getHouseholdAuditLogs(
  householdId: string,
  limit = 15
): Promise<HouseholdAuditLog[]> {
  const cleanId = householdId.trim();
  if (!cleanId) return [];

  const { data, error } = await supabase
    .from('household_audit_logs')
    .select('*')
    .eq('household_id', cleanId)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) {
    if (isMissingRelationError(error)) return [];
    throw error;
  }

  return (data as HouseholdAuditLog[]) ?? [];
}

export async function recordAuditEvent(
  eventType: AuditEventType,
  summary: string,
  metadata: Record<string, unknown> = {}
): Promise<void> {
  try {
    await supabase.rpc('log_household_audit_event', {
      p_event_type: eventType,
      p_summary: summary,
      p_metadata: metadata,
    });
  } catch {
    // Non-blocking audit telemetry
  }
}
