import React from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { ChildPermissionId, ChildPermissionItem } from '../hooks/useChildPermissionsGate';
import { borderRadius, colors, spacing, typography } from '../theme';
import { ALL_SAFE_AREA_EDGES } from '../utils/statusBarLayout';
import { ChorpyCrest } from '../components/common/ChorpyCrest';
import { SafeAreaScreen } from '../components/common/SafeAreaScreen';

export interface PermissionHandshakeScreenProps {
  items: ChildPermissionItem[];
  loading: boolean;
  error: string | null;
  busyId: ChildPermissionId | null;
  onRequestPermission: (id: ChildPermissionId) => Promise<void>;
  onRecheck: () => Promise<void>;
  onSignOut: () => void;
}

export const PermissionHandshakeScreen = React.memo(function PermissionHandshakeScreen({
  items,
  loading,
  error,
  busyId,
  onRequestPermission,
  onRecheck,
  onSignOut,
}: PermissionHandshakeScreenProps) {
  const grantedCount = items.filter((item) => item.granted).length;

  return (
    <SafeAreaScreen edges={ALL_SAFE_AREA_EDGES} backgroundColor={colors.background}>
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <ChorpyCrest size={56} />
          <Text style={styles.title}>Permissions Required</Text>
          <Text style={styles.subtitle}>
            Chorpy needs these permissions on your device for chore photo verification, wellbeing limits, and family safety.
          </Text>
          <View style={styles.progressPill}>
            <Text style={styles.progressText}>
              {`${grantedCount} of ${items.length} Enabled`}
            </Text>
          </View>
        </View>

        {error ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        <View style={styles.list}>
          {items.map((item) => {
            const isBusy = busyId === item.id;
            const statusLabel = item.granted
              ? 'Granted'
              : !item.canAskAgain
              ? 'Open Settings'
              : 'Required';
            return (
              <View key={item.id} style={styles.card}>
                <View style={styles.cardInfo}>
                  <Text style={styles.cardTitle}>{item.title}</Text>
                  <Text style={styles.cardSubtitle}>{item.subtitle}</Text>
                </View>
                <View style={styles.cardAction}>
                  <View
                    style={[
                      styles.badge,
                      item.granted
                        ? styles.badgeGranted
                        : !item.canAskAgain
                        ? styles.badgeDenied
                        : styles.badgeRequired,
                    ]}
                  >
                    <Text
                      style={[
                        styles.badgeText,
                        item.granted
                          ? styles.badgeGrantedText
                          : !item.canAskAgain
                          ? styles.badgeDeniedText
                          : styles.badgeRequiredText,
                      ]}
                    >
                      {statusLabel}
                    </Text>
                  </View>
                  {!item.granted ? (
                    <TouchableOpacity
                      style={[styles.enableBtn, isBusy && styles.btnDisabled]}
                      onPress={() => void onRequestPermission(item.id)}
                      disabled={isBusy}
                      activeOpacity={0.85}
                      accessibilityRole="button"
                      accessibilityLabel={`${item.canAskAgain ? 'Enable' : 'Open Settings for'} ${item.title}`}
                    >
                      {isBusy ? (
                        <ActivityIndicator size="small" color={colors.textLight} />
                      ) : (
                        <Text style={styles.enableBtnText}>
                          {item.canAskAgain ? 'Enable' : 'Open Settings'}
                        </Text>
                      )}
                    </TouchableOpacity>
                  ) : null}
                </View>
              </View>
            );
          })}
        </View>

        <View style={styles.footer}>
          <TouchableOpacity
            style={[styles.primaryBtn, loading && styles.btnDisabled]}
            onPress={() => void onRecheck()}
            disabled={loading}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel="Re-check device permissions"
          >
            {loading ? (
              <ActivityIndicator size="small" color={colors.textLight} />
            ) : (
              <Text style={styles.primaryBtnText}>Re-check Permissions</Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.signOutBtn}
            onPress={onSignOut}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel="Sign out of Chorpy"
          >
            <Text style={styles.signOutBtnText}>Sign Out</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaScreen>
  );
});

const styles = StyleSheet.create({
  container: { flexGrow: 1, padding: spacing.lg, justifyContent: 'center', gap: spacing.md },
  header: { alignItems: 'center', gap: spacing.xs },
  title: { fontFamily: typography.fontFamily.mainBold, fontSize: typography.fontSizes.xxl, color: colors.primary, textAlign: 'center' },
  subtitle: { fontFamily: typography.fontFamily.secondary, fontSize: typography.fontSizes.sm, color: colors.textSecondary, textAlign: 'center', lineHeight: 20, maxWidth: 420 },
  progressPill: { marginTop: spacing.xs, backgroundColor: colors.primarySoft, borderRadius: borderRadius.full, paddingHorizontal: spacing.md, paddingVertical: spacing.xs },
  progressText: { fontFamily: typography.fontFamily.secondaryBold, fontSize: typography.fontSizes.xs, color: colors.primary },
  errorBox: { backgroundColor: colors.dangerSoft, borderWidth: 1, borderColor: colors.dangerBorder, borderRadius: borderRadius.md, padding: spacing.sm },
  errorText: { fontFamily: typography.fontFamily.secondaryMedium, fontSize: typography.fontSizes.xs, color: colors.danger, textAlign: 'center' },
  list: { gap: spacing.sm },
  card: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: colors.surface, borderRadius: borderRadius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.md, gap: spacing.sm },
  cardInfo: { flex: 1, gap: 2 },
  cardTitle: { fontFamily: typography.fontFamily.mainSemiBold, fontSize: typography.fontSizes.base, color: colors.text },
  cardSubtitle: { fontFamily: typography.fontFamily.secondary, fontSize: typography.fontSizes.xs, color: colors.textSecondary, lineHeight: 16 },
  cardAction: { alignItems: 'flex-end', gap: spacing.xs },
  badge: { paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, borderRadius: borderRadius.sm },
  badgeText: { fontFamily: typography.fontFamily.secondaryBold, fontSize: typography.fontSizes.xs },
  badgeGranted: { backgroundColor: colors.successSoft },
  badgeGrantedText: { color: colors.success },
  badgeDenied: { backgroundColor: colors.dangerSoft },
  badgeDeniedText: { color: colors.danger },
  badgeRequired: { backgroundColor: colors.warningSoft },
  badgeRequiredText: { color: colors.text },
  enableBtn: { minHeight: 48, minWidth: 108, backgroundColor: colors.primary, borderRadius: borderRadius.md, paddingHorizontal: spacing.md, alignItems: 'center', justifyContent: 'center' },
  enableBtnText: { fontFamily: typography.fontFamily.secondaryBold, fontSize: typography.fontSizes.xs, color: colors.textLight },
  footer: { gap: spacing.sm, marginTop: spacing.xs },
  primaryBtn: { minHeight: 48, backgroundColor: colors.primary, borderRadius: borderRadius.md, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md },
  primaryBtnText: { fontFamily: typography.fontFamily.secondaryBold, fontSize: typography.fontSizes.base, color: colors.textLight },
  signOutBtn: { minHeight: 48, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: borderRadius.md, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md },
  signOutBtnText: { fontFamily: typography.fontFamily.secondarySemiBold, fontSize: typography.fontSizes.sm, color: colors.danger },
  btnDisabled: { opacity: 0.55 },
});
