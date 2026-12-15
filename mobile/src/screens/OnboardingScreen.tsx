import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View, ScrollView, Image } from 'react-native';
import { authService } from '../services/authService';
import { householdService } from '../services/householdService';
import { useAuthContext } from '../context/AuthContext';
import {
  OnboardingStep1Form,
  Step1FormData,
  OnboardingFamilyFork,
  OnboardingCreateHousehold,
} from '../components/onboarding';
import { JoinCircleScreen } from './JoinCircleScreen';
import { GuardianInviteRole } from '../utils/inviteQrUtils';
import { colors, spacing, typography } from '../theme';
import { ChorpyCrest } from '../components/common/ChorpyCrest';

const whiteBgAsset = require('../../assets/White-Background-Assets.png');

interface OnboardingScreenProps {
  onNavigateToLogin: () => void;
  onDemoLogin?: (role?: 'parent' | 'child') => void;
}

type OnboardingStep = 1 | 2 | 'join' | 'create';

export default function OnboardingScreen({ onNavigateToLogin, onDemoLogin }: OnboardingScreenProps) {
  const { refreshProfile } = useAuthContext();
  const [step, setStep] = useState<OnboardingStep>(1);
  const [step1Data, setStep1Data] = useState<Step1FormData>({
    fullName: '', email: '', phone: '', dob: '', age: null, role: 'parent', password: '',
  });
  const [pin, setPin] = useState('');
  const [requestedGuardianRole, setRequestedGuardianRole] = useState<GuardianInviteRole>('co_parent');
  const [householdName, setHouseholdName] = useState('');
  const [numChildren, setNumChildren] = useState(1);
  const [numCoParents, setNumCoParents] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pinFailedAttempts, setPinFailedAttempts] = useState(0);
  const [pinLockoutSec, setPinLockoutSec] = useState(0);

  useEffect(() => {
    if (pinLockoutSec <= 0) return;
    const id = setInterval(() => {
      setPinLockoutSec((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [pinLockoutSec]);

  function handleStep1Continue(values: Step1FormData) {
    setStep1Data(values);
    if (!householdName.trim()) {
      const parts = values.fullName.trim().split(' ');
      const lastName = parts.length > 1 ? parts[parts.length - 1] : parts[0];
      setHouseholdName(`${lastName} Family Circle`);
    }
    setError(null);
    setStep(values.role === 'child' ? 'join' : 2);
  }

  async function registerAndLink(action: (userId: string) => Promise<unknown>, fallbackMsg: string) {
    setError(null);
    setLoading(true);
    try {
      const authRes = await authService.signUp({
        email: step1Data.email,
        password: step1Data.password,
        fullName: step1Data.fullName,
        phoneNumber: step1Data.phone || undefined,
        dateOfBirth: step1Data.dob || undefined,
        age: step1Data.age ?? undefined,
        role: step1Data.role,
      });
      const userId = authRes.user?.id;
      if (!userId || !authRes.session) {
        throw new Error('Registration completed. Please verify your email before logging in.');
      }
      await action(userId);
      await refreshProfile();
    } catch (err: any) {
      setError(err?.message || fallbackMsg);
    } finally {
      setLoading(false);
    }
  }

  function handlePinFailureMessage(rawMsg: string | undefined, fallback: string) {
    const msg = rawMsg || fallback;
    const lockoutMatch = msg.match(/Try again in (\d+)\s*seconds?/i);
    if (lockoutMatch) {
      const waitSec = Math.max(1, Number.parseInt(lockoutMatch[1], 10));
      setPinLockoutSec(waitSec);
      setPinFailedAttempts(0);
      setError(msg);
      return;
    }

    const nextAttempts = pinFailedAttempts + 1;
    if (nextAttempts >= 5) {
      setPinFailedAttempts(0);
      setPinLockoutSec(60);
      setError('Too many failed PIN attempts. Try again in 60 seconds.');
    } else {
      setPinFailedAttempts(nextAttempts);
      const left = 5 - nextAttempts;
      setError(`${msg} (${left} ${left === 1 ? 'attempt' : 'attempts'} left)`);
    }
  }

  async function handleJoinSubmit(pinOverride?: string, roleOverride?: GuardianInviteRole) {
    if (loading || pinLockoutSec > 0) return;
    const activePin = (pinOverride ?? pin).trim();
    const activeRole = roleOverride ?? requestedGuardianRole;
    if (activePin.length !== 6) return setError('Please enter a valid 6-digit Family PIN.');
    setError(null);
    setLoading(true);
    try {
      await householdService.verifyPin(activePin);
    } catch (err: any) {
      handlePinFailureMessage(err?.message, 'Invalid or expired Family PIN.');
      setLoading(false);
      return;
    }
    try {
      await registerAndLink(
        (userId) =>
          householdService.joinHouseholdWithPin(
            activePin,
            userId,
            step1Data.role === 'child' ? undefined : activeRole
          ),
        'Failed to join family. Please check the PIN and try again.'
      );
      setPinFailedAttempts(0);
      setPinLockoutSec(0);
    } catch {
      // registerAndLink surfaces errors into state
    }
  }

  async function handleCreateSubmit() {
    if (!householdName.trim()) return setError('Please enter a household name.');
    await registerAndLink(
      (userId) => householdService.createHousehold(householdName.trim(), userId, { numChildren, numCoParents }),
      'Failed to create family circle. Please try again.'
    );
  }

  return (
    <View style={styles.screenWrapper}>
      <Image source={whiteBgAsset} style={styles.screenBgImage} resizeMode="cover" />
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <View style={styles.mascotWrap}>
          <ChorpyCrest size={56} />
        </View>
        <Text style={styles.title}>Join Chorpy</Text>
        <Text style={styles.subtitle}>Digital wellbeing for modern families</Text>

        {step === 1 && (
          <OnboardingStep1Form
            initialValues={step1Data}
            onContinue={handleStep1Continue}
            onNavigateToLogin={onNavigateToLogin}
            onDemoLogin={onDemoLogin}
          />
        )}
        {step === 2 && (
          <OnboardingFamilyFork
            onSelectJoin={() => { setError(null); setStep('join'); }}
            onSelectCreate={() => { setError(null); setStep('create'); }}
            onBack={() => { setError(null); setStep(1); }}
          />
        )}
        {step === 'join' && (
          <JoinCircleScreen
            pin={pin}
            onPinChange={(val) => { setPin(val); if (error) setError(null); }}
            requestedRole={requestedGuardianRole}
            onChangeRequestedRole={setRequestedGuardianRole}
            isAdult={step1Data.role !== 'child'}
            onSubmit={handleJoinSubmit}
            onBack={() => { setError(null); setStep(step1Data.role === 'child' ? 1 : 2); }}
            loading={loading}
            error={error}
            lockedOutSeconds={pinLockoutSec}
          />
        )}
        {step === 'create' && (
          <OnboardingCreateHousehold
            householdName={householdName}
            numChildren={numChildren}
            numCoParents={numCoParents}
            onHouseholdNameChange={(val) => { setHouseholdName(val); if (error) setError(null); }}
            onNumChildrenChange={setNumChildren}
            onNumCoParentsChange={setNumCoParents}
            onSubmit={handleCreateSubmit}
            onBack={() => { setError(null); setStep(step1Data.role === 'child' ? 1 : 2); }}
            loading={loading}
            error={error}
          />
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screenWrapper: { flex: 1, backgroundColor: colors.background, overflow: 'hidden' },
  screenBgImage: { position: 'absolute', top: '-8%', bottom: '-8%', left: '-6%', right: '-6%', width: '112%', height: '116%' },
  container: { paddingHorizontal: spacing.lg, paddingVertical: spacing.md, backgroundColor: 'transparent', flexGrow: 1, justifyContent: 'center' },
  mascotWrap: { alignItems: 'center', marginBottom: spacing.xs },
  title: { fontSize: typography.fontSizes.xl, fontFamily: typography.fontFamily.mainBold, color: colors.primary, textAlign: 'center', marginBottom: spacing.xs },
  subtitle: { fontSize: typography.fontSizes.sm, fontFamily: typography.fontFamily.secondary, color: colors.textSecondary, textAlign: 'center', marginBottom: spacing.md },
});
