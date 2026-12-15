import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, spacing, typography } from '../theme';
import { Chore, ChoreStreak, UserRole } from '../types';
import { HomeViewMode } from '../types/screenTime';
import { SubmitChoreProofParams } from '../hooks/useChoreProofActions';
import { CreateChoreParams, UpdateChoreParams } from '../services/choreService';
import { getHouseholdChoreStreaks } from '../services/meritAuditService';
import { useHouseholdChoreData } from '../hooks/useHouseholdChoreData';
import { useChoreSheetState } from '../hooks/useChoreSheetState';
import { useScreenTime } from '../hooks/useScreenTime';
import { isGuardianRole, isParentOrCoParent } from '../utils/roleUtils';
import { ChoreCalendarView } from '../components/calendar/ChoreCalendarView';
import { ChoreStreakBanner } from '../components/home/ChoreStreakBanner';
import { FamilyMapView } from '../components/home/FamilyMapView';
import { FloatingAddButton } from '../components/common/FloatingAddButton';
import { AddChoreForm } from '../components/family/AddChoreForm';
import { HomeFloatingSwitch } from '../components/home/HomeFloatingSwitch';
import { HomeHeaderActions } from '../components/home/HomeHeaderActions';
import { ScreenTimePieChart } from '../components/home/ScreenTimePieChart';

interface HomeScreenProps {
  role?: UserRole;
}

export default function HomeScreen({ role }: HomeScreenProps) {
  const [activeView, setActiveView] = useState<HomeViewMode>('home');
  const [mapOpen, setMapOpen] = useState(false);
  const [streaksByChildId, setStreaksByChildId] = useState<Record<string, ChoreStreak>>({});

  const {
    effectiveRole,
    householdId,
    hasHousehold,
    userId,
    displayName,
    visibleChores,
    notificationChores,
    childMembers,
    memberNameMap,
    loading,
    error,
    isPartial,
    pendingIds,
    mutationError,
    refetch,
    createChoreOptimistic,
    updateChoreOptimistic,
    deleteChoreOptimistic,
    submitChoreProofOptimistic,
    approveChoreOptimistic,
    rejectChoreOptimistic,
    clearMutationError,
    membersLoading,
    membersError,
    refetchMembers,
  } = useHouseholdChoreData(role);

  const screenTime = useScreenTime({
    role: effectiveRole,
    householdId,
    userId,
    childMembers,
  });

  useEffect(() => {
    if (!householdId || !userId) {
      return;
    }
    let active = true;
    void getHouseholdChoreStreaks(householdId)
      .then((rows) => {
        if (!active) return;
        const nextMap: Record<string, ChoreStreak> = {};
        rows.forEach((row) => {
          nextMap[row.child_id] = row;
        });
        setStreaksByChildId(nextMap);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [householdId, userId, visibleChores]);

  const activeStreakUserId = screenTime.selectedTargetUserId || userId;
  const activeStreak = activeStreakUserId ? streaksByChildId[activeStreakUserId] ?? null : null;
  const activeStreakChildName =
    activeStreakUserId && isGuardianRole(effectiveRole)
      ? memberNameMap[activeStreakUserId]
      : undefined;

  const {
    isOpen,
    mode,
    selectedChore,
    initialScheduledAt,
    sessionKey,
    openCreate,
    openChore,
    closeSheet,
  } = useChoreSheetState(effectiveRole);

  const handleOpenAddButton = useCallback(() => {
    openCreate();
  }, [openCreate]);

  const handleSubmitChore = useCallback(
    async (params: CreateChoreParams) => {
      await createChoreOptimistic(params);
    },
    [createChoreOptimistic]
  );

  const handleUpdateChore = useCallback(
    async (params: UpdateChoreParams) => {
      await updateChoreOptimistic(params);
    },
    [updateChoreOptimistic]
  );

  const handleDeleteChore = useCallback(
    async (chore: Chore) => {
      await deleteChoreOptimistic(chore);
    },
    [deleteChoreOptimistic]
  );

  const handleSubmitProof = useCallback(
    async (params: SubmitChoreProofParams) => {
      await submitChoreProofOptimistic(params);
    },
    [submitChoreProofOptimistic]
  );

  const handleApproveChore = useCallback(
    async (chore: Chore) => {
      await approveChoreOptimistic(chore);
    },
    [approveChoreOptimistic]
  );

  const handleRejectChore = useCallback(
    async (chore: Chore, reason?: string) => {
      await rejectChoreOptimistic(chore, reason);
    },
    [rejectChoreOptimistic]
  );

  const selectedAssignedLabel = selectedChore
    ? memberNameMap[selectedChore.assigned_child_id] || 'Assigned Child'
    : undefined;

  const headerTitle =
    activeView === 'home'
      ? isGuardianRole(effectiveRole)
        ? 'Screen Time'
        : 'My Screen Time'
      : isGuardianRole(effectiveRole)
      ? 'Household Calendar'
      : 'My Chore Calendar';

  return (
    <View style={styles.screenWrapper}>
      <View style={styles.container}>
        <View style={styles.header}>
          <View style={styles.headerTextBlock}>
            <Text style={styles.title} numberOfLines={1}>
              {headerTitle}
            </Text>
            <Text style={styles.subtitle} numberOfLines={1}>
              Hello, {displayName}
            </Text>
          </View>

          <HomeHeaderActions
            role={effectiveRole}
            chores={notificationChores}
            memberNameMap={memberNameMap}
            loading={loading}
            error={error}
            isPartial={isPartial}
            pendingIds={pendingIds}
            onRetry={refetch}
            onSelectChore={openChore}
            onPressLocation={() => setMapOpen(true)}
          />
        </View>

        <View style={[styles.contentSection, activeView === 'calendar' && styles.calendarBottomClearance]}>
          {activeView === 'home' ? (
            <>
              <ChoreStreakBanner
                streak={activeStreak}
                childName={activeStreakChildName}
              />
              <ScreenTimePieChart
                role={effectiveRole}
                userId={userId}
                childMembers={childMembers}
                memberNameMap={memberNameMap}
                selectedTargetUserId={screenTime.selectedTargetUserId}
                onSelectTargetUserId={screenTime.setSelectedTargetUserId}
                summary={screenTime.activeSummary}
                permissionState={screenTime.permissionState}
              canAskAgain={screenTime.canAskAgain}
              nativeModuleAvailable={screenTime.nativeModuleAvailable}
              nativeReportSupported={screenTime.nativeReportSupported}
              loading={screenTime.loading}
              error={screenTime.error}
              isPartial={screenTime.isPartial}
              onRequestPermission={screenTime.requestPermission}
              onRetry={screenTime.refreshScreenTime}
              onUpdateDailyLimit={isParentOrCoParent(effectiveRole) ? screenTime.updateChildDailyLimit : undefined}
                limitSaving={screenTime.limitSaving}
                limitError={screenTime.limitError}
              />
            </>
          ) : (
            <ChoreCalendarView
              chores={visibleChores}
              role={effectiveRole}
              loading={loading}
              error={error}
              isPartial={isPartial}
              mutationError={mutationError}
              pendingIds={pendingIds}
              memberNameMap={memberNameMap}
              hasHousehold={hasHousehold}
              onRetry={refetch}
              onDismissMutationError={clearMutationError}
              onOpenAddChore={isParentOrCoParent(effectiveRole) ? openCreate : undefined}
              onSelectChore={openChore}
            />
          )}
        </View>
      </View>

      <HomeFloatingSwitch activeView={activeView} onSelectView={setActiveView} />

      {isParentOrCoParent(effectiveRole) && !isOpen ? (
        <FloatingAddButton
          onPress={handleOpenAddButton}
          accessibilityLabel="Add a new chore"
          accessibilityHint="Opens the form to assign a household chore"
          expanded={isOpen}
        />
      ) : null}

      <AddChoreForm
        visible={isOpen}
        mode={mode}
        role={effectiveRole}
        chore={selectedChore}
        assignedLabel={selectedAssignedLabel}
        initialScheduledAt={initialScheduledAt}
        openSessionKey={sessionKey}
        householdId={householdId}
        childMembers={childMembers}
        membersLoading={membersLoading}
        membersError={membersError}
        onRetryMembers={refetchMembers}
        onSubmitChore={isParentOrCoParent(effectiveRole) ? handleSubmitChore : undefined}
        onUpdateChore={isParentOrCoParent(effectiveRole) ? handleUpdateChore : undefined}
        onDeleteChore={isParentOrCoParent(effectiveRole) ? handleDeleteChore : undefined}
        onSubmitProof={effectiveRole === 'child' ? handleSubmitProof : undefined}
        onApproveChore={isGuardianRole(effectiveRole) ? handleApproveChore : undefined}
        onRejectChore={isGuardianRole(effectiveRole) ? handleRejectChore : undefined}
        existingChores={visibleChores}
        onCancel={closeSheet}
      />

      <FamilyMapView
        visible={mapOpen}
        role={effectiveRole}
        householdId={householdId}
        chores={notificationChores}
        memberNameMap={memberNameMap}
        onClose={() => setMapOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screenWrapper: { flex: 1, backgroundColor: colors.background },
  container: { flex: 1, width: '95%', alignSelf: 'center', paddingVertical: spacing.md },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.sm, gap: spacing.sm },
  headerTextBlock: { flex: 1, minWidth: 0 },
  title: { fontSize: typography.fontSizes.xl, fontFamily: typography.fontFamily.mainBold, color: colors.primary },
  subtitle: { fontSize: typography.fontSizes.sm, fontFamily: typography.fontFamily.secondary, color: colors.textSecondary },
  contentSection: { flex: 1 },
  calendarBottomClearance: { paddingBottom: 76 },
});
