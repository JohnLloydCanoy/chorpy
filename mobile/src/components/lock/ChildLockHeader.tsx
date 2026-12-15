import React from 'react';
import { Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { borderRadius, colors, iconSizes, spacing, typography } from '../../theme';

export interface ChildLockHeaderProps {
  actionableCount: number;
  completedCount?: number;
  totalCount?: number;
  canDrawOverlays: boolean;
  isPartial: boolean;
  choresError: string | null;
  onOpenOverlaySettings: () => void;
  onRetrySync: () => void;
}

const LockShieldIcon = React.memo(function LockShieldIcon() {
  return (
    <Svg
      width={iconSizes.xl}
      height={iconSizes.xl}
      viewBox="0 0 24 24"
      fill="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Rect x={5} y={11} width={14} height={10} rx={2.5} stroke={colors.secondary} strokeWidth={2} />
      <Path d="M8 11V7a4 4 0 0 1 8 0v4" stroke={colors.secondary} strokeWidth={2} strokeLinecap="round" />
    </Svg>
  );
});

export const ChildLockHeader = React.memo(function ChildLockHeader({
  actionableCount,
  completedCount = 0,
  totalCount = 0,
  canDrawOverlays,
  isPartial,
  choresError,
  onOpenOverlaySettings,
  onRetrySync,
}: ChildLockHeaderProps) {
  const progressPct = totalCount > 0 ? Math.min(100, Math.round((completedCount / totalCount) * 100)) : 0;
  const subtitleText =
    actionableCount > 0
      ? `Complete ${actionableCount} assigned ${actionableCount === 1 ? 'chore' : 'chores'} and submit photo proof to unlock.`
      : 'Your submitted proof is waiting for parent review. Stay here until approved.';

  return (
    <View style={styles.wrapper}>
      <View style={styles.heroCard}>
        <View style={styles.badgeCircle}>
          <LockShieldIcon />
        </View>
        <View style={styles.heroTextBox}>
          <Text style={styles.eyebrow}>CHORPY DEVICE PROTECTION</Text>
          <Text style={styles.heroTitle}>Device Locked Until Chores Are Done</Text>
          <Text style={styles.heroSubtitle}>{subtitleText}</Text>
          {totalCount > 0 ? (
            <View style={styles.progressWrap}>
              <View style={styles.progressLabelRow}>
                <Text style={styles.progressLabel}>{`${completedCount} of ${totalCount} Chores Done`}</Text>
                <Text style={styles.progressPct}>{`${progressPct}%`}</Text>
              </View>
              <View style={styles.progressTrack}>
                <View style={[styles.progressFill, { width: `${progressPct}%` }]} />
              </View>
            </View>
          ) : null}
        </View>
      </View>

      {!canDrawOverlays && Platform.OS === 'android' ? (
        <View style={styles.overlayBanner}>
          <View style={styles.bannerCopy}>
            <Text style={styles.bannerTitle}>Overlay Protection Disabled</Text>
            <Text style={styles.bannerText}>
              Enable Display Over Other Apps to keep Chorpy protection active.
            </Text>
          </View>
          <TouchableOpacity
            style={styles.bannerButton}
            onPress={onOpenOverlaySettings}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel="Enable Display Over Other Apps permission"
          >
            <Text style={styles.bannerButtonText}>Enable Overlay</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      {isPartial ? (
        <View style={styles.partialBanner}>
          <Text style={styles.partialText}>
            {choresError ? `Sync notice: ${choresError}` : 'Syncing your chore submission...'}
          </Text>
          {choresError ? (
            <TouchableOpacity
              style={styles.partialRetry}
              onPress={onRetrySync}
              accessibilityRole="button"
              accessibilityLabel="Retry syncing chores"
            >
              <Text style={styles.partialRetryText}>Retry</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  wrapper: { gap: spacing.sm },
  heroCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surfaceCardDark, borderRadius: borderRadius.xl, borderWidth: 1, borderColor: colors.borderDark, padding: spacing.md, gap: spacing.md },
  badgeCircle: { width: 56, height: 56, borderRadius: borderRadius.full, backgroundColor: colors.primaryDark, borderWidth: 1, borderColor: colors.borderDark, alignItems: 'center', justifyContent: 'center' },
  heroTextBox: { flex: 1, gap: 2 },
  eyebrow: { fontFamily: typography.fontFamily.secondaryBold, fontSize: typography.fontSizes.xs, color: colors.secondary, letterSpacing: 0.7 },
  heroTitle: { fontFamily: typography.fontFamily.mainBold, fontSize: typography.fontSizes.lg, color: colors.textLight },
  heroSubtitle: { fontFamily: typography.fontFamily.secondary, fontSize: typography.fontSizes.xs, color: colors.textMuted, lineHeight: 18 },
  progressWrap: { marginTop: spacing.xs, gap: 4 },
  progressLabelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  progressLabel: { fontFamily: typography.fontFamily.secondaryBold, fontSize: typography.fontSizes.xs, color: colors.secondary },
  progressPct: { fontFamily: typography.fontFamily.secondaryBold, fontSize: typography.fontSizes.xs, color: colors.textLight },
  progressTrack: { height: 6, borderRadius: borderRadius.full, backgroundColor: colors.borderDark, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: borderRadius.full, backgroundColor: colors.secondary },
  overlayBanner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: colors.warningSoft, borderRadius: borderRadius.lg, borderWidth: 1, borderColor: colors.warning, padding: spacing.sm, gap: spacing.sm },
  bannerCopy: { flex: 1 },
  bannerTitle: { fontFamily: typography.fontFamily.secondaryBold, fontSize: typography.fontSizes.xs, color: colors.text },
  bannerText: { fontFamily: typography.fontFamily.secondary, fontSize: typography.fontSizes.xs, color: colors.text },
  bannerButton: { minHeight: 48, backgroundColor: colors.primary, borderRadius: borderRadius.md, paddingHorizontal: spacing.md, alignItems: 'center', justifyContent: 'center' },
  bannerButtonText: { fontFamily: typography.fontFamily.secondaryBold, fontSize: typography.fontSizes.xs, color: colors.textLight },
  partialBanner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: colors.surfaceCardDark, borderRadius: borderRadius.md, borderWidth: 1, borderColor: colors.borderDark, paddingHorizontal: spacing.md, paddingVertical: spacing.xs },
  partialText: { flex: 1, fontFamily: typography.fontFamily.secondary, fontSize: typography.fontSizes.xs, color: colors.secondary },
  partialRetry: { minHeight: 48, justifyContent: 'center', paddingLeft: spacing.sm },
  partialRetryText: { fontFamily: typography.fontFamily.secondaryBold, fontSize: typography.fontSizes.xs, color: colors.textLight },
});
