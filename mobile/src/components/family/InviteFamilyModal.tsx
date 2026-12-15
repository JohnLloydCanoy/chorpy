import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Modal, Share, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { formatCountdown, useHouseholdPin } from '../../hooks/useHouseholdPin';
import { borderRadius, colors, spacing, typography } from '../../theme';
import { UserRole } from '../../types';
import { buildInviteQrPayload, InviteType } from '../../utils/inviteQrUtils';
import { isParentOrCoParent } from '../../utils/roleUtils';
import { ALL_SAFE_AREA_EDGES, getSafeAreaEdgePadding } from '../../utils/statusBarLayout';
import { QrCodeSvg } from '../common/QrCodeSvg';

interface InviteFamilyModalProps {
  visible: boolean;
  householdId: string | null;
  role: UserRole;
  onClose: () => void;
}

export const InviteFamilyModal = React.memo(function InviteFamilyModal({
  visible,
  householdId,
  role,
  onClose,
}: InviteFamilyModalProps) {
  const [inviteTab, setInviteTab] = useState<InviteType>('child');
  const {
    activeHousehold,
    loadError,
    loading,
    remainingSeconds,
    hasActivePin,
    isRegenerating,
    isRegenerateDisabled,
    guardianRemainingSeconds,
    hasActiveGuardianPin,
    isRegeneratingGuardian,
    isRegenerateGuardianDisabled,
    actionError,
    loadHousehold,
    handleRegenerate,
    handleRegenerateGuardian,
  } = useHouseholdPin(householdId, role);

  useEffect(() => {
    if (visible && householdId) {
      void loadHousehold();
    }
  }, [visible, householdId, loadHousehold]);

  const insets = useSafeAreaInsets();
  const backdropPaddingStyle = useMemo(
    () =>
      getSafeAreaEdgePadding(insets, ALL_SAFE_AREA_EDGES, {
        top: spacing.lg,
        bottom: spacing.lg,
        left: spacing.lg,
        right: spacing.lg,
      }),
    [insets]
  );

  const canManageInvites = isParentOrCoParent(role);
  const busy = isRegenerating || isRegeneratingGuardian;
  const activeIsChild = inviteTab === 'child';
  const currentPin = activeIsChild ? activeHousehold?.pairing_pin : activeHousehold?.guardian_pin;
  const currentActive = activeIsChild ? hasActivePin : hasActiveGuardianPin;
  const currentSeconds = activeIsChild ? remainingSeconds : guardianRemainingSeconds;
  const currentBusy = activeIsChild ? isRegenerating : isRegeneratingGuardian;
  const currentRegenerateDisabled = activeIsChild ? isRegenerateDisabled : isRegenerateGuardianDisabled;
  const onRegenerateCurrent = activeIsChild ? handleRegenerate : handleRegenerateGuardian;

  const handleClose = useCallback(() => {
    if (busy) return;
    onClose();
  }, [busy, onClose]);

  const handleShareInvite = useCallback(() => {
    if (!activeHousehold || !currentPin) return;
    const roleLabel = activeIsChild ? 'Child' : 'Co-Parent / Caregiver';
    void Share.share({
      message: `Join "${activeHousehold.name}" on Chorpy as ${roleLabel} using PIN: ${currentPin} (valid for ${formatCountdown(currentSeconds)}).`,
    }).catch(() => {});
  }, [activeHousehold, activeIsChild, currentPin, currentSeconds]);

  const showPopulated =
    !(loading && !activeHousehold) &&
    !(loadError && !activeHousehold) &&
    Boolean(householdId && activeHousehold);

  const pinDisplay = currentBusy ? 'Generating...' : currentActive ? currentPin ?? 'Expired' : 'Expired';
  const validityDisplay = currentBusy
    ? 'Issuing 30:00 window...'
    : currentActive
    ? `${formatCountdown(currentSeconds)} remaining`
    : 'Expired — Regenerate to invite';
  const regenerateLabel = currentActive
    ? `Regenerate in ${formatCountdown(currentSeconds)}`
    : 'Regenerate PIN';

  const qrValue =
    canManageInvites && currentActive && currentPin
      ? buildInviteQrPayload({ type: inviteTab, pin: currentPin })
      : null;

  return (
    <Modal visible={visible} transparent statusBarTranslucent animationType="fade" onRequestClose={handleClose}>
      <View style={[styles.modalBackdrop, backdropPaddingStyle]}>
        <View style={styles.modalCard} accessibilityViewIsModal>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Invite Family</Text>
          </View>

          <View style={styles.modalBody}>
            {loading && !activeHousehold ? (
              <View style={styles.centerState} accessibilityLabel="Loading household details">
                <ActivityIndicator size="small" color={colors.primary} />
                <Text style={styles.stateText}>Loading household details...</Text>
              </View>
            ) : loadError && !activeHousehold ? (
              <View style={styles.stateBlock}>
                <View style={styles.errorBox}>
                  <Text style={styles.errorText}>{loadError}</Text>
                </View>
                <TouchableOpacity style={styles.retryButton} onPress={loadHousehold} activeOpacity={0.8}>
                  <Text style={styles.retryButtonText}>Retry</Text>
                </TouchableOpacity>
              </View>
            ) : !householdId || !activeHousehold ? (
              <View style={styles.stateBlock}>
                <Text style={styles.emptyTitle}>No Household Linked</Text>
                <Text style={styles.stateText}>
                  Join or create a family circle during onboarding to invite family members.
                </Text>
              </View>
            ) : (
              <View style={styles.bodyContent}>
                {canManageInvites ? (
                  <View style={styles.tabRow}>
                    <TouchableOpacity
                      style={[styles.tabChip, activeIsChild && styles.tabChipActive]}
                      onPress={() => setInviteTab('child')}
                      accessibilityRole="button"
                      accessibilityState={{ selected: activeIsChild }}
                    >
                      <Text style={[styles.tabText, activeIsChild && styles.tabTextActive]}>Child PIN</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.tabChip, !activeIsChild && styles.tabChipActive]}
                      onPress={() => setInviteTab('guardian')}
                      accessibilityRole="button"
                      accessibilityState={{ selected: !activeIsChild }}
                    >
                      <Text style={[styles.tabText, !activeIsChild && styles.tabTextActive]}>Guardian PIN</Text>
                    </TouchableOpacity>
                  </View>
                ) : null}

                <View style={styles.infoRow}>
                  <Text style={styles.infoLabel}>Family Name</Text>
                  <Text style={styles.infoValue} numberOfLines={1}>{activeHousehold.name}</Text>
                </View>

                <View style={styles.infoRow}>
                  <Text style={styles.infoLabel}>{activeIsChild ? 'Child PIN' : 'Guardian PIN'}</Text>
                  {canManageInvites ? (
                    <Text style={currentActive || currentBusy ? styles.pinValue : styles.pinExpiredBadge}>
                      {pinDisplay}
                    </Text>
                  ) : (
                    <Text style={styles.mutedBadge}>Parent / Co-Parent Only</Text>
                  )}
                </View>

                {canManageInvites ? (
                  <>
                    <View style={styles.infoRow}>
                      <Text style={styles.infoLabel}>PIN Validity</Text>
                      <Text style={currentActive ? styles.countdownText : styles.expiredText}>
                        {validityDisplay}
                      </Text>
                    </View>
                    {qrValue ? (
                      <View style={styles.qrBlock}>
                        <QrCodeSvg value={qrValue} size={136} />
                        <TouchableOpacity style={styles.shareBtn} onPress={handleShareInvite} activeOpacity={0.85}>
                          <Text style={styles.shareBtnText}>Share Invite PIN</Text>
                        </TouchableOpacity>
                      </View>
                    ) : null}
                  </>
                ) : null}

                {actionError ? (
                  <View style={styles.errorBox}>
                    <Text style={styles.errorText}>{actionError}</Text>
                  </View>
                ) : null}
              </View>
            )}
          </View>

          <View style={styles.actionRow}>
            <TouchableOpacity
              style={[styles.closeButton, showPopulated && canManageInvites && styles.closeButtonSplit, busy && styles.disabledButton]}
              onPress={handleClose}
              disabled={busy}
              activeOpacity={0.8}
              accessibilityRole="button"
            >
              <Text style={styles.closeButtonText}>Close</Text>
            </TouchableOpacity>

            {showPopulated && canManageInvites ? (
              <TouchableOpacity
                style={[styles.regenerateButton, currentRegenerateDisabled && styles.disabledButton]}
                onPress={onRegenerateCurrent}
                disabled={currentRegenerateDisabled}
                activeOpacity={0.8}
                accessibilityRole="button"
              >
                {currentBusy ? (
                  <ActivityIndicator size="small" color={colors.textLight} />
                ) : (
                  <Text style={styles.regenerateButtonText}>{regenerateLabel}</Text>
                )}
              </TouchableOpacity>
            ) : null}
          </View>
        </View>
      </View>
    </Modal>
  );
});

const styles = StyleSheet.create({
  modalBackdrop: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.overlay },
  modalCard: { width: '100%', maxWidth: 420, backgroundColor: colors.surface, borderRadius: borderRadius.lg, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  modalHeader: { paddingHorizontal: spacing.md, paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border, backgroundColor: colors.background },
  modalTitle: { fontSize: typography.fontSizes.lg, fontFamily: typography.fontFamily.mainSemiBold, color: colors.text, textAlign: 'center' },
  modalBody: { padding: spacing.md },
  bodyContent: { gap: spacing.xs },
  tabRow: { flexDirection: 'row', gap: spacing.xs, marginBottom: spacing.xs },
  tabChip: { flex: 1, minHeight: 48, borderRadius: borderRadius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center' },
  tabChipActive: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  tabText: { fontFamily: typography.fontFamily.secondarySemiBold, fontSize: typography.fontSizes.xs, color: colors.textSecondary },
  tabTextActive: { color: colors.primary },
  centerState: { alignItems: 'center', justifyContent: 'center', paddingVertical: spacing.md, gap: spacing.xs },
  stateBlock: { gap: spacing.xs },
  emptyTitle: { fontFamily: typography.fontFamily.mainSemiBold, fontSize: typography.fontSizes.base, color: colors.text },
  stateText: { fontFamily: typography.fontFamily.secondary, fontSize: typography.fontSizes.sm, color: colors.textSecondary, lineHeight: 20 },
  infoRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 2, gap: spacing.sm },
  infoLabel: { fontFamily: typography.fontFamily.secondaryMedium, fontSize: typography.fontSizes.sm, color: colors.textSecondary },
  infoValue: { fontFamily: typography.fontFamily.secondarySemiBold, fontSize: typography.fontSizes.sm, color: colors.text, maxWidth: '60%', textAlign: 'right' },
  pinValue: { fontFamily: typography.fontFamily.secondaryBold, fontSize: typography.fontSizes.sm, color: colors.primary, backgroundColor: colors.primarySoft, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, borderRadius: borderRadius.sm },
  pinExpiredBadge: { fontFamily: typography.fontFamily.secondaryBold, fontSize: typography.fontSizes.sm, color: colors.danger, backgroundColor: colors.dangerSoft, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, borderRadius: borderRadius.sm },
  mutedBadge: { fontFamily: typography.fontFamily.secondarySemiBold, fontSize: typography.fontSizes.xs, color: colors.textSecondary, backgroundColor: colors.background, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, borderRadius: borderRadius.sm, borderWidth: 1, borderColor: colors.border },
  countdownText: { fontFamily: typography.fontFamily.secondarySemiBold, fontSize: typography.fontSizes.xs, color: colors.primary },
  expiredText: { fontFamily: typography.fontFamily.secondarySemiBold, fontSize: typography.fontSizes.xs, color: colors.danger, textAlign: 'right', flexShrink: 1 },
  qrBlock: { alignItems: 'center', gap: spacing.sm, marginTop: spacing.xs },
  shareBtn: { width: '100%', minHeight: 48, borderRadius: borderRadius.md, borderWidth: 1, borderColor: colors.primary, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  shareBtnText: { fontFamily: typography.fontFamily.secondaryBold, fontSize: typography.fontSizes.sm, color: colors.primary },
  errorBox: { marginTop: spacing.xs, backgroundColor: colors.dangerSoft, borderWidth: 1, borderColor: colors.dangerBorder, borderRadius: borderRadius.sm, padding: spacing.sm },
  errorText: { fontFamily: typography.fontFamily.secondaryMedium, fontSize: typography.fontSizes.xs, color: colors.danger },
  retryButton: { marginTop: spacing.sm, minHeight: 48, borderRadius: borderRadius.md, borderWidth: 1, borderColor: colors.primary, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md },
  retryButtonText: { fontFamily: typography.fontFamily.secondarySemiBold, fontSize: typography.fontSizes.sm, color: colors.primary },
  actionRow: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.background },
  closeButton: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md },
  closeButtonSplit: { borderRightWidth: 1, borderRightColor: colors.border },
  closeButtonText: { fontSize: typography.fontSizes.sm, fontFamily: typography.fontFamily.secondarySemiBold, color: colors.textSecondary },
  regenerateButton: { flex: 2, minHeight: 48, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary, paddingHorizontal: spacing.md },
  regenerateButtonText: { fontSize: typography.fontSizes.sm, fontFamily: typography.fontFamily.secondaryBold, color: colors.textLight },
  disabledButton: { opacity: 0.6 },
});
