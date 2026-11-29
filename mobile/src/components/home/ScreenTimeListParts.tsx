import React, { useCallback, useMemo } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { borderRadius, colors, spacing, typography } from '../../theme';
import { ScreenTimeSegment } from '../../types/screenTime';
import { formatMinutesLabel } from '../../utils/screenTimeUtils';

export interface MemberPillOption {
  id: string;
  label: string;
}

export const SEGMENT_ROW_HEIGHT = 56;
export const SEGMENT_ROW_STRIDE = SEGMENT_ROW_HEIGHT + spacing.xs;

export const MemberPill = React.memo(function MemberPill({
  option,
  selected,
  onSelect,
}: {
  option: MemberPillOption;
  selected: boolean;
  onSelect: (id: string) => void;
}) {
  const handlePress = useCallback(() => onSelect(option.id), [onSelect, option.id]);
  return (
    <TouchableOpacity
      style={[styles.memberPill, selected ? styles.memberPillActive : styles.memberPillInactive]}
      onPress={handlePress}
      activeOpacity={0.85}
      accessibilityRole="button"
      accessibilityLabel={`View screen time for ${option.label}`}
      accessibilityState={{ selected }}
    >
      <Text style={[styles.memberPillText, selected && styles.memberPillTextActive]} numberOfLines={1}>
        {option.label}
      </Text>
    </TouchableOpacity>
  );
});

export const SegmentRow = React.memo(function SegmentRow({ item }: { item: ScreenTimeSegment }) {
  const dotStyle = useMemo(() => [styles.segmentDot, { backgroundColor: item.color }], [item.color]);
  return (
    <View style={styles.segmentRow}>
      <View style={styles.segmentLeft}>
        <View style={dotStyle} />
        <Text style={styles.segmentLabel} numberOfLines={1}>
          {item.label}
        </Text>
      </View>
      <View style={styles.segmentRight}>
        <Text style={styles.segmentDuration}>{formatMinutesLabel(item.minutes)}</Text>
        <Text style={styles.segmentPercent}>{item.percentage}%</Text>
      </View>
    </View>
  );
});

export const ScreenTimeLoadingCard = React.memo(function ScreenTimeLoadingCard() {
  return (
    <View style={styles.stateCard} accessibilityLabel="Loading screen time">
      <View style={styles.skeletonRing} />
      <View style={styles.skeletonLineWide} />
      <View style={styles.skeletonLineShort} />
    </View>
  );
});

export const ScreenTimeErrorCard = React.memo(function ScreenTimeErrorCard({
  error,
  onRetry,
}: {
  error: string;
  onRetry: () => void;
}) {
  return (
    <View style={styles.stateCard}>
      <Text style={styles.stateTitle}>Unable to Load Screen Time</Text>
      <Text style={styles.stateBody}>{error}</Text>
      <TouchableOpacity
        style={styles.primaryCta}
        onPress={onRetry}
        activeOpacity={0.85}
        accessibilityRole="button"
        accessibilityLabel="Retry loading screen time"
      >
        <Text style={styles.primaryCtaText}>Retry</Text>
      </TouchableOpacity>
    </View>
  );
});

export const ScreenTimeEmptyCard = React.memo(function ScreenTimeEmptyCard({
  isOwnDevice,
}: {
  isOwnDevice: boolean;
}) {
  return (
    <View style={styles.emptyCard}>
      <Text style={styles.stateTitle}>No Screen Time Recorded Yet</Text>
      <Text style={styles.stateBody}>
        {isOwnDevice
          ? 'Foreground and monitored screen time will appear here as your device tracks today.'
          : 'This household member has not synced screen time for today yet.'}
      </Text>
    </View>
  );
});

export const ScreenTimePartialBanner = React.memo(function ScreenTimePartialBanner({
  nativeModuleAvailable,
  error,
  onRetry,
}: {
  nativeModuleAvailable: boolean;
  error: string | null;
  onRetry: () => void;
}) {
  return (
    <View style={styles.partialBanner}>
      <Text style={styles.partialBannerText}>
        {!nativeModuleAvailable
          ? 'Native Screen Time tracking requires a development build. Showing app session summary.'
          : `Sync notice: ${error ?? 'Showing cached local usage.'}`}
      </Text>
      {error ? (
        <TouchableOpacity
          style={styles.bannerRetryButton}
          onPress={onRetry}
          accessibilityRole="button"
          accessibilityLabel="Retry screen time sync"
        >
          <Text style={styles.bannerRetryText}>Retry</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  memberPill: { minHeight: 48, paddingHorizontal: spacing.md, borderRadius: borderRadius.full, borderWidth: 1, justifyContent: 'center', alignItems: 'center' },
  memberPillActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  memberPillInactive: { backgroundColor: colors.surface, borderColor: colors.border },
  memberPillText: { fontSize: typography.fontSizes.sm, fontFamily: typography.fontFamily.secondaryMedium, color: colors.textSecondary },
  memberPillTextActive: { color: colors.textLight },
  segmentRow: { height: SEGMENT_ROW_HEIGHT, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: colors.surface, borderRadius: borderRadius.md, borderWidth: 1, borderColor: colors.border, paddingHorizontal: spacing.md, marginBottom: spacing.xs },
  segmentLeft: { flexDirection: 'row', alignItems: 'center', flex: 1, marginRight: spacing.sm },
  segmentDot: { width: 12, height: 12, borderRadius: borderRadius.full, marginRight: spacing.sm },
  segmentLabel: { flex: 1, fontSize: typography.fontSizes.sm, fontFamily: typography.fontFamily.secondaryMedium, color: colors.text },
  segmentRight: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  segmentDuration: { fontSize: typography.fontSizes.sm, fontFamily: typography.fontFamily.secondarySemiBold, color: colors.primary },
  segmentPercent: { fontSize: typography.fontSizes.xs, fontFamily: typography.fontFamily.secondary, color: colors.textSecondary, minWidth: 34, textAlign: 'right' },
  stateCard: { backgroundColor: colors.surface, borderRadius: borderRadius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.lg, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.md },
  emptyCard: { backgroundColor: colors.surface, borderRadius: borderRadius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.md, alignItems: 'center' },
  stateTitle: { fontSize: typography.fontSizes.base, fontFamily: typography.fontFamily.mainSemiBold, color: colors.primary, marginBottom: spacing.xs, textAlign: 'center' },
  stateBody: { fontSize: typography.fontSizes.sm, fontFamily: typography.fontFamily.secondary, color: colors.textSecondary, textAlign: 'center' },
  primaryCta: { minHeight: 48, backgroundColor: colors.primary, borderRadius: borderRadius.md, paddingHorizontal: spacing.lg, alignItems: 'center', justifyContent: 'center', marginTop: spacing.sm },
  primaryCtaText: { fontSize: typography.fontSizes.sm, fontFamily: typography.fontFamily.secondaryBold, color: colors.textLight },
  skeletonRing: { width: 160, height: 160, borderRadius: borderRadius.full, borderWidth: 20, borderColor: colors.border, marginBottom: spacing.md },
  skeletonLineWide: { width: '75%', height: 16, borderRadius: borderRadius.sm, backgroundColor: colors.border, marginBottom: spacing.xs },
  skeletonLineShort: { width: '45%', height: 14, borderRadius: borderRadius.sm, backgroundColor: colors.background },
  partialBanner: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.secondarySoft, borderColor: colors.border, borderWidth: 1, borderRadius: borderRadius.md, paddingHorizontal: spacing.md, paddingVertical: spacing.xs, marginBottom: spacing.sm },
  partialBannerText: { flex: 1, fontSize: typography.fontSizes.xs, fontFamily: typography.fontFamily.secondaryMedium, color: colors.primary },
  bannerRetryButton: { minHeight: 48, paddingHorizontal: spacing.sm, justifyContent: 'center' },
  bannerRetryText: { fontSize: typography.fontSizes.xs, fontFamily: typography.fontFamily.secondaryBold, color: colors.primary },
});
