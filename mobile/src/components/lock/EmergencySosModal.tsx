import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { triggerEmergencyDialer } from '../../services/nativeDeviceLockService';
import { sendPanicAlert } from '../../services/panicAlertService';
import { borderRadius, colors, spacing, typography } from '../../theme';
import { ALL_SAFE_AREA_EDGES, getSafeAreaEdgePadding } from '../../utils/statusBarLayout';

export interface EmergencySosModalProps {
  visible: boolean;
  householdId?: string | null;
  childId?: string | null;
  childDisplayName?: string;
  parentName: string | null;
  parentPhoneNumber: string | null;
  onClose: () => void;
}

export const EmergencySosModal = React.memo(function EmergencySosModal({
  visible,
  householdId,
  childId,
  childDisplayName,
  parentName,
  parentPhoneNumber,
  onClose,
}: EmergencySosModalProps) {
  const insets = useSafeAreaInsets();
  const [helperNotice, setHelperNotice] = useState<string | null>(null);
  const [isLaunching, setIsLaunching] = useState(false);

  const cleanParentPhone = parentPhoneNumber?.trim() || null;
  const parentLabel = parentName?.trim() ? `Call ${parentName.trim()}` : 'Call Parent';

  useEffect(() => {
    if (!visible) return;
    const id = setTimeout(() => {
      setHelperNotice(null);
      setIsLaunching(false);
    }, 0);
    return () => clearTimeout(id);
  }, [visible]);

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

  const launchDialer = useCallback(
    async (phone: string) => {
      setIsLaunching(true);
      setHelperNotice(null);
      if (householdId && childId) {
        void sendPanicAlert({
          householdId,
          childId,
          childName: childDisplayName || 'Child',
          dialedNumber: phone,
        });
      }
      try {
        const opened = await triggerEmergencyDialer(phone);
        if (!opened) {
          setHelperNotice('Unable to open the phone dialer on this device.');
        } else {
          onClose();
        }
      } finally {
        setIsLaunching(false);
      }
    },
    [childDisplayName, childId, householdId, onClose]
  );

  const handleCallEmergency = useCallback(() => {
    void launchDialer('911');
  }, [launchDialer]);

  const handleCallParent = useCallback(() => {
    if (!cleanParentPhone) {
      setHelperNotice('No parent phone number is saved in the household profile yet.');
      return;
    }
    void launchDialer(cleanParentPhone);
  }, [cleanParentPhone, launchDialer]);

  return (
    <Modal visible={visible} transparent statusBarTranslucent animationType="fade" onRequestClose={onClose}>
      <View style={[styles.backdrop, backdropPaddingStyle]}>
        <View style={styles.card} accessibilityViewIsModal>
          <Text style={styles.eyebrow}>SAFETY ANCHOR</Text>
          <Text style={styles.title}>Emergency SOS</Text>
          <Text style={styles.subtitle}>
            Choose who you need to call right now. Emergency calls are always available.
          </Text>

          <TouchableOpacity
            style={styles.emergencyButton}
            onPress={handleCallEmergency}
            disabled={isLaunching}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel="Call Emergency 911"
          >
            <Text style={styles.emergencyButtonText}>Emergency (911)</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.parentButton, !cleanParentPhone && styles.parentButtonUnconfigured]}
            onPress={handleCallParent}
            disabled={isLaunching}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel={
              cleanParentPhone ? `${parentLabel} at ${cleanParentPhone}` : `${parentLabel}, phone number not set`
            }
          >
            <Text style={styles.parentButtonText}>{parentLabel}</Text>
            <Text style={styles.parentSubtext}>
              {cleanParentPhone ? cleanParentPhone : 'No parent phone number saved'}
            </Text>
          </TouchableOpacity>

          {helperNotice ? (
            <View style={styles.noticeBox} accessibilityLiveRegion="polite">
              <Text style={styles.noticeText}>{helperNotice}</Text>
            </View>
          ) : null}

          <TouchableOpacity
            style={styles.cancelButton}
            onPress={onClose}
            disabled={isLaunching}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel="Cancel Emergency SOS"
          >
            <Text style={styles.cancelButtonText}>Cancel / Back</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
});

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'center', alignItems: 'center' },
  card: { width: '100%', maxWidth: 400, backgroundColor: colors.surface, borderRadius: borderRadius.xl, borderWidth: 1, borderColor: colors.border, padding: spacing.lg, gap: spacing.sm },
  eyebrow: { fontFamily: typography.fontFamily.secondaryBold, fontSize: typography.fontSizes.xs, color: colors.danger, letterSpacing: 0.8 },
  title: { fontFamily: typography.fontFamily.mainBold, fontSize: typography.fontSizes.xl, color: colors.text },
  subtitle: { fontFamily: typography.fontFamily.secondary, fontSize: typography.fontSizes.sm, color: colors.textSecondary, lineHeight: 20, marginBottom: spacing.xs },
  emergencyButton: { minHeight: 52, borderRadius: borderRadius.md, backgroundColor: colors.danger, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md },
  emergencyButtonText: { fontFamily: typography.fontFamily.secondaryBold, fontSize: typography.fontSizes.base, color: colors.textLight },
  parentButton: { minHeight: 56, borderRadius: borderRadius.md, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  parentButtonUnconfigured: { backgroundColor: colors.primaryLight, opacity: 0.85 },
  parentButtonText: { fontFamily: typography.fontFamily.secondaryBold, fontSize: typography.fontSizes.base, color: colors.textLight },
  parentSubtext: { fontFamily: typography.fontFamily.secondary, fontSize: typography.fontSizes.xs, color: colors.secondarySoft, marginTop: 2 },
  noticeBox: { backgroundColor: colors.warningSoft, borderRadius: borderRadius.sm, borderWidth: 1, borderColor: colors.warning, padding: spacing.sm },
  noticeText: { fontFamily: typography.fontFamily.secondaryMedium, fontSize: typography.fontSizes.xs, color: colors.text },
  cancelButton: { marginTop: spacing.xs, minHeight: 48, borderRadius: borderRadius.md, backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md },
  cancelButtonText: { fontFamily: typography.fontFamily.secondarySemiBold, fontSize: typography.fontSizes.sm, color: colors.primary },
});
