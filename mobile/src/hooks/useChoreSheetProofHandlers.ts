import { Dispatch, SetStateAction, useCallback, useState } from 'react';
import { Chore, PendingChoreProof, UserRole } from '../types';
import { isGuardianRole } from '../utils/roleUtils';
import { SubmitChoreProofParams } from './useChoreProofActions';

interface UseChoreSheetProofHandlersParams {
  role: UserRole;
  chore: Chore | null;
  householdId?: string | null;
  setSubmitting: Dispatch<SetStateAction<boolean>>;
  setSubmitError: Dispatch<SetStateAction<string | null>>;
  onSubmitProof?: (params: SubmitChoreProofParams) => Promise<void>;
  onApproveChore?: (chore: Chore) => Promise<void>;
  onRejectChore?: (chore: Chore, reason?: string) => Promise<void>;
  onCancel: () => void;
}

export function useChoreSheetProofHandlers({
  role, chore, householdId, setSubmitting, setSubmitError,
  onSubmitProof, onApproveChore, onRejectChore, onCancel,
}: UseChoreSheetProofHandlersParams) {
  const [pendingProof, setPendingProof] = useState<PendingChoreProof | null>(null);
  const [reviewLoading, setReviewLoading] = useState<'approve' | 'reject' | null>(null);
  const [reviewError, setReviewError] = useState<string | null>(null);

  const resetProofReviewState = useCallback(() => {
    setPendingProof(null);
    setReviewLoading(null);
    setReviewError(null);
  }, []);

  const handleCapturePhoto = useCallback(
    (proof: PendingChoreProof) => {
      setPendingProof(proof);
      setSubmitError(null);
    },
    [setSubmitError]
  );

  const handleSubmitProof = useCallback(async () => {
    if (role !== 'child' || !chore || !householdId || !pendingProof || !onSubmitProof) return;
    setSubmitError(null);
    setSubmitting(true);
    try {
      await onSubmitProof({
        choreId: chore.id,
        householdId,
        base64: pendingProof.base64,
        mimeType: pendingProof.mimeType,
      });
      setPendingProof(null);
      onCancel();
    } catch (err: unknown) {
      const message =
        err instanceof Error && err.message.trim().length > 0
          ? err.message
          : 'Could not upload proof photo. Your attached photo was kept; please try again.';
      setSubmitError(message);
    } finally {
      setSubmitting(false);
    }
  }, [chore, householdId, onCancel, onSubmitProof, pendingProof, role, setSubmitError, setSubmitting]);

  const handleReviewChore = useCallback(
    async (action: 'approve' | 'reject', targetChore: Chore, reason?: string) => {
      if (!isGuardianRole(role)) return;
      if (action === 'approve' && !onApproveChore) return;
      if (action === 'reject' && !onRejectChore) return;
      setReviewError(null);
      setReviewLoading(action);
      try {
        if (action === 'approve' && onApproveChore) {
          await onApproveChore(targetChore);
        } else if (action === 'reject' && onRejectChore) {
          await onRejectChore(targetChore, reason);
        }
        onCancel();
      } catch (err: unknown) {
        const fallback =
          action === 'approve'
            ? 'Could not approve chore. Please try again.'
            : 'Could not reject proof. Please try again.';
        setReviewError(err instanceof Error && err.message.trim().length > 0 ? err.message : fallback);
      } finally {
        setReviewLoading(null);
      }
    },
    [onApproveChore, onCancel, onRejectChore, role]
  );

  const handleApproveChore = useCallback((target: Chore) => handleReviewChore('approve', target), [handleReviewChore]);
  const handleRejectChore = useCallback(
    (target: Chore, reason?: string) => handleReviewChore('reject', target, reason),
    [handleReviewChore]
  );

  return {
    pendingProof,
    reviewLoading,
    reviewError,
    setReviewError,
    resetProofReviewState,
    handleCapturePhoto,
    handleSubmitProof,
    handleApproveChore,
    handleRejectChore,
  };
}
