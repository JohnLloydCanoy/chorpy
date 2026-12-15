import React, { useCallback } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { borderRadius, colors, iconSizes, spacing, typography } from '../../theme';
import { Chore, ChoreStatus } from '../../types';
import { formatCompactChoreTiming } from '../../utils/choreScheduleUtils';
import { ChevronRightIcon } from '../home/HomeHeaderIcons';

export const LOCK_CHORE_ROW_HEIGHT = 96;

interface ChildLockChoreCardProps {
  chore: Chore;
  isPendingSync: boolean;
  onPress: (chore: Chore) => void;
}

const STATUS_LABELS: Record<ChoreStatus, string> = {
  pending: 'To Do',
  awaiting_approval: 'In Review',
  approved: 'Approved',
  rejected: 'Redo Needed',
};

export const ChildLockChoreCard = React.memo(function ChildLockChoreCard({
  chore,
  isPendingSync,
  onPress,
}: ChildLockChoreCardProps) {
  const isDisabled = isPendingSync || chore.id.startsWith('temp-');

  const handlePress = useCallback(() => {
    if (!isDisabled) {
      onPress(chore);
    }
  }, [chore, isDisabled, onPress]);

  const badgeStyle = isPendingSync
    ? styles.badgeSync
    : chore.status === 'awaiting_approval'
    ? styles.badgeReview
    : chore.status === 'rejected'
    ? styles.badgeRejected
    : styles.badgePending;

  const badgeTextStyle = isPendingSync
    ? styles.badgeSyncText
    : chore.status === 'awaiting_approval'
    ? styles.badgeReviewText
    : chore.status === 'rejected'
    ? styles.badgeRejectedText
    : styles.badgePendingText;

  const statusText = isPendingSync ? 'Uploading' : STATUS_LABELS[chore.status];
  const timingLabel = formatCompactChoreTiming(chore);
  const rejectionNote =
    chore.status === 'rejected' && chore.rejection_reason?.trim()
      ? chore.rejection_reason.trim()
      : null;

  return (
    <View style={styles.rowSlot}>
      <TouchableOpacity
        style={[styles.card, isDisabled && styles.cardDisabled]}
        onPress={handlePress}
        disabled={isDisabled}
        activeOpacity={0.8}
        accessibilityRole="button"
        accessibilityLabel={`${chore.title}, status ${statusText}`}
        accessibilityHint="Opens chore details to capture and submit photo proof"
      >
        <View style={styles.infoColumn}>
          <Text style={styles.title} numberOfLines={1}>
            {chore.title}
          </Text>
          <Text style={rejectionNote ? styles.rejectionNote : styles.timing} numberOfLines={1}>
            {chore.status === 'awaiting_approval'
              ? 'Waiting for parent verification'
              : rejectionNote
              ? `Parent note: ${rejectionNote}`
              : timingLabel}
          </Text>
          <Text style={styles.actionHint} numberOfLines={1}>
            {chore.status === 'awaiting_approval'
              ? 'Tap to view submission'
              : 'Tap to take photo proof'}
          </Text>
        </View>
        <View style={styles.rightColumn}>
          <View style={[styles.badge, badgeStyle]}>
            <Text style={[styles.badgeText, badgeTextStyle]} numberOfLines={1}>
              {statusText}
            </Text>
          </View>
          <ChevronRightIcon size={iconSizes.md} color={colors.secondary} />
        </View>
      </TouchableOpacity>
    </View>
  );
});

const styles = StyleSheet.create({
  rowSlot: {
    height: LOCK_CHORE_ROW_HEIGHT,
    paddingBottom: spacing.sm,
  },
  card: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceCardDark,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: colors.borderDark,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    gap: spacing.sm,
  },
  cardDisabled: {
    opacity: 0.65,
  },
  infoColumn: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontFamily: typography.fontFamily.mainSemiBold,
    fontSize: typography.fontSizes.base,
    color: colors.textLight,
  },
  timing: {
    fontFamily: typography.fontFamily.secondary,
    fontSize: typography.fontSizes.xs,
    color: colors.textMuted,
  },
  rejectionNote: {
    fontFamily: typography.fontFamily.secondarySemiBold,
    fontSize: typography.fontSizes.xs,
    color: colors.danger,
  },
  actionHint: {
    fontFamily: typography.fontFamily.secondaryMedium,
    fontSize: typography.fontSizes.xs,
    color: colors.secondary,
  },
  rightColumn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  badge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: borderRadius.sm,
  },
  badgeText: {
    fontFamily: typography.fontFamily.secondaryBold,
    fontSize: typography.fontSizes.xs,
  },
  badgePending: {
    backgroundColor: colors.warningSoft,
  },
  badgePendingText: {
    color: colors.text,
  },
  badgeReview: {
    backgroundColor: colors.secondarySoft,
  },
  badgeReviewText: {
    color: colors.primary,
  },
  badgeRejected: {
    backgroundColor: colors.dangerSoft,
  },
  badgeRejectedText: {
    color: colors.danger,
  },
  badgeSync: {
    backgroundColor: colors.primarySoft,
  },
  badgeSyncText: {
    color: colors.primary,
  },
});
