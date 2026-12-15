import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { deviceService } from '../services/deviceService';
import { Device, LockStatus } from '../types';

export function useHouseholdDevices(childIds: string[], enabled: boolean) {
  const childIdsKey = useMemo(() => childIds.join(','), [childIds]);
  const [devicesByChildId, setDevicesByChildId] = useState<Record<string, Device>>({});
  const [pendingDeviceIds, setPendingDeviceIds] = useState<Record<string, boolean>>({});
  const [deviceError, setDeviceError] = useState<string | null>(null);

  const isMountedRef = useRef(true);
  const childIdSetRef = useRef<Set<string>>(new Set(childIds));

  useEffect(() => {
    childIdSetRef.current = new Set(childIdsKey ? childIdsKey.split(',') : []);
  }, [childIdsKey]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const refetchDevices = useCallback(async () => {
    if (!enabled || !childIdsKey) return;
    const ids = childIdsKey.split(',').filter(Boolean);
    if (ids.length === 0) return;

    try {
      const rows = await deviceService.getDevicesByChildIds(ids);
      if (!isMountedRef.current) return;
      const nextMap: Record<string, Device> = {};
      for (const row of rows) {
        if (!nextMap[row.child_id]) {
          nextMap[row.child_id] = row;
        }
      }
      setDevicesByChildId(nextMap);
      setDeviceError(null);
    } catch (err: unknown) {
      if (isMountedRef.current) {
        setDeviceError(err instanceof Error ? err.message : 'Unable to load child devices.');
      }
    }
  }, [childIdsKey, enabled]);

  useEffect(() => {
    if (!enabled || !childIdsKey) return;
    const timer = Promise.resolve().then(() => {
      void refetchDevices();
    });
    void timer;

    const channel = supabase
      .channel('public:devices:household')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'devices' },
        (payload) => {
          const next = payload.new as Partial<Device> | undefined;
          if (!next?.child_id || !next.id || !childIdSetRef.current.has(next.child_id)) return;
          if (isMountedRef.current) {
            setDevicesByChildId((prev) => ({
              ...prev,
              [next.child_id as string]: next as Device,
            }));
          }
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [childIdsKey, enabled, refetchDevices]);

  const toggleDeviceLock = useCallback(async (device: Device) => {
    const nextStatus: LockStatus = device.lock_status === 'locked' ? 'unlocked' : 'locked';
    setDeviceError(null);
    setPendingDeviceIds((prev) => ({ ...prev, [device.id]: true }));
    setDevicesByChildId((prev) => ({
      ...prev,
      [device.child_id]: { ...device, lock_status: nextStatus },
    }));

    try {
      const updated = await deviceService.updateLockStatus(device.id, nextStatus);
      if (isMountedRef.current) {
        setDevicesByChildId((prev) => ({ ...prev, [updated.child_id]: updated }));
      }
    } catch (err: unknown) {
      if (isMountedRef.current) {
        setDevicesByChildId((prev) => ({ ...prev, [device.child_id]: device }));
        setDeviceError(err instanceof Error ? err.message : 'Unable to update device lock status.');
      }
    } finally {
      if (isMountedRef.current) {
        setPendingDeviceIds((prev) => {
          const next = { ...prev };
          delete next[device.id];
          return next;
        });
      }
    }
  }, []);

  const clearDeviceError = useCallback(() => {
    setDeviceError(null);
  }, []);

  return {
    devicesByChildId: enabled && childIdsKey ? devicesByChildId : {},
    pendingDeviceIds,
    deviceError,
    clearDeviceError,
    refetchDevices,
    toggleDeviceLock,
  };
}
