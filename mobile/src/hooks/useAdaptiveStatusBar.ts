import { useCallback, useEffect, useMemo } from 'react';
import { Platform, useWindowDimensions, ViewStyle } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { EdgeInsets, useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../theme';
import {
  AdaptiveBarStyle,
  getSafeAreaEdgePadding,
  resolveAdaptiveStatusBarConfig,
  SafeAreaEdge,
} from '../utils/statusBarLayout';

export interface UseAdaptiveStatusBarOptions {
  backgroundColor?: string;
  hidden?: boolean;
  animated?: boolean;
  edges?: readonly SafeAreaEdge[];
  extraPadding?: Partial<Record<SafeAreaEdge, number>>;
  syncSystemBar?: boolean;
}

export interface UseAdaptiveStatusBarResult {
  insets: EdgeInsets;
  barStyle: AdaptiveBarStyle;
  statusBarHeight: number;
  paddingStyle: ViewStyle;
  getEdgePadding: (
    edges?: readonly SafeAreaEdge[],
    extraPadding?: Partial<Record<SafeAreaEdge, number>>
  ) => ViewStyle;
}

/**
 * Computes safe-area insets and adaptive WCAG-compliant status bar style,
 * optionally syncing the native system status bar on iOS and Android.
 */
export function useAdaptiveStatusBar(
  options: UseAdaptiveStatusBarOptions = {}
): UseAdaptiveStatusBarResult {
  const {
    backgroundColor = colors.background,
    hidden = false,
    animated = true,
    edges,
    extraPadding,
    syncSystemBar = true,
  } = options;

  const insets = useSafeAreaInsets();
  useWindowDimensions();

  const extraTop = extraPadding?.top;
  const extraBottom = extraPadding?.bottom;
  const extraLeft = extraPadding?.left;
  const extraRight = extraPadding?.right;

  const config = useMemo(
    () =>
      resolveAdaptiveStatusBarConfig({
        insets,
        backgroundColor,
        hidden,
        edges,
        extraPadding:
          extraTop !== undefined ||
          extraBottom !== undefined ||
          extraLeft !== undefined ||
          extraRight !== undefined
            ? {
                top: extraTop,
                bottom: extraBottom,
                left: extraLeft,
                right: extraRight,
              }
            : undefined,
      }),
    [
      insets,
      backgroundColor,
      hidden,
      edges,
      extraTop,
      extraBottom,
      extraLeft,
      extraRight,
    ]
  );

  useEffect(() => {
    if (!syncSystemBar || Platform.OS === 'web') return;
    try {
      StatusBar.setStyle(config.barStyle, animated);
      StatusBar.setHidden(Boolean(hidden), 'fade');
    } catch {
      // Ignore imperative status bar sync errors on unsupported environments
    }
  }, [syncSystemBar, config.barStyle, animated, hidden]);

  const getEdgePadding = useCallback(
    (
      customEdges?: readonly SafeAreaEdge[],
      customExtraPadding?: Partial<Record<SafeAreaEdge, number>>
    ) => getSafeAreaEdgePadding(insets, customEdges, customExtraPadding),
    [insets]
  );

  return useMemo(
    () => ({
      insets,
      barStyle: config.barStyle,
      statusBarHeight: config.statusBarHeight,
      paddingStyle: config.containerPaddingStyle,
      getEdgePadding,
    }),
    [insets, config.barStyle, config.statusBarHeight, config.containerPaddingStyle, getEdgePadding]
  );
}
