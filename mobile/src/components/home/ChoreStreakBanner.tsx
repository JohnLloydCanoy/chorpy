import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { borderRadius, colors, spacing, typography } from '../../theme';
import { ChoreStreak } from '../../types';
import { formatBonusMinutesLabel } from '../../utils/meritUtils';

export interface ChoreStreakBannerProps {
  streak: ChoreStreak | null;
  childName?: string;
}

export const ChoreStreakBanner = React.memo(function ChoreStreakBanner({
  streak,
  childName,
}: ChoreStreakBannerProps) {
  const currentStreak = streak?.current_streak ?? 0;
  const longestStreak = streak?.longest_streak ?? 0;
  const totalApproved = streak?.total_approved ?? 0;
  const bonusLabel = formatBonusMinutesLabel(streak?.bonus_minutes_earned ?? 0);

  return (
    <View style={styles.card}>
      <View style={styles.topRow}>
        <View style={styles.titleBlock}>
          <Text style={styles.eyebrow}>
            {childName ? `${childName.toUpperCase()} MERIT` : 'CHORE STREAK & MERIT'}
          </Text>
          <Text style={styles.title}>
            {totalApproved > 0
              ? `${currentStreak}-Day Streak`
              : 'Start a Chore Streak'}
          </Text>
        </View>
        <View style={styles.bonusPill}>
          <Text style={styles.bonusPillText}>{bonusLabel}</Text>
        </View>
      </View>

      <Text style={styles.subtitle}>
        {totalApproved > 0
          ? `${totalApproved} approved ${totalApproved === 1 ? 'chore' : 'chores'} • Best: ${longestStreak}-day streak (+15m per approval)`
          : 'Complete and get chores approved to earn +15m bonus screen time.'}
      </Text>
    </View>
  );
});

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.xs,
    marginBottom: spacing.sm,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  titleBlock: {
    flex: 1,
    gap: 2,
  },
  eyebrow: {
    fontFamily: typography.fontFamily.secondaryBold,
    fontSize: typography.fontSizes.xs,
    color: colors.secondaryDark,
    letterSpacing: 0.6,
  },
  title: {
    fontFamily: typography.fontFamily.mainBold,
    fontSize: typography.fontSizes.lg,
    color: colors.primary,
  },
  bonusPill: {
    backgroundColor: colors.successSoft,
    borderWidth: 1,
    borderColor: colors.successBorder,
    borderRadius: borderRadius.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  bonusPillText: {
    fontFamily: typography.fontFamily.secondaryBold,
    fontSize: typography.fontSizes.xs,
    color: colors.success,
  },
  subtitle: {
    fontFamily: typography.fontFamily.secondary,
    fontSize: typography.fontSizes.xs,
    color: colors.textSecondary,
    lineHeight: 16,
  },
});
