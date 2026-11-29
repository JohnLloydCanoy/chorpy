import AsyncStorage from '@react-native-async-storage/async-storage';

interface GuardianOverrideRecord {
  salt: string;
  hash: string;
  overrideUntilMs: number;
}

const STORAGE_PREFIX = '@chorpy/guardian_override';
const PIN_REGEX = /^\d{4,6}$/;
const DEFAULT_OVERRIDE_MINUTES = 15;
const MAX_OVERRIDE_MINUTES = 120;

function getStorageKey(householdId: string): string {
  return `${STORAGE_PREFIX}:${householdId.trim()}`;
}

function generateSalt(): string {
  const parts: string[] = [];
  for (let i = 0; i < 4; i++) {
    const rand = Math.floor(Math.random() * 0xffffffff) >>> 0;
    parts.push(rand.toString(16).padStart(8, '0'));
  }
  return parts.join('');
}

function fnv1aStep(seed: number, input: string): number {
  let hash = seed >>> 0;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash;
}

export function hashGuardianPin(pin: string, salt: string): string {
  const lanes = [0x811c9dc5, 0x9e3779b9, 0x85ebca6b, 0xc2b2ae35];
  const material = `${salt}:${pin}:chorpy-guardian-pin`;

  for (let round = 0; round < 256; round++) {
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

async function readRecord(householdId: string): Promise<GuardianOverrideRecord | null> {
  const cleanId = householdId.trim();
  if (!cleanId) return null;
  try {
    const raw = await AsyncStorage.getItem(getStorageKey(cleanId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GuardianOverrideRecord>;
    return {
      salt: typeof parsed.salt === 'string' ? parsed.salt : '',
      hash: typeof parsed.hash === 'string' ? parsed.hash : '',
      overrideUntilMs: typeof parsed.overrideUntilMs === 'number' && Number.isFinite(parsed.overrideUntilMs)
        ? parsed.overrideUntilMs
        : 0,
    };
  } catch {
    return null;
  }
}

async function writeRecord(householdId: string, record: GuardianOverrideRecord): Promise<void> {
  const cleanId = householdId.trim();
  if (!cleanId) return;
  await AsyncStorage.setItem(getStorageKey(cleanId), JSON.stringify(record));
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
  const salt = generateSalt();
  const hash = hashGuardianPin(pin, salt);
  await writeRecord(cleanId, {
    salt,
    hash,
    overrideUntilMs: existing?.overrideUntilMs ?? 0,
  });
}

export async function verifyGuardianOverridePin(householdId: string, rawPin: string): Promise<boolean> {
  const pin = rawPin.trim();
  if (!PIN_REGEX.test(pin)) return false;
  const record = await readRecord(householdId);
  if (!record || !record.salt || !record.hash) return false;
  const candidate = hashGuardianPin(pin, record.salt);
  return constantTimeEquals(candidate, record.hash);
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
  });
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
