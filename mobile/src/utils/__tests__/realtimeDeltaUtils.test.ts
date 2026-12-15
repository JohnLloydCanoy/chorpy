import { Chore, Profile } from '../../types';
import {
  mergeChoreRealtimeEvent,
  mergeMemberRealtimeEvent,
} from '../realtimeDeltaUtils';

const makeChore = (
  overrides: { id?: string; scheduled_at?: string; title?: string } = {}
): Chore => ({
  id: overrides.id ?? 'c-1',
  household_id: 'hh-1',
  assigned_child_id: 'child-1',
  title: overrides.title ?? 'Wash dishes',
  description: null,
  status: 'pending',
  proof_image_url: null,
  scheduled_at: overrides.scheduled_at ?? '2026-12-15T10:00:00.000Z',
  lock_at: '2026-12-15T10:00:00.000Z',
  lock_mode: 'immediate',
  created_at: '2026-12-15T09:00:00.000Z',
  updated_at: '2026-12-15T09:00:00.000Z',
});

const makeMember = (
  overrides: { id?: string; full_name?: string } = {}
): Profile => ({
  id: overrides.id ?? 'u-1',
  household_id: 'hh-1',
  email: 'maya@example.com',
  full_name: overrides.full_name ?? 'Maya',
  phone_number: null,
  date_of_birth: null,
  age: null,
  role: 'child',
  created_at: '2026-12-15T09:00:00.000Z',
});

describe('realtimeDeltaUtils', () => {
  it('merges chore INSERT, UPDATE, and DELETE events and returns null for malformed payloads', () => {
    const c1 = makeChore({ id: 'c-1', scheduled_at: '2026-12-15T10:00:00.000Z' });
    const c2 = makeChore({ id: 'c-2', scheduled_at: '2026-12-15T12:00:00.000Z' });

    const inserted = mergeChoreRealtimeEvent([c1], 'INSERT', c2, null);
    expect(inserted?.map((c) => c.id)).toEqual(['c-2', 'c-1']);

    const deduped = mergeChoreRealtimeEvent(inserted ?? [], 'INSERT', { ...c2, title: 'Updated' }, null);
    expect(deduped).toHaveLength(2);
    expect(deduped?.[0].title).toBe('Updated');

    const updated = mergeChoreRealtimeEvent(deduped ?? [], 'UPDATE', { id: 'c-1', status: 'approved' }, null);
    expect(updated?.find((c) => c.id === 'c-1')?.status).toBe('approved');

    const deleted = mergeChoreRealtimeEvent(updated ?? [], 'DELETE', null, { id: 'c-2' });
    expect(deleted?.map((c) => c.id)).toEqual(['c-1']);

    expect(mergeChoreRealtimeEvent([c1], 'UPDATE', {}, null)).toBeNull();
    expect(mergeChoreRealtimeEvent([c1], 'DELETE', null, {})).toBeNull();
  });

  it('merges member INSERT, UPDATE, and DELETE events and returns null for malformed payloads', () => {
    const m1 = makeMember({ id: 'u-1', full_name: 'Maya' });
    const m2 = makeMember({ id: 'u-2', full_name: 'Leo' });

    const inserted = mergeMemberRealtimeEvent([m1], 'INSERT', m2, null);
    expect(inserted?.map((m) => m.id)).toEqual(['u-1', 'u-2']);

    const updated = mergeMemberRealtimeEvent(inserted ?? [], 'UPDATE', { id: 'u-1', full_name: 'Maya C.' }, null);
    expect(updated?.find((m) => m.id === 'u-1')?.full_name).toBe('Maya C.');

    const deleted = mergeMemberRealtimeEvent(updated ?? [], 'DELETE', null, { id: 'u-2' });
    expect(deleted?.map((m) => m.id)).toEqual(['u-1']);

    expect(mergeMemberRealtimeEvent([m1], 'INSERT', {}, null)).toBeNull();
  });
});
