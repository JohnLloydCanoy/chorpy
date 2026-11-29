import React from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { ChoreSheetMode } from '../../hooks/useChoreSheetState';
import { borderRadius, colors, spacing, typography } from '../../theme';

export interface ChoreSheetFooterProps {
  resolvedMode: ChoreSheetMode;
  householdId?: string | null;
  saveLabel: string;
  submitting: boolean;
  reviewBusy: boolean;
  hasChildMembers: boolean;
  canSubmitProof: boolean;
  hasPendingProof: boolean;
  onSave: () => void;
  onSubmitProof: () => void;
  onCancel: () => void;
}

export const ChoreSheetFooter = React.memo(function ChoreSheetFooter({
  resolvedMode, householdId, saveLabel, submitting, reviewBusy,
  hasChildMembers, canSubmitProof, hasPendingProof,
  onSave, onSubmitProof, onCancel,
}: ChoreSheetFooterProps) {
  if (resolvedMode === 'view') {
    const proofDisabled = !hasPendingProof || submitting;
    return (
      <View style={styles.footerRow}>
        {canSubmitProof ? (
          <TouchableOpacity
            style={[styles.primaryButton, styles.flexButton, proofDisabled && styles.disabledButton]}
            onPress={onSubmitProof}
            disabled={proofDisabled}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel="Submit proof"
          >
            {submitting ? (
              <ActivityIndicator size="small" color={colors.textLight} />
            ) : (
              <Text style={styles.primaryText}>Submit Proof</Text>
            )}
          </TouchableOpacity>
        ) : null}
        <TouchableOpacity
          style={[styles.closeButton, canSubmitProof && styles.secondaryFlexButton, submitting && styles.disabledButton]}
          onPress={onCancel}
          disabled={submitting}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel="Close chore details"
        >
          <Text style={styles.closeText}>Close</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (!householdId) return null;

  const saveDisabled = submitting || reviewBusy || !hasChildMembers;
  return (
    <View style={styles.footerRow}>
      <TouchableOpacity
        style={[styles.primaryButton, saveDisabled && styles.disabledButton]}
        onPress={onSave}
        disabled={saveDisabled}
        activeOpacity={0.85}
        accessibilityRole="button"
        accessibilityLabel={saveLabel}
      >
        {submitting ? (
          <ActivityIndicator size="small" color={colors.textLight} />
        ) : (
          <Text style={styles.primaryText}>{saveLabel}</Text>
        )}
      </TouchableOpacity>
    </View>
  );
});

const styles = StyleSheet.create({
  footerRow: { width: '100%', maxWidth: 640, alignSelf: 'center', flexDirection: 'row', gap: spacing.sm },
  flexButton: { flex: 1 },
  secondaryFlexButton: { minWidth: 110, width: undefined },
  primaryButton: { width: '100%', minHeight: 48, backgroundColor: colors.primary, borderRadius: borderRadius.md, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md },
  primaryText: { fontSize: typography.fontSizes.base, fontFamily: typography.fontFamily.secondaryBold, color: colors.textLight },
  closeButton: { width: '100%', minHeight: 48, backgroundColor: colors.primarySoft, borderWidth: 1, borderColor: colors.primary, borderRadius: borderRadius.md, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md },
  closeText: { fontSize: typography.fontSizes.base, fontFamily: typography.fontFamily.secondaryBold, color: colors.primary },
  disabledButton: { opacity: 0.5 },
});
