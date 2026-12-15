import { Chore, Profile } from '../types';

export function sortChoresDescending(list: Chore[]): Chore[] {
  return [...list].sort((a, b) => {
    const schedDiff =
      Date.parse(b.scheduled_at || b.created_at) -
      Date.parse(a.scheduled_at || a.created_at);
    if (!Number.isNaN(schedDiff) && schedDiff !== 0) {
      return schedDiff;
    }
    return Date.parse(b.created_at) - Date.parse(a.created_at);
  });
}

export function mergeChoreRealtimeEvent(
  current: Chore[],
  eventType: string,
  nextRow?: Partial<Chore> | null,
  oldRow?: Partial<Chore> | null
): Chore[] | null {
  if (eventType === 'INSERT') {
    if (!nextRow?.id) return null;
    const withoutDup = current.filter((item) => item.id !== nextRow.id);
    return sortChoresDescending([nextRow as Chore, ...withoutDup]);
  }

  if (eventType === 'UPDATE') {
    if (!nextRow?.id) return null;
    const exists = current.some((item) => item.id === nextRow.id);
    const updated = exists
      ? current.map((item) => (item.id === nextRow.id ? { ...item, ...nextRow } : item))
      : [nextRow as Chore, ...current];
    return sortChoresDescending(updated);
  }

  if (eventType === 'DELETE') {
    if (!oldRow?.id) return null;
    return current.filter((item) => item.id !== oldRow.id);
  }

  return null;
}

export function mergeMemberRealtimeEvent(
  current: Profile[],
  eventType: string,
  nextRow?: Partial<Profile> | null,
  oldRow?: Partial<Profile> | null
): Profile[] | null {
  if (eventType === 'INSERT' || eventType === 'UPDATE') {
    if (!nextRow?.id) return null;
    const exists = current.some((item) => item.id === nextRow.id);
    return exists
      ? current.map((item) => (item.id === nextRow.id ? { ...item, ...nextRow } : item))
      : [...current, nextRow as Profile];
  }

  if (eventType === 'DELETE') {
    if (!oldRow?.id) return null;
    return current.filter((item) => item.id !== oldRow.id);
  }

  return null;
}
