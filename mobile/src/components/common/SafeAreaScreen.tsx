import React, { useMemo } from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { useAdaptiveStatusBar } from '../../hooks/useAdaptiveStatusBar';
import { colors } from '../../theme';
import { ALL_SAFE_AREA_EDGES, SafeAreaEdge } from '../../utils/statusBarLayout';

export interface SafeAreaScreenProps {
  children: React.ReactNode;
  edges?: readonly SafeAreaEdge[];
  backgroundColor?: string;
  topBarBackgroundColor?: string;
  statusBarHidden?: boolean;
  syncSystemBar?: boolean;
  style?: StyleProp<ViewStyle>;
}

/**
 * Adaptive safe-area screen wrapper that supports an optional distinct top
 * status-bar background color (e.g. matching a white header) without double-padding.
 */
export const SafeAreaScreen = React.memo(function SafeAreaScreen({
  children,
  edges = ALL_SAFE_AREA_EDGES,
  backgroundColor = colors.background,
  topBarBackgroundColor,
  statusBarHidden = false,
  syncSystemBar = true,
  style,
}: SafeAreaScreenProps) {
  const hasTopEdge = edges.includes('top');
  const usesSplitTopBar = Boolean(topBarBackgroundColor && hasTopEdge);

  const wrapperEdges = useMemo<readonly SafeAreaEdge[]>(
    () => (usesSplitTopBar ? edges.filter((edge) => edge !== 'top') : edges),
    [edges, usesSplitTopBar]
  );

  const { statusBarHeight, paddingStyle } = useAdaptiveStatusBar({
    backgroundColor: topBarBackgroundColor ?? backgroundColor,
    hidden: statusBarHidden,
    edges: wrapperEdges,
    syncSystemBar,
  });

  const containerBgStyle = useMemo<ViewStyle>(
    () => ({ backgroundColor }),
    [backgroundColor]
  );

  const topSpacerStyle = useMemo<ViewStyle>(
    () => ({
      height: statusBarHidden ? 0 : statusBarHeight,
      backgroundColor: topBarBackgroundColor,
    }),
    [statusBarHidden, statusBarHeight, topBarBackgroundColor]
  );

  return (
    <View style={[styles.container, style, containerBgStyle, paddingStyle]}>
      {usesSplitTopBar ? <View style={topSpacerStyle} /> : null}
      {children}
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
});
