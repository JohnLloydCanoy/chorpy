import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Ellipse, Path, Polygon } from 'react-native-svg';
import { borderRadius, colors } from '../../theme';

interface ChorpyCrestProps {
  size?: number;
}

export function ChorpyCrest({ size = 56 }: ChorpyCrestProps) {
  return (
    <View
      style={[styles.badge, { width: size, height: size }]}
      accessible
      accessibilityRole="image"
      accessibilityLabel="Chorpy mascot crest"
    >
      <Svg width={size * 0.72} height={size * 0.72} viewBox="0 0 108 88">
        <Polygon points="12,48 28,42 26,56 8,58" fill={colors.primaryDark} />
        <Ellipse cx={54} cy={48} rx={27} ry={22} fill={colors.primary} />
        <Ellipse cx={59} cy={53} rx={17} ry={14} fill={colors.warningSoft} />
        <Path d="M35 34 Q54 18 76 32 Q66 24 44 26 Z" fill={colors.primaryDark} />
        <Path
          d="M28 46 Q46 34 62 48 Q50 62 30 56 Z"
          fill={colors.secondary}
          stroke={colors.primaryDark}
          strokeWidth={2}
        />
        <Ellipse cx={64} cy={44} rx={8} ry={7} fill={colors.surface} />
        <Circle cx={63} cy={45} r={2.5} fill={colors.primary} />
        <Circle cx={71} cy={36} r={5.5} fill={colors.surface} />
        <Circle cx={72.5} cy={36} r={3} fill={colors.text} />
        <Polygon points="79,38 95,43 79,48" fill={colors.warning} />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    borderRadius: borderRadius.full,
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
