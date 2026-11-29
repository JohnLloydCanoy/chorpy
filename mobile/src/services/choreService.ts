import { supabase } from '../lib/supabase';
import { Chore, ChoreLockMode, ChoreStatus } from '../types';
import { deleteChoreProofPhoto } from './choreProofStorageService';

export interface CreateChoreParams {
  householdId: string;
  assignedChildId: string;
  title: string;
  description?: string;
  scheduledAt: string;
  lockAt: string;
  lockMode: ChoreLockMode;
}

export interface UpdateChoreParams {
  choreId: string;
  householdId: string;
  assignedChildId: string;
  title: string;
  description?: string | null;
  scheduledAt: string;
  lockAt: string;
  lockMode: ChoreLockMode;
}

export const choreService = {
  // Fetch all chores for a household
  async getHouseholdChores(householdId: string): Promise<Chore[]> {
    const { data, error } = await supabase
      .from('chores')
      .select('*')
      .eq('household_id', householdId)
      .order('scheduled_at', { ascending: false })
      .order('created_at', { ascending: false });

    if (error) throw error;
    return data as Chore[];
  },

  // Create and assign a new chore (initial status: 'pending')
  async createChore(params: CreateChoreParams): Promise<Chore> {
    const { data, error } = await supabase
      .from('chores')
      .insert({
        household_id: params.householdId,
        assigned_child_id: params.assignedChildId,
        title: params.title,
        description: params.description || null,
        status: 'pending' as ChoreStatus,
        scheduled_at: params.scheduledAt,
        lock_at: params.lockAt,
        lock_mode: params.lockMode,
      })
      .select()
      .single();

    if (error) throw error;
    return data as Chore;
  },

  // Update an existing household chore's details and schedule (Parents & Co-Parents only via RLS)
  async updateChore(params: UpdateChoreParams): Promise<Chore> {
    const { data, error } = await supabase
      .from('chores')
      .update({
        assigned_child_id: params.assignedChildId,
        title: params.title,
        description: params.description || null,
        scheduled_at: params.scheduledAt,
        lock_at: params.lockAt,
        lock_mode: params.lockMode,
        updated_at: new Date().toISOString(),
      })
      .eq('id', params.choreId)
      .eq('household_id', params.householdId)
      .select()
      .single();

    if (error) throw error;
    return data as Chore;
  },

  // Submit proof photo path and update status to 'awaiting_approval'
  async submitChoreProof(choreId: string, proofImageUrl: string): Promise<Chore> {
    const { data, error } = await supabase
      .from('chores')
      .update({
        proof_image_url: proofImageUrl,
        status: 'awaiting_approval' as ChoreStatus,
        updated_at: new Date().toISOString(),
      })
      .eq('id', choreId)
      .select()
      .single();

    if (error) throw error;
    return data as Chore;
  },

  // Parent approves chore, deletes storage proof, and unlocks child devices if no active chores remain
  async approveChore(
    choreId: string,
    assignedChildId?: string,
    proofImageUrl?: string | null
  ): Promise<Chore> {
    const nowIso = new Date().toISOString();
    const { data, error: choreError } = await supabase
      .from('chores')
      .update({
        status: 'approved' as ChoreStatus,
        proof_image_url: null,
        updated_at: nowIso,
      })
      .eq('id', choreId)
      .select()
      .single();

    if (choreError) throw choreError;

    await deleteChoreProofPhoto(proofImageUrl);

    if (assignedChildId) {
      const { count, error: countError } = await supabase
        .from('chores')
        .select('id', { count: 'exact', head: true })
        .eq('assigned_child_id', assignedChildId)
        .in('status', ['pending', 'rejected']);

      if (countError) throw countError;

      if ((count ?? 0) === 0) {
        const { error: deviceError } = await supabase
          .from('devices')
          .update({
            lock_status: 'unlocked',
            last_seen: new Date().toISOString(),
          })
          .eq('child_id', assignedChildId);

        if (deviceError) throw deviceError;
      }
    }

    return data as Chore;
  },

  // Parent rejects chore proof, deletes storage proof, and sets status to 'rejected'
  async rejectChore(choreId: string, proofImageUrl?: string | null): Promise<Chore> {
    await deleteChoreProofPhoto(proofImageUrl);

    const { data, error } = await supabase
      .from('chores')
      .update({
        status: 'rejected' as ChoreStatus,
        proof_image_url: null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', choreId)
      .select()
      .single();

    if (error) throw error;
    return data as Chore;
  },
};
