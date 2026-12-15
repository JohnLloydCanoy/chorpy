import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { householdService } from './householdService';
import { recordAuditEvent } from './meritAuditService';

interface GuardianOverrideRecord {
  salt: string;
  hash: string;
  overrideUntilMs: number;
  version?: 'sha256-v1';
  failedAttempts?: number;
  lockedUntilMs?: number;
}

export interface GuardianOverrideLockoutStatus {
  isLockedOut: boolean;
  remainingSeconds: number;
  failedAttempts: number;
}

export class GuardianPinLockoutError extends Error {
  readonly remainingSeconds: number;

  constructor(remainingSeconds: number) {
    const safeSec = Math.max(1, Math.ceil(remainingSeconds));
    super(`Too many failed PIN attempts. Try again in ${safeSec} seconds.`);
    this.name = 'GuardianPinLockoutError';
    this.remainingSeconds = safeSec;
  }
}

const LEGACY_PREFIX = '@chorpy/guardian_override';
const SECURE_PREFIX = 'chorpy_guardian_override_';
const PIN_REGEX = /^\d{4,6}$/;
const DEFAULT_OVERRIDE_MINUTES = 15;
const MAX_OVERRIDE_MINUTES = 120;
const HASH_ROUNDS = 256;
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 60 * 1000;
const CLOUD_HASH_PATTERN = /^sha256-v1:([0-9a-f]{32}):([0-9a-f]{64})$/;

export function serializeOverridePinHash(salt: string, hash: string): string {
  return `sha256-v1:${salt}:${hash}`;
}

export function parseOverridePinHash(
  serialized?: string | null
): { salt: string; hash: string } | null {
  if (!serialized) return null;
  const match = CLOUD_HASH_PATTERN.exec(serialized.trim());
  if (!match) return null;
  return { salt: match[1], hash: match[2] };
}

function getLegacyKey(householdId: string): string {
  return `${LEGACY_PREFIX}:${householdId.trim()}`;
}

function getSecureKey(householdId: string): string {
  const safe = householdId.trim().replace(/[^a-zA-Z0-9._-]/g, '_');
  return `${SECURE_PREFIX}${safe || 'default'}`;
}

async function generateSaltAsync(): Promise<string> {
  const bytes = await Crypto.getRandomBytesAsync(16);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

async function hashGuardianPinAsync(pin: string, salt: string): Promise<string> {
  let digest = `${salt}:${pin}:chorpy-guardian-pin-v1`;
  for (let round = 0; round < HASH_ROUNDS; round++) {
    digest = await Crypto.digestStringAsync(
      Crypto.CryptoDigestAlgorithm.SHA256,
      `${digest}:${round}`
    );
  }
  return digest;
}

function fnv1aStep(seed: number, input: string): number {
  let hash = seed >>> 0;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash;
}

// Legacy FNV-1a fallback for migrating pre-existing PIN records on first verification
function hashLegacyFnv1a(pin: string, salt: string): string {
  const lanes = [0x811c9dc5, 0x9e3779b9, 0x85ebca6b, 0xc2b2ae35];
  const material = `${salt}:${pin}:chorpy-guardian-pin`;

  for (let round = 0; round < HASH_ROUNDS; round++) {
    for (let lane = 0; lane < lanes.length; lane++) {
      const prev = lanes[(lane + 3) % lanes.length];
      lanes[lane] = fnv1aStep(lanes[lane] ^ prev ^ round, `${material}:${round}:${lane}`);
    }
  }

  return lanes.map((val) => (val >>> 0).toString(16).padStart(8, '0')).join('');
}

function constantTimeEquals(a: string, b: string): boolean {
  if (a.length !== b.length || a.length === 0) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function parseRecord(raw: string | null): GuardianOverrideRecord | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<GuardianOverrideRecord>;
    return {
      salt: typeof parsed.salt === 'string' ? parsed.salt : '',
      hash: typeof parsed.hash === 'string' ? parsed.hash : '',
      overrideUntilMs:
        typeof parsed.overrideUntilMs === 'number' && Number.isFinite(parsed.overrideUntilMs)
          ? parsed.overrideUntilMs
          : 0,
      version: parsed.version === 'sha256-v1' ? 'sha256-v1' : undefined,
      failedAttempts:
        typeof parsed.failedAttempts === 'number' && Number.isFinite(parsed.failedAttempts)
          ? Math.max(0, Math.floor(parsed.failedAttempts))
          : 0,
      lockedUntilMs:
        typeof parsed.lockedUntilMs === 'number' && Number.isFinite(parsed.lockedUntilMs)
          ? Math.max(0, parsed.lockedUntilMs)
          : 0,
    };
  } catch {
    return null;
  }
}

async function readRecord(householdId: string): Promise<GuardianOverrideRecord | null> {
  const cleanId = householdId.trim();
  if (!cleanId) return null;
  const legacyKey = getLegacyKey(cleanId);

  if (Platform.OS === 'web') {
    try {
      return parseRecord(await AsyncStorage.getItem(legacyKey));
    } catch {
      return null;
    }
  }

  const secureKey = getSecureKey(cleanId);
  try {
    const secureRaw = await SecureStore.getItemAsync(secureKey);
    if (secureRaw) return parseRecord(secureRaw);
  } catch {
    // Fall through to legacy check
  }

  try {
    const legacyRaw = await AsyncStorage.getItem(legacyKey);
    const parsed = parseRecord(legacyRaw);
    if (parsed) {
      await SecureStore.setItemAsync(secureKey, JSON.stringify(parsed)).catch(() => {});
      await AsyncStorage.removeItem(legacyKey).catch(() => {});
    }
    return parsed;
  } catch {
    return null;
  }
}

async function writeRecord(householdId: string, record: GuardianOverrideRecord): Promise<void> {
  const cleanId = householdId.trim();
  if (!cleanId) return;
  const serialized = JSON.stringify(record);
  const legacyKey = getLegacyKey(cleanId);

  if (Platform.OS === 'web') {
    await AsyncStorage.setItem(legacyKey, serialized);
    return;
  }

  await SecureStore.setItemAsync(getSecureKey(cleanId), serialized);
  await AsyncStorage.removeItem(legacyKey).catch(() => {});
}

export async function getGuardianOverrideLockoutStatus(
  householdId: string
): Promise<GuardianOverrideLockoutStatus> {
  const record = await readRecord(householdId);
  if (!record) {
    return { isLockedOut: false, remainingSeconds: 0, failedAttempts: 0 };
  }
  const now = Date.now();
  const lockedUntilMs = record.lockedUntilMs ?? 0;
  if (lockedUntilMs > now) {
    return {
      isLockedOut: true,
      remainingSeconds: Math.max(1, Math.ceil((lockedUntilMs - now) / 1000)),
      failedAttempts: record.failedAttempts ?? MAX_FAILED_ATTEMPTS,
    };
  }
  return {
    isLockedOut: false,
    remainingSeconds: 0,
    failedAttempts: lockedUntilMs > 0 ? 0 : (record.failedAttempts ?? 0),
  };
}
export async function hasGuardianOverridePin(householdId: string): Promise<boolean> {
  const record = await readRecord(householdId);
  return Boolean(record && record.salt.length > 0 && record.hash.length > 0);
}

export async function saveGuardianOverridePin(householdId: string, rawPin: string): Promise<void> {
  const cleanId = householdId.trim();
  if (!cleanId) {
    throw new Error('Household ID is required to save a Guardian Override PIN.');
  }
  const pin = rawPin.trim();
  if (!PIN_REGEX.test(pin)) {
    throw new Error('Guardian Override PIN must be 4 to 6 digits.');
  }
  const existing = await readRecord(cleanId);
  const salt = await generateSaltAsync();
  const hash = await hashGuardianPinAsync(pin, salt);
  await householdService.setOverridePinHash(serializeOverridePinHash(salt, hash));
  await writeRecord(cleanId, {
    salt,
    hash,
    overrideUntilMs: existing?.overrideUntilMs ?? 0,
    version: 'sha256-v1',
    failedAttempts: 0,
    lockedUntilMs: 0,
  });
  void recordAuditEvent('override_pin_updated', 'Guardian Override PIN updated.');
}

export async function syncGuardianOverridePinFromCloud(householdId: string): Promise<boolean> {
  const cleanId = householdId.trim();
  if (!cleanId) return false;
  try {
    const household = await householdService.getMyHousehold();
    if (household && household.id === cleanId) {
      const parsed = parseOverridePinHash(household.override_pin_hash);
      if (parsed) {
        const existing = await readRecord(cleanId);
        if (
          !existing ||
          existing.salt !== parsed.salt ||
          existing.hash !== parsed.hash ||
          existing.version !== 'sha256-v1'
        ) {
          await writeRecord(cleanId, {
            salt: parsed.salt,
            hash: parsed.hash,
            overrideUntilMs: existing?.overrideUntilMs ?? 0,
            version: 'sha256-v1',
            failedAttempts: existing?.failedAttempts ?? 0,
            lockedUntilMs: existing?.lockedUntilMs ?? 0,
          });
        }
        return true;
      }
      if (household.has_override_pin === false) {
        return hasGuardianOverridePin(cleanId);
      }
    }
  } catch {
    // Fall back to local SecureStore cache when offline
  }
  return hasGuardianOverridePin(cleanId);
}

export async function verifyGuardianOverridePin(householdId: string, rawPin: string): Promise<boolean> {
  const pin = rawPin.trim();
  const record = await readRecord(householdId);
  if (!record || !record.salt || !record.hash) return false;

  const now = Date.now();
  const lockedUntilMs = record.lockedUntilMs ?? 0;
  if (lockedUntilMs > now) {
    throw new GuardianPinLockoutError(Math.ceil((lockedUntilMs - now) / 1000));
  }

  let matched = false;
  if (PIN_REGEX.test(pin)) {
    if (record.version === 'sha256-v1') {
      const candidate = await hashGuardianPinAsync(pin, record.salt);
      matched = constantTimeEquals(candidate, record.hash);
    } else {
      const legacyCandidate = hashLegacyFnv1a(pin, record.salt);
      matched = constantTimeEquals(legacyCandidate, record.hash);
    }
  }

  if (!matched) {
    const baseFailures = lockedUntilMs > 0 ? 0 : (record.failedAttempts ?? 0);
    const nextAttempts = baseFailures + 1;
    if (nextAttempts >= MAX_FAILED_ATTEMPTS) {
      await writeRecord(householdId, {
        ...record,
        failedAttempts: MAX_FAILED_ATTEMPTS,
        lockedUntilMs: now + LOCKOUT_DURATION_MS,
      });
      void recordAuditEvent(
        'override_failed',
        'Guardian Override PIN locked after 5 failed attempts.'
      );
      throw new GuardianPinLockoutError(Math.ceil(LOCKOUT_DURATION_MS / 1000));
    }
    await writeRecord(householdId, {
      ...record,
      failedAttempts: nextAttempts,
      lockedUntilMs: 0,
    });
    void recordAuditEvent(
      'override_failed',
      `Failed Guardian Override PIN attempt (${nextAttempts}/${MAX_FAILED_ATTEMPTS}).`
    );
    return false;
  }

  if (record.version === 'sha256-v1') {
    if ((record.failedAttempts ?? 0) > 0 || lockedUntilMs > 0) {
      await writeRecord(householdId, {
        ...record,
        failedAttempts: 0,
        lockedUntilMs: 0,
      }).catch(() => {});
    }
    return true;
  }

  // Upgrade verified legacy record to CSPRNG salt + SHA-256 and clear failures
  const newSalt = await generateSaltAsync();
  const newHash = await hashGuardianPinAsync(pin, newSalt);
  await writeRecord(householdId, {
    salt: newSalt,
    hash: newHash,
    overrideUntilMs: record.overrideUntilMs,
    version: 'sha256-v1',
    failedAttempts: 0,
    lockedUntilMs: 0,
  }).catch(() => {});
  return true;
}

export async function getActiveOverrideUntilMs(householdId: string): Promise<number> {
  const record = await readRecord(householdId);
  if (!record || record.overrideUntilMs <= Date.now()) return 0;
  return record.overrideUntilMs;
}

export async function grantTemporaryOverride(
  householdId: string,
  minutes: number = DEFAULT_OVERRIDE_MINUTES
): Promise<number> {
  const cleanId = householdId.trim();
  if (!cleanId) return 0;
  const safeMinutes = Number.isFinite(minutes)
    ? Math.max(1, Math.min(MAX_OVERRIDE_MINUTES, Math.round(minutes)))
    : DEFAULT_OVERRIDE_MINUTES;
  const untilMs = Date.now() + safeMinutes * 60 * 1000;
  const existing = await readRecord(cleanId);
  await writeRecord(cleanId, {
    salt: existing?.salt ?? '',
    hash: existing?.hash ?? '',
    overrideUntilMs: untilMs,
    version: existing?.version,
  });
  void recordAuditEvent(
    'override_activated',
    `Temporary Guardian Override enabled for ${safeMinutes} minutes.`
  );
  return untilMs;
}

export async function clearTemporaryOverride(householdId: string): Promise<void> {
  const record = await readRecord(householdId);
  if (!record) return;
  await writeRecord(householdId, {
    ...record,
    overrideUntilMs: 0,
  });
}
