import React, { useCallback, useMemo } from 'react';
import { FlatList, ListRenderItemInfo, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';
import { borderRadius, colors, spacing, typography } from '../../theme';
import { Profile, UserRole } from '../../types';
import {
  DailyScreenTimeSummary,
  ScreenTimePermissionState,
  ScreenTimeSegment,
} from '../../types/screenTime';
import { buildPieRingSlices, formatMinutesLabel } from '../../utils/screenTimeUtils';
import { isGuardianRole, isParentOrCoParent } from '../../utils/roleUtils';
import { NativeScreenTimeReportCard } from './NativeScreenTimeReportCard';
import {
  MemberPill,
  MemberPillOption,
  ScreenTimeEmptyCard,
  ScreenTimeErrorCard,
  ScreenTimeLoadingCard,
  ScreenTimePartialBanner,
  SEGMENT_ROW_STRIDE,
  SegmentRow,
} from './ScreenTimeListParts';

export interface ScreenTimePieChartProps {
  role: UserRole;
  userId?: string;
  childMembers: Profile[];
  memberNameMap: Record<string, string>;
  selectedTargetUserId: string;
  onSelectTargetUserId: (userId: string) => void;
  summary: DailyScreenTimeSummary | null;
  permissionState: ScreenTimePermissionState;
  canAskAgain: boolean;
  nativeModuleAvailable: boolean;
  nativeReportSupported: boolean;
  loading: boolean;
  error: string | null;
  isPartial: boolean;
  onRequestPermission: () => void;
  onRetry: () => void;
  onUpdateDailyLimit?: (childId: string, minutes: number) => Promise<void>;
  limitSaving?: boolean;
  limitError?: string | null;
}

const CHART_SIZE = 200;
const RING_STROKE = 24;
const RING_RADIUS = (CHART_SIZE - RING_STROKE) / 2 - 4;
const RING_CENTER = CHART_SIZE / 2;
const EMPTY_SEGMENTS: ScreenTimeSegment[] = [];
const LIMIT_PRESETS = [30, 60, 120, 180] as const;
const LIMIT_STEP_MINUTES = 15;
const MIN_LIMIT_MINUTES = 15;
const MAX_LIMIT_MINUTES = 1440;

export const ScreenTimePieChart = React.memo(function ScreenTimePieChart({
  role, userId, childMembers, memberNameMap, selectedTargetUserId,
  onSelectTargetUserId, summary, permissionState, canAskAgain,
  nativeModuleAvailable, nativeReportSupported, loading, error, isPartial,
  onRequestPermission, onRetry, onUpdateDailyLimit, limitSaving = false, limitError = null,
}: ScreenTimePieChartProps) {
  const ownId = userId ?? 'demo';
  const isOwnDevice = selectedTargetUserId === ownId;

  const memberOptions = useMemo<MemberPillOption[]>(() => {
    if (!isGuardianRole(role) || childMembers.length === 0) return [];
    return [
      { id: ownId, label: 'My Device' },
      ...childMembers.map((child) => ({
        id: child.id,
        label: memberNameMap[child.id] || child.full_name || 'Child',
      })),
    ];
  }, [childMembers, memberNameMap, ownId, role]);

  const segments = summary?.segments ?? EMPTY_SEGMENTS;
  const totalMinutes = summary?.totalMinutes ?? 0;
  const dailyLimitMinutes = summary?.dailyLimitMinutes ?? 120;
  const slices = useMemo(() => buildPieRingSlices(segments, RING_RADIUS), [segments]);

  const keyExtractor = useCallback((item: ScreenTimeSegment) => item.id, []);
  const memberKeyExtractor = useCallback((item: MemberPillOption) => item.id, []);

  const getItemLayout = useCallback(
    (_: ArrayLike<ScreenTimeSegment> | null | undefined, index: number) => ({
      length: SEGMENT_ROW_STRIDE,
      offset: SEGMENT_ROW_STRIDE * index,
      index,
    }),
    []
  );

  const renderMemberPill = useCallback(
    ({ item }: ListRenderItemInfo<MemberPillOption>) => (
      <MemberPill
        option={item}
        selected={item.id === selectedTargetUserId}
        onSelect={onSelectTargetUserId}
      />
    ),
    [onSelectTargetUserId, selectedTargetUserId]
  );

  const renderSegmentRow = useCallback(
    ({ item }: ListRenderItemInfo<ScreenTimeSegment>) => <SegmentRow item={item} />,
    []
  );

  const showPermissionCta =
    isOwnDevice &&
    nativeModuleAvailable &&
    (permissionState === 'undetermined' || permissionState === 'denied');

  const showNativeReport =
    isOwnDevice && nativeModuleAvailable && nativeReportSupported && permissionState === 'granted';

  const showLimitEditor = isParentOrCoParent(role) && !isOwnDevice && Boolean(onUpdateDailyLimit);

  const handleStepLimit = useCallback(
    (delta: number) => {
      if (!onUpdateDailyLimit || limitSaving) return;
      const next = Math.max(MIN_LIMIT_MINUTES, Math.min(MAX_LIMIT_MINUTES, dailyLimitMinutes + delta));
      if (next !== dailyLimitMinutes) {
        void onUpdateDailyLimit(selectedTargetUserId, next);
      }
    },
    [dailyLimitMinutes, limitSaving, onUpdateDailyLimit, selectedTargetUserId]
  );

  const listHeader = useMemo(() => {
    if (loading && !summary) return <ScreenTimeLoadingCard />;
    if (error && !summary) return <ScreenTimeErrorCard error={error} onRetry={onRetry} />;

    return (
      <View>
        {memberOptions.length > 0 ? (
          <FlatList
            data={memberOptions}
            horizontal
            showsHorizontalScrollIndicator={false}
            keyExtractor={memberKeyExtractor}
            renderItem={renderMemberPill}
            contentContainerStyle={styles.memberListContent}
            style={styles.memberList}
          />
        ) : null}

        {!nativeModuleAvailable || isPartial || error ? (
          <ScreenTimePartialBanner
            nativeModuleAvailable={nativeModuleAvailable}
            error={error}
            onRetry={onRetry}
          />
        ) : null}

        <View style={styles.chartCard}>
          <View style={styles.chartHeader}>
            <Text style={styles.cardTitle}>Today&apos;s Phone Screen Time</Text>
            <Text style={styles.dateBadge}>{summary?.summaryDate ?? 'Today'}</Text>
          </View>

          <View style={styles.chartWrapper}>
            <Svg width={CHART_SIZE} height={CHART_SIZE} viewBox={`0 0 ${CHART_SIZE} ${CHART_SIZE}`}>
              <Circle
                cx={RING_CENTER}
                cy={RING_CENTER}
                r={RING_RADIUS}
                stroke={colors.border}
                strokeWidth={RING_STROKE}
                fill="none"
              />
              <G>
                {slices.map((slice) => (
                  <Circle
                    key={slice.id}
                    cx={RING_CENTER}
                    cy={RING_CENTER}
                    r={RING_RADIUS}
                    stroke={slice.color}
                    strokeWidth={RING_STROKE}
                    strokeDasharray={slice.strokeDasharray}
                    strokeDashoffset={slice.strokeDashoffset}
                    rotation={slice.rotationDeg}
                    originX={RING_CENTER}
                    originY={RING_CENTER}
                    strokeLinecap="butt"
                    fill="none"
                  />
                ))}
              </G>
            </Svg>
            <View pointerEvents="none" style={styles.centerOverlay}>
              <Text style={styles.totalDurationText}>{formatMinutesLabel(totalMinutes)}</Text>
              <Text style={styles.limitSubtitle}>of {formatMinutesLabel(dailyLimitMinutes)} limit</Text>
            </View>
          </View>

          {showPermissionCta ? (
            <TouchableOpacity
              style={styles.primaryCta}
              onPress={onRequestPermission}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityLabel="Enable Screen Time tracking"
            >
              <Text style={styles.primaryCtaText}>
                {canAskAgain ? 'Enable Screen Time' : 'Open Screen Time Settings'}
              </Text>
            </TouchableOpacity>
          ) : null}

          {showLimitEditor ? (
            <View style={styles.limitEditor}>
              <Text style={styles.limitEditorTitle}>Daily Screen Time Limit</Text>
              <View style={styles.limitStepperRow}>
                <TouchableOpacity
                  style={[styles.limitStepBtn, (limitSaving || dailyLimitMinutes <= MIN_LIMIT_MINUTES) && styles.limitBtnDisabled]}
                  onPress={() => handleStepLimit(-LIMIT_STEP_MINUTES)}
                  disabled={limitSaving || dailyLimitMinutes <= MIN_LIMIT_MINUTES}
                  accessibilityRole="button"
                  accessibilityLabel="Decrease daily screen time limit by 15 minutes"
                >
                  <Text style={styles.limitStepText}>-15m</Text>
                </TouchableOpacity>
                <Text style={styles.limitValueText}>{formatMinutesLabel(dailyLimitMinutes)}</Text>
                <TouchableOpacity
                  style={[styles.limitStepBtn, (limitSaving || dailyLimitMinutes >= MAX_LIMIT_MINUTES) && styles.limitBtnDisabled]}
                  onPress={() => handleStepLimit(LIMIT_STEP_MINUTES)}
                  disabled={limitSaving || dailyLimitMinutes >= MAX_LIMIT_MINUTES}
                  accessibilityRole="button"
                  accessibilityLabel="Increase daily screen time limit by 15 minutes"
                >
                  <Text style={styles.limitStepText}>+15m</Text>
                </TouchableOpacity>
              </View>
              <View style={styles.presetRow}>
                {LIMIT_PRESETS.map((preset) => {
                  const isActive = preset === dailyLimitMinutes;
                  return (
                    <TouchableOpacity
                      key={preset}
                      style={[styles.presetChip, isActive && styles.presetChipActive]}
                      onPress={() => onUpdateDailyLimit?.(selectedTargetUserId, preset)}
                      disabled={limitSaving}
                      accessibilityRole="button"
                      accessibilityLabel={`Set daily limit to ${formatMinutesLabel(preset)}`}
                    >
                      <Text style={[styles.presetChipText, isActive && styles.presetChipTextActive]}>
                        {formatMinutesLabel(preset)}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              {limitError ? <Text style={styles.limitErrorText}>{limitError}</Text> : null}
            </View>
          ) : null}
        </View>

        {showNativeReport ? <NativeScreenTimeReportCard /> : null}

        <Text style={styles.breakdownHeading}>Usage Breakdown</Text>
      </View>
    );
  }, [
    canAskAgain, dailyLimitMinutes, error, handleStepLimit, isPartial, limitError,
    limitSaving, loading, memberKeyExtractor, memberOptions, nativeModuleAvailable,
    onRequestPermission, onRetry, onUpdateDailyLimit, renderMemberPill,
    selectedTargetUserId, showLimitEditor, showNativeReport, showPermissionCta,
    slices, summary, totalMinutes,
  ]);

  const emptyComponent = useMemo(() => {
    if ((loading && !summary) || (error && !summary)) return undefined;
    return <ScreenTimeEmptyCard isOwnDevice={isOwnDevice} />;
  }, [error, isOwnDevice, loading, summary]);

  return (
    <FlatList
      data={segments}
      keyExtractor={keyExtractor}
      renderItem={renderSegmentRow}
      getItemLayout={getItemLayout}
      ListHeaderComponent={listHeader}
      ListEmptyComponent={emptyComponent}
      contentContainerStyle={styles.listContent}
      showsVerticalScrollIndicator={false}
    />
  );
});

const styles = StyleSheet.create({
  listContent: { paddingBottom: 96 },
  memberList: { marginBottom: spacing.sm },
  memberListContent: { gap: spacing.xs, paddingVertical: spacing.xs },
  chartCard: { backgroundColor: colors.surface, borderRadius: borderRadius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.md, marginBottom: spacing.md, alignItems: 'center' },
  chartHeader: { width: '100%', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.sm },
  cardTitle: { fontSize: typography.fontSizes.base, fontFamily: typography.fontFamily.mainSemiBold, color: colors.primary },
  dateBadge: { fontSize: typography.fontSizes.xs, fontFamily: typography.fontFamily.secondaryMedium, color: colors.textSecondary, backgroundColor: colors.background, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, borderRadius: borderRadius.full, borderWidth: 1, borderColor: colors.border },
  chartWrapper: { width: CHART_SIZE, height: CHART_SIZE, alignItems: 'center', justifyContent: 'center', marginVertical: spacing.sm },
  centerOverlay: { position: 'absolute', alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md },
  totalDurationText: { fontSize: typography.fontSizes.xxl, fontFamily: typography.fontFamily.mainBold, color: colors.primary },
  limitSubtitle: { fontSize: typography.fontSizes.xs, fontFamily: typography.fontFamily.secondary, color: colors.textSecondary },
  primaryCta: { minHeight: 48, backgroundColor: colors.primary, borderRadius: borderRadius.md, paddingHorizontal: spacing.lg, alignItems: 'center', justifyContent: 'center', marginTop: spacing.sm },
  primaryCtaText: { fontSize: typography.fontSizes.sm, fontFamily: typography.fontFamily.secondaryBold, color: colors.textLight },
  limitEditor: { width: '100%', marginTop: spacing.md, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.border, gap: spacing.sm },
  limitEditorTitle: { fontSize: typography.fontSizes.xs, fontFamily: typography.fontFamily.secondaryBold, color: colors.textSecondary, textTransform: 'uppercase', letterSpacing: 0.5, textAlign: 'center' },
  limitStepperRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  limitStepBtn: { minHeight: 48, minWidth: 64, paddingHorizontal: spacing.md, borderRadius: borderRadius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center' },
  limitBtnDisabled: { opacity: 0.45 },
  limitStepText: { fontSize: typography.fontSizes.sm, fontFamily: typography.fontFamily.secondaryBold, color: colors.primary },
  limitValueText: { fontSize: typography.fontSizes.lg, fontFamily: typography.fontFamily.mainBold, color: colors.primary },
  presetRow: { flexDirection: 'row', gap: spacing.xs, justifyContent: 'space-between' },
  presetChip: { flex: 1, minHeight: 48, borderRadius: borderRadius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.xs },
  presetChipActive: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  presetChipText: { fontSize: typography.fontSizes.xs, fontFamily: typography.fontFamily.secondarySemiBold, color: colors.textSecondary },
  presetChipTextActive: { color: colors.primary },
  limitErrorText: { fontSize: typography.fontSizes.xs, fontFamily: typography.fontFamily.secondaryMedium, color: colors.danger, textAlign: 'center' },
  breakdownHeading: { fontSize: typography.fontSizes.sm, fontFamily: typography.fontFamily.secondarySemiBold, color: colors.primary, marginBottom: spacing.xs },
});
