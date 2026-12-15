import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

const CHUNK_SIZE = 1800;
const CHUNK_PREFIX = '__chunks:';

function sanitizeKey(key: string): string {
  const safe = key.replace(/[^a-zA-Z0-9._-]/g, '_');
  return safe || 'chorpy_key';
}

function chunkKey(safeKey: string, idx: number): string {
  return `${safeKey}.chunk.${idx}`;
}

function parseChunkCount(value: string | null): number {
  if (!value || !value.startsWith(CHUNK_PREFIX)) return 0;
  const parsed = Number.parseInt(value.slice(CHUNK_PREFIX.length), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

async function deleteChunks(safeKey: string, start: number, end: number): Promise<void> {
  const deletions: Promise<void>[] = [];
  for (let i = start; i < end; i++) {
    deletions.push(SecureStore.deleteItemAsync(chunkKey(safeKey, i)).catch(() => {}));
  }
  await Promise.all(deletions);
}

export const secureStorageAdapter = {
  async getItem(key: string): Promise<string | null> {
    const safeKey = sanitizeKey(key);
    try {
      const raw = await SecureStore.getItemAsync(safeKey);
      if (raw !== null) {
        if (!raw.startsWith(CHUNK_PREFIX)) return raw;
        const count = parseChunkCount(raw);
        if (count === 0) return null;
        const chunks = await Promise.all(
          Array.from({ length: count }, (_, idx) => SecureStore.getItemAsync(chunkKey(safeKey, idx)))
        );
        return chunks.some((c) => c === null) ? null : chunks.join('');
      }
    } catch {
      return null;
    }

    // One-time migration from legacy AsyncStorage so active sessions stay signed in
    try {
      const legacy = await AsyncStorage.getItem(key);
      if (legacy !== null) {
        await secureStorageAdapter.setItem(key, legacy);
        await AsyncStorage.removeItem(key).catch(() => {});
        return legacy;
      }
    } catch {
      // Ignore legacy read errors
    }

    return null;
  },

  async setItem(key: string, value: string): Promise<void> {
    const safeKey = sanitizeKey(key);
    const prevCount = parseChunkCount(await SecureStore.getItemAsync(safeKey).catch(() => null));

    if (value.length <= CHUNK_SIZE) {
      await SecureStore.setItemAsync(safeKey, value);
      await deleteChunks(safeKey, 0, prevCount);
    } else {
      const chunks: string[] = [];
      for (let i = 0; i < value.length; i += CHUNK_SIZE) {
        chunks.push(value.slice(i, i + CHUNK_SIZE));
      }
      await Promise.all(
        chunks.map((chunk, idx) => SecureStore.setItemAsync(chunkKey(safeKey, idx), chunk))
      );
      await SecureStore.setItemAsync(safeKey, `${CHUNK_PREFIX}${chunks.length}`);
      await deleteChunks(safeKey, chunks.length, prevCount);
    }

    await AsyncStorage.removeItem(key).catch(() => {});
  },

  async removeItem(key: string): Promise<void> {
    const safeKey = sanitizeKey(key);
    const prevCount = parseChunkCount(await SecureStore.getItemAsync(safeKey).catch(() => null));
    await SecureStore.deleteItemAsync(safeKey).catch(() => {});
    await deleteChunks(safeKey, 0, prevCount);
    await AsyncStorage.removeItem(key).catch(() => {});
  },
};
