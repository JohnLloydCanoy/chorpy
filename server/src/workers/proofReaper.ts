import { SupabaseClient } from '@supabase/supabase-js';

interface ExpiredProofRow {
  id: string;
  proof_image_url: string;
}

export interface ProofReaperResult {
  expiredFound: number;
  storageDeleted: number;
  dbCleared: number;
}

const CHORE_PROOFS_BUCKET = 'chore-proofs';
const BATCH_LIMIT = 100;

function isAlreadyMissingStorageError(message: string | undefined): boolean {
  if (!message) return false;
  const lower = message.toLowerCase();
  return lower.includes('not found') || lower.includes('404') || lower.includes('no such');
}

/**
 * Deletes expired `chore-proofs` Storage objects BEFORE nulling the DB columns
 * so no orphaned S3 blobs remain if deletion fails partway.
 */
export async function runProofReaper(
  supabase: SupabaseClient
): Promise<ProofReaperResult> {
  const nowIso = new Date().toISOString();

  const { data, error } = await supabase
    .from('chores')
    .select('id, proof_image_url')
    .not('proof_image_url', 'is', null)
    .not('proof_expires_at', 'is', null)
    .lte('proof_expires_at', nowIso)
    .limit(BATCH_LIMIT);

  if (error) {
    throw new Error(`Proof reaper query failed: ${error.message}`);
  }

  const rows = ((data ?? []) as ExpiredProofRow[]).filter(
    (row) => typeof row.proof_image_url === 'string' && row.proof_image_url.trim().length > 0
  );

  if (rows.length === 0) {
    return { expiredFound: 0, storageDeleted: 0, dbCleared: 0 };
  }

  const paths = rows.map((row) => row.proof_image_url.trim());
  const confirmedRowIds: string[] = [];
  let storageDeleted = 0;

  const { error: batchRemoveError } = await supabase.storage
    .from(CHORE_PROOFS_BUCKET)
    .remove(paths);

  if (!batchRemoveError) {
    confirmedRowIds.push(...rows.map((r) => r.id));
    storageDeleted = rows.length;
  } else {
    // Fall back to per-object deletion so one problematic path doesn't block others
    for (const row of rows) {
      const { error: singleError } = await supabase.storage
        .from(CHORE_PROOFS_BUCKET)
        .remove([row.proof_image_url.trim()]);

      if (!singleError || isAlreadyMissingStorageError(singleError.message)) {
        confirmedRowIds.push(row.id);
        if (!singleError) storageDeleted += 1;
      }
    }
  }

  if (confirmedRowIds.length === 0) {
    return { expiredFound: rows.length, storageDeleted: 0, dbCleared: 0 };
  }

  const { error: clearError } = await supabase
    .from('chores')
    .update({
      proof_image_url: null,
      proof_uploaded_at: null,
      proof_expires_at: null,
    })
    .in('id', confirmedRowIds);

  if (clearError) {
    throw new Error(`Proof reaper DB clear failed: ${clearError.message}`);
  }

  return {
    expiredFound: rows.length,
    storageDeleted,
    dbCleared: confirmedRowIds.length,
  };
}
