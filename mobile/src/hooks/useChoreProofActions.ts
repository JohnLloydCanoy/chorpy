import { Dispatch, MutableRefObject, SetStateAction, useCallback, useEffect, useRef } from 'react';
import {
  deleteChoreProofPhoto,
  uploadChoreProofPhoto,
} from '../services/choreProofStorageService';
import { choreService } from '../services/choreService';
import { householdService } from '../services/householdService';
import { Chore } from '../types';
import { evaluateGeofencePresence, sampleCurrentCoordinates } from '../utils/geofenceUtils';

export interface SubmitChoreProofParams {
  choreId: string;
  householdId: string;
  base64: string;
  mimeType?: string | null;
}

interface UseChoreProofActionsParams {
  choresRef: MutableRefObject<Chore[]>;
  setChores: Dispatch<SetStateAction<Chore[]>>;
  setPendingIds: Dispatch<SetStateAction<Record<string, boolean>>>;
  setMutationError: Dispatch<SetStateAction<string | null>>;
}

function extractErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message.trim().length > 0) {
    return err.message;
  }
  return fallback;
}

function sortChoresDescending(list: Chore[]): Chore[] {
  return [...list].sort((a, b) => {
    const schedDiff =
      Date.parse(b.scheduled_at || b.created_at) - Date.parse(a.scheduled_at || a.created_at);
    if (!Number.isNaN(schedDiff) && schedDiff !== 0) {
      return schedDiff;
    }
    return Date.parse(b.created_at) - Date.parse(a.created_at);
  });
}

function clearPendingId(prev: Record<string, boolean>, choreId: string): Record<string, boolean> {
  const next = { ...prev };
  delete next[choreId];
  return next;
}

export function useChoreProofActions({
  choresRef,
  setChores,
  setPendingIds,
  setMutationError,
}: UseChoreProofActionsParams) {
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const submitChoreProofOptimistic = useCallback(
    async (params: SubmitChoreProofParams): Promise<Chore> => {
      const previousSnapshot = choresRef.current.find((c) => c.id === params.choreId) ?? null;
      let uploadedPath: string | null = null;

      setMutationError(null);
      setPendingIds((prev) => ({ ...prev, [params.choreId]: true }));

      try {
        const { storagePath } = await uploadChoreProofPhoto({
          householdId: params.householdId,
          choreId: params.choreId,
          base64: params.base64,
          mimeType: params.mimeType,
        });
        uploadedPath = storagePath;

        if (previousSnapshot && isMountedRef.current) {
          const nowMs = Date.now();
          const nowIso = new Date(nowMs).toISOString();
          const expiresIso = new Date(nowMs + 3 * 60 * 60 * 1000).toISOString();
          const optimisticChore: Chore = {
            ...previousSnapshot,
            status: 'awaiting_approval',
            proof_image_url: storagePath,
            proof_uploaded_at: nowIso,
            proof_expires_at: expiresIso,
            updated_at: nowIso,
          };
          setChores((prev) =>
            sortChoresDescending(prev.map((c) => (c.id === params.choreId ? optimisticChore : c)))
          );
        }

        const [coords, household] = await Promise.all([
          sampleCurrentCoordinates(false, 3500),
          householdService.getMyHousehold().catch(() => null),
        ]);
        const geo = coords
          ? {
              lat: coords.latitude,
              lng: coords.longitude,
              isWithinGeofence:
                household?.latitude != null && household?.longitude != null
                  ? evaluateGeofencePresence(
                      coords.latitude,
                      coords.longitude,
                      household.latitude,
                      household.longitude,
                      household.geofence_radius_meters ?? 150
                    ).isWithinGeofence
                  : null,
            }
          : null;

        const updated = await choreService.submitChoreProof(params.choreId, storagePath, geo);
        if (isMountedRef.current) {
          setChores((prev) =>
            sortChoresDescending(prev.map((c) => (c.id === updated.id ? updated : c)))
          );
          setPendingIds((prev) => clearPendingId(prev, params.choreId));
        }
        return updated;
      } catch (err: unknown) {
        if (uploadedPath) {
          await deleteChoreProofPhoto(uploadedPath);
        }
        const message = extractErrorMessage(err, 'Failed to submit photo proof. Please try again.');
        if (isMountedRef.current) {
          if (previousSnapshot) {
            setChores((prev) =>
              sortChoresDescending(
                prev.map((c) => (c.id === params.choreId ? previousSnapshot : c))
              )
            );
          }
          setPendingIds((prev) => clearPendingId(prev, params.choreId));
          setMutationError(message);
        }
        throw new Error(message);
      }
    },
    [choresRef, setChores, setMutationError, setPendingIds]
  );

  const runReviewOptimistic = useCallback(
    async (
      chore: Chore,
      nextStatus: 'approved' | 'rejected',
      fallbackError: string,
      perform: (target: Chore) => Promise<Chore>,
      rejectionReason?: string | null
    ): Promise<Chore> => {
      const target = choresRef.current.find((c) => c.id === chore.id) ?? chore;
      const previousSnapshot = choresRef.current.find((c) => c.id === chore.id) ?? null;
      const updatedIso = new Date().toISOString();

      setMutationError(null);
      setPendingIds((prev) => ({ ...prev, [chore.id]: true }));
      if (previousSnapshot) {
        const optimisticChore: Chore = {
          ...previousSnapshot,
          status: nextStatus,
          proof_image_url: null,
          proof_uploaded_at: null,
          proof_expires_at: null,
          rejection_reason:
            nextStatus === 'rejected'
              ? (rejectionReason?.trim().slice(0, 200) || null)
              : null,
          updated_at: updatedIso,
        };
        setChores((prev) =>
          sortChoresDescending(prev.map((c) => (c.id === chore.id ? optimisticChore : c)))
        );
      }

      try {
        const updated = await perform(target);
        if (isMountedRef.current) {
          setChores((prev) =>
            sortChoresDescending(prev.map((c) => (c.id === updated.id ? updated : c)))
          );
          setPendingIds((prev) => clearPendingId(prev, chore.id));
        }
        return updated;
      } catch (err: unknown) {
        const message = extractErrorMessage(err, fallbackError);
        if (isMountedRef.current) {
          if (previousSnapshot) {
            setChores((prev) =>
              sortChoresDescending(prev.map((c) => (c.id === chore.id ? previousSnapshot : c)))
            );
          }
          setPendingIds((prev) => clearPendingId(prev, chore.id));
          setMutationError(message);
        }
        throw new Error(message);
      }
    },
    [choresRef, setChores, setMutationError, setPendingIds]
  );

  const approveChoreOptimistic = useCallback(
    (chore: Chore) =>
      runReviewOptimistic(
        chore,
        'approved',
        'Failed to approve chore. Changes were rolled back.',
        (target) =>
          choreService.approveChore(target.id, target.proof_image_url)
      ),
    [runReviewOptimistic]
  );

  const rejectChoreOptimistic = useCallback(
    (chore: Chore, reason?: string) =>
      runReviewOptimistic(
        chore,
        'rejected',
        'Failed to reject chore proof. Changes were rolled back.',
        (target) => choreService.rejectChore(target.id, target.proof_image_url, reason),
        reason
      ),
    [runReviewOptimistic]
  );

  return {
    submitChoreProofOptimistic,
    approveChoreOptimistic,
    rejectChoreOptimistic,
  };
}
