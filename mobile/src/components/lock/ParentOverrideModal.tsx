import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  Vibration,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  getGuardianOverrideLockoutStatus,
  grantTemporaryOverride,
  GuardianPinLockoutError,
  syncGuardianOverridePinFromCloud,
  verifyGuardianOverridePin,
} from '../../services/guardianOverrideService';
import { borderRadius, colors, spacing, typography } from '../../theme';
import { ALL_SAFE_AREA_EDGES, getSafeAreaEdgePadding } from '../../utils/statusBarLayout';

export interface ParentOverrideModalProps {
  visible: boolean;
  householdId: string | null;
  onGranted: (untilMs: number) => void;
  onClose: () => void;
}

const PIN_PATTERN = /^\d{4,6}$/;

export const ParentOverrideModal = React.memo(function ParentOverrideModal({
  visible,
  householdId,
  onGranted,
  onClose,
}: ParentOverrideModalProps) {
  const insets = useSafeAreaInsets();
  const [pin, setPin] = useState('');
  const [checkingPin, setCheckingPin] = useState(false);
  const [hasPinConfigured, setHasPinConfigured] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [lockoutRemainingSec, setLockoutRemainingSec] = useState(0);

  useEffect(() => {
    if (lockoutRemainingSec <= 0) return;
    const id = setInterval(() => {
      setLockoutRemainingSec((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [lockoutRemainingSec]);

  useEffect(() => {
    if (!visible) return;
    let active = true;

    const loadPinStatus = async () => {
      setPin('');
      setErrorText(null);
      setVerifying(false);

      if (!householdId) {
        setHasPinConfigured(false);
        setCheckingPin(false);
        return;
      }

      setCheckingPin(true);
      try {
        const [configured, lockout] = await Promise.all([
          syncGuardianOverridePinFromCloud(householdId),
          getGuardianOverrideLockoutStatus(householdId),
        ]);
        if (active) {
          setHasPinConfigured(configured);
          setLockoutRemainingSec(lockout.isLockedOut ? lockout.remainingSeconds : 0);
          if (lockout.isLockedOut) {
            setErrorText(`Too many failed PIN attempts. Try again in ${lockout.remainingSeconds} seconds.`);
          }
        }
      } catch {
        if (active) setHasPinConfigured(false);
      } finally {
        if (active) setCheckingPin(false);
      }
    };

    void loadPinStatus();
    return () => {
      active = false;
    };
  }, [householdId, visible]);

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

  const handlePinChange = useCallback((raw: string) => {
    setPin(raw.replace(/\D/g, '').slice(0, 6));
    setErrorText(null);
  }, []);

  const handleVerify = useCallback(async () => {
    if (lockoutRemainingSec > 0) return;
    if (!householdId) {
      setErrorText('No household is linked to this device.');
      return;
    }
    const cleanPin = pin.trim();
    if (!PIN_PATTERN.test(cleanPin)) {
      setErrorText('Enter your 4 to 6 digit Guardian Override PIN.');
      return;
    }

    setVerifying(true);
    setErrorText(null);
    try {
      const valid = await verifyGuardianOverridePin(householdId, cleanPin);
      if (!valid) {
        if (Platform.OS !== 'web') {
          try {
            Vibration.vibrate(45);
          } catch {
            // Ignore vibration failures on unsupported hardware
          }
        }
        const status = await getGuardianOverrideLockoutStatus(householdId);
        const left = Math.max(1, 5 - status.failedAttempts);
        setErrorText(
          `Incorrect Guardian Override PIN. (${left} ${left === 1 ? 'attempt' : 'attempts'} left)`
        );
        return;
      }
      setLockoutRemainingSec(0);
      const untilMs = await grantTemporaryOverride(householdId, 15);
      onGranted(untilMs);
      onClose();
    } catch (err) {
      if (err instanceof GuardianPinLockoutError) {
        setLockoutRemainingSec(err.remainingSeconds);
        setErrorText(err.message);
      } else {
        setErrorText('Unable to verify PIN right now. Please try again.');
      }
    } finally {
      setVerifying(false);
    }
  }, [householdId, lockoutRemainingSec, onClose, onGranted, pin]);

  return (
    <Modal
      visible={visible}
      transparent
      statusBarTranslucent
      animationType="fade"
      onRequestClose={verifying ? undefined : onClose}
    >
      <View style={[styles.backdrop, backdropPaddingStyle]}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.keyboardBox}
        >
          <View style={styles.card} accessibilityViewIsModal>
            <Text style={styles.eyebrow}>OFFLINE GUARDIAN ACCESS</Text>
            <Text style={styles.title}>Parent Override</Text>

            {checkingPin ? (
              <View style={styles.loadingState}>
                <ActivityIndicator size="small" color={colors.primary} />
                <Text style={styles.bodyText}>Checking Guardian Override setup...</Text>
              </View>
            ) : !hasPinConfigured ? (
              <View style={styles.unconfiguredBox}>
                <Text style={styles.unconfiguredTitle}>Guardian Override PIN Not Set</Text>
                <Text style={styles.bodyText}>
                  Ask a parent to set a 4 to 6 digit Guardian Override PIN in Settings under App & Device Wellbeing.
                </Text>
              </View>
            ) : (
              <>
                <Text style={styles.bodyText}>
                  Enter the Guardian Override PIN to pause the device lock for 15 minutes.
                </Text>
                <TextInput
                  style={styles.pinInput}
                  value={pin}
                  onChangeText={handlePinChange}
                  placeholder="Enter 4-6 digit PIN"
                  placeholderTextColor={colors.textMuted}
                  keyboardType="number-pad"
                  secureTextEntry
                  maxLength={6}
                  editable={!verifying && lockoutRemainingSec === 0}
                  accessibilityLabel="Guardian Override PIN input"
                />
                {errorText ? (
                  <View style={styles.errorBox} accessibilityLiveRegion="polite">
                    <Text style={styles.errorText}>
                      {lockoutRemainingSec > 0
                        ? `Too many failed PIN attempts. Try again in ${lockoutRemainingSec} seconds.`
                        : errorText}
                    </Text>
                  </View>
                ) : null}
                <TouchableOpacity
                  style={[
                    styles.primaryButton,
                    (verifying || lockoutRemainingSec > 0) && styles.buttonDisabled,
                  ]}
                  onPress={handleVerify}
                  disabled={verifying || lockoutRemainingSec > 0}
                  activeOpacity={0.85}
                  accessibilityRole="button"
                  accessibilityLabel="Verify Guardian Override PIN and unlock for 15 minutes"
                >
                  {verifying ? (
                    <ActivityIndicator size="small" color={colors.textLight} />
                  ) : (
                    <Text style={styles.primaryButtonText}>
                      {lockoutRemainingSec > 0
                        ? `Try again in ${lockoutRemainingSec}s`
                        : 'Unlock for 15 Minutes'}
                    </Text>
                  )}
                </TouchableOpacity>
              </>
            )}

            <TouchableOpacity
              style={styles.cancelButton}
              onPress={onClose}
              disabled={verifying}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityLabel="Cancel Parent Override"
            >
              <Text style={styles.cancelButtonText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
});

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'center', alignItems: 'center' },
  keyboardBox: { width: '100%', maxWidth: 400 },
  card: { width: '100%', backgroundColor: colors.surface, borderRadius: borderRadius.xl, borderWidth: 1, borderColor: colors.border, padding: spacing.lg, gap: spacing.sm },
  eyebrow: { fontFamily: typography.fontFamily.secondaryBold, fontSize: typography.fontSizes.xs, color: colors.primary, letterSpacing: 0.8 },
  title: { fontFamily: typography.fontFamily.mainBold, fontSize: typography.fontSizes.xl, color: colors.text },
  bodyText: { fontFamily: typography.fontFamily.secondary, fontSize: typography.fontSizes.sm, color: colors.textSecondary, lineHeight: 20 },
  loadingState: { alignItems: 'center', justifyContent: 'center', paddingVertical: spacing.md, gap: spacing.sm },
  unconfiguredBox: { backgroundColor: colors.primarySoft, borderRadius: borderRadius.md, borderWidth: 1, borderColor: colors.border, padding: spacing.md, gap: spacing.xs },
  unconfiguredTitle: { fontFamily: typography.fontFamily.mainSemiBold, fontSize: typography.fontSizes.base, color: colors.primary },
  pinInput: { minHeight: 48, backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border, borderRadius: borderRadius.md, paddingHorizontal: spacing.md, fontFamily: typography.fontFamily.secondaryBold, fontSize: typography.fontSizes.lg, color: colors.text, letterSpacing: 4, textAlign: 'center' },
  errorBox: { backgroundColor: colors.dangerSoft, borderWidth: 1, borderColor: colors.dangerBorder, borderRadius: borderRadius.sm, padding: spacing.sm },
  errorText: { fontFamily: typography.fontFamily.secondaryMedium, fontSize: typography.fontSizes.xs, color: colors.danger },
  primaryButton: { minHeight: 48, borderRadius: borderRadius.md, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md },
  buttonDisabled: { opacity: 0.65 },
  primaryButtonText: { fontFamily: typography.fontFamily.secondaryBold, fontSize: typography.fontSizes.base, color: colors.textLight },
  cancelButton: { marginTop: spacing.xs, minHeight: 48, borderRadius: borderRadius.md, backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md },
  cancelButtonText: { fontFamily: typography.fontFamily.secondarySemiBold, fontSize: typography.fontSizes.sm, color: colors.primary },
});
