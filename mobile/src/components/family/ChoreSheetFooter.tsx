import React, { useState } from 'react';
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
  canDelete?: boolean;
  deleting?: boolean;
  onSave: () => void;
  onDelete?: () => void;
  onSubmitProof: () => void;
  onCancel: () => void;
}

export const ChoreSheetFooter = React.memo(function ChoreSheetFooter({
  resolvedMode, householdId, saveLabel, submitting, reviewBusy,
  hasChildMembers, canSubmitProof, hasPendingProof, canDelete = false,
  deleting = false, onSave, onDelete, onSubmitProof, onCancel,
}: ChoreSheetFooterProps) {
  const [confirmingDelete, setConfirmingDelete] = useState(false);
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

  const saveDisabled = submitting || deleting || reviewBusy || !hasChildMembers;
  const deleteBusy = submitting || deleting || reviewBusy;

  if (canDelete && confirmingDelete) {
    return (
      <View style={styles.footerRow}>
        <TouchableOpacity
          style={[styles.closeButton, styles.flexButton, deleteBusy && styles.disabledButton]}
          onPress={() => setConfirmingDelete(false)}
          disabled={deleteBusy}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel="Cancel chore deletion"
        >
          <Text style={styles.closeText}>Cancel</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.confirmDeleteButton, styles.flexButton, deleteBusy && styles.disabledButton]}
          onPress={() => {
            setConfirmingDelete(false);
            onDelete?.();
          }}
          disabled={deleteBusy}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel="Confirm delete chore"
        >
          {deleting ? (
            <ActivityIndicator size="small" color={colors.textLight} />
          ) : (
            <Text style={styles.primaryText}>Confirm Delete</Text>
          )}
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.footerRow}>
      {canDelete ? (
        <TouchableOpacity
          style={[styles.deleteButton, deleteBusy && styles.disabledButton]}
          onPress={() => setConfirmingDelete(true)}
          disabled={deleteBusy}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel="Delete chore"
        >
          <Text style={styles.deleteText}>Delete</Text>
        </TouchableOpacity>
      ) : null}
      <TouchableOpacity
        style={[
          styles.primaryButton,
          canDelete && styles.flexButton,
          saveDisabled && styles.disabledButton,
        ]}
        onPress={onSave}
        disabled={saveDisabled}
        activeOpacity={0.85}
        accessibilityRole="button"
        accessibilityLabel={saveLabel}
      >
        {submitting && !deleting ? (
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
  deleteButton: { minHeight: 48, minWidth: 96, backgroundColor: colors.dangerSoft, borderWidth: 1, borderColor: colors.dangerBorder, borderRadius: borderRadius.md, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md },
  deleteText: { fontSize: typography.fontSizes.base, fontFamily: typography.fontFamily.secondaryBold, color: colors.danger },
  confirmDeleteButton: { minHeight: 48, backgroundColor: colors.danger, borderRadius: borderRadius.md, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md },
  disabledButton: { opacity: 0.5 },
});
