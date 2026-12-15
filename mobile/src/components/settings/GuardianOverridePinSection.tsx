import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  saveGuardianOverridePin,
  syncGuardianOverridePinFromCloud,
} from '../../services/guardianOverrideService';
import { borderRadius, colors, spacing, typography } from '../../theme';
import { UserRole } from '../../types';
import { isParentOrCoParent } from '../../utils/roleUtils';

export interface GuardianOverridePinSectionProps {
  householdId: string | null;
  realRole: UserRole | null;
  isDemoMode: boolean;
}

const PIN_PATTERN = /^\d{4,6}$/;

export const GuardianOverridePinSection = React.memo(function GuardianOverridePinSection({
  householdId,
  realRole,
  isDemoMode,
}: GuardianOverridePinSectionProps) {
  const [hasPinConfigured, setHasPinConfigured] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [savingPin, setSavingPin] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(
    null
  );

  const canManagePin = Boolean(householdId && !isDemoMode && isParentOrCoParent(realRole));

  useEffect(() => {
    let active = true;
    if (!householdId) {
      Promise.resolve().then(() => {
        if (active) setHasPinConfigured(false);
      });
      return () => {
        active = false;
      };
    }

    syncGuardianOverridePinFromCloud(householdId)
      .then((configured) => {
        if (active) setHasPinConfigured(configured);
      })
      .catch(() => {
        if (active) setHasPinConfigured(false);
      });

    return () => {
      active = false;
    };
  }, [householdId]);

  const handlePinChange = useCallback((raw: string) => {
    setPinInput(raw.replace(/\D/g, '').slice(0, 6));
    setFeedback(null);
  }, []);

  const handleSavePin = useCallback(async () => {
    if (!canManagePin || !householdId) return;
    const cleanPin = pinInput.trim();
    if (!PIN_PATTERN.test(cleanPin)) {
      setFeedback({ type: 'error', text: 'PIN must be 4 to 6 numeric digits.' });
      return;
    }

    setSavingPin(true);
    setFeedback(null);
    try {
      await saveGuardianOverridePin(householdId, cleanPin);
      setHasPinConfigured(true);
      setPinInput('');
      setFeedback({
        type: 'success',
        text: 'Guardian Override PIN synced to your household for offline child-device unlock.',
      });
    } catch (err: unknown) {
      const text =
        err instanceof Error && err.message ? err.message : 'Unable to save Guardian Override PIN.';
      setFeedback({ type: 'error', text });
    } finally {
      setSavingPin(false);
    }
  }, [canManagePin, householdId, pinInput]);

  return (
    <View style={styles.section}>
      <View style={styles.headerRow}>
        <Text style={styles.title}>Guardian Override PIN</Text>
        <View style={[styles.pill, hasPinConfigured ? styles.pillOk : styles.pillWarn]}>
          <Text style={[styles.pillText, hasPinConfigured ? styles.pillOkText : styles.pillWarnText]}>
            {hasPinConfigured ? 'Configured' : 'Not Set'}
          </Text>
        </View>
      </View>

      {canManagePin ? (
        <>
          <Text style={styles.helperText}>
            Set a 4 to 6 digit PIN synced to your household so parents can temporarily unlock any child device even when offline.
          </Text>
          <View style={styles.controls}>
            <TextInput
              style={styles.pinInput}
              value={pinInput}
              onChangeText={handlePinChange}
              placeholder={hasPinConfigured ? 'New 4-6 digit PIN' : 'Enter 4-6 digit PIN'}
              placeholderTextColor={colors.textMuted}
              keyboardType="number-pad"
              secureTextEntry
              maxLength={6}
              editable={!savingPin}
              accessibilityLabel="Guardian Override PIN input"
            />
            <TouchableOpacity
              style={[styles.saveButton, savingPin && styles.disabledButton]}
              onPress={handleSavePin}
              disabled={savingPin}
              accessibilityRole="button"
              accessibilityLabel={
                hasPinConfigured ? 'Update Guardian Override PIN' : 'Save Guardian Override PIN'
              }
            >
              {savingPin ? (
                <ActivityIndicator size="small" color={colors.textLight} />
              ) : (
                <Text style={styles.saveText}>{hasPinConfigured ? 'Update PIN' : 'Save PIN'}</Text>
              )}
            </TouchableOpacity>
          </View>
        </>
      ) : (
        <Text style={styles.helperText}>
          Only an authenticated parent account can configure the offline Guardian Override PIN.
        </Text>
      )}

      {feedback ? (
        <Text style={feedback.type === 'error' ? styles.feedbackError : styles.feedbackSuccess}>
          {feedback.text}
        </Text>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  section: { marginTop: spacing.xs, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border, gap: spacing.xs },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  title: { fontFamily: typography.fontFamily.secondarySemiBold, fontSize: typography.fontSizes.sm, color: colors.text },
  pill: { paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, borderRadius: borderRadius.sm },
  pillText: { fontFamily: typography.fontFamily.secondaryBold, fontSize: typography.fontSizes.xs },
  pillOk: { backgroundColor: colors.successSoft },
  pillOkText: { color: colors.success },
  pillWarn: { backgroundColor: colors.warningSoft },
  pillWarnText: { color: colors.text },
  helperText: { fontFamily: typography.fontFamily.secondary, fontSize: typography.fontSizes.xs, color: colors.textSecondary, lineHeight: 18 },
  controls: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.xs },
  pinInput: { flex: 1, minHeight: 48, backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border, borderRadius: borderRadius.md, paddingHorizontal: spacing.md, fontFamily: typography.fontFamily.secondarySemiBold, fontSize: typography.fontSizes.sm, color: colors.text },
  saveButton: { minHeight: 48, backgroundColor: colors.primary, borderRadius: borderRadius.md, paddingHorizontal: spacing.md, alignItems: 'center', justifyContent: 'center' },
  disabledButton: { opacity: 0.6 },
  saveText: { fontFamily: typography.fontFamily.secondaryBold, fontSize: typography.fontSizes.xs, color: colors.textLight },
  feedbackError: { fontFamily: typography.fontFamily.secondaryMedium, fontSize: typography.fontSizes.xs, color: colors.danger },
  feedbackSuccess: { fontFamily: typography.fontFamily.secondaryMedium, fontSize: typography.fontSizes.xs, color: colors.success },
});
