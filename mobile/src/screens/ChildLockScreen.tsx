import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  FlatList,
  ListRenderItem,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaScreen } from '../components/common/SafeAreaScreen';
import { AddChoreForm } from '../components/family/AddChoreForm';
import {
  ChildLockChoreCard,
  LOCK_CHORE_ROW_HEIGHT,
} from '../components/lock/ChildLockChoreCard';
import { ChildLockHeader } from '../components/lock/ChildLockHeader';
import { EmergencySosModal } from '../components/lock/EmergencySosModal';
import { ParentOverrideModal } from '../components/lock/ParentOverrideModal';
import { useAuthContext } from '../context/AuthContext';
import { ChildLockCoordinatorState } from '../hooks/useChildLockCoordinator';
import { openOverlayPermissionSettings } from '../services/nativeDeviceLockService';
import { borderRadius, colors, spacing, typography } from '../theme';
import { Chore, Profile } from '../types';

export interface ChildLockScreenProps {
  coordinator: ChildLockCoordinatorState;
}

const LOCK_EDGES = ['top', 'bottom'] as const;
const EMPTY_PROFILES: Profile[] = [];
const NOOP = () => {};

export const ChildLockScreen = React.memo(function ChildLockScreen({
  coordinator,
}: ChildLockScreenProps) {
  const { user } = useAuthContext();
  const [sosOpen, setSosOpen] = useState(false);
  const [overrideOpen, setOverrideOpen] = useState(false);

  const {
    householdId,
    childDisplayName,
    parentName,
    parentPhoneNumber,
    canDrawOverlays,
    dueOrActiveChildChores,
    lockScreenChores,
    completedChoresCount,
    totalChoresCount,
    choresLoading,
    choresError,
    isPartial,
    pendingIds,
    choreSheet,
    refreshLockState,
    activateTemporaryOverride,
    refetchChores,
    submitChoreProof,
  } = coordinator;

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => subscription.remove();
  }, []);

  const handleRefresh = useCallback(() => {
    void refetchChores();
    void refreshLockState();
  }, [refetchChores, refreshLockState]);

  const handleOpenOverlaySettings = useCallback(() => {
    openOverlayPermissionSettings();
  }, []);

  const handleOpenSos = useCallback(() => setSosOpen(true), []);
  const handleCloseSos = useCallback(() => setSosOpen(false), []);
  const handleOpenOverride = useCallback(() => setOverrideOpen(true), []);
  const handleCloseOverride = useCallback(() => setOverrideOpen(false), []);

  const keyExtractor = useCallback((item: Chore) => item.id, []);

  const getItemLayout = useCallback(
    (_data: ArrayLike<Chore> | null | undefined, index: number) => ({
      length: LOCK_CHORE_ROW_HEIGHT,
      offset: LOCK_CHORE_ROW_HEIGHT * index,
      index,
    }),
    []
  );

  const renderItem: ListRenderItem<Chore> = useCallback(
    ({ item }) => (
      <ChildLockChoreCard
        chore={item}
        isPendingSync={Boolean(pendingIds[item.id])}
        onPress={choreSheet.openChore}
      />
    ),
    [choreSheet.openChore, pendingIds]
  );

  return (
    <SafeAreaScreen
      edges={LOCK_EDGES}
      backgroundColor={colors.surfaceDark}
      topBarBackgroundColor={colors.surfaceDark}
    >
      <View style={styles.root}>
        <ChildLockHeader
          actionableCount={dueOrActiveChildChores.length}
          completedCount={completedChoresCount}
          totalCount={totalChoresCount}
          canDrawOverlays={canDrawOverlays}
          isPartial={isPartial}
          choresError={choresError}
          onOpenOverlaySettings={handleOpenOverlaySettings}
          onRetrySync={handleRefresh}
        />

        <View style={styles.listArea}>
          <Text style={styles.sectionLabel}>Active Chores</Text>
          {choresLoading && lockScreenChores.length === 0 ? (
            <View style={styles.stateBox}>
              <ActivityIndicator size="large" color={colors.secondary} />
              <Text style={styles.stateTitle}>Loading Assigned Chores...</Text>
              <Text style={styles.stateBody}>Checking household tasks and lock status.</Text>
            </View>
          ) : choresError && lockScreenChores.length === 0 ? (
            <View style={styles.stateBox}>
              <Text style={styles.stateTitle}>Unable to Sync Chores</Text>
              <Text style={styles.stateBody}>{choresError}</Text>
              <TouchableOpacity
                style={styles.retryButton}
                onPress={handleRefresh}
                accessibilityRole="button"
                accessibilityLabel="Retry loading chores"
              >
                <Text style={styles.retryButtonText}>Retry</Text>
              </TouchableOpacity>
            </View>
          ) : lockScreenChores.length === 0 ? (
            <View style={styles.stateBox}>
              <Text style={styles.stateTitle}>Waiting for Parent Verification</Text>
              <Text style={styles.stateBody}>
                No pending chores remain. Tap refresh if your parent already approved.
              </Text>
              <TouchableOpacity
                style={styles.retryButton}
                onPress={handleRefresh}
                accessibilityRole="button"
                accessibilityLabel="Refresh lock status"
              >
                <Text style={styles.retryButtonText}>Refresh Status</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <FlatList
              data={lockScreenChores}
              keyExtractor={keyExtractor}
              renderItem={renderItem}
              getItemLayout={getItemLayout}
              showsVerticalScrollIndicator={false}
              refreshing={choresLoading}
              onRefresh={handleRefresh}
              contentContainerStyle={styles.listContent}
            />
          )}
        </View>

        <View style={styles.bottomBar}>
          <TouchableOpacity
            style={styles.sosButton}
            onPress={handleOpenSos}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel="Open Emergency SOS options"
          >
            <Text style={styles.sosButtonText}>Emergency SOS</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.overrideButton}
            onPress={handleOpenOverride}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel="Open Parent Override PIN prompt"
          >
            <Text style={styles.overrideButtonText}>Parent Override</Text>
          </TouchableOpacity>
        </View>
      </View>

      <EmergencySosModal
        visible={sosOpen}
        householdId={householdId}
        childId={user?.id ?? null}
        childDisplayName={childDisplayName}
        parentName={parentName}
        parentPhoneNumber={parentPhoneNumber}
        onClose={handleCloseSos}
      />

      <ParentOverrideModal
        visible={overrideOpen}
        householdId={householdId}
        onGranted={activateTemporaryOverride}
        onClose={handleCloseOverride}
      />

      <AddChoreForm
        visible={choreSheet.isOpen}
        mode={choreSheet.mode}
        role="child"
        chore={choreSheet.selectedChore}
        assignedLabel={childDisplayName}
        openSessionKey={choreSheet.sessionKey}
        householdId={householdId}
        childMembers={EMPTY_PROFILES}
        membersLoading={false}
        membersError={null}
        onRetryMembers={NOOP}
        onSubmitProof={submitChoreProof}
        onCancel={choreSheet.closeSheet}
      />
    </SafeAreaScreen>
  );
});

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: spacing.md, paddingTop: spacing.md, paddingBottom: spacing.sm, gap: spacing.md },
  listArea: { flex: 1, gap: spacing.xs },
  sectionLabel: { fontFamily: typography.fontFamily.mainSemiBold, fontSize: typography.fontSizes.sm, color: colors.textMuted, textTransform: 'uppercase', letterSpacing: 0.6 },
  listContent: { paddingBottom: spacing.sm },
  stateBox: { flex: 1, backgroundColor: colors.surfaceCardDark, borderRadius: borderRadius.lg, borderWidth: 1, borderColor: colors.borderDark, padding: spacing.lg, alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
  stateTitle: { fontFamily: typography.fontFamily.mainSemiBold, fontSize: typography.fontSizes.lg, color: colors.textLight, textAlign: 'center' },
  stateBody: { fontFamily: typography.fontFamily.secondary, fontSize: typography.fontSizes.sm, color: colors.textMuted, textAlign: 'center', lineHeight: 20 },
  retryButton: { minHeight: 48, minWidth: 140, backgroundColor: colors.primary, borderRadius: borderRadius.md, paddingHorizontal: spacing.lg, alignItems: 'center', justifyContent: 'center' },
  retryButtonText: { fontFamily: typography.fontFamily.secondaryBold, fontSize: typography.fontSizes.sm, color: colors.textLight },
  bottomBar: { flexDirection: 'row', gap: spacing.sm, paddingTop: spacing.xs },
  sosButton: { flex: 1, minHeight: 52, borderRadius: borderRadius.md, backgroundColor: colors.danger, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.sm },
  sosButtonText: { fontFamily: typography.fontFamily.secondaryBold, fontSize: typography.fontSizes.sm, color: colors.textLight },
  overrideButton: { flex: 1, minHeight: 52, borderRadius: borderRadius.md, backgroundColor: colors.surfaceCardDark, borderWidth: 1, borderColor: colors.borderDark, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.sm },
  overrideButtonText: { fontFamily: typography.fontFamily.secondarySemiBold, fontSize: typography.fontSizes.sm, color: colors.textLight },
});
