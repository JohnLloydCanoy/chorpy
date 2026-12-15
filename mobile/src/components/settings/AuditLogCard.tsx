import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { getHouseholdAuditLogs } from '../../services/meritAuditService';
import { borderRadius, colors, spacing, typography } from '../../theme';
import { HouseholdAuditLog, UserRole } from '../../types';
import { formatAuditTimestamp, getAuditEventLabel } from '../../utils/meritUtils';
import { isGuardianRole } from '../../utils/roleUtils';

export interface AuditLogCardProps {
  householdId: string | null;
  role: UserRole;
  isDemoMode: boolean;
}

const AuditLogRow = React.memo(function AuditLogRow({
  item,
}: {
  item: HouseholdAuditLog;
}) {
  const isWarning = item.event_type === 'override_failed' || item.event_type === 'chore_rejected';
  return (
    <View style={styles.row}>
      <View style={styles.rowHeader}>
        <View style={[styles.badge, isWarning ? styles.badgeWarn : styles.badgeNormal]}>
          <Text style={[styles.badgeText, isWarning ? styles.badgeWarnText : styles.badgeNormalText]}>
            {getAuditEventLabel(item.event_type)}
          </Text>
        </View>
        <Text style={styles.timestamp}>{formatAuditTimestamp(item.created_at)}</Text>
      </View>
      <Text style={styles.summary}>{item.summary}</Text>
    </View>
  );
});

export const AuditLogCard = React.memo(function AuditLogCard({
  householdId,
  role,
  isDemoMode,
}: AuditLogCardProps) {
  const [logs, setLogs] = useState<HouseholdAuditLog[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isGuardian = isGuardianRole(role);

  const loadLogs = useCallback(async () => {
    if (!isGuardian || !householdId || isDemoMode) return;
    setLoading(true);
    setError(null);
    try {
      const next = await getHouseholdAuditLogs(householdId, 10);
      setLogs(next);
    } catch (err: unknown) {
      setError(
        err instanceof Error && err.message.trim()
          ? err.message
          : 'Unable to load security activity log.'
      );
    } finally {
      setLoading(false);
    }
  }, [householdId, isDemoMode, isGuardian]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  if (!isGuardian) return null;

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <Text style={styles.cardTitle}>Security & Activity Log</Text>
        <TouchableOpacity
          style={styles.refreshBtn}
          onPress={() => void loadLogs()}
          disabled={loading || !householdId || isDemoMode}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel="Refresh security activity log"
        >
          <Text style={styles.refreshText}>{loading ? 'Loading...' : 'Refresh'}</Text>
        </TouchableOpacity>
      </View>

      {loading && logs.length === 0 ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="small" color={colors.primary} />
          <Text style={styles.mutedText}>Loading recent activity...</Text>
        </View>
      ) : error ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity
            style={styles.retryBtn}
            onPress={() => void loadLogs()}
            accessibilityRole="button"
            accessibilityLabel="Retry loading activity log"
          >
            <Text style={styles.retryText}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : logs.length === 0 ? (
        <Text style={styles.mutedText}>
          {isDemoMode
            ? 'Security activity log is available when signed in.'
            : 'No security or chore review activity recorded yet.'}
        </Text>
      ) : (
        <View style={styles.list}>
          {logs.map((item) => (
            <AuditLogRow key={item.id} item={item} />
          ))}
        </View>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.xs,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  cardTitle: {
    fontFamily: typography.fontFamily.mainSemiBold,
    fontSize: typography.fontSizes.base,
    color: colors.primary,
  },
  refreshBtn: {
    minHeight: 48,
    minWidth: 48,
    paddingHorizontal: spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  refreshText: {
    fontFamily: typography.fontFamily.secondaryBold,
    fontSize: typography.fontSizes.xs,
    color: colors.primary,
  },
  centerBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  mutedText: {
    fontFamily: typography.fontFamily.secondary,
    fontSize: typography.fontSizes.xs,
    color: colors.textSecondary,
    lineHeight: 16,
  },
  errorBox: {
    backgroundColor: colors.dangerSoft,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
    padding: spacing.sm,
    gap: spacing.xs,
    alignItems: 'flex-start',
  },
  errorText: {
    fontFamily: typography.fontFamily.secondaryMedium,
    fontSize: typography.fontSizes.xs,
    color: colors.danger,
  },
  retryBtn: {
    minHeight: 48,
    paddingHorizontal: spacing.md,
    borderRadius: borderRadius.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
    justifyContent: 'center',
  },
  retryText: {
    fontFamily: typography.fontFamily.secondaryBold,
    fontSize: typography.fontSizes.xs,
    color: colors.danger,
  },
  list: {
    gap: spacing.xs,
  },
  row: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.xs,
    gap: 4,
  },
  rowHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.xs,
  },
  badge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: borderRadius.sm,
  },
  badgeNormal: {
    backgroundColor: colors.primarySoft,
  },
  badgeWarn: {
    backgroundColor: colors.warningSoft,
  },
  badgeText: {
    fontFamily: typography.fontFamily.secondaryBold,
    fontSize: typography.fontSizes.xs,
  },
  badgeNormalText: {
    color: colors.primary,
  },
  badgeWarnText: {
    color: colors.warning,
  },
  timestamp: {
    fontFamily: typography.fontFamily.secondary,
    fontSize: typography.fontSizes.xs,
    color: colors.textMuted,
  },
  summary: {
    fontFamily: typography.fontFamily.secondary,
    fontSize: typography.fontSizes.xs,
    color: colors.text,
    lineHeight: 16,
  },
});
