import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuthContext } from './AuthContext';
import { Chore } from '../types';
import { diffChoreChanges, getChoreNotificationReadKey } from '../utils/notificationUtils';

interface NotificationReadState {
  lastSeenAt: number;
  readIds: Record<string, boolean>;
  changeSummaryByVersion: Record<string, string>;
  hydrated: boolean;
}

interface NotificationContextValue extends NotificationReadState {
  markAllRead: (newestTimestampMs?: number) => void;
  markItemRead: (readKey: string) => void;
  syncChoreChangeLog: (chores: Chore[], memberNameMap: Record<string, string>) => void;
}

const MAX_STORED_ENTRIES = 100;
const noop = () => {};
const DEFAULT_VALUE: NotificationContextValue = {
  lastSeenAt: 0, readIds: {}, changeSummaryByVersion: {}, hydrated: true,
  markAllRead: noop, markItemRead: noop, syncChoreChangeLog: noop,
};

const NotificationContext = createContext<NotificationContextValue>(DEFAULT_VALUE);

function pruneRecord<T>(record: Record<string, T>, max = MAX_STORED_ENTRIES): Record<string, T> {
  const keys = Object.keys(record);
  if (keys.length <= max) return record;
  const trimmed: Record<string, T> = {};
  for (const key of keys.slice(keys.length - max)) trimmed[key] = record[key];
  return trimmed;
}

function parseStoredMap<T>(raw: string | null, guard: (val: unknown) => val is T): Record<string, T> {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Record<string, T> = {};
    for (const [key, val] of Object.entries(parsed)) {
      if (guard(val)) out[key] = val;
    }
    return pruneRecord(out);
  } catch {
    return {};
  }
}

const isBooleanTrue = (val: unknown): val is boolean => val === true;
const isNonEmptyString = (val: unknown): val is string => typeof val === 'string' && val.length > 0;

export function NotificationProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuthContext();
  const suffix = user?.id || 'demo';
  const seenKey = `chorpy_notif_seen_v1_${suffix}`;
  const readStorageKey = `chorpy_notif_read_v2_${suffix}`;
  const changesStorageKey = `chorpy_notif_changes_v1_${suffix}`;

  const [prevSuffix, setPrevSuffix] = useState(suffix);
  const [lastSeenAt, setLastSeenAt] = useState<number>(0);
  const [readIds, setReadIds] = useState<Record<string, boolean>>({});
  const [changeSummaryByVersion, setChangeSummaryByVersion] = useState<Record<string, string>>({});
  const [hydrated, setHydrated] = useState<boolean>(false);

  const prevChoresKeyRef = useRef<string>('');
  const prevChoresRef = useRef<Record<string, Chore>>({});
  const changeSummaryRef = useRef<Record<string, string>>({});

  if (suffix !== prevSuffix) {
    setPrevSuffix(suffix);
    setLastSeenAt(0);
    setReadIds({});
    setChangeSummaryByVersion({});
    setHydrated(false);
  }

  useEffect(() => {
    changeSummaryRef.current = changeSummaryByVersion;
  }, [changeSummaryByVersion]);

  useEffect(() => {
    let active = true;
    Promise.all([AsyncStorage.getItem(seenKey), AsyncStorage.getItem(readStorageKey), AsyncStorage.getItem(changesStorageKey)])
      .then(([rawSeen, rawRead, rawChanges]) => {
        if (!active) return;
        const parsedSeen = rawSeen ? Number(rawSeen) : 0;
        const loadedRead = parseStoredMap(rawRead, isBooleanTrue);
        const loadedChanges = parseStoredMap(rawChanges, isNonEmptyString);
        setLastSeenAt(Number.isFinite(parsedSeen) && parsedSeen > 0 ? parsedSeen : 0);
        setReadIds((prev) => pruneRecord({ ...loadedRead, ...prev }));
        setChangeSummaryByVersion((prev) => {
          const merged = pruneRecord({ ...loadedChanges, ...prev });
          changeSummaryRef.current = merged;
          return merged;
        });
        setHydrated(true);
      })
      .catch(() => { if (active) setHydrated(true); });
    return () => { active = false; };
  }, [changesStorageKey, readStorageKey, seenKey]);

  const markAllRead = useCallback(
    (newestTimestampMs?: number) => {
      const target = Math.max(Date.now(), newestTimestampMs ?? 0);
      setLastSeenAt((prev) => {
        const next = Math.max(prev, target);
        void AsyncStorage.setItem(seenKey, String(next)).catch(() => {});
        return next;
      });
    },
    [seenKey]
  );

  const markItemRead = useCallback(
    (readKey: string) => {
      if (!readKey) return;
      setReadIds((prev) => {
        if (prev[readKey]) return prev;
        const next = pruneRecord({ ...prev, [readKey]: true });
        void AsyncStorage.setItem(readStorageKey, JSON.stringify(next)).catch(() => {});
        return next;
      });
    },
    [readStorageKey]
  );

  const syncChoreChangeLog = useCallback(
    (chores: Chore[], memberNameMap: Record<string, string>) => {
      if (prevChoresKeyRef.current !== suffix) {
        prevChoresKeyRef.current = suffix;
        const initialMap: Record<string, Chore> = {};
        for (const chore of chores) {
          if (!chore.id.startsWith('temp-')) initialMap[chore.id] = chore;
        }
        prevChoresRef.current = initialMap;
        return;
      }

      const nextMap = { ...prevChoresRef.current };
      const newSummaries: Record<string, string> = {};
      let hasNewSummary = false;

    for (const chore of chores) {
      if (chore.id.startsWith('temp-')) continue;
      const prev = prevChoresRef.current[chore.id];
      if (!prev) { nextMap[chore.id] = chore; continue; }
      const prevReadKey = getChoreNotificationReadKey(prev);
      const nextReadKey = getChoreNotificationReadKey(chore);
      const summary = diffChoreChanges(prev, chore, memberNameMap);
      const prevMs = Date.parse(prev.updated_at || '');
      const nextMs = Date.parse(chore.updated_at || '');
      if (!summary && prevReadKey !== nextReadKey && changeSummaryRef.current[prevReadKey]) {
        newSummaries[nextReadKey] = changeSummaryRef.current[prevReadKey];
        hasNewSummary = true;
      }
      if (Number.isFinite(prevMs) && Number.isFinite(nextMs) && nextMs < prevMs) continue;
      nextMap[chore.id] = chore;
      if (summary) { newSummaries[nextReadKey] = summary; hasNewSummary = true; }
    }

      prevChoresRef.current = nextMap;
      if (!hasNewSummary) return;

      setChangeSummaryByVersion((prev) => {
        const merged = pruneRecord({ ...prev, ...newSummaries });
        changeSummaryRef.current = merged;
        void AsyncStorage.setItem(changesStorageKey, JSON.stringify(merged)).catch(() => {});
        return merged;
      });
    },
    [changesStorageKey, suffix]
  );

  const value = useMemo<NotificationContextValue>(
    () => ({ lastSeenAt, readIds, changeSummaryByVersion, hydrated, markAllRead, markItemRead, syncChoreChangeLog }),
    [changeSummaryByVersion, hydrated, lastSeenAt, markAllRead, markItemRead, readIds, syncChoreChangeLog]
  );

  return <NotificationContext.Provider value={value}>{children}</NotificationContext.Provider>;
}

export function useNotificationState(): NotificationContextValue {
  return useContext(NotificationContext);
}
