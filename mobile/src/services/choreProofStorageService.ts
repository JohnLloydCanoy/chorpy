import { supabase } from '../lib/supabase';
import { getServerNowMs } from '../utils/serverClock';

const CHORE_PROOF_BUCKET = 'chore-proofs';
const SIGNED_URL_TTL_SECONDS = 3600;
const BASE64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

const BASE64_LOOKUP = (() => {
  const table = new Uint8Array(256);
  table.fill(255);
  for (let i = 0; i < BASE64_ALPHABET.length; i++) {
    table[BASE64_ALPHABET.charCodeAt(i)] = i;
  }
  return table;
})();

export type AllowedProofMime = 'image/jpeg' | 'image/png' | 'image/webp';

export interface UploadChoreProofParams {
  householdId: string;
  choreId: string;
  base64: string;
  mimeType?: string | null;
}

export interface SignedChoreProofResult {
  signedUrl: string | null;
  expired: boolean;
}

function isHttpUrl(value: string): boolean {
  return /^https?:\/\//i.test(value);
}

function resolveImageFormat(mimeType?: string | null): {
  contentType: AllowedProofMime;
  ext: 'jpg' | 'png' | 'webp';
} {
  const normalized = (mimeType || '').toLowerCase().trim();
  if (normalized === 'image/png') return { contentType: 'image/png', ext: 'png' };
  if (normalized === 'image/webp') return { contentType: 'image/webp', ext: 'webp' };
  return { contentType: 'image/jpeg', ext: 'jpg' };
}

/** Pure TypeScript Base64 -> Uint8Array decoder (Android, iOS, Web safe). */
export function base64ToUint8Array(base64: string): Uint8Array {
  const withoutPrefix = base64.replace(/^data:[^;]+;base64,/i, '').replace(/[\r\n\s]/g, '');
  const clean = withoutPrefix.replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, '');
  if (!clean) return new Uint8Array(0);

  const byteLength = Math.floor((clean.length * 3) / 4);
  const bytes = new Uint8Array(byteLength);
  let outIndex = 0;

  for (let i = 0; i < clean.length; i += 4) {
    const c1 = BASE64_LOOKUP[clean.charCodeAt(i) & 0xff];
    const c2 = i + 1 < clean.length ? BASE64_LOOKUP[clean.charCodeAt(i + 1) & 0xff] : 255;
    const c3 = i + 2 < clean.length ? BASE64_LOOKUP[clean.charCodeAt(i + 2) & 0xff] : 0;
    const c4 = i + 3 < clean.length ? BASE64_LOOKUP[clean.charCodeAt(i + 3) & 0xff] : 0;
    if (c1 === 255 || c2 === 255 || c3 === 255 || c4 === 255) {
      throw new Error('Invalid base64 image payload.');
    }
    const triple = (c1 << 18) | (c2 << 12) | (c3 << 6) | c4;
    if (outIndex < byteLength) bytes[outIndex++] = (triple >> 16) & 0xff;
    if (outIndex < byteLength) bytes[outIndex++] = (triple >> 8) & 0xff;
    if (outIndex < byteLength) bytes[outIndex++] = triple & 0xff;
  }

  return bytes;
}

export function isChoreProofExpired(expiresAtIso?: string | null): boolean {
  if (!expiresAtIso) return false;
  const expiresMs = Date.parse(expiresAtIso);
  if (Number.isNaN(expiresMs)) return false;
  return expiresMs <= getServerNowMs();
}

export function getChoreProofRemainingLabel(expiresAtIso?: string | null): string | null {
  if (!expiresAtIso) return null;
  const expiresMs = Date.parse(expiresAtIso);
  if (Number.isNaN(expiresMs)) return null;

  const diffMs = expiresMs - getServerNowMs();
  if (diffMs <= 0) return 'Expired';

  const totalMinutes = Math.ceil(diffMs / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours > 0 && minutes > 0) return `Expires in ${hours}h ${minutes}m`;
  if (hours > 0) return `Expires in ${hours}h`;
  return `Expires in ${minutes}m`;
}

export async function uploadChoreProofPhoto({
  householdId, choreId, base64, mimeType,
}: UploadChoreProofParams): Promise<{ storagePath: string }> {
  const cleanHouseholdId = householdId.trim();
  const cleanChoreId = choreId.trim();
  const cleanBase64 = base64.trim();

  if (!cleanHouseholdId || !cleanChoreId) {
    throw new Error('Missing household or chore identifier for proof upload.');
  }
  if (!cleanBase64) {
    throw new Error('No photo data was captured. Please take a photo and try again.');
  }

  const bytes = base64ToUint8Array(cleanBase64);
  if (bytes.byteLength === 0) {
    throw new Error('Captured photo is empty. Please retake the photo.');
  }

  const { contentType, ext } = resolveImageFormat(mimeType);
  const objectPath = `${cleanHouseholdId}/${cleanChoreId}/${Date.now()}.${ext}`;
  const { data, error } = await supabase.storage
    .from(CHORE_PROOF_BUCKET)
    .upload(objectPath, bytes, { contentType, upsert: false });

  if (error) throw error;
  if (!data?.path) throw new Error('Proof upload completed without a storage path.');
  return { storagePath: data.path };
}

export async function deleteChoreProofPhoto(storagePath?: string | null): Promise<void> {
  const trimmed = storagePath?.trim();
  if (!trimmed || isHttpUrl(trimmed)) return;
  try {
    await supabase.storage.from(CHORE_PROOF_BUCKET).remove([trimmed]);
  } catch {
    // Non-fatal cleanup: storage object may already be removed by TTL cleanup.
  }
}

export async function getChoreProofSignedUrl(
  storagePathOrUrl?: string | null,
  expiresAtIso?: string | null
): Promise<SignedChoreProofResult> {
  const trimmed = storagePathOrUrl?.trim();
  if (!trimmed) return { signedUrl: null, expired: false };

  if (isChoreProofExpired(expiresAtIso)) {
    await deleteChoreProofPhoto(trimmed);
    return { signedUrl: null, expired: true };
  }
  if (isHttpUrl(trimmed)) return { signedUrl: trimmed, expired: false };

  const { data, error } = await supabase.storage
    .from(CHORE_PROOF_BUCKET)
    .createSignedUrl(trimmed, SIGNED_URL_TTL_SECONDS);

  if (error) throw error;
  return { signedUrl: data?.signedUrl ?? null, expired: false };
}
