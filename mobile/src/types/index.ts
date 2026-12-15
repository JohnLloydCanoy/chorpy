export type UserRole = 'parent' | 'co_parent' | 'caregiver' | 'child';

export type LockStatus = 'locked' | 'unlocked';

export type ChoreStatus = 'pending' | 'awaiting_approval' | 'approved' | 'rejected';

export type ChoreLockMode =
  | 'immediate'
  | 'offset_30m'
  | 'offset_1h'
  | 'offset_2h'
  | 'custom';

export interface Profile {
  id: string;
  household_id: string | null;
  email: string;
  full_name: string | null;
  phone_number: string | null;
  date_of_birth: string | null;
  age: number | null;
  role: UserRole;
  expo_push_token?: string | null;
  created_at: string;
}

export interface Household {
  id: string;
  owner_id?: string | null;
  name: string;
  pairing_pin: string | null;
  pin_expires_at: string | null;
  guardian_pin?: string | null;
  guardian_pin_expires_at?: string | null;
  has_override_pin?: boolean;
  override_pin_hash?: string | null;
  override_pin_updated_at?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  geofence_radius_meters?: number | null;
  created_at: string;
  server_now?: string;
}

export interface Device {
  id: string;
  child_id: string;
  device_name: string;
  lock_status: LockStatus;
  last_seen: string;
}

export interface Chore {
  id: string;
  household_id: string;
  assigned_child_id: string;
  title: string;
  description: string | null;
  status: ChoreStatus;
  proof_image_url: string | null;
  proof_uploaded_at?: string | null;
  proof_expires_at?: string | null;
  rejection_reason?: string | null;
  submission_lat?: number | null;
  submission_lng?: number | null;
  is_within_geofence?: boolean | null;
  scheduled_at: string;
  lock_at: string;
  lock_mode: ChoreLockMode;
  created_at: string;
  updated_at: string;
}

export interface PendingChoreProof {
  uri: string;
  base64: string;
  mimeType: string;
}

export interface PanicAlert {
  id: string;
  household_id: string;
  child_id: string;
  child_name: string;
  dialed_number: string;
  latitude: number | null;
  longitude: number | null;
  accuracy_meters: number | null;
  acknowledged_at: string | null;
  created_at: string;
}

export interface ChoreStreak {
  child_id: string;
  household_id: string;
  current_streak: number;
  longest_streak: number;
  total_approved: number;
  bonus_minutes_earned: number;
  last_approved_date: string | null;
  updated_at: string;
}

export type AuditEventType =
  | 'chore_approved'
  | 'chore_rejected'
  | 'device_locked'
  | 'device_unlocked'
  | 'override_activated'
  | 'override_failed'
  | 'override_pin_updated';

export interface HouseholdAuditLog {
  id: string;
  household_id: string;
  actor_id: string | null;
  event_type: AuditEventType;
  summary: string;
  metadata: Record<string, unknown>;
  created_at: string;
}
