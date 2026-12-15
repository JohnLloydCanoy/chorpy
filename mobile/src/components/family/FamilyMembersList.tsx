import React, { useCallback, useMemo } from 'react';
import { ActivityIndicator, FlatList, ListRenderItem, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { colors, spacing, borderRadius, typography } from '../../theme';
import { Device, Profile } from '../../types';
import { getRoleDisplayLabel, isGuardianRole } from '../../utils/roleUtils';

export const MEMBER_ROW_HEIGHT = 68;

function formatLastSeen(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return 'Unknown';
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return 'Just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

interface FamilyMembersListProps {
  members: Profile[];
  loading: boolean;
  error: string | null;
  hasHousehold: boolean;
  currentUserId?: string;
  devicesByChildId?: Record<string, Device>;
  pendingDeviceIds?: Record<string, boolean>;
  deviceError?: string | null;
  canToggleLock?: boolean;
  onToggleDeviceLock?: (device: Device) => Promise<void>;
  onRetry: () => void;
}

interface FamilyMemberRowProps {
  member: Profile;
  isCurrentUser: boolean;
  device?: Device;
  showDeviceStrip: boolean;
  devicePending: boolean;
  canToggleLock: boolean;
  onToggleDeviceLock?: (device: Device) => Promise<void>;
}

const FamilyMemberRow = React.memo(function FamilyMemberRow({
  member,
  isCurrentUser,
  device,
  showDeviceStrip,
  devicePending,
  canToggleLock,
  onToggleDeviceLock,
}: FamilyMemberRowProps) {
  const baseName = member.full_name?.trim() || member.email.split('@')[0] || 'Member';
  const displayName = isCurrentUser ? `${baseName} (You)` : baseName;
  const isParent = isGuardianRole(member.role);
  const roleLabel = getRoleDisplayLabel(member.role);
  const isLocked = device?.lock_status === 'locked';

  return (
    <View style={styles.row}>
      <View style={styles.rowMain}>
        <View style={styles.colMember}>
          <Text style={styles.memberName} numberOfLines={1}>
            {displayName}
          </Text>
          <Text style={styles.memberEmail} numberOfLines={1}>
            {member.email}
          </Text>
        </View>
        <View style={styles.colRole}>
          <View style={[styles.badge, isParent ? styles.badgeParent : styles.badgeChild]}>
            <Text style={styles.badgeText} numberOfLines={1}>
              {roleLabel}
            </Text>
          </View>
        </View>
      </View>

      {!isParent && showDeviceStrip ? (
        device ? (
          <View style={styles.deviceStrip}>
            <View style={styles.deviceInfoCol}>
              <View style={[styles.lockBadge, isLocked ? styles.lockBadgeLocked : styles.lockBadgeUnlocked]}>
                <Text style={[styles.lockBadgeText, isLocked ? styles.lockTextLocked : styles.lockTextUnlocked]}>
                  {isLocked ? 'Locked' : 'Unlocked'}
                </Text>
              </View>
              <Text style={styles.deviceMetaText} numberOfLines={1}>
                {`${device.device_name} • ${formatLastSeen(device.last_seen)}`}
              </Text>
            </View>
            {canToggleLock && onToggleDeviceLock ? (
              <TouchableOpacity
                style={[
                  styles.lockToggleBtn,
                  isLocked ? styles.unlockBtn : styles.lockBtn,
                  devicePending && styles.btnDisabled,
                ]}
                onPress={() => void onToggleDeviceLock(device)}
                disabled={devicePending}
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityLabel={isLocked ? `Unlock ${baseName}'s device` : `Lock ${baseName}'s device`}
              >
                {devicePending ? (
                  <ActivityIndicator size="small" color={isLocked ? colors.primary : colors.danger} />
                ) : (
                  <Text style={[styles.lockToggleText, isLocked ? styles.unlockBtnText : styles.lockBtnText]}>
                    {isLocked ? 'Unlock' : 'Lock'}
                  </Text>
                )}
              </TouchableOpacity>
            ) : null}
          </View>
        ) : (
          <Text style={styles.noDeviceText}>No device registered yet</Text>
        )
      ) : null}
    </View>
  );
});

export const FamilyMembersList = React.memo(function FamilyMembersList({
  members,
  loading,
  error,
  hasHousehold,
  currentUserId,
  devicesByChildId,
  pendingDeviceIds,
  deviceError,
  canToggleLock = false,
  onToggleDeviceLock,
  onRetry,
}: FamilyMembersListProps) {
  const keyExtractor = useCallback((item: Profile) => item.id, []);

  const renderItem: ListRenderItem<Profile> = useCallback(
    ({ item }) => {
      const device = devicesByChildId?.[item.id];
      return (
        <FamilyMemberRow
          member={item}
          isCurrentUser={Boolean(currentUserId && item.id === currentUserId)}
          device={device}
          showDeviceStrip={devicesByChildId !== undefined}
          devicePending={Boolean(device && pendingDeviceIds?.[device.id])}
          canToggleLock={canToggleLock}
          onToggleDeviceLock={onToggleDeviceLock}
        />
      );
    },
    [canToggleLock, currentUserId, devicesByChildId, onToggleDeviceLock, pendingDeviceIds]
  );

  const listHeader = useMemo(
    () => (
      <View>
        {error ? (
          <View style={styles.bannerPartial}>
            <Text style={styles.bannerPartialText}>
              Showing cached members. Sync issue: {error}
            </Text>
            <TouchableOpacity
              style={styles.bannerAction}
              onPress={onRetry}
              accessibilityRole="button"
              accessibilityLabel="Retry loading household members"
            >
              <Text style={styles.bannerActionText}>Retry</Text>
            </TouchableOpacity>
          </View>
        ) : null}
        {deviceError ? (
          <View style={styles.deviceErrorBanner}>
            <Text style={styles.deviceErrorText}>{deviceError}</Text>
          </View>
        ) : null}
        <View style={styles.tableHeader}>
          <Text style={[styles.headerCell, styles.colMember]}>Member</Text>
          <Text style={[styles.headerCell, styles.colRoleText]}>Role</Text>
        </View>
      </View>
    ),
    [deviceError, error, onRetry]
  );

  if (loading && members.length === 0) {
    return (
      <View style={styles.tableContainer} accessibilityLabel="Loading family members">
        <View style={styles.tableHeader}>
          <Text style={[styles.headerCell, styles.colMember]}>Member</Text>
          <Text style={[styles.headerCell, styles.colRoleText]}>Role</Text>
        </View>
        <View style={styles.skeletonRow}><View style={styles.skeletonBarWide} /><View style={styles.skeletonBarNarrow} /></View>
        <View style={styles.skeletonRow}><View style={styles.skeletonBarWide} /><View style={styles.skeletonBarNarrow} /></View>
        <View style={styles.skeletonRow}><View style={styles.skeletonBarWide} /><View style={styles.skeletonBarNarrow} /></View>
        <View style={styles.skeletonRow}><View style={styles.skeletonBarWide} /><View style={styles.skeletonBarNarrow} /></View>
      </View>
    );
  }

  if (error && members.length === 0) {
    return (
      <View style={styles.stateBox}>
        <Text style={styles.stateTitle}>Unable to Load Members</Text>
        <Text style={styles.stateBody}>{error}</Text>
        <TouchableOpacity
          style={styles.primaryAction}
          onPress={onRetry}
          accessibilityRole="button"
          accessibilityLabel="Retry loading household members"
        >
          <Text style={styles.primaryActionText}>Retry Loading Members</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (!loading && members.length === 0) {
    const emptyBody = !hasHousehold
      ? 'No household is linked yet. Join or create a family circle in Settings first.'
      : 'No family members found yet. Invite members using your household Pairing PIN in Settings.';

    return (
      <View style={styles.stateBox}>
        <Text style={styles.stateTitle}>No Family Members Yet</Text>
        <Text style={styles.stateBody}>{emptyBody}</Text>
        {hasHousehold ? (
          <TouchableOpacity
            style={styles.primaryAction}
            onPress={onRetry}
            accessibilityRole="button"
            accessibilityLabel="Refresh family members"
          >
            <Text style={styles.primaryActionText}>Refresh Members</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    );
  }

  return (
    <View style={styles.tableContainer}>
      <FlatList
        data={members}
        keyExtractor={keyExtractor}
        renderItem={renderItem}
        ListHeaderComponent={listHeader}
        contentContainerStyle={styles.listContent}
        removeClippedSubviews
        maxToRenderPerBatch={15}
        showsVerticalScrollIndicator={false}
        refreshing={loading}
        onRefresh={onRetry}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  tableContainer: { flex: 1, backgroundColor: colors.surface, borderRadius: borderRadius.lg, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  listContent: { paddingBottom: spacing.xxl + spacing.lg },
  tableHeader: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.md, paddingVertical: spacing.sm, backgroundColor: colors.background, borderBottomWidth: 1, borderBottomColor: colors.border },
  headerCell: { fontSize: typography.fontSizes.xs, fontFamily: typography.fontFamily.secondaryBold, color: colors.textSecondary },
  colMember: { flex: 2.2, paddingRight: spacing.sm },
  colRole: { flex: 1, alignItems: 'flex-end' },
  colRoleText: { flex: 1, textAlign: 'right' },
  row: { minHeight: MEMBER_ROW_HEIGHT, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border, gap: spacing.xs },
  rowMain: { flexDirection: 'row', alignItems: 'center' },
  deviceStrip: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm, paddingTop: spacing.xs },
  deviceInfoCol: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.xs, minWidth: 0 },
  lockBadge: { paddingHorizontal: spacing.xs, paddingVertical: 2, borderRadius: borderRadius.sm },
  lockBadgeLocked: { backgroundColor: colors.dangerSoft },
  lockBadgeUnlocked: { backgroundColor: colors.successSoft },
  lockBadgeText: { fontSize: typography.fontSizes.xs, fontFamily: typography.fontFamily.secondaryBold },
  lockTextLocked: { color: colors.danger },
  lockTextUnlocked: { color: colors.success },
  deviceMetaText: { flex: 1, fontSize: typography.fontSizes.xs, fontFamily: typography.fontFamily.secondary, color: colors.textSecondary },
  lockToggleBtn: { minHeight: 48, minWidth: 84, borderRadius: borderRadius.md, borderWidth: 1, paddingHorizontal: spacing.md, alignItems: 'center', justifyContent: 'center' },
  lockBtn: { backgroundColor: colors.dangerSoft, borderColor: colors.dangerBorder },
  unlockBtn: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  lockToggleText: { fontSize: typography.fontSizes.xs, fontFamily: typography.fontFamily.secondaryBold },
  lockBtnText: { color: colors.danger },
  unlockBtnText: { color: colors.primary },
  btnDisabled: { opacity: 0.5 },
  noDeviceText: { fontSize: typography.fontSizes.xs, fontFamily: typography.fontFamily.secondary, color: colors.textMuted },
  deviceErrorBanner: { backgroundColor: colors.dangerSoft, borderBottomWidth: 1, borderBottomColor: colors.dangerBorder, paddingHorizontal: spacing.md, paddingVertical: spacing.xs },
  deviceErrorText: { fontSize: typography.fontSizes.xs, fontFamily: typography.fontFamily.secondaryMedium, color: colors.danger },
  memberName: { fontSize: typography.fontSizes.base, fontFamily: typography.fontFamily.mainSemiBold, color: colors.text },
  memberEmail: { fontSize: typography.fontSizes.xs, fontFamily: typography.fontFamily.secondary, color: colors.textSecondary, marginTop: 2 },
  badge: { paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, borderRadius: borderRadius.sm },
  badgeParent: { backgroundColor: colors.primarySoft },
  badgeChild: { backgroundColor: colors.secondarySoft },
  badgeText: { fontSize: typography.fontSizes.xs, fontFamily: typography.fontFamily.secondaryBold, color: colors.primary },
  skeletonRow: { height: MEMBER_ROW_HEIGHT, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border },
  skeletonBarWide: { width: '55%', height: 14, borderRadius: borderRadius.sm, backgroundColor: colors.border },
  skeletonBarNarrow: { width: '24%', height: 14, borderRadius: borderRadius.sm, backgroundColor: colors.border },
  stateBox: { backgroundColor: colors.surface, borderRadius: borderRadius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.lg, alignItems: 'center', justifyContent: 'center' },
  stateTitle: { fontSize: typography.fontSizes.lg, fontFamily: typography.fontFamily.mainSemiBold, color: colors.primary, marginBottom: spacing.xs, textAlign: 'center' },
  stateBody: { fontSize: typography.fontSizes.sm, fontFamily: typography.fontFamily.secondary, color: colors.textSecondary, textAlign: 'center', marginBottom: spacing.md },
  primaryAction: { minHeight: 48, backgroundColor: colors.primary, borderRadius: borderRadius.md, paddingHorizontal: spacing.lg, alignItems: 'center', justifyContent: 'center' },
  primaryActionText: { fontSize: typography.fontSizes.sm, fontFamily: typography.fontFamily.secondaryBold, color: colors.textLight },
  bannerPartial: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: colors.secondarySoft, paddingHorizontal: spacing.md, paddingVertical: spacing.xs, borderBottomWidth: 1, borderBottomColor: colors.border },
  bannerPartialText: { flex: 1, fontSize: typography.fontSizes.xs, fontFamily: typography.fontFamily.secondaryMedium, color: colors.primary },
  bannerAction: { minHeight: 48, paddingHorizontal: spacing.sm, justifyContent: 'center' },
  bannerActionText: { fontSize: typography.fontSizes.xs, fontFamily: typography.fontFamily.secondaryBold, color: colors.primary },
});
