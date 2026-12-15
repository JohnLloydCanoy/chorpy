import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Image, Linking, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useCameraPermissions } from 'expo-camera';
import { borderRadius, colors, spacing, typography } from '../../theme';
import { Chore, PendingChoreProof, UserRole } from '../../types';
import { getChoreProofRemainingLabel } from '../../services/choreProofStorageService';
import { deviceService } from '../../services/deviceService';
import { formatAuditTimestamp } from '../../utils/meritUtils';
import { isGuardianRole } from '../../utils/roleUtils';
import { ChoreProofCameraModal } from './ChoreProofCameraModal';
import { ChoreProofPreview } from './ChoreProofPreview';

export interface ChoreProofSectionProps {
  role: UserRole;
  chore: Chore;
  pendingProof?: PendingChoreProof | null;
  onCapturePhoto?: (proof: PendingChoreProof) => void;
  submitting?: boolean;
  submitError?: string | null;
  onApproveChore?: (chore: Chore) => Promise<void>;
  onRejectChore?: (chore: Chore, reason?: string) => Promise<void>;
  reviewLoading?: 'approve' | 'reject' | null;
  reviewError?: string | null;
}

const REJECTION_PRESETS = [
  'Blurry photo',
  'Not fully finished',
  'Wrong area / item',
  'Too dark to see',
] as const;

export const ChoreProofSection = React.memo(function ChoreProofSection({
  role, chore, pendingProof, onCapturePhoto, submitting = false,
  submitError, onApproveChore, onRejectChore, reviewLoading = null, reviewError,
}: ChoreProofSectionProps) {
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraDeniedPermanently, setCameraDeniedPermanently] = useState(false);
  const [showRejectComposer, setShowRejectComposer] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [deviceName, setDeviceName] = useState<string | null>(null);

  const isGuardian = isGuardianRole(role);
  const shouldLoadSigned = Boolean(
    chore.proof_image_url && (isGuardian || chore.status === 'awaiting_approval')
  );
  const ttlLabel = getChoreProofRemainingLabel(chore.proof_expires_at);

  useEffect(() => {
    if (!isGuardian || !chore.proof_image_url || !chore.assigned_child_id) {
      return;
    }
    let active = true;
    void deviceService
      .getDeviceByChildId(chore.assigned_child_id)
      .then((device) => {
        if (active) {
          setDeviceName(device?.device_name?.trim() || null);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [chore.assigned_child_id, chore.proof_image_url, isGuardian]);

  const handleCapturePhoto = useCallback(async () => {
    if (!onCapturePhoto || submitting) return;
    setCameraError(null);
    if (!cameraPermission?.granted) {
      const res = await requestCameraPermission();
      if (!res.granted) {
        setCameraDeniedPermanently(!res.canAskAgain);
        setCameraError('Camera permission is required to capture chore proof. Please enable camera access.');
        return;
      }
    }
    setCameraDeniedPermanently(false);
    setCameraOpen(true);
  }, [cameraPermission?.granted, onCapturePhoto, requestCameraPermission, submitting]);

  const handlePhotoCaptured = useCallback(
    (proof: PendingChoreProof) => {
      setCameraOpen(false);
      onCapturePhoto?.(proof);
    },
    [onCapturePhoto]
  );

  const handleApprove = useCallback(() => {
    if (onApproveChore && !reviewLoading && !submitting) void onApproveChore(chore);
  }, [chore, onApproveChore, reviewLoading, submitting]);

  const handleOpenRejectComposer = useCallback(() => {
    if (!reviewLoading && !submitting) {
      setShowRejectComposer(true);
    }
  }, [reviewLoading, submitting]);

  const handleCancelReject = useCallback(() => {
    setShowRejectComposer(false);
    setRejectReason('');
  }, []);

  const handleConfirmReject = useCallback(() => {
    if (onRejectChore && !reviewLoading && !submitting) {
      void onRejectChore(chore, rejectReason.trim() || undefined);
    }
  }, [chore, onRejectChore, rejectReason, reviewLoading, submitting]);

  if (isGuardian && !chore.proof_image_url && chore.status !== 'awaiting_approval') {
    return null;
  }

  const showChildCapture = role === 'child' && (chore.status === 'pending' || chore.status === 'rejected');
  const busy = submitting || Boolean(reviewLoading);

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <Text style={styles.sectionLabel}>{isGuardian ? 'Photo Proof Review' : 'Photo Proof'}</Text>
        {ttlLabel && shouldLoadSigned ? (
          <View style={styles.ttlBadge}>
            <Text style={styles.ttlBadgeText}>{ttlLabel}</Text>
          </View>
        ) : null}
      </View>

      {role === 'child' && chore.status === 'rejected' ? (
        <View style={styles.rejectedNotice}>
          <Text style={styles.rejectedNoticeText}>
            {chore.rejection_reason?.trim()
              ? `Parent feedback: "${chore.rejection_reason.trim()}" — please retake and submit a new photo.`
              : 'Your parent asked for another photo. Please retake and submit a clearer picture.'}
          </Text>
        </View>
      ) : null}

      {showChildCapture ? (
        <View style={styles.captureBlock}>
          {pendingProof ? (
            <View style={styles.previewBlock}>
              <Image source={{ uri: pendingProof.uri }} style={styles.proofImage} resizeMode="cover" />
              <Text style={styles.attachedCaption}>Attached — tap Submit below to send</Text>
            </View>
          ) : (
            <Text style={styles.mutedText}>Take a photo of your finished chore so your parent can review it.</Text>
          )}
          <TouchableOpacity
            style={[styles.cameraButton, busy && styles.disabledButton]}
            onPress={() => void handleCapturePhoto()}
            disabled={busy}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel={pendingProof ? 'Retake photo proof' : 'Take photo proof'}
          >
            <Text style={styles.cameraButtonText}>{pendingProof ? 'Retake Photo' : 'Take Photo Proof'}</Text>
          </TouchableOpacity>
          <ChoreProofCameraModal
            visible={cameraOpen}
            onClose={() => setCameraOpen(false)}
            onPhotoCaptured={handlePhotoCaptured}
          />
          {cameraError ? <Text style={styles.errorText}>{cameraError}</Text> : null}
          {cameraDeniedPermanently ? (
            <TouchableOpacity
              style={styles.settingsButton}
              onPress={() => void Linking.openSettings()}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityLabel="Open app settings to enable camera"
            >
              <Text style={styles.settingsButtonText}>Open App Settings</Text>
            </TouchableOpacity>
          ) : null}
          {submitError ? <Text style={styles.errorText}>{submitError}</Text> : null}
        </View>
      ) : null}

      {role === 'child' && chore.status === 'awaiting_approval' ? (
        <View style={styles.captureBlock}>
          <ChoreProofPreview
            proofImageUrl={chore.proof_image_url}
            proofExpiresAt={chore.proof_expires_at}
            ttlLabel={ttlLabel}
          />
          <Text style={styles.mutedText}>Submitted for review. Waiting for parent approval.</Text>
        </View>
      ) : null}

      {isGuardian ? (
        <View style={styles.captureBlock}>
          <ChoreProofPreview
            proofImageUrl={chore.proof_image_url}
            proofExpiresAt={chore.proof_expires_at}
            ttlLabel={ttlLabel}
          />
          {chore.proof_uploaded_at || deviceName ? (
            <View style={styles.telemetryRow}>
              {chore.proof_uploaded_at ? (
                <View style={styles.telemetryPill}>
                  <Text style={styles.telemetryText}>
                    {`Submitted ${formatAuditTimestamp(chore.proof_uploaded_at)}`}
                  </Text>
                </View>
              ) : null}
              {deviceName ? (
                <View style={styles.telemetryPill}>
                  <Text style={styles.telemetryText}>{`Device: ${deviceName}`}</Text>
                </View>
              ) : null}
            </View>
          ) : null}
          {chore.is_within_geofence != null ? (
            <View
              style={[
                styles.geofencePill,
                chore.is_within_geofence ? styles.geofenceOk : styles.geofenceOutside,
              ]}
            >
              <Text
                style={[
                  styles.geofenceText,
                  chore.is_within_geofence ? styles.geofenceOkText : styles.geofenceOutsideText,
                ]}
              >
                {chore.is_within_geofence
                  ? 'Location Verified: At Home'
                  : 'Location Warning: Outside Home Zone'}
              </Text>
            </View>
          ) : null}
          <Text style={styles.expiryNotice}>Proof photos expire automatically and are deleted after 3 hours.</Text>
          {reviewError ? <Text style={styles.errorText}>{reviewError}</Text> : null}
          {showRejectComposer ? (
            <View style={styles.rejectComposer}>
              <Text style={styles.rejectComposerTitle}>Reason for rejecting (optional)</Text>
              <View style={styles.presetGrid}>
                {REJECTION_PRESETS.map((preset) => {
                  const selected = rejectReason === preset;
                  return (
                    <TouchableOpacity
                      key={preset}
                      style={[styles.presetChip, selected && styles.presetChipSelected]}
                      onPress={() => setRejectReason(selected ? '' : preset)}
                      disabled={busy}
                      accessibilityRole="button"
                      accessibilityLabel={`Select rejection reason: ${preset}`}
                    >
                      <Text style={[styles.presetChipText, selected && styles.presetChipTextSelected]}>
                        {preset}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              <TextInput
                style={styles.rejectInput}
                value={rejectReason}
                onChangeText={setRejectReason}
                placeholder="Or write a short note for your child..."
                placeholderTextColor={colors.textMuted}
                maxLength={200}
                editable={!busy}
                accessibilityLabel="Rejection reason note"
              />
              <View style={styles.reviewActionsRow}>
                <TouchableOpacity
                  style={[styles.cancelRejectButton, busy && styles.disabledButton]}
                  onPress={handleCancelReject}
                  disabled={busy}
                  activeOpacity={0.85}
                  accessibilityRole="button"
                  accessibilityLabel="Cancel rejection"
                >
                  <Text style={styles.cancelRejectText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.rejectButton, busy && styles.disabledButton]}
                  onPress={handleConfirmReject}
                  disabled={busy}
                  activeOpacity={0.85}
                  accessibilityRole="button"
                  accessibilityLabel="Confirm reject chore proof"
                >
                  {reviewLoading === 'reject' ? (
                    <ActivityIndicator size="small" color={colors.textLight} />
                  ) : (
                    <Text style={styles.actionButtonText}>Confirm Reject</Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            <View style={styles.reviewActionsRow}>
              <TouchableOpacity
                style={[styles.rejectButton, busy && styles.disabledButton]}
                onPress={handleOpenRejectComposer}
                disabled={busy}
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityLabel="Reject chore proof"
              >
                <Text style={styles.actionButtonText}>Reject</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.approveButton, busy && styles.disabledButton]}
                onPress={handleApprove}
                disabled={busy}
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityLabel="Approve chore and remove from active list"
              >
                {reviewLoading === 'approve' ? (
                  <ActivityIndicator size="small" color={colors.textLight} />
                ) : (
                  <Text style={styles.actionButtonText}>Approve</Text>
                )}
              </TouchableOpacity>
            </View>
          )}
        </View>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: borderRadius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.md, gap: spacing.sm, marginBottom: spacing.sm },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  sectionLabel: { fontSize: typography.fontSizes.sm, fontFamily: typography.fontFamily.secondaryBold, color: colors.primary },
  ttlBadge: { backgroundColor: colors.secondarySoft, borderRadius: borderRadius.sm, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs },
  ttlBadgeText: { fontSize: typography.fontSizes.xs, fontFamily: typography.fontFamily.secondaryBold, color: colors.primary },
  rejectedNotice: { backgroundColor: colors.dangerSoft, borderWidth: 1, borderColor: colors.dangerBorder, borderRadius: borderRadius.md, padding: spacing.sm },
  rejectedNoticeText: { fontSize: typography.fontSizes.xs, fontFamily: typography.fontFamily.secondarySemiBold, color: colors.danger },
  captureBlock: { gap: spacing.sm },
  previewBlock: { gap: spacing.xs },
  proofImage: { width: '100%', height: 220, borderRadius: borderRadius.md, backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border },
  attachedCaption: { fontSize: typography.fontSizes.xs, fontFamily: typography.fontFamily.secondarySemiBold, color: colors.success },
  expiryNotice: { fontSize: typography.fontSizes.xs, fontFamily: typography.fontFamily.secondary, color: colors.textSecondary },
  mutedText: { fontSize: typography.fontSizes.xs, fontFamily: typography.fontFamily.secondary, color: colors.textSecondary, lineHeight: 18 },
  cameraButton: { minHeight: 48, borderRadius: borderRadius.md, borderWidth: 1, borderColor: colors.primary, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md },
  cameraButtonText: { fontSize: typography.fontSizes.base, fontFamily: typography.fontFamily.secondaryBold, color: colors.primary },
  settingsButton: { minHeight: 48, borderRadius: borderRadius.md, borderWidth: 1, borderColor: colors.dangerBorder, backgroundColor: colors.dangerSoft, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md },
  settingsButtonText: { fontSize: typography.fontSizes.sm, fontFamily: typography.fontFamily.secondaryBold, color: colors.danger },
  reviewActionsRow: { flexDirection: 'row', gap: spacing.sm },
  approveButton: { flex: 1, minHeight: 48, borderRadius: borderRadius.md, backgroundColor: colors.success, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md },
  rejectButton: { flex: 1, minHeight: 48, borderRadius: borderRadius.md, backgroundColor: colors.danger, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md },
  actionButtonText: { fontSize: typography.fontSizes.base, fontFamily: typography.fontFamily.secondaryBold, color: colors.textLight },
  rejectComposer: { gap: spacing.sm, paddingTop: spacing.xs, borderTopWidth: 1, borderTopColor: colors.border },
  rejectComposerTitle: { fontSize: typography.fontSizes.xs, fontFamily: typography.fontFamily.secondaryBold, color: colors.primary },
  presetGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  presetChip: { minHeight: 48, paddingHorizontal: spacing.sm, borderRadius: borderRadius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center' },
  presetChipSelected: { borderColor: colors.danger, backgroundColor: colors.dangerSoft },
  presetChipText: { fontSize: typography.fontSizes.xs, fontFamily: typography.fontFamily.secondarySemiBold, color: colors.textSecondary },
  presetChipTextSelected: { color: colors.danger },
  rejectInput: { minHeight: 48, borderRadius: borderRadius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.background, paddingHorizontal: spacing.md, fontSize: typography.fontSizes.sm, fontFamily: typography.fontFamily.secondary, color: colors.text },
  cancelRejectButton: { flex: 1, minHeight: 48, borderRadius: borderRadius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md },
  cancelRejectText: { fontSize: typography.fontSizes.base, fontFamily: typography.fontFamily.secondarySemiBold, color: colors.primary },
  geofencePill: { alignSelf: 'flex-start', borderRadius: borderRadius.sm, borderWidth: 1, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs },
  geofenceOk: { backgroundColor: colors.successSoft, borderColor: colors.success },
  geofenceOutside: { backgroundColor: colors.warningSoft, borderColor: colors.warning },
  geofenceText: { fontSize: typography.fontSizes.xs, fontFamily: typography.fontFamily.secondaryBold },
  geofenceOkText: { color: colors.success },
  geofenceOutsideText: { color: colors.text },
  telemetryRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  telemetryPill: { backgroundColor: colors.primarySoft, borderRadius: borderRadius.sm, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs },
  telemetryText: { fontSize: typography.fontSizes.xs, fontFamily: typography.fontFamily.secondarySemiBold, color: colors.primary },
  errorText: { fontSize: typography.fontSizes.xs, fontFamily: typography.fontFamily.secondaryMedium, color: colors.danger },
  disabledButton: { opacity: 0.5 },
});
