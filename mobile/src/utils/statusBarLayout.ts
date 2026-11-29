import { Platform, StatusBar as RNStatusBar, ViewStyle } from 'react-native';
import type { EdgeInsets } from 'react-native-safe-area-context';
import type { StatusBarStyle } from 'expo-status-bar';
import { colors, spacing, borderRadius } from '../theme';

export type SafeAreaEdge = 'top' | 'bottom' | 'left' | 'right';
export type AdaptiveBarStyle = Exclude<StatusBarStyle, 'auto' | 'inverted'>;

export const ALL_SAFE_AREA_EDGES: readonly SafeAreaEdge[] = ['top', 'bottom', 'left', 'right'];

export interface AdaptiveStatusBarConfigInput {
  insets: EdgeInsets;
  backgroundColor?: string;
  hidden?: boolean;
  edges?: readonly SafeAreaEdge[];
  extraPadding?: Partial<Record<SafeAreaEdge, number>>;
}

export interface AdaptiveStatusBarConfig {
  barStyle: AdaptiveBarStyle;
  rnBarStyle: 'light-content' | 'dark-content';
  statusBarHeight: number;
  insets: EdgeInsets;
  containerPaddingStyle: ViewStyle;
  hidden: boolean;
}

export interface PopoverAnchorRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface AnchoredPopoverGeometryInput {
  anchor: PopoverAnchorRect | null;
  windowWidth: number;
  windowHeight: number;
  insets: EdgeInsets;
  caretWidth?: number;
}

export interface AnchoredPopoverGeometry {
  popoverWidth: number;
  top: number;
  left: number;
  maxHeight: number;
  caretLeft: number;
}

interface RgbChannels {
  r: number;
  g: number;
  b: number;
}

function parseColorChannels(colorStr: string): RgbChannels | null {
  const trimmed = colorStr.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith('#')) {
    const hex = trimmed.slice(1);
    if (hex.length === 3 || hex.length === 4) {
      const r = parseInt(hex[0] + hex[0], 16);
      const g = parseInt(hex[1] + hex[1], 16);
      const b = parseInt(hex[2] + hex[2], 16);
      return Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b) ? null : { r, g, b };
    }
    if (hex.length === 6 || hex.length === 8) {
      const r = parseInt(hex.slice(0, 2), 16);
      const g = parseInt(hex.slice(2, 4), 16);
      const b = parseInt(hex.slice(4, 6), 16);
      return Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b) ? null : { r, g, b };
    }
    return null;
  }

  const rgbMatch = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*[\d.]+)?\s*\)$/i.exec(trimmed);
  if (!rgbMatch) return null;

  const r = Math.max(0, Math.min(255, Number(rgbMatch[1])));
  const g = Math.max(0, Math.min(255, Number(rgbMatch[2])));
  const b = Math.max(0, Math.min(255, Number(rgbMatch[3])));
  return Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b) ? null : { r, g, b };
}

function linearizeChannel(channel255: number): number {
  const srgb = channel255 / 255;
  return srgb <= 0.03928 ? srgb / 12.92 : Math.pow((srgb + 0.055) / 1.055, 2.4);
}

/**
 * Computes WCAG relative luminance from a hex/rgb surface color and returns
 * `'light'` icons for dark backgrounds or `'dark'` icons for light backgrounds.
 */
export function resolveAdaptiveStatusBarStyle(
  backgroundColor: string = colors.background
): AdaptiveBarStyle {
  const parsed = parseColorChannels(backgroundColor) ?? parseColorChannels(colors.background);
  if (!parsed) return 'dark';

  const r = linearizeChannel(parsed.r);
  const g = linearizeChannel(parsed.g);
  const b = linearizeChannel(parsed.b);
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;

  return luminance < 0.179 ? 'light' : 'dark';
}

/**
 * Resolves the effective top status bar height across iOS, Android, and Web,
 * falling back to `StatusBar.currentHeight` on Android when top inset is 0.
 */
export function resolveStatusBarHeight(insetsTop: number): number {
  if (insetsTop > 0) return insetsTop;
  return Platform.OS === 'android' ? RNStatusBar.currentHeight ?? 0 : 0;
}

/**
 * Builds edge-specific padding combining hardware safe-area insets with optional
 * per-edge spacing offsets.
 */
export function getSafeAreaEdgePadding(
  insets: EdgeInsets,
  edges: readonly SafeAreaEdge[] = ALL_SAFE_AREA_EDGES,
  extraPadding?: Partial<Record<SafeAreaEdge, number>>
): ViewStyle {
  return {
    ...(edges.includes('top')
      ? { paddingTop: resolveStatusBarHeight(insets.top) + (extraPadding?.top ?? 0) }
      : undefined),
    ...(edges.includes('bottom')
      ? { paddingBottom: insets.bottom + (extraPadding?.bottom ?? 0) }
      : undefined),
    ...(edges.includes('left')
      ? { paddingLeft: insets.left + (extraPadding?.left ?? 0) }
      : undefined),
    ...(edges.includes('right')
      ? { paddingRight: insets.right + (extraPadding?.right ?? 0) }
      : undefined),
  };
}

/**
 * Resolves adaptive status bar style, platform bar height, and container safe-area padding.
 */
export function resolveAdaptiveStatusBarConfig({
  insets,
  backgroundColor = colors.background,
  hidden = false,
  edges = ALL_SAFE_AREA_EDGES,
  extraPadding,
}: AdaptiveStatusBarConfigInput): AdaptiveStatusBarConfig {
  const barStyle = resolveAdaptiveStatusBarStyle(backgroundColor);
  return {
    barStyle,
    rnBarStyle: barStyle === 'light' ? 'light-content' : 'dark-content',
    statusBarHeight: resolveStatusBarHeight(insets.top),
    insets,
    containerPaddingStyle: getSafeAreaEdgePadding(insets, edges, extraPadding),
    hidden: Boolean(hidden),
  };
}

/**
 * Computes safe-area-clamped popover coordinates and caret position for anchored dropdowns.
 */
export function computeAnchoredPopoverGeometry({
  anchor,
  windowWidth,
  windowHeight,
  insets,
  caretWidth = 16,
}: AnchoredPopoverGeometryInput): AnchoredPopoverGeometry {
  const leftMargin = Math.max(spacing.md, insets.left + spacing.sm);
  const rightMargin = Math.max(spacing.md, insets.right + spacing.sm);
  const availableWidth = Math.max(220, windowWidth - leftMargin - rightMargin);
  const popoverWidth = Math.max(Math.min(260, availableWidth), Math.min(360, availableWidth));

  const minTop = resolveStatusBarHeight(insets.top) + spacing.xs;
  const bottomSafe = Math.max(spacing.lg, insets.bottom + spacing.md);
  const rawTop = anchor ? Math.round(anchor.y + anchor.height + spacing.xs) : Math.max(168, minTop);
  const maxTop = Math.max(minTop, windowHeight - bottomSafe - 220);
  const top = Math.max(minTop, Math.min(rawTop, maxTop));

  const rawLeft = anchor
    ? Math.round(anchor.x + anchor.width - popoverWidth)
    : Math.round(windowWidth - popoverWidth - rightMargin);
  const left = Math.max(
    leftMargin,
    Math.min(rawLeft, windowWidth - popoverWidth - rightMargin)
  );

  const maxHeight = Math.max(200, Math.min(440, windowHeight - top - bottomSafe));
  const anchorCenterX = anchor ? anchor.x + anchor.width / 2 : left + popoverWidth - 28;
  const caretLeft = Math.max(
    borderRadius.lg,
    Math.min(
      Math.round(anchorCenterX - left - caretWidth / 2),
      popoverWidth - borderRadius.lg - caretWidth
    )
  );

  return { popoverWidth, top, left, maxHeight, caretLeft };
}
