import { Chore } from '../../types';
import {
  computeTitleSimilarity,
  findDuplicateChores,
  normalizeChoreTitle,
} from '../choreDedupeUtils';

function makeChore(overrides: Partial<Chore>): Chore {
  return {
    id: 'c1',
    household_id: 'h1',
    assigned_child_id: 'child-1',
    title: 'Wash the dishes',
    description: null,
    status: 'pending',
    proof_image_url: null,
    scheduled_at: '2026-12-15T10:00:00.000Z',
    lock_at: '2026-12-15T10:00:00.000Z',
    lock_mode: 'immediate',
    created_at: '2026-12-15T10:00:00.000Z',
    updated_at: '2026-12-15T10:00:00.000Z',
    ...overrides,
  };
}

describe('choreDedupeUtils', () => {
  it('normalizes punctuation, case, and whitespace', () => {
    expect(normalizeChoreTitle('  Wash!!  The   Dishes  ')).toBe('wash the dishes');
  });

  it('scores identical and substring titles as high similarity', () => {
    expect(computeTitleSimilarity('Clean Bedroom', 'clean bedroom!')).toBe(1);
    expect(computeTitleSimilarity('Wash dishes', 'Wash the dishes')).toBeGreaterThanOrEqual(0.65);
  });

  it('detects active duplicates only for the same child and excludes approved or edited chores', () => {
    const existing: Chore[] = [
      makeChore({ id: 'c1', assigned_child_id: 'child-1', title: 'Clean bedroom', status: 'pending' }),
      makeChore({ id: 'c2', assigned_child_id: 'child-1', title: 'Clean bedroom', status: 'approved' }),
      makeChore({ id: 'c3', assigned_child_id: 'child-2', title: 'Clean bedroom', status: 'pending' }),
    ];

    const matches = findDuplicateChores('Clean bedroom now', 'child-1', existing);
    expect(matches.map((m) => m.id)).toEqual(['c1']);

    const excludingSelf = findDuplicateChores('Clean bedroom', 'child-1', existing, 'c1');
    expect(excludingSelf).toEqual([]);
  });
});
