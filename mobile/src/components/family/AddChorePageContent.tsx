import React, { useCallback, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SubmitChoreProofParams } from '../../hooks/useChoreProofActions';
import { useChoreSheetProofHandlers } from '../../hooks/useChoreSheetProofHandlers';
import { ChoreSheetMode } from '../../hooks/useChoreSheetState';
import { CreateChoreParams, UpdateChoreParams } from '../../services/choreService';
import { borderRadius, colors, spacing, typography } from '../../theme';
import { Chore, ChoreLockMode, Profile, UserRole } from '../../types';
import {
  ChoreScheduleState,
  createDefaultChoreSchedule,
  createScheduleFromChore,
  validateChoreSchedule,
} from '../../utils/choreScheduleUtils';
import { findDuplicateChores } from '../../utils/choreDedupeUtils';
import { isGuardianRole, isParentOrCoParent } from '../../utils/roleUtils';
import { SlideUpPage } from '../common/SlideUpPage';
import { ChoreDetailReadOnlyBody } from './ChoreDetailReadOnlyBody';
import { ChoreFormBody } from './ChoreFormBody';
import { ChoreSheetFooter } from './ChoreSheetFooter';

export interface AddChoreFormProps {
  visible: boolean;
  mode?: ChoreSheetMode;
  role?: UserRole;
  chore?: Chore | null;
  assignedLabel?: string;
  initialScheduledAt?: Date | null;
  openSessionKey?: number;
  householdId?: string | null;
  childMembers: Profile[];
  membersLoading: boolean;
  membersError: string | null;
  onRetryMembers: () => void;
  onSubmitChore?: (params: CreateChoreParams) => Promise<void>;
  onUpdateChore?: (params: UpdateChoreParams) => Promise<void>;
  onDeleteChore?: (chore: Chore) => Promise<void>;
  onSubmitProof?: (params: SubmitChoreProofParams) => Promise<void>;
  onApproveChore?: (chore: Chore) => Promise<void>;
  onRejectChore?: (chore: Chore, reason?: string) => Promise<void>;
  existingChores?: Chore[];
  onCancel: () => void;
}

function sanitizeText(value: string): string {
  return value.replace(/\0/g, '').replace(/<[^>]*>/g, '').trim();
}

export const AddChorePageContent = React.memo(function AddChorePageContent({
  visible, mode = 'create', role = 'parent', chore = null, assignedLabel,
  initialScheduledAt, openSessionKey, householdId, childMembers, membersLoading,
  membersError, onRetryMembers, onSubmitChore, onUpdateChore, onDeleteChore,
  onSubmitProof, onApproveChore, onRejectChore, existingChores, onCancel,
}: AddChoreFormProps) {
  const resolvedMode: ChoreSheetMode = !isParentOrCoParent(role) || chore?.status === 'approved' ? 'view' : mode;
  const isEditMode = resolvedMode === 'edit' && Boolean(chore);

  const [title, setTitle] = useState(() => (isEditMode && chore ? chore.title : ''));
  const [description, setDescription] = useState(() => (isEditMode && chore ? chore.description ?? '' : ''));
  const [selectedChildId, setSelectedChildId] = useState(() => (isEditMode && chore ? chore.assigned_child_id : ''));
  const [schedule, setSchedule] = useState<ChoreScheduleState>(() =>
    isEditMode && chore ? createScheduleFromChore(chore) : createDefaultChoreSchedule(initialScheduledAt ?? undefined)
  );
  const [scheduleTouched, setScheduleTouched] = useState(false);
  const [prevVisible, setPrevVisible] = useState(visible);
  const [prevSessionKey, setPrevSessionKey] = useState(openSessionKey);
  const [prevChoreId, setPrevChoreId] = useState<string | null>(chore?.id ?? null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [scheduleError, setScheduleError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const {
    pendingProof, reviewLoading, reviewError, setReviewError,
    resetProofReviewState, handleCapturePhoto, handleSubmitProof,
    handleApproveChore, handleRejectChore,
  } = useChoreSheetProofHandlers({
    role, chore, householdId, setSubmitting, setSubmitError,
    onSubmitProof, onApproveChore, onRejectChore, onCancel,
  });

  const currentChoreId = chore?.id ?? null;
  if (visible !== prevVisible || openSessionKey !== prevSessionKey || currentChoreId !== prevChoreId) {
    setPrevVisible(visible);
    setPrevSessionKey(openSessionKey);
    setPrevChoreId(currentChoreId);
    resetProofReviewState();
    if (visible) {
      setTitle(isEditMode && chore ? chore.title : '');
      setDescription(isEditMode && chore ? chore.description ?? '' : '');
      setSelectedChildId(isEditMode && chore ? chore.assigned_child_id : '');
      setSchedule(
        isEditMode && chore ? createScheduleFromChore(chore) : createDefaultChoreSchedule(initialScheduledAt ?? undefined)
      );
      setScheduleTouched(false);
      setFieldError(null);
      setScheduleError(null);
      setSubmitError(null);
    }
  }

  const effectiveSelectedChildId = useMemo(() => {
    if (selectedChildId && childMembers.some((m) => m.id === selectedChildId)) return selectedChildId;
    if (membersLoading && selectedChildId) return selectedChildId;
    return childMembers[0]?.id ?? '';
  }, [childMembers, membersLoading, selectedChildId]);

  const handleSelectChild = useCallback((id: string) => {
    setSelectedChildId(id);
    setFieldError(null);
  }, []);

  const handleTitleChange = useCallback((text: string) => {
    setTitle(text);
    setFieldError((prev) => (prev ? null : prev));
  }, []);

  const handleScheduleChange = useCallback(
    (scheduledAt: Date, lockAt: Date, lockMode: ChoreLockMode) => {
      setSchedule({ scheduledAt, lockAt, lockMode });
      setScheduleTouched(true);
      setScheduleError(null);
    },
    []
  );

  const handleCancel = useCallback(() => {
    if (submitting || deleting || reviewLoading) return;
    setFieldError(null);
    setScheduleError(null);
    setSubmitError(null);
    setReviewError(null);
    onCancel();
  }, [deleting, onCancel, reviewLoading, setReviewError, submitting]);

  const duplicateMatches = useMemo(
    () =>
      findDuplicateChores(
        title,
        effectiveSelectedChildId,
        existingChores ?? [],
        isEditMode ? chore?.id : null
      ),
    [chore?.id, effectiveSelectedChildId, existingChores, isEditMode, title]
  );

  const handleDelete = useCallback(async () => {
    if (!isParentOrCoParent(role) || !isEditMode || !chore || !onDeleteChore || submitting || deleting) return;
    setSubmitError(null);
    setDeleting(true);
    try {
      await onDeleteChore(chore);
      onCancel();
    } catch (err: unknown) {
      const message =
        err instanceof Error && err.message.trim().length > 0
          ? err.message
          : 'Could not delete chore. Please try again.';
      setSubmitError(message);
    } finally {
      setDeleting(false);
    }
  }, [chore, deleting, isEditMode, onCancel, onDeleteChore, role, submitting]);

  const handleSave = useCallback(async () => {
    if (!isParentOrCoParent(role)) return;
    if (!householdId) { setSubmitError('No household linked to your profile yet.'); return; }
    const cleanTitle = sanitizeText(title);
    const cleanDescription = sanitizeText(description);
    if (!cleanTitle) { setFieldError('Chore title is required.'); return; }
    if (cleanTitle.length > 100) { setFieldError('Chore title must be 100 characters or fewer.'); return; }
    if (!effectiveSelectedChildId) { setFieldError('Please select a child to assign this chore.'); return; }

    const timingError = validateChoreSchedule(schedule.scheduledAt, schedule.lockAt, schedule.lockMode);
    if (timingError) { setScheduleError(timingError); return; }

    setFieldError(null);
    setScheduleError(null);
    setSubmitError(null);
    setSubmitting(true);

    try {
      const now = new Date();
      const shouldSnapImmediate = schedule.lockMode === 'immediate' && (!isEditMode || scheduleTouched);
      const effectiveScheduled = shouldSnapImmediate ? now : schedule.scheduledAt;
      const effectiveLock = shouldSnapImmediate ? now : schedule.lockAt;

      if (isEditMode && chore && onUpdateChore) {
        await onUpdateChore({
          choreId: chore.id, householdId, assignedChildId: effectiveSelectedChildId,
          title: cleanTitle, description: cleanDescription || null,
          scheduledAt: effectiveScheduled.toISOString(), lockAt: effectiveLock.toISOString(), lockMode: schedule.lockMode,
        });
      } else if (onSubmitChore) {
        await onSubmitChore({
          householdId, assignedChildId: effectiveSelectedChildId,
          title: cleanTitle, description: cleanDescription || undefined,
          scheduledAt: effectiveScheduled.toISOString(), lockAt: effectiveLock.toISOString(), lockMode: schedule.lockMode,
        });
        setTitle('');
        setDescription('');
      }
      onCancel();
    } catch (err: unknown) {
      const message =
        err instanceof Error && err.message.trim().length > 0
          ? err.message
          : 'Could not save chore. Your inputs were kept; please try again.';
      setSubmitError(message);
    } finally {
      setSubmitting(false);
    }
  }, [
    role, householdId, title, description, effectiveSelectedChildId, schedule,
    isEditMode, scheduleTouched, chore, onUpdateChore, onSubmitChore, onCancel,
  ]);

  const pageTitle = resolvedMode === 'view' ? 'Chore Details' : isEditMode ? 'Edit Household Chore' : 'Add Household Chore';
  const saveLabel = isEditMode ? 'Save Changes' : 'Save Chore';
  const canReviewProof = Boolean(
    resolvedMode === 'view' &&
      isGuardianRole(role) &&
      chore &&
      (chore.proof_image_url || chore.status === 'awaiting_approval') &&
      (onApproveChore || onRejectChore)
  );

  const canSubmitProof = Boolean(
    resolvedMode === 'view' && chore && (chore.status === 'pending' || chore.status === 'rejected') && onSubmitProof
  );

  const footerNode = (
    <ChoreSheetFooter
      resolvedMode={resolvedMode}
      householdId={householdId}
      saveLabel={saveLabel}
      submitting={submitting || deleting}
      reviewBusy={Boolean(reviewLoading)}
      hasChildMembers={childMembers.length > 0}
      canSubmitProof={canSubmitProof}
      hasPendingProof={Boolean(pendingProof)}
      canDelete={Boolean(isEditMode && chore && onDeleteChore)}
      deleting={deleting}
      onSave={handleSave}
      onDelete={handleDelete}
      onSubmitProof={handleSubmitProof}
      onCancel={handleCancel}
    />
  );

  return (
    <SlideUpPage visible={visible} title={pageTitle} onClose={handleCancel} disableClose={submitting || deleting || Boolean(reviewLoading)} footer={footerNode}>
      {resolvedMode === 'view' && chore ? (
        <ChoreDetailReadOnlyBody
          role={role}
          chore={chore}
          assignedLabel={assignedLabel || 'Assigned Child'}
          pendingProof={pendingProof}
          onCapturePhoto={handleCapturePhoto}
          submitting={submitting}
          submitError={submitError}
          onApproveChore={canReviewProof ? handleApproveChore : undefined}
          onRejectChore={canReviewProof ? handleRejectChore : undefined}
          reviewLoading={reviewLoading}
          reviewError={reviewError}
        />
      ) : !householdId ? (
        <View style={styles.unlinkedContainer}>
          <View style={styles.unlinkedCard}>
            <Text style={styles.noticeTitle}>No Household Linked</Text>
            <Text style={styles.noticeText}>Create or join a family circle in Settings before assigning household chores.</Text>
          </View>
        </View>
      ) : (
        <ChoreFormBody
          isEditMode={isEditMode} chore={chore} status={chore?.status} title={title} description={description}
          selectedChildId={effectiveSelectedChildId} scheduledAt={schedule.scheduledAt}
          lockAt={schedule.lockAt} lockMode={schedule.lockMode} childMembers={childMembers}
          membersLoading={membersLoading} membersError={membersError} submitting={submitting || deleting}
          reviewLoading={reviewLoading} reviewError={reviewError}
          duplicateMatches={duplicateMatches}
          fieldError={fieldError} scheduleError={scheduleError} submitError={submitError}
          onChangeTitle={handleTitleChange} onChangeDescription={setDescription}
          onSelectChild={handleSelectChild} onRetryMembers={onRetryMembers} onChangeSchedule={handleScheduleChange}
          onApproveChore={onApproveChore ? handleApproveChore : undefined}
          onRejectChore={onRejectChore ? handleRejectChore : undefined}
        />
      )}
    </SlideUpPage>
  );
});

const styles = StyleSheet.create({
  unlinkedContainer: { flex: 1, padding: spacing.md, justifyContent: 'center', alignItems: 'center' },
  unlinkedCard: { width: '100%', maxWidth: 440, backgroundColor: colors.surface, borderRadius: borderRadius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.lg, gap: spacing.xs },
  noticeTitle: { fontSize: typography.fontSizes.lg, fontFamily: typography.fontFamily.mainSemiBold, color: colors.primary },
  noticeText: { fontSize: typography.fontSizes.sm, fontFamily: typography.fontFamily.secondary, color: colors.textSecondary, lineHeight: 20 },
});
