import React, { useCallback, useState } from 'react';
import { Linking, Modal, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { BarcodeScanningResult, CameraView, useCameraPermissions } from 'expo-camera';
import { Button } from '../components/Button';
import { borderRadius, colors, spacing, typography } from '../theme';
import { GuardianInviteRole, parseInviteQrPayload } from '../utils/inviteQrUtils';

export interface JoinCircleScreenProps {
  pin: string;
  onPinChange: (pin: string) => void;
  requestedRole: GuardianInviteRole;
  onChangeRequestedRole: (role: GuardianInviteRole) => void;
  isAdult: boolean;
  onSubmit: () => void;
  onBack: () => void;
  loading: boolean;
  error?: string | null;
  lockedOutSeconds?: number;
}

export function JoinCircleScreen({
  pin,
  onPinChange,
  requestedRole,
  onChangeRequestedRole,
  isAdult,
  onSubmit,
  onBack,
  loading,
  error,
  lockedOutSeconds = 0,
}: JoinCircleScreenProps) {
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [permission, requestPermission] = useCameraPermissions();

  const isLockedOut = lockedOutSeconds > 0;
  const isPinValid = pin.trim().length === 6 && /^\d{6}$/.test(pin.trim());

  const handleOpenScanner = useCallback(async () => {
    setScanError(null);
    if (!permission?.granted) {
      const res = await requestPermission();
      if (!res.granted) {
        setScanError(
          res.canAskAgain
            ? 'Camera permission is needed to scan QR invites.'
            : 'Camera permission is denied. Open Settings to enable it.'
        );
        return;
      }
    }
    setScannerOpen(true);
  }, [permission?.granted, requestPermission]);

  const handleBarCodeScanned = useCallback(
    (result: BarcodeScanningResult) => {
      const parsed = parseInviteQrPayload(result.data || '');
      if (!parsed) {
        setScanError('That QR code is not a valid Chorpy family invite.');
        setScannerOpen(false);
        return;
      }
      onPinChange(parsed.pin);
      if (isAdult && parsed.role) {
        onChangeRequestedRole(parsed.role);
      }
      setScanError(null);
      setScannerOpen(false);
    },
    [isAdult, onChangeRequestedRole, onPinChange]
  );

  return (
    <View style={styles.card}>
      <Text style={styles.stepIndicator}>Step 2 of 2: Join Family</Text>
      <Text style={styles.heading}>Join a Family Circle</Text>
      <Text style={styles.subtitle}>
        Enter the 6-digit invite PIN or scan the QR code shared by a household parent.
      </Text>

      {error ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : null}

      {scanError ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{scanError}</Text>
          {permission && !permission.granted && !permission.canAskAgain ? (
            <TouchableOpacity style={styles.settingsLinkBtn} onPress={() => void Linking.openSettings()}>
              <Text style={styles.settingsLinkText}>Open App Settings</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      ) : null}

      {isAdult ? (
        <View style={styles.roleBox}>
          <Text style={styles.roleLabel}>Joining As</Text>
          <View style={styles.roleRow}>
            <TouchableOpacity
              style={[styles.roleChip, requestedRole === 'co_parent' && styles.roleChipActive]}
              onPress={() => onChangeRequestedRole('co_parent')}
              disabled={loading}
              accessibilityRole="button"
              accessibilityState={{ selected: requestedRole === 'co_parent' }}
            >
              <Text style={[styles.roleChipText, requestedRole === 'co_parent' && styles.roleChipTextActive]}>
                Co-Parent
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.roleChip, requestedRole === 'caregiver' && styles.roleChipActive]}
              onPress={() => onChangeRequestedRole('caregiver')}
              disabled={loading}
              accessibilityRole="button"
              accessibilityState={{ selected: requestedRole === 'caregiver' }}
            >
              <Text style={[styles.roleChipText, requestedRole === 'caregiver' && styles.roleChipTextActive]}>
                Caregiver
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : null}

      <View style={styles.pinContainer}>
        <TextInput
          style={styles.pinInput}
          placeholder="••••••"
          placeholderTextColor={colors.textMuted}
          value={pin}
          onChangeText={(val) => onPinChange(val.replace(/\D/g, '').slice(0, 6))}
          keyboardType="numeric"
          maxLength={6}
          editable={!loading && !isLockedOut}
          autoFocus
        />
      </View>

      <TouchableOpacity
        style={styles.scanBtn}
        onPress={() => void handleOpenScanner()}
        disabled={loading || isLockedOut}
        activeOpacity={0.85}
        accessibilityRole="button"
        accessibilityLabel="Scan Invite QR Code"
      >
        <Text style={styles.scanBtnText}>Scan Invite QR Code</Text>
      </TouchableOpacity>

      <Text style={styles.hintText}>
        {isLockedOut
          ? `Too many failed attempts. Wait ${lockedOutSeconds}s before trying again.`
          : 'Ask a household parent for their Child or Guardian Invite PIN.'}
      </Text>

      <Button
        title={isLockedOut ? `Try again in ${lockedOutSeconds}s` : 'Join Family & Complete Setup'}
        variant="primary"
        loading={loading}
        disabled={!isPinValid || loading || isLockedOut}
        onPress={onSubmit}
        style={styles.submitBtn}
      />

      <TouchableOpacity
        style={styles.backBtn}
        onPress={onBack}
        disabled={loading}
        activeOpacity={0.7}
        accessibilityRole="button"
      >
        <Text style={styles.backBtnText}>← Choose Another Option</Text>
      </TouchableOpacity>

      <Modal visible={scannerOpen} transparent statusBarTranslucent animationType="slide" onRequestClose={() => setScannerOpen(false)}>
        <View style={styles.scannerBackdrop}>
          <View style={styles.scannerCard}>
            <Text style={styles.scannerTitle}>Scan Family Invite QR</Text>
            <View style={styles.cameraFrame}>
              <CameraView
                style={styles.cameraView}
                facing="back"
                barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                onBarcodeScanned={handleBarCodeScanned}
              />
            </View>
            <TouchableOpacity
              style={styles.scannerCloseBtn}
              onPress={() => setScannerOpen(false)}
              accessibilityRole="button"
            >
              <Text style={styles.scannerCloseText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, padding: spacing.lg, borderRadius: borderRadius.lg, borderWidth: 1, borderColor: colors.border },
  stepIndicator: { fontSize: typography.fontSizes.xs, fontFamily: typography.fontFamily.secondaryBold, color: colors.primary, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: spacing.xs },
  heading: { fontSize: typography.fontSizes.xl, fontFamily: typography.fontFamily.mainBold, color: colors.text, marginBottom: spacing.xs },
  subtitle: { fontSize: typography.fontSizes.sm, fontFamily: typography.fontFamily.secondary, color: colors.textSecondary, marginBottom: spacing.md, lineHeight: 20 },
  errorBox: { backgroundColor: colors.dangerSoft, borderColor: colors.dangerBorder, borderWidth: 1, borderRadius: borderRadius.sm, padding: spacing.sm, marginBottom: spacing.md, gap: spacing.xs },
  errorText: { color: colors.danger, fontSize: typography.fontSizes.sm, fontFamily: typography.fontFamily.secondaryMedium, textAlign: 'center' },
  settingsLinkBtn: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  settingsLinkText: { color: colors.primary, fontSize: typography.fontSizes.xs, fontFamily: typography.fontFamily.secondaryBold },
  roleBox: { marginBottom: spacing.sm, gap: spacing.xs },
  roleLabel: { fontSize: typography.fontSizes.xs, fontFamily: typography.fontFamily.secondaryBold, color: colors.textSecondary, textTransform: 'uppercase' },
  roleRow: { flexDirection: 'row', gap: spacing.sm },
  roleChip: { flex: 1, minHeight: 48, borderRadius: borderRadius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center' },
  roleChipActive: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  roleChipText: { fontSize: typography.fontSizes.sm, fontFamily: typography.fontFamily.secondarySemiBold, color: colors.textSecondary },
  roleChipTextActive: { color: colors.primary },
  pinContainer: { marginVertical: spacing.sm, alignItems: 'center' },
  pinInput: { width: '100%', backgroundColor: colors.background, borderRadius: borderRadius.md, paddingHorizontal: spacing.md, paddingVertical: spacing.md, fontSize: typography.fontSizes.xxl, fontFamily: typography.fontFamily.mainBold, color: colors.primary, textAlign: 'center', letterSpacing: 10, borderWidth: 2, borderColor: colors.primarySoft, minHeight: 56 },
  scanBtn: { minHeight: 48, borderRadius: borderRadius.md, borderWidth: 1, borderColor: colors.primary, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.md },
  scanBtnText: { fontSize: typography.fontSizes.sm, fontFamily: typography.fontFamily.secondaryBold, color: colors.primary },
  hintText: { fontSize: typography.fontSizes.xs, fontFamily: typography.fontFamily.secondary, color: colors.textSecondary, textAlign: 'center', marginBottom: spacing.md },
  submitBtn: { marginBottom: spacing.sm },
  backBtn: { paddingVertical: spacing.sm, alignItems: 'center', justifyContent: 'center', minHeight: 48 },
  backBtnText: { fontSize: typography.fontSizes.sm, fontFamily: typography.fontFamily.secondarySemiBold, color: colors.textSecondary },
  scannerBackdrop: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'center', alignItems: 'center', padding: spacing.lg },
  scannerCard: { width: '100%', maxWidth: 400, backgroundColor: colors.surface, borderRadius: borderRadius.xl, padding: spacing.lg, gap: spacing.md },
  scannerTitle: { fontSize: typography.fontSizes.lg, fontFamily: typography.fontFamily.mainBold, color: colors.primary, textAlign: 'center' },
  cameraFrame: { width: '100%', height: 280, borderRadius: borderRadius.lg, overflow: 'hidden', backgroundColor: colors.surfaceDark },
  cameraView: { flex: 1 },
  scannerCloseBtn: { minHeight: 48, borderRadius: borderRadius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center' },
  scannerCloseText: { fontSize: typography.fontSizes.sm, fontFamily: typography.fontFamily.secondarySemiBold, color: colors.primary },
});
