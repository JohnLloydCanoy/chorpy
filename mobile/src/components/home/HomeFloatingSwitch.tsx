import React, { useCallback } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { borderRadius, colors, iconSizes, spacing } from '../../theme';
import { HomeViewMode } from '../../types/screenTime';
import { CalendarSwitchIcon, HomeSwitchIcon } from './HomeHeaderIcons';

export interface HomeFloatingSwitchProps {
  activeView: HomeViewMode;
  onSelectView: (view: HomeViewMode) => void;
}

/**
 * Bottom-center joined pill toggle switching between Home Screen Time and Chore Calendar.
 */
export const HomeFloatingSwitch = React.memo(function HomeFloatingSwitch({
  activeView,
  onSelectView,
}: HomeFloatingSwitchProps) {
  const handleSelectHome = useCallback(() => {
    onSelectView('home');
  }, [onSelectView]);

  const handleSelectCalendar = useCallback(() => {
    onSelectView('calendar');
  }, [onSelectView]);

  const isHomeActive = activeView === 'home';
  const isCalendarActive = activeView === 'calendar';

  return (
    <View style={styles.container} accessibilityRole="tablist">
      <TouchableOpacity
        style={[
          styles.segmentButton,
          styles.leftSegment,
          isHomeActive ? styles.segmentActive : styles.segmentInactive,
        ]}
        onPress={handleSelectHome}
        activeOpacity={0.85}
        accessibilityRole="tab"
        accessibilityLabel="Screen time home view"
        accessibilityState={{ selected: isHomeActive }}
      >
        <HomeSwitchIcon
          size={iconSizes.md}
          color={isHomeActive ? colors.textLight : colors.textSecondary}
        />
      </TouchableOpacity>

      <View style={styles.divider} />

      <TouchableOpacity
        style={[
          styles.segmentButton,
          styles.rightSegment,
          isCalendarActive ? styles.segmentActive : styles.segmentInactive,
        ]}
        onPress={handleSelectCalendar}
        activeOpacity={0.85}
        accessibilityRole="tab"
        accessibilityLabel="Chore calendar view"
        accessibilityState={{ selected: isCalendarActive }}
      >
        <CalendarSwitchIcon
          size={iconSizes.md}
          color={isCalendarActive ? colors.textLight : colors.textSecondary}
        />
      </TouchableOpacity>
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    bottom: spacing.lg,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: borderRadius.full,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    overflow: 'hidden',
    shadowColor: colors.text,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.16,
    shadowRadius: 6,
    elevation: 4,
    zIndex: 20,
  },
  segmentButton: {
    minHeight: 48,
    minWidth: 56,
    paddingHorizontal: spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  leftSegment: {
    borderTopLeftRadius: borderRadius.full,
    borderBottomLeftRadius: borderRadius.full,
  },
  rightSegment: {
    borderTopRightRadius: borderRadius.full,
    borderBottomRightRadius: borderRadius.full,
  },
  segmentActive: {
    backgroundColor: colors.primary,
  },
  segmentInactive: {
    backgroundColor: colors.surface,
  },
  divider: {
    width: 1,
    height: '100%',
    backgroundColor: colors.border,
  },
});
