import { Chore } from '../types';

export function normalizeChoreTitle(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function levenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const prev = Array.from({ length: n + 1 }, (_, j) => j);
  const curr = new Array<number>(n + 1);

  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= n; j++) {
      prev[j] = curr[j];
    }
  }
  return prev[n];
}

export function computeTitleSimilarity(a: string, b: string): number {
  const na = normalizeChoreTitle(a);
  const nb = normalizeChoreTitle(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;

  const shorter = na.length <= nb.length ? na : nb;
  const longer = na.length <= nb.length ? nb : na;
  if (shorter.length >= 4 && longer.includes(shorter)) {
    return 1;
  }

  const wordsA = new Set(na.split(' '));
  const wordsB = new Set(nb.split(' '));
  let intersection = 0;
  for (const w of wordsA) {
    if (wordsB.has(w)) intersection++;
  }
  const union = wordsA.size + wordsB.size - intersection;
  const jaccard = union > 0 ? intersection / union : 0;

  const maxLen = Math.max(na.length, nb.length);
  const levSim = maxLen > 0 ? 1 - levenshteinDistance(na, nb) / maxLen : 0;

  return Math.max(jaccard, levSim);
}

export function findDuplicateChores(
  title: string,
  assignedChildId: string,
  existingChores: Chore[],
  excludeChoreId?: string | null
): Chore[] {
  if (!assignedChildId || normalizeChoreTitle(title).length < 3) return [];
  return existingChores.filter(
    (c) =>
      c.status !== 'approved' &&
      c.assigned_child_id === assignedChildId &&
      c.id !== excludeChoreId &&
      computeTitleSimilarity(title, c.title) >= 0.65
  );
}
