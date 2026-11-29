import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import type { PermissionStep, PermissionStepId } from 'expo-screen-time';
import {
  DeviceProtectionStatus,
  getDeviceProtectionStatus,
  openOverlayPermissionSettings,
  requestScreenTimeProtectionStep,
} from '../../services/nativeDeviceLockService';
import { borderRadius, colors, spacing, typography } from '../../theme';
import { UserRole } from '../../types';
import { GuardianOverridePinSection } from './GuardianOverridePinSection';
import { ProtectionStepRow } from './ProtectionStepRow';

export interface DeviceProtectionCardProps {
  householdId: string | null;
  effectiveRole: UserRole;
  realRole: UserRole | null;
  isDemoMode: boolean;
}

export const DeviceProtectionCard = React.memo(function DeviceProtectionCard({
  householdId,
  effectiveRole,
  realRole,
  isDemoMode,
}: DeviceProtectionCardProps) {
  const [status, setStatus] = useState<DeviceProtectionStatus | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [busyStepId, setBusyStepId] = useState<PermissionStepId | null>(null);

  const refreshProtection = useCallback(async () => {
    try {
      const next = await getDeviceProtectionStatus(effectiveRole);
      setStatus(next);
    } finally {
      setLoadingStatus(false);
    }
  }, [effectiveRole]);

  useEffect(() => {
    void refreshProtection();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void refreshProtection();
      }
    });
    return () => sub.remove();
  }, [refreshProtection]);

  const handleEnableOverlay = useCallback(() => {
    openOverlayPermissionSettings();
  }, []);

  const handleRequestStep = useCallback(
    async (stepId: PermissionStepId) => {
      setBusyStepId(stepId);
      try {
        const next = await requestScreenTimeProtectionStep(effectiveRole, stepId);
        setStatus(next);
      } finally {
        setBusyStepId(null);
      }
    },
    [effectiveRole]
  );

  const extraSteps = useMemo(
    () => (status?.steps ?? []).filter((step) => step.id !== 'overlay'),
    [status?.steps]
  );

  const renderStep = useCallback(
    (step: PermissionStep) => (
      <ProtectionStepRow
        key={step.id}
        step={step}
        busyStepId={busyStepId}
        onRequestStep={handleRequestStep}
      />
    ),
    [busyStepId, handleRequestStep]
  );

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <Text style={styles.cardTitle}>Device Lock & Permissions</Text>
        <View style={[styles.pill, status?.isFullyProtected ? styles.pillOk : styles.pillWarn]}>
          <Text style={[styles.pillText, status?.isFullyProtected ? styles.pillOkText : styles.pillWarnText]}>
            {loadingStatus ? 'Checking' : status?.isFullyProtected ? 'Protected' : 'Action Needed'}
          </Text>
        </View>
      </View>

      {loadingStatus && !status ? (
        <View style={styles.loadingRow}>
          <ActivityIndicator size="small" color={colors.primary} />
          <Text style={styles.helperText}>Checking device permissions...</Text>
        </View>
      ) : null}

      {Platform.OS === 'android' ? (
        <View style={styles.overlayRow}>
          <View style={styles.copyCol}>
            <Text style={styles.rowTitle}>Display Over Other Apps</Text>
            <Text style={styles.rowSub}>SYSTEM_ALERT_WINDOW lock curtain</Text>
          </View>
          <View style={styles.actionCol}>
            <View style={[styles.pill, status?.canDrawOverlays ? styles.pillOk : styles.pillDanger]}>
              <Text style={[styles.pillText, status?.canDrawOverlays ? styles.pillOkText : styles.pillDangerText]}>
                {status?.canDrawOverlays ? 'Granted' : 'Required'}
              </Text>
            </View>
            {!status?.canDrawOverlays ? (
              <TouchableOpacity
                style={styles.enableButton}
                onPress={handleEnableOverlay}
                accessibilityRole="button"
                accessibilityLabel="Enable Display Over Other Apps"
              >
                <Text style={styles.enableButtonText}>Enable</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>
      ) : (
        <Text style={styles.helperText}>
          In-app Chore Lock & Emergency SOS are active on this platform.
        </Text>
      )}

      {extraSteps.map(renderStep)}

      <GuardianOverridePinSection
        householdId={householdId}
        realRole={realRole}
        isDemoMode={isDemoMode}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: borderRadius.lg, padding: spacing.md, borderWidth: 1, borderColor: colors.border, gap: spacing.xs },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  cardTitle: { fontFamily: typography.fontFamily.mainSemiBold, fontSize: typography.fontSizes.base, color: colors.primary },
  loadingRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xs },
  overlayRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border, gap: spacing.sm },
  copyCol: { flex: 1, gap: 2 },
  rowTitle: { fontFamily: typography.fontFamily.secondarySemiBold, fontSize: typography.fontSizes.sm, color: colors.text },
  rowSub: { fontFamily: typography.fontFamily.secondary, fontSize: typography.fontSizes.xs, color: colors.textSecondary },
  actionCol: { alignItems: 'flex-end', gap: spacing.xs },
  pill: { paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, borderRadius: borderRadius.sm },
  pillText: { fontFamily: typography.fontFamily.secondaryBold, fontSize: typography.fontSizes.xs },
  pillOk: { backgroundColor: colors.successSoft },
  pillOkText: { color: colors.success },
  pillWarn: { backgroundColor: colors.warningSoft },
  pillWarnText: { color: colors.text },
  pillDanger: { backgroundColor: colors.dangerSoft },
  pillDangerText: { color: colors.danger },
  enableButton: { minHeight: 48, minWidth: 84, backgroundColor: colors.primary, borderRadius: borderRadius.md, paddingHorizontal: spacing.md, alignItems: 'center', justifyContent: 'center' },
  enableButtonText: { fontFamily: typography.fontFamily.secondaryBold, fontSize: typography.fontSizes.xs, color: colors.textLight },
  helperText: { fontFamily: typography.fontFamily.secondary, fontSize: typography.fontSizes.xs, color: colors.textSecondary, lineHeight: 18 },
});
