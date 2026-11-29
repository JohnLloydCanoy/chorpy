import React, { useCallback } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import type { PermissionStep, PermissionStepId } from 'expo-screen-time';
import { borderRadius, colors, spacing, typography } from '../../theme';

interface ProtectionStepRowProps {
  step: PermissionStep;
  busyStepId: PermissionStepId | null;
  onRequestStep: (stepId: PermissionStepId) => void;
}

const STEP_COPY: Record<PermissionStepId, { title: string; subtitle: string }> = {
  overlay: {
    title: 'Display Over Other Apps',
    subtitle: 'Shows lock curtain when leaving Chorpy',
  },
  usageAccess: {
    title: 'Usage Access',
    subtitle: 'Reads foreground app activity for wellbeing limits',
  },
  notifications: {
    title: 'Protection Notice',
    subtitle: 'Keeps background lock guard active',
  },
  deviceAdmin: {
    title: 'Device Admin Guard',
    subtitle: 'Guards against unauthorized force-stop or uninstall',
  },
  screenTime: {
    title: 'Family Controls',
    subtitle: 'Enables system Screen Time app shielding',
  },
  batteryOptimization: {
    title: 'Battery Exemption',
    subtitle: 'Prevents Android from pausing background protection',
  },
  backgroundAutostart: {
    title: 'Background Autostart',
    subtitle: 'Restarts protection automatically after reboot',
  },
  accessibility: {
    title: 'Accessibility Guard',
    subtitle: 'Monitors secondary profiles when enabled',
  },
};

export const ProtectionStepRow = React.memo(function ProtectionStepRow({
  step,
  busyStepId,
  onRequestStep,
}: ProtectionStepRowProps) {
  const copy = STEP_COPY[step.id] ?? {
    title: step.id,
    subtitle: 'System wellbeing permission',
  };
  const isGranted = step.status === 'granted';
  const isRestricted = step.status === 'restricted';
  const isBusy = busyStepId === step.id;

  const handlePress = useCallback(() => {
    onRequestStep(step.id);
  }, [onRequestStep, step.id]);

  const badgeLabel = isGranted
    ? 'Granted'
    : isRestricted
    ? 'Restricted'
    : step.required
    ? 'Required'
    : 'Recommended';

  return (
    <View style={styles.row}>
      <View style={styles.copyCol}>
        <Text style={styles.title}>{copy.title}</Text>
        <Text style={styles.subtitle}>{copy.subtitle}</Text>
      </View>
      <View style={styles.actionCol}>
        <View
          style={[
            styles.badge,
            isGranted ? styles.badgeGranted : step.required ? styles.badgeRequired : styles.badgeOptional,
          ]}
        >
          <Text
            style={[
              styles.badgeText,
              isGranted
                ? styles.badgeGrantedText
                : step.required
                ? styles.badgeRequiredText
                : styles.badgeOptionalText,
            ]}
          >
            {badgeLabel}
          </Text>
        </View>
        {!isGranted && !isRestricted ? (
          <TouchableOpacity
            style={styles.enableButton}
            onPress={handlePress}
            disabled={isBusy}
            accessibilityRole="button"
            accessibilityLabel={`Enable ${copy.title}`}
          >
            <Text style={styles.enableButtonText}>{isBusy ? 'Opening...' : 'Enable'}</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    gap: spacing.sm,
  },
  copyCol: { flex: 1, gap: 2 },
  title: { fontFamily: typography.fontFamily.secondarySemiBold, fontSize: typography.fontSizes.sm, color: colors.text },
  subtitle: { fontFamily: typography.fontFamily.secondary, fontSize: typography.fontSizes.xs, color: colors.textSecondary },
  actionCol: { alignItems: 'flex-end', gap: spacing.xs },
  badge: { paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, borderRadius: borderRadius.sm },
  badgeText: { fontFamily: typography.fontFamily.secondaryBold, fontSize: typography.fontSizes.xs },
  badgeGranted: { backgroundColor: colors.successSoft },
  badgeGrantedText: { color: colors.success },
  badgeRequired: { backgroundColor: colors.dangerSoft },
  badgeRequiredText: { color: colors.danger },
  badgeOptional: { backgroundColor: colors.warningSoft },
  badgeOptionalText: { color: colors.text },
  enableButton: { minHeight: 48, minWidth: 84, backgroundColor: colors.primary, borderRadius: borderRadius.md, paddingHorizontal: spacing.md, alignItems: 'center', justifyContent: 'center' },
  enableButtonText: { fontFamily: typography.fontFamily.secondaryBold, fontSize: typography.fontSizes.xs, color: colors.textLight },
});
