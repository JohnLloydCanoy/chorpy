import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { borderRadius, colors, spacing, typography } from '../../theme';

export interface AuthenticatedHeaderProps {
  subtitle: string;
  onTriggerDemoSplash: () => void;
  onSignOut: () => void;
}

export const AuthenticatedHeader = React.memo(function AuthenticatedHeader({
  subtitle,
  onTriggerDemoSplash,
  onSignOut,
}: AuthenticatedHeaderProps) {
  return (
    <View style={styles.header}>
      <View style={styles.headerLeft}>
        <View style={styles.headerBadge}>
          <Text style={styles.headerBadgeText}>C</Text>
        </View>
        <View>
          <Text style={styles.headerTitle}>Chorpy</Text>
          <Text style={styles.headerUser}>{subtitle}</Text>
        </View>
      </View>

      <View style={styles.headerActions}>
        <TouchableOpacity
          style={styles.headerDemoButton}
          onPress={onTriggerDemoSplash}
          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
          accessibilityRole="button"
          accessibilityLabel="Preview flying Chorpy splash screen"
        >
          <Text style={styles.headerDemoText}>Demo Splash</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.signOutButton}
          onPress={onSignOut}
          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
          accessibilityRole="button"
          accessibilityLabel="Sign out of Chorpy"
        >
          <Text style={styles.signOutText}>Sign Out</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: colors.surface, paddingHorizontal: '2.5%', paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  headerBadge: { width: 32, height: 32, borderRadius: borderRadius.full, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  headerBadgeText: { fontFamily: typography.fontFamily.mainBold, fontSize: typography.fontSizes.lg, color: colors.textLight },
  headerTitle: { fontFamily: typography.fontFamily.mainBold, fontSize: 18, color: colors.primary },
  headerUser: { fontFamily: typography.fontFamily.secondaryMedium, fontSize: 11, color: colors.textSecondary },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  headerDemoButton: { paddingVertical: spacing.xs, paddingHorizontal: spacing.sm, backgroundColor: colors.primarySoft, borderColor: colors.primary, borderWidth: 1, borderRadius: borderRadius.sm, minHeight: 38, justifyContent: 'center' },
  headerDemoText: { fontFamily: typography.fontFamily.secondarySemiBold, fontSize: 12, color: colors.primary },
  signOutButton: { paddingVertical: spacing.xs, paddingHorizontal: spacing.md, backgroundColor: colors.dangerSoft, borderColor: colors.dangerBorder, borderWidth: 1, borderRadius: borderRadius.sm, minHeight: 38, justifyContent: 'center' },
  signOutText: { fontFamily: typography.fontFamily.secondarySemiBold, fontSize: 12, color: colors.danger },
});
