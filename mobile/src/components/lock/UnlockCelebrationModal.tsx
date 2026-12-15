import React from 'react';
import { Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { borderRadius, colors, spacing, typography } from '../../theme';
import { FlyingBirdIllustration } from '../common/FlyingBirdIllustration';

export interface UnlockCelebrationModalProps {
  visible: boolean;
  childDisplayName: string;
  onDismiss: () => void;
}

export const UnlockCelebrationModal = React.memo(function UnlockCelebrationModal({
  visible,
  childDisplayName,
  onDismiss,
}: UnlockCelebrationModalProps) {
  return (
    <Modal
      visible={visible}
      transparent
      statusBarTranslucent
      animationType="fade"
      onRequestClose={onDismiss}
    >
      <View style={styles.backdrop}>
        <View style={styles.card} accessibilityViewIsModal>
          <FlyingBirdIllustration />
          <Text style={styles.eyebrow}>ALL CHORES APPROVED</Text>
          <Text style={styles.title}>{`Great Job, ${childDisplayName}!`}</Text>
          <Text style={styles.subtitle}>
            Your chores are complete and your device is unlocked. Enjoy your screen time!
          </Text>
          <TouchableOpacity
            style={styles.button}
            onPress={onDismiss}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel="Dismiss celebration and continue"
          >
            <Text style={styles.buttonText}>Awesome, Let&apos;s Go!</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
});

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
  },
  card: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: colors.surface,
    borderRadius: borderRadius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    alignItems: 'center',
    gap: spacing.xs,
  },
  eyebrow: {
    fontFamily: typography.fontFamily.secondaryBold,
    fontSize: typography.fontSizes.xs,
    color: colors.success,
    letterSpacing: 0.8,
  },
  title: {
    fontFamily: typography.fontFamily.mainBold,
    fontSize: typography.fontSizes.xl,
    color: colors.primary,
    textAlign: 'center',
  },
  subtitle: {
    fontFamily: typography.fontFamily.secondary,
    fontSize: typography.fontSizes.sm,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: spacing.sm,
  },
  button: {
    width: '100%',
    minHeight: 48,
    borderRadius: borderRadius.md,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  buttonText: {
    fontFamily: typography.fontFamily.secondaryBold,
    fontSize: typography.fontSizes.base,
    color: colors.textLight,
  },
});
