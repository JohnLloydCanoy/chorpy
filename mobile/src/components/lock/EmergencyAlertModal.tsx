import React, { useEffect, useState } from 'react';
import { Linking, Modal, Platform, StyleSheet, Text, TouchableOpacity, Vibration, View } from 'react-native';
import { borderRadius, colors, spacing, typography } from '../../theme';
import { PanicAlert } from '../../types';
import { buildMapsDeepLink } from '../../utils/geofenceUtils';

export interface EmergencyAlertModalProps {
  visible: boolean;
  alert: PanicAlert | null;
  onAcknowledge: (alertId: string) => Promise<void>;
  onDismiss: () => void;
}

export const EmergencyAlertModal = React.memo(function EmergencyAlertModal({
  visible,
  alert,
  onAcknowledge,
  onDismiss,
}: EmergencyAlertModalProps) {
  const [acknowledging, setAcknowledging] = useState(false);

  useEffect(() => {
    if (!visible || !alert || Platform.OS === 'web') return;
    try {
      Vibration.vibrate([0, 300, 150, 300]);
    } catch {
      // Ignore vibration failures on unsupported hardware
    }
  }, [alert, visible]);

  if (!alert) return null;

  const hasCoords = alert.latitude != null && alert.longitude != null;
  const coordsLabel = hasCoords
    ? `${alert.latitude!.toFixed(5)}, ${alert.longitude!.toFixed(5)}`
    : 'GPS unavailable';

  const handleOpenMaps = () => {
    if (!hasCoords) return;
    void Linking.openURL(buildMapsDeepLink(alert.latitude!, alert.longitude!, `${alert.child_name} SOS`));
  };

  const handleAcknowledge = async () => {
    setAcknowledging(true);
    try {
      await onAcknowledge(alert.id);
    } finally {
      setAcknowledging(false);
      onDismiss();
    }
  };

  return (
    <Modal visible={visible} transparent statusBarTranslucent animationType="fade" onRequestClose={onDismiss}>
      <View style={styles.backdrop}>
        <View style={styles.card} accessibilityViewIsModal>
          <Text style={styles.eyebrow}>EMERGENCY SOS ALERT</Text>
          <Text style={styles.title}>{`${alert.child_name} triggered SOS`}</Text>
          <Text style={styles.subtitle}>
            {`Dialed: ${alert.dialed_number} • ${new Date(alert.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`}
          </Text>
          <View style={styles.coordsBox}>
            <Text style={styles.coordsLabel}>LAST KNOWN GPS</Text>
            <Text style={styles.coordsValue}>{coordsLabel}</Text>
          </View>

          {hasCoords ? (
            <TouchableOpacity
              style={styles.mapsBtn}
              onPress={handleOpenMaps}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityLabel="Open SOS coordinates in Maps"
            >
              <Text style={styles.mapsBtnText}>Open in Maps</Text>
            </TouchableOpacity>
          ) : null}

          <TouchableOpacity
            style={styles.ackBtn}
            onPress={() => void handleAcknowledge()}
            disabled={acknowledging}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel="Acknowledge SOS alert"
          >
            <Text style={styles.ackBtnText}>{acknowledging ? 'Acknowledging...' : 'Acknowledge Alert'}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
});

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'center', alignItems: 'center', padding: spacing.lg },
  card: { width: '100%', maxWidth: 400, backgroundColor: colors.surface, borderRadius: borderRadius.xl, borderWidth: 2, borderColor: colors.danger, padding: spacing.lg, gap: spacing.sm },
  eyebrow: { fontFamily: typography.fontFamily.secondaryBold, fontSize: typography.fontSizes.xs, color: colors.danger, letterSpacing: 0.8 },
  title: { fontFamily: typography.fontFamily.mainBold, fontSize: typography.fontSizes.xl, color: colors.text },
  subtitle: { fontFamily: typography.fontFamily.secondary, fontSize: typography.fontSizes.sm, color: colors.textSecondary },
  coordsBox: { backgroundColor: colors.dangerSoft, borderRadius: borderRadius.md, borderWidth: 1, borderColor: colors.dangerBorder, padding: spacing.md, gap: 2 },
  coordsLabel: { fontFamily: typography.fontFamily.secondaryBold, fontSize: typography.fontSizes.xs, color: colors.danger },
  coordsValue: { fontFamily: typography.fontFamily.secondarySemiBold, fontSize: typography.fontSizes.sm, color: colors.text },
  mapsBtn: { minHeight: 48, borderRadius: borderRadius.md, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md },
  mapsBtnText: { fontFamily: typography.fontFamily.secondaryBold, fontSize: typography.fontSizes.base, color: colors.textLight },
  ackBtn: { minHeight: 48, borderRadius: borderRadius.md, backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md },
  ackBtnText: { fontFamily: typography.fontFamily.secondarySemiBold, fontSize: typography.fontSizes.sm, color: colors.primary },
});
