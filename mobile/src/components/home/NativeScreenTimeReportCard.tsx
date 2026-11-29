import { requireOptionalNativeModule } from 'expo-modules-core';
import type { DeviceActivityReportProps, Report as ReportType } from 'expo-screen-time';
import React, { Component, ReactNode, useMemo } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { borderRadius, colors, spacing, typography } from '../../theme';

interface NativeReportModule {
  DeviceActivityReport: React.ComponentType<DeviceActivityReportProps>;
  Report: typeof ReportType;
}

const REPORT_COLOR_PALETTE: string[] = [
  colors.primary,
  colors.secondary,
  colors.warning,
  colors.success,
  colors.danger,
];

function loadOptionalReportModule(): NativeReportModule | null {
  if (Platform.OS === 'web') return null;
  if (!requireOptionalNativeModule('ExpoScreenTime')) return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('expo-screen-time') as Partial<NativeReportModule>;
    if (mod.DeviceActivityReport && mod.Report) {
      return {
        DeviceActivityReport: mod.DeviceActivityReport,
        Report: mod.Report,
      };
    }
    return null;
  } catch {
    return null;
  }
}

interface BoundaryProps {
  children: ReactNode;
}

interface BoundaryState {
  hasError: boolean;
}

class ReportErrorBoundary extends Component<BoundaryProps, BoundaryState> {
  state: BoundaryState = { hasError: false };

  static getDerivedStateFromError(): BoundaryState {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <View style={styles.fallbackBox}>
          <Text style={styles.fallbackText}>
            Native device report is unavailable on this screen right now.
          </Text>
        </View>
      );
    }
    return this.props.children;
  }
}

export const NativeScreenTimeReportCard = React.memo(function NativeScreenTimeReportCard() {
  const reportMod = useMemo(() => loadOptionalReportModule(), []);
  if (!reportMod) return null;

  const { DeviceActivityReport, Report } = reportMod;

  return (
    <View style={styles.card}>
      <Text style={styles.sectionTitle}>Device Activity Report</Text>
      <ReportErrorBoundary>
        <DeviceActivityReport filterSegment="daily" style={styles.nativeReport}>
          <Report.VStack spacing={8} padding={12}>
            <Report.Text
              bind="totalDuration"
              durationStyle="abbreviated"
              size={24}
              weight="bold"
              color={colors.primary}
            />
            <Report.Chart
              type="pie"
              bind="categories"
              pieInnerRadius={0.55}
              colorPalette={REPORT_COLOR_PALETTE}
              height={160}
              maxItems={5}
            />
            <Report.Categories limit={4} />
          </Report.VStack>
        </DeviceActivityReport>
      </ReportErrorBoundary>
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
    marginBottom: spacing.md,
  },
  sectionTitle: {
    fontSize: typography.fontSizes.sm,
    fontFamily: typography.fontFamily.secondarySemiBold,
    color: colors.primary,
    marginBottom: spacing.xs,
  },
  nativeReport: {
    width: '100%',
    height: 300,
    borderRadius: borderRadius.md,
    overflow: 'hidden',
  },
  fallbackBox: {
    backgroundColor: colors.background,
    borderRadius: borderRadius.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  fallbackText: {
    fontSize: typography.fontSizes.xs,
    fontFamily: typography.fontFamily.secondary,
    color: colors.textSecondary,
    textAlign: 'center',
  },
});
