import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { StyleSheet, Text, View, TouchableOpacity } from 'react-native';
import { SafeAreaProvider, initialWindowMetrics } from 'react-native-safe-area-context';
import { useFonts, Fredoka_400Regular, Fredoka_600SemiBold, Fredoka_700Bold } from '@expo-google-fonts/fredoka';
import { Poppins_400Regular, Poppins_500Medium, Poppins_600SemiBold, Poppins_700Bold } from '@expo-google-fonts/poppins';
import { AuthProvider, useAuthContext } from './src/context/AuthContext';
import { AddChoreOverlayHost, AddChoreOverlayProvider } from './src/context/AddChoreOverlayContext';
import { NotificationProvider } from './src/context/NotificationContext';
import { useAdaptiveStatusBar } from './src/hooks/useAdaptiveStatusBar';
import { useAppSplash } from './src/hooks/useAppSplash';
import { useChildLockCoordinator } from './src/hooks/useChildLockCoordinator';
import { useChildPermissionsGate } from './src/hooks/useChildPermissionsGate';
import { SafeAreaScreen } from './src/components/common/SafeAreaScreen';
import { ErrorBoundary } from './src/components/common/ErrorBoundary';
import { AuthenticatedHeader } from './src/components/navigation/AuthenticatedHeader';
import { MainNavBar, ScreenName } from './src/components/navigation/MainNavBar';
import AppLoaderScreen from './src/screens/AppLoaderScreen';
import AuthScreen from './src/screens/AuthScreen';
import { ChildLockScreen } from './src/screens/ChildLockScreen';
import { EmergencyAlertModal } from './src/components/lock/EmergencyAlertModal';
import { UnlockCelebrationModal } from './src/components/lock/UnlockCelebrationModal';
import { acknowledgePanicAlert, subscribeToHouseholdPanicAlerts } from './src/services/panicAlertService';
import { clearPushTokenForUser, registerAndSyncPushToken } from './src/services/pushTokenService';
import { isGuardianRole } from './src/utils/roleUtils';
import { PanicAlert } from './src/types';
import HomeScreen from './src/screens/HomeScreen';
import MyFamilyScreen from './src/screens/MyFamilyScreen';
import { PermissionHandshakeScreen } from './src/screens/PermissionHandshakeScreen';
import SettingsScreen from './src/screens/SettingsScreen';
import { colors, spacing, borderRadius, typography } from './src/theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

const SAFE_ALL_EDGES = ['top', 'bottom', 'left', 'right'] as const;

function AppContent() {
  const {
    user,
    profile,
    loading,
    authError,
    signOut,
    retrySession,
    clearLocalSession,
  } = useAuthContext();
  const [currentScreen, setCurrentScreen] = useState<ScreenName>('home');
  const [demoRole, setDemoRole] = useState<'parent' | 'child' | null>(null);
  const {
    statusMessage, isStartupLoading,
    demoSplashVisible, demoStatusText, triggerDemoSplash, dismissDemoSplash,
  } = useAppSplash(loading);

  const effectiveRole = profile?.role || demoRole || 'parent';
  const isStartupOrDemo = isStartupLoading || demoSplashVisible;
  const isAuthenticated = Boolean(user || demoRole);
  const isDemoMode = !user && Boolean(demoRole);
  const childLock = useChildLockCoordinator({
    userId: user?.id ?? null,
    realRole: profile?.role ?? null,
    effectiveRole,
    householdId: profile?.household_id ?? null,
    isAuthenticated,
    isDemoMode,
  });
  const showChildLockGate = isAuthenticated && childLock.isLocked;
  const [celebrationOpen, setCelebrationOpen] = useState(false);
  const [incomingPanicAlert, setIncomingPanicAlert] = useState<PanicAlert | null>(null);
  const wasLockedRef = useRef(false);

  useEffect(() => {
    if (!isAuthenticated || isDemoMode || !user?.id) {
      return;
    }
    void registerAndSyncPushToken(user.id);
  }, [isAuthenticated, isDemoMode, user?.id]);

  useEffect(() => {
    if (!isAuthenticated || isDemoMode || !isGuardianRole(effectiveRole) || !profile?.household_id) {
      return;
    }
    return subscribeToHouseholdPanicAlerts(profile.household_id, (alert) => {
      setIncomingPanicAlert(alert);
    });
  }, [effectiveRole, isAuthenticated, isDemoMode, profile?.household_id]);

  useEffect(() => {
    const justUnlockedByApproval =
      wasLockedRef.current &&
      !showChildLockGate &&
      childLock.isLockEligible &&
      !childLock.isRawDeviceLocked;
    wasLockedRef.current = showChildLockGate;
    if (justUnlockedByApproval) {
      void Promise.resolve().then(() => setCelebrationOpen(true));
    }
  }, [childLock.isLockEligible, childLock.isRawDeviceLocked, showChildLockGate]);
  const permissionsGate = useChildPermissionsGate({
    isAuthenticated,
    isDemoMode,
    realRole: profile?.role ?? null,
    effectiveRole,
  });
  const activeStatusBarSurface = !isStartupOrDemo && isAuthenticated
    ? showChildLockGate && !childLock.choreSheet.isOpen
      ? colors.surfaceDark
      : colors.surface
    : colors.background;
  const { barStyle } = useAdaptiveStatusBar({ backgroundColor: activeStatusBarSurface });

  // Active route guard: reset to 'home' if currentScreen is outside permitted routes
  useEffect(() => {
    const allowedScreens: readonly ScreenName[] = ['home', 'my_family', 'settings'];
    if (!allowedScreens.includes(currentScreen)) {
      setCurrentScreen('home');
    }
  }, [currentScreen]);

  const handleSignOut = useCallback(async () => {
    if (user?.id && !isDemoMode) {
      await clearPushTokenForUser(user.id);
    }
    setDemoRole(null);
    await signOut();
  }, [isDemoMode, signOut, user?.id]);

  // 1. Initial App Loader / Demo Splash Screen
  if (isStartupOrDemo) {
    const subMessage = demoSplashVisible
      ? 'Chorpy is flying while testing live Supabase response time.'
      : loading ? 'Verifying session with Supabase Cloud...' : statusMessage;
    return (
      <>
        <StatusBar style={barStyle} animated />
        <AppLoaderScreen
          message={demoSplashVisible ? 'Demo Splash Preview' : 'Getting Data...'}
          subMessage={subMessage}
          error={demoSplashVisible ? null : authError}
          onRetry={demoSplashVisible ? undefined : retrySession}
          secondaryActionLabel={demoSplashVisible ? undefined : 'Reset Local Session'}
          onSecondaryAction={demoSplashVisible ? undefined : clearLocalSession}
          demoStatusText={demoSplashVisible ? demoStatusText : undefined}
          onExitDemo={demoSplashVisible ? dismissDemoSplash : undefined}
        />
      </>
    );
  }

  // 2. Unauthenticated: route directly to AuthScreen (no top navigation bar)
  if (!isAuthenticated) {
    return (
      <>
        <StatusBar style={barStyle} animated />
        <SafeAreaScreen edges={SAFE_ALL_EDGES} backgroundColor={colors.background} syncSystemBar={false}>
          {authError ? (
            <View style={styles.authNoticeBar} accessibilityLiveRegion="polite">
              <Text style={styles.authNoticeText}>{authError}</Text>
              <View style={styles.authNoticeActions}>
                <TouchableOpacity
                  style={styles.authNoticeButton}
                  onPress={retrySession}
                  accessibilityRole="button"
                  accessibilityLabel="Retry session check"
                >
                  <Text style={styles.authNoticeButtonText}>Retry</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.authNoticeButton}
                  onPress={clearLocalSession}
                  accessibilityRole="button"
                  accessibilityLabel="Reset local session"
                >
                  <Text style={styles.authNoticeButtonText}>Reset Session</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : null}
          <AuthScreen onDemoLogin={__DEV__ ? (role) => setDemoRole(role || 'parent') : undefined} />
          {__DEV__ ? (
            <View style={styles.demoBar}>
              <TouchableOpacity
                style={styles.demoSplashButton}
                onPress={triggerDemoSplash}
                accessibilityRole="button"
                accessibilityLabel="Preview flying Chorpy splash screen"
              >
                <Text style={styles.demoSplashText}>Demo Splash</Text>
              </TouchableOpacity>
            </View>
          ) : null}
        </SafeAreaScreen>
      </>
    );
  }

  // 3. Authenticated: Render Child Lock Gate or standard RBAC navigation
  const headerSubtitle = user?.email || (demoRole ? `Demo ${demoRole.toUpperCase()}` : 'Authenticated');

  return (
    <NotificationProvider>
      <AddChoreOverlayProvider>
        <StatusBar style={barStyle} animated />
        {showChildLockGate ? (
          <ChildLockScreen coordinator={childLock} />
        ) : permissionsGate.isGateBlocking ? (
          <PermissionHandshakeScreen
            items={permissionsGate.items}
            loading={permissionsGate.loading}
            error={permissionsGate.error}
            busyId={permissionsGate.busyId}
            onRequestPermission={permissionsGate.requestPermission}
            onRecheck={permissionsGate.refreshPermissions}
            onSignOut={handleSignOut}
          />
        ) : (
          <SafeAreaScreen
            edges={SAFE_ALL_EDGES}
            backgroundColor={colors.background}
            topBarBackgroundColor={colors.surface}
            syncSystemBar={false}
          >
            <AuthenticatedHeader
              subtitle={headerSubtitle}
              onTriggerDemoSplash={__DEV__ ? triggerDemoSplash : undefined}
              onSignOut={handleSignOut}
            />

            {/* Unified Top Navigation Bar with semantic tab icons */}
            <MainNavBar
              currentScreen={currentScreen}
              onSelectScreen={setCurrentScreen}
            />

            {/* Main Screen Content */}
            <View style={styles.content}>
              {currentScreen === 'home' && <HomeScreen role={effectiveRole} />}
              {currentScreen === 'my_family' && <MyFamilyScreen role={effectiveRole} />}
              {currentScreen === 'settings' && <SettingsScreen role={effectiveRole} />}
            </View>
          </SafeAreaScreen>
        )}
        <AddChoreOverlayHost />
        <UnlockCelebrationModal
          visible={celebrationOpen}
          childDisplayName={childLock.childDisplayName}
          onDismiss={() => setCelebrationOpen(false)}
        />
        <EmergencyAlertModal
          visible={Boolean(incomingPanicAlert)}
          alert={incomingPanicAlert}
          onAcknowledge={acknowledgePanicAlert}
          onDismiss={() => setIncomingPanicAlert(null)}
        />
      </AddChoreOverlayProvider>
    </NotificationProvider>
  );
}

export default function App() {
  const [fontsLoaded, fontError] = useFonts({
    Fredoka_400Regular, Fredoka_600SemiBold, Fredoka_700Bold,
    Poppins_400Regular, Poppins_500Medium, Poppins_600SemiBold, Poppins_700Bold,
  });
  const appReady = fontsLoaded || Boolean(fontError);

  const onLayoutRootView = useCallback(() => {
    if (appReady) {
      SplashScreen.hideAsync().catch(() => {});
    }
  }, [appReady]);

  if (!appReady) return null;

  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <View style={styles.rootContainer} onLayout={onLayoutRootView}>
        <AuthProvider>
          <ErrorBoundary>
            <AppContent />
          </ErrorBoundary>
        </AuthProvider>
      </View>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  rootContainer: { flex: 1, backgroundColor: colors.background },
  authNoticeBar: { backgroundColor: colors.dangerSoft, borderBottomWidth: 1, borderBottomColor: colors.dangerBorder, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, gap: spacing.xs },
  authNoticeText: { fontFamily: typography.fontFamily.secondaryMedium, fontSize: typography.fontSizes.xs, color: colors.danger },
  authNoticeActions: { flexDirection: 'row', gap: spacing.sm },
  authNoticeButton: { minHeight: 48, paddingHorizontal: spacing.md, borderRadius: borderRadius.sm, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.dangerBorder, alignItems: 'center', justifyContent: 'center' },
  authNoticeButtonText: { fontFamily: typography.fontFamily.secondaryBold, fontSize: typography.fontSizes.xs, color: colors.primary },
  demoBar: { backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, alignItems: 'center' },
  demoSplashButton: { minHeight: 48, minWidth: 180, paddingHorizontal: spacing.lg, borderRadius: borderRadius.md, borderWidth: 1, borderColor: colors.primary, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  demoSplashText: { fontFamily: typography.fontFamily.secondarySemiBold, fontSize: typography.fontSizes.sm, color: colors.primary },
  content: { flex: 1 },
});
