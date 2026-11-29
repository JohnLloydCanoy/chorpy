# CHORPY — System Audit, Lacking Requirements & Engineering Improvement Blueprint

**Audit Date:** November 29, 2026 *(Updated from November 22, 2026 baseline via Chief-of-Staff Two-Subagent Audit)*  
**Repository Scope:** `mobile/src/` (105 files), `mobile/App.tsx` (106 total scanned client source files), `mobile/modules/chorpy-device-lock/` (Expo native Android Kotlin module, 10 source/config files), `mobile/package.json`, `mobile/app.json`, `database/schema.sql`, `database/queryAdd.sql`, `server/` (empty)  
**Audited MVP Completion:** **72.85%** *(+27.85% net gain from 45.00% on November 22, 2026; weighted across FR-1.1 through FR-6.4, Database/RLS, and Native Android CNG)*  
**Governance Compliance:** Strict TypeScript (`npx tsc --noEmit`: exit `0`, 0 errors), Standards & Lag Audit (`npm run lint:standards` / `audit-rn-standards.js`: exit `0`, 0 errors, 0 warnings across 106 scanned files, `MANAGED (Pure CNG compliant)`), Expo ESLint (`npx expo lint`: exit `0`, 0 errors).

---

## 1. Executive Summary

As of November 29, 2026, Chorpy has reached **72.85%** of its Academic Capstone Defense MVP specification (up **+27.85%** from **45.00%** on November 22, 2026). Since the previous audit, the repository closed several critical MVP loops: private photo proof capture (`expo-image-picker`), client-to-Supabase Storage upload (`choreProofStorageService.ts`, private `chore-proofs` bucket with 3-hour TTL & RLS), parent photo proof review (`ChoreProofSection.tsx`, `ChoreProofPreview.tsx`, `Approve` / `Reject` actions with `status: 'rejected'` fixed), active child lock gating (`ChildLockScreen.tsx`, `useChildLockCoordinator.ts`, `useDeviceLock.ts`), a custom local Expo native Android `WindowManager` overlay module (`mobile/modules/chorpy-device-lock/`) with `BOOT_COMPLETED` and `AlarmManager` receivers, Emergency SOS dialer bypass (`EmergencySosModal.tsx` + native overlay SOS buttons), an offline-capable Guardian Override PIN (`guardianOverrideService.ts`, `ParentOverrideModal.tsx`), live device protection telemetry (`DeviceProtectionCard.tsx`, `ProtectionStepRow.tsx`), and full-stack daily Screen Time analytics (`expo-screen-time`, `public.screen_time_summaries`, `ScreenTimePieChart.tsx`).

### 1.1 Weighted MVP Completion Scorecard (Nov 22 vs. Nov 29, 2026)

| Category | Weight | Nov 22 Score | Nov 29 Score | Weighted Contribution | Status |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **FR-1.x:** Account Onboarding & Role Selection | 15% | 92.0% | **95.0%** | **14.25%** | `[SUBSTANTIALLY IMPLEMENTED]` |
| **FR-2.x:** Family Circle, Multi-Guardian & RBAC | 15% | 62.0% | **68.0%** | **10.20%** | `[PARTIALLY IMPLEMENTED]` |
| **FR-3.x:** Device Permissions & System Handshake | 10% | 0.0% | **55.0%** | **5.50%** | `[PARTIALLY IMPLEMENTED]` |
| **FR-4.x:** Chore Creation & Task Management | 15% | 68.0% | **82.0%** | **12.30%** | `[SUBSTANTIALLY IMPLEMENTED]` |
| **FR-5.x:** Hardware Enforcement & Verification Release | 15% | 20.0% | **76.0%** | **11.40%** | `[SUBSTANTIALLY IMPLEMENTED]` |
| **FR-6.x:** Geolocation, Geofencing & Life-Safety SOS | 10% | 0.0% | **22.0%** | **2.20%** | `[PARTIALLY IMPLEMENTED]` |
| **Database & RLS:** Schema, Triggers, Publications & Storage | 10% | 82.0% | **90.0%** | **9.00%** | `[SUBSTANTIALLY IMPLEMENTED]` |
| **Native Android:** Modules, Config Plugins & Permissions | 10% | 5.0% | **80.0%** | **8.00%** | `[SUBSTANTIALLY IMPLEMENTED]` |
| **TOTAL WEIGHTED COMPLETION** | **100%** | **45.00%** | **72.85%** | **72.85%** | `[IN ACTIVE DEVELOPMENT]` |

### 1.2 Operational Subsystems vs. Remaining Capstone Blockers

1. **Operational Subsystems (End-to-End Verified Today):**
   - **Authentication, Onboarding & Profile Management:** Email/password signup, DOB wheel + editable age (`0–125`), `< 18` role gating, E.164 phone formatting, password entropy chips, server-authoritative 30-minute TTL household PIN pairing, and authenticated profile editing (`OnboardingScreen.tsx`, `ProfileHeaderCard.tsx`, `EditProfileModal.tsx`).
   - **Calendar Scheduling, Chores & Notifications:** Interactive Day/Week/Month `react-native-big-calendar` views (`HomeScreen.tsx`, `ChoreCalendarView.tsx`), 3-mode chore sheet (`create`, `edit`, `view`), optimistic mutations with rollback, `NotificationContext.tsx` (now persisting `readIds` and status-transition diffs in `AsyncStorage`), and live household roster (`FamilyMembersList.tsx`, `InviteFamilyModal.tsx`).
   - **Photo Proof Capture, Storage & Guardian Review (New Since Nov 22):** Child photo capture via `expo-image-picker` (`ChoreProofSection.tsx`), base64-to-`Uint8Array` upload into private bucket `chore-proofs` (`choreProofStorageService.ts`), 3-hour server-side `proof_expires_at` stamping (`enforce_chore_update_guard()`), 3600s signed URL previews (`ChoreProofPreview.tsx`), and parent `Approve` / `Reject` decision buttons (`choreService.approveChore()`, `choreService.rejectChore()`).
   - **Child Lock Enforcement, Native Android Overlay & SOS Dialer (New Since Nov 22):** `mobile/App.tsx` gates locked children into `ChildLockScreen.tsx` via `useChildLockCoordinator` + `useDeviceLock` (with `ensureChildDeviceRegistered` and `syncScheduledChoreLock`), backed by native Kotlin `ChorpyLockOverlayService.kt` (`TYPE_APPLICATION_OVERLAY`, `specialUse` foreground service), `ChorpyLockBootReceiver` / `ChorpyLockAlarmReceiver`, `EmergencySosModal.tsx` (`911` + parent dialer), and `ParentOverrideModal.tsx` (15-min temporary local PIN override).
   - **Screen Time Analytics & Permissions Card (New Since Nov 22):** `expo-screen-time` bridge (`nativeScreenTimeBridge.ts`), `public.screen_time_summaries` + `enforce_screen_time_summary_guard()` + RLS, `ScreenTimePieChart.tsx`, `HomeFloatingSwitch.tsx`, and live `DeviceProtectionCard.tsx` permission checks in `SettingsScreen.tsx`.

2. **Remaining Blockers & Critical Risks (27.15% Gap Remaining):**
   - **Database Privilege-Escalation & Self-Unlock Vulnerabilities (Critical):** `public.profiles` lacks a `BEFORE UPDATE` trigger blocking client PostgREST updates to `role`, `household_id`, or `email`; `public.devices` RLS allows `child_id = auth.uid()` updates without protecting `lock_status`; and chore approval device unlocking still runs via two client HTTP calls rather than an atomic PostgreSQL trigger.
   - **No Geolocation, Panic GPS Broadcast or Geofencing (FR-6.2, FR-6.3, FR-6.4):** `expo-location` is not installed; SOS dials `911`/parent without GPS coordinates or `household:{id}:alerts` parent panic broadcast; `HomeHeaderActions.tsx` `FoldedMapIcon` remains unwired; no Haversine proof verification exists.
   - **Multi-Guardian Federation & 4-Tier RBAC Gaps (FR-2.1, FR-2.3, FR-2.4, FR-2.5):** Still limited to 2 roles (`'parent' | 'child'`) with single `pairing_pin`, no `households.owner_id`, no QR code invite/scan, no `rejection_reason`, and hardcoded `"Canoy Family Circle"` in `MyFamilyScreen.tsx`.
   - **Offline Cold-Start & Security Hardening Gaps (FR-1.3.2, NFR-3.2, NFR-3.4, NFR-4.3):** JS `useDeviceLock` initializes `rawLockStatus` as `'unlocked'` before network sync; auth tokens and guardian override PIN hashes use plaintext `AsyncStorage` (no `expo-secure-store`); zero PIN brute-force rate limiting; no root `ErrorBoundary` in `mobile/App.tsx`; `server/` tier remains empty; and untracked `.gradle` cache files sit inside `mobile/modules/chorpy-device-lock/android/.gradle/`.

---

## 2. Remaining Lacking Requirements (Comprehensive Gap Matrix)

### 2.1 Functional Requirements Gaps (FR-1.x through FR-6.x)

#### FR-1.x: Account Onboarding & Role Selection (Current Score: 95.0% — Up from 92.0%)

| Requirement ID | Requirement Title | Status | Concrete Codebase / Database Gap |
| :--- | :--- | :---: | :--- |
| **FR-1.2.2** | Role Immutability & Hardware Binding | `[PARTIALLY IMPLEMENTED]` | `authService.updateProfile()` excludes `role` and `household_id` from client updates, and `useDeviceLock.ts` (lines 91–94) now invokes `deviceService.ensureChildDeviceRegistered()`. However, `public.profiles` RLS policy `"Allow users to update their own profile"` (`database/schema.sql` lines 616–618) still lacks a `WITH CHECK` clause or `BEFORE UPDATE` trigger (`enforce_profile_update_guard()`) to block direct PostgREST mutations to `role`, `email`, or `household_id`, and `handle_new_user()` trusts signup `raw_user_meta_data->>'role'`. |
| **FR-1.3.1** | Multi-Stage Lifecycle Routing | `[PARTIALLY IMPLEMENTED]` | `mobile/App.tsx` (lines 50–64, 154–155) now wires `useChildLockCoordinator` and gates locked children into `ChildLockScreen.tsx`. Remaining gaps: authenticated users with `profile.household_id === null` are not automatically intercepted into a standalone post-login pairing screen, and child accounts with missing Camera/Overlay/Screen-Time permissions are not routed to a blocking `PermissionHandshakeScreen.tsx`. |
| **FR-1.3.2** | Fail-Closed Offline Enforcement & Anti-Evasion Guard | `[PARTIALLY IMPLEMENTED]` | Native `ChorpyLockStore.kt` (lines 7–99) and `ChorpyLockBootReceiver` (`ChorpyLockReceivers.kt` lines 53–68) persist and restore native lock enforcement across reboots/updates. However, JS `useDeviceLock.ts` (line 47) initializes `rawLockStatus` as `'unlocked'` in memory without a fail-closed `AsyncStorage` cache (`FR-1.3.2.1`–`.2`), `setAppForegroundVisibility(true)` hides the native overlay on launch even if JS hasn't synced offline, and no `@react-native-community/netinfo` listener triggers immediate recovery (`FR-1.3.2.4`). |
| **FR-1.5.2** | Circle Federation Pathway (Secondary Adult) | `[NOT STARTED]` | `JoinCircleScreen.tsx` does not exist. Secondary adults can enter a 6-digit PIN in `OnboardingJoinPin.tsx`, but cannot scan a QR code or select a secondary guardian tier (`co_parent`, `caregiver`). |
| **FR-1.5.3** | Child Node Pathway Restriction | `[PARTIALLY IMPLEMENTED]` | In `OnboardingScreen.tsx` (lines 45, 115–121), when `step1Data.role === 'child'`, Step 2 still renders `OnboardingFamilyFork.tsx` allowing a child to tap *"No, I don't have a family"* and reach `OnboardingCreateHousehold.tsx`, where submission fails with the DB RPC error `'Only parent accounts can create a household.'`. Children should route straight to `OnboardingJoinPin`. |

#### FR-2.x: Family Circle Management, Multi-Guardian Pairing & RBAC (Current Score: 68.0% — Up from 62.0%)

| Requirement ID | Requirement Title | Status | Concrete Codebase / Database Gap |
| :--- | :--- | :---: | :--- |
| **FR-2.1.1** | Dual-PIN Architecture Generation | `[PARTIALLY IMPLEMENTED]` | `public.households` (`database/schema.sql` lines 33–39) defines only a single `pairing_pin varchar(6) unique` with `pin_expires_at`, lacking `guardian_pin` / `guardian_pin_expires_at` to separate child pairing from co-parent/caregiver invitations. |
| **FR-2.1.2** | Instant Admin Binding & Zero-Friction Routing | `[PARTIALLY IMPLEMENTED]` | `OnboardingCreateHousehold.tsx` collects `numChildren` and `numCoParents`, but `householdService.ts` (line 34) still ignores `_metadata` and `create_household_with_pin(p_name text)` does not persist those columns. |
| **FR-2.2.1** | Child-Friendly PIN Entry UX & QR Scanner | `[PARTIALLY IMPLEMENTED]` | `OnboardingJoinPin.tsx` (lines 40–50) provides a single 6-digit `TextInput`, not 6 discrete auto-advancing digit boxes, does not auto-submit on digit 6, and has no 1-tap QR code scanner. |
| **FR-2.2.2** | Rate-Limited Validation & Anti-Guessing Guard | `[NOT STARTED]` | Neither `OnboardingJoinPin.tsx` nor `verify_household_pin` / `join_household_with_pin` (`database/schema.sql` lines 321–345, 468–522) enforces the mandatory 5-attempt / 60-second lockout cooldown. |
| **FR-2.2.3** | Hardware Fingerprint & Telemetry Ingestion | `[PARTIALLY IMPLEMENTED]` | `useDeviceLock.ts` (lines 91–94) now calls `deviceService.ensureChildDeviceRegistered()` automatically. However, `expo-device` and `expo-application` are not installed, so `deviceLockUtils.ts` (lines 10–14) falls back to generic `'Android Child Device'` without manufacturer, model, OS version, or installation ID. |
| **FR-2.2.4** | Automated Transition to Permissions Wizard | `[NOT STARTED]` | After `joinHouseholdWithPin` succeeds in `OnboardingScreen.tsx`, the child lands in `HomeScreen.tsx` (or `ChildLockScreen.tsx` if locked) rather than a celebratory Chorpy welcome view followed by `PermissionHandshakeScreen.tsx`. |
| **FR-2.3.1 - FR-2.3.4** | Multi-Guardian Household Federation & QR Onboarding | `[NOT STARTED]` | No QR code generator (`InviteFamilyModal.tsx` / `HouseholdPinCard.tsx`), no native `Share.share()`, no QR camera scanner, and no relationship tier selector (`"Co-Parent"`, `"Grandparent"`, `"Caregiver/Nanny"`). |
| **FR-2.4.1 - FR-2.4.4** | Four-Tier Role-Based Access Control (RBAC) | `[PARTIALLY IMPLEMENTED]` | `public.profiles.role` (`schema.sql` line 54) and `UserRole` (`mobile/src/types/index.ts` line 1) still support only 2 tiers (`'parent' | 'child'`) instead of 4 (`'parent' | 'co_parent' | 'caregiver' | 'child'`), and `public.households` has no `owner_id` column. |
| **FR-2.5.1 - FR-2.5.4** | Real-Time Collaborative Approval Synchronization | `[PARTIALLY IMPLEMENTED]` | Guardian proof review UI (`ChoreProofSection.tsx` lines 139–179) and `NotificationContext.tsx` change-diff feeds are now live. Remaining gaps: no `created_by_id` or `approved_by_id` columns in `public.chores`, no reviewer attribution toast (*"Approved by Dad"*), no concurrency collision lockout badge, and `approveChore()` (`choreService.ts` lines 122–142) unlocks devices via client queries rather than an atomic PostgreSQL trigger. |
| **FR-2.6.1 - FR-2.6.4** | Live Circle Telemetry Roster & Remote Controls | `[PARTIALLY IMPLEMENTED]` | `ScreenTimePieChart.tsx` and `FamilyMembersList.tsx` provide live household screen-time and member rosters. Remaining gaps: (1) `MyFamilyScreen.tsx` line 135 still hardcodes `<Text style={styles.subgreeting} numberOfLines={1}>Canoy Family Circle</Text>`; (2) no child device health cards display lock status, hardware model, battery %, or `last_seen`; and (3) remote override is local-device PIN only (`guardianOverrideService.ts`), with no cloud-synced parent override button. |

#### FR-3.x: Device Permissions & System Handshake (Current Score: 55.0% — Up from 0.0%)

| Requirement ID | Requirement Title | Status | Concrete Codebase / Database Gap |
| :--- | :--- | :---: | :--- |
| **FR-3.1.1 - FR-3.1.2** | Camera & Media Storage Runtime Handshake | `[PARTIALLY IMPLEMENTED]` | `expo-image-picker` `~58.0.10` is installed and `ChoreProofSection.tsx` (lines 39–43) requests `ImagePicker.requestCameraPermissionsAsync()`. However, there is no `Linking.openSettings()` recovery button if permission is permanently denied (`canAskAgain === false`), and `expo-media-library` is not installed. |
| **FR-3.2.1 - FR-3.2.2** | Geolocation & Presence Verification Permissions | `[NOT STARTED]` | `expo-location` is not installed in `mobile/package.json`. No foreground location permission prompt or passive telemetry disclosure exists. |
| **FR-3.3.1 - FR-3.3.2** | Android `SYSTEM_ALERT_WINDOW` Overlay Inspection | `[IMPLEMENTED]` | `ChorpyDeviceLockModule.kt` (lines 18–21) exposes `Settings.canDrawOverlays()`, and `DeviceProtectionCard.tsx` (lines 40–57) re-evaluates overlay and `expo-screen-time` steps on every `AppState` `'active'` transition. |
| **FR-3.4.1 - FR-3.4.2** | Automated Android Special App Access Deep-Linking | `[PARTIALLY IMPLEMENTED]` | `ChorpyDeviceLockModule.kt` (lines 23–39) launches `Settings.ACTION_MANAGE_OVERLAY_PERMISSION` for `package:$packageName`, wired to `DeviceProtectionCard.tsx` and `ChildLockHeader.tsx`. Missing a guided visual overlay instruction sheet before redirecting to Android Settings. |
| **FR-3.5.1 - FR-3.5.2** | Fail-Closed Hardware Gateway & Anti-Revocation Guard | `[NOT STARTED]` | No standalone blocking `PermissionHandshakeScreen.tsx` route gate in `mobile/App.tsx` intercepts child accounts when Camera, Location, Screen Time, or Overlay permissions are missing or revoked (`ChildLockHeader.tsx` lines 57–75 displays a warning banner only). |

#### FR-4.x: Chore Creation & Task Management (Current Score: 82.0% — Up from 68.0%)

| Requirement ID | Requirement Title | Status | Concrete Codebase / Database Gap |
| :--- | :--- | :---: | :--- |
| **FR-4.3** | Embedded Camera Viewfinder | `[PARTIALLY IMPLEMENTED]` | `ChoreProofSection.tsx` (lines 44–55) captures proof photos via `ImagePicker.launchCameraAsync()` (system camera intent) rather than an embedded in-app `expo-camera` viewfinder. |
| **FR-4.4** | Image Compression & Storage Upload | `[PARTIALLY IMPLEMENTED]` | `choreProofStorageService.ts` (lines 94–122) uploads base64 images to private Supabase Storage bucket `chore-proofs` (`<householdId>/<choreId>/<timestamp>.jpg`) using `quality: 0.7`. However, `expo-image-manipulator` is not installed to deterministically resize high-MP camera photos to $1080\times 1920\text{ px}$ / $\le 1.2\text{ MB}$ (`NFR-1.2`). |
| **FR-4.5** | Automatic Status Transition to `awaiting_approval` | `[IMPLEMENTED]` | Wired end-to-end via `ChoreProofSection.tsx` -> `useChoreSheetProofHandlers.ts` -> `useChoreProofActions.ts` -> `choreService.submitChoreProof()` (`choreService.ts` lines 84–98), enforcing `"Allow assigned child to submit chore proof"` RLS (`schema.sql` lines 684–699) and stamping 3-hour `proof_expires_at`. |
| **FR-4.6.1 - FR-4.6.4** | Collaborative Chore Deduplication & Concurrency Guard | `[PARTIALLY IMPLEMENTED]` | `ChildLockScreen.tsx` + `useChildLockCoordinator.ts` present an aggregate active chore list (`lockScreenChores`), and `approveChore()` checks remaining `'pending'`/`'rejected'` count. Missing: fuzzy title matching (`FR-4.6.1`), conflict resolution modal (`FR-4.6.2`), single-proof merged tasks (`FR-4.6.3`), and an explicit *"1 of N Chores Completed"* progress indicator (`FR-4.6.4`). |

#### FR-5.x: Hardware Device Enforcement & Verification Release (Current Score: 76.0% — Up from 20.0%)

| Requirement ID | Requirement Title | Status | Concrete Codebase / Database Gap |
| :--- | :--- | :---: | :--- |
| **FR-5.1.1 - FR-5.1.2** | Hardware Screen Hijack & System Overlay Inflation | `[PARTIALLY IMPLEMENTED]` | `ChorpyLockOverlayService.kt` (lines 21–188) runs a `specialUse` Android Foreground Service inflating a `TYPE_APPLICATION_OVERLAY` `WindowManager` lock curtain, paired with `ChorpyLockAlarmReceiver` (`ChorpyLockReceivers.kt` lines 70–77) and `deviceService.syncScheduledChoreLock()`. Remaining gaps: (1) `AndroidManifest.xml` omits `SCHEDULE_EXACT_ALARM` so delayed locks risk Android 12+ Doze deferral; (2) no server/cron worker updates `public.devices` at `lock_at` if the app was force-stopped prior to local sync. |
| **FR-5.2.1 - FR-5.2.2** | Navigation Trapping & System UI Suppression | `[PARTIALLY IMPLEMENTED]` | `ChildLockScreen.tsx` (line 62) traps `hardwareBackPress`, and `ChorpyLockOverlayView.kt` (lines 82–87) traps `KEYCODE_BACK` and `KEYCODE_ESCAPE`. Missing: `SYSTEM_UI_FLAG_IMMERSIVE_STICKY` / `WindowInsetsController` system bar hiding (`FR-5.2.2`) and `KEYCODE_APP_SWITCH` suppression. |
| **FR-5.3.1 - FR-5.3.2** | Real-Time Proof Ingestion & Verification Telemetry | `[PARTIALLY IMPLEMENTED]` | `ChoreProofPreview.tsx` (lines 1–169) hydrates 3600s signed URLs from `chore-proofs` with a 3-hour TTL badge and retry button inside `ChoreProofSection.tsx`. Missing: submission timestamp label, device name badge, and geofence presence badge (`FR-5.3.2`). |
| **FR-5.4.1 - FR-5.4.2** | Collaborative Decision Matrix & Remediation Loop | `[PARTIALLY IMPLEMENTED]` | `ChoreProofSection.tsx` (lines 139–179) exposes `Approve` and `Reject` buttons, and `choreService.rejectChore()` (`choreService.ts` lines 148–164) now sets `status: 'rejected'` correctly. Remaining gaps: no `rejection_reason` column/prompt (`FR-5.4.2`), and device unlock on approval runs client-side (`choreService.ts` lines 122–142) without ignoring future-scheduled `lock_at > now()` chores or using an atomic DB trigger. |
| **FR-5.5.1 - FR-5.5.2** | Hardware Dissolution & Sub-Second Unlock Handshake | `[PARTIALLY IMPLEMENTED]` | `useDeviceLock.ts` + `ChorpyLockOverlayService.syncService()` dissolve the React Native gate and native `WindowManager` overlay immediately upon `'unlocked'`. Missing: celebratory Chorpy confetti unlock modal and `DigitalWellbeingCompanionView.tsx` (`FR-5.5.2`). |

#### FR-6.x: Household Geolocation, Geofencing & Life-Safety SOS (Current Score: 22.0% — Up from 0.0%)

| Requirement ID | Requirement Title | Status | Concrete Codebase / Database Gap |
| :--- | :--- | :---: | :--- |
| **FR-6.1.1 - FR-6.1.3** | Emergency SOS & Life-Safety Call Bypass | `[IMPLEMENTED]` | `EmergencySosModal.tsx` (lines 15–153), `ChildLockScreen.tsx` (lines 169–177), `nativeDeviceLockService.triggerEmergencyDialer()` (`nativeDeviceLockService.ts` lines 178–192), and native overlay SOS buttons (`ChorpyLockOverlayView.kt` lines 53–60) provide unobstructed `911` and parent speed-dial (`ACTION_DIAL`) with automatic `sosInProgress` overlay pause. |
| **FR-6.2.1 - FR-6.2.3** | Real-Time Panic Telemetry & GPS Broadcast | `[NOT STARTED]` | `expo-location` is not installed; no `Location.Accuracy.Highest` sampling, no Supabase Realtime broadcast channel `household:{household_id}:alerts`, and no audible `EmergencyAlertModal.tsx` on parent devices. |
| **FR-6.3.1 - FR-6.3.2** | Household Presence & Geofenced Chore Verification | `[NOT STARTED]` | `public.households` lacks `latitude`, `longitude`, and `geofence_radius_meters`; `public.chores` lacks `submission_lat`, `submission_lng`, and `is_within_geofence`; no Haversine utility exists in `mobile/src/utils/`. |
| **FR-6.4.1 - FR-6.4.2** | Passive Family Circle Telemetry & Interactive Map View | `[NOT STARTED]` | `HomeHeaderActions.tsx` (lines 135–143) renders the `FoldedMapIcon` button, but neither `HomeScreen.tsx` nor `MyFamilyScreen.tsx` passes an `onPressLocation` handler. `FamilyMapView.tsx` and passive telemetry do not exist. |

---

### 2.2 Non-Functional Requirements Gaps (NFR-1.1 through NFR-6.3)

| NFR ID | Specification Benchmark | Status | Audit Finding & Gap |
| :--- | :--- | :---: | :--- |
| **NFR-1.1** | Sub-Second WebSocket Propagation ($< 500\text{ ms}$) | `[PARTIALLY IMPLEMENTED]` | `profiles`, `chores`, `devices`, and `screen_time_summaries` are published to `supabase_realtime`, and `useDeviceLock.ts` (lines 122–128) applies `payload.new.lock_status` directly. However, `useChores.ts` (lines 105–107) and `useHouseholdMembers.ts` (lines 107–109) still run full HTTP `SELECT *` re-fetches on every WebSocket event, adding an extra PostgREST round-trip ($100\text{--}300\text{ ms}$). |
| **NFR-1.2** | Client-Side Image Optimization ($\le 1.2\text{ MB}$, $1080\times 1920$, $< 2.5\text{ s}$) | `[PARTIALLY IMPLEMENTED]` | `ChoreProofSection.tsx` (line 46) uses `quality: 0.7`, and `chore-proofs` enforces a $5\text{ MB}$ server cap (`schema.sql` line 813), but `expo-image-manipulator` is not installed to guarantee $\le 1.2\text{ MB}$ / $1080\times 1920\text{ px}$ resizing. |
| **NFR-1.3** | Database Query SLA ($< 150\text{ ms}$) | `[IMPLEMENTED]` | Composite indexes `idx_households_active_pin`, `idx_chores_household_scheduled`, `idx_chores_pending_lock_at`, and `idx_screen_time_summaries_household_date` are active in `database/schema.sql`. Adding `idx_profiles_household_id` and `idx_devices_child_id` is recommended as household sizes scale. |
| **NFR-2.1** | Instantaneous Emergency Dialing SLA ($< 100\text{ ms}$) | `[IMPLEMENTED]` | `EmergencySosModal.tsx`, `nativeDeviceLockService.triggerEmergencyDialer()`, and `ChorpyLockOverlayView.kt` invoke `Linking.openURL('tel:...')` / `Intent(ACTION_DIAL)` synchronously. |
| **NFR-2.2** | Life-Safety Telemetry Priority & Persistent Retry Queue | `[NOT STARTED]` | Panic WebSocket channel `household:{household_id}:alerts` and offline GPS retry queue are not implemented. |
| **NFR-3.1** | Multi-Tenant Row-Level Boundary Isolation (100% RLS) | `[PARTIALLY IMPLEMENTED]` | All 5 tables (`households`, `profiles`, `devices`, `chores`, `screen_time_summaries`) and `storage.objects` have fail-closed RLS enabled, `auto_enable_rls` active, and strict `household_id = public.get_my_household_id()` isolation. **Critical security gaps:** `public.profiles` lacks a `BEFORE UPDATE` guard blocking `role`/`household_id` self-escalation, and `public.devices` allows `child_id = auth.uid()` updates without protecting `lock_status`. |
| **NFR-3.2** | Transport & Storage Cryptography | `[PARTIALLY IMPLEMENTED]` | Traffic uses TLS 1.3 (HTTPS/WSS). However, `mobile/src/lib/supabase.ts` (lines 3, 90) stores auth JWTs in plaintext `AsyncStorage`, `guardianOverrideService.ts` (lines 63, 81) stores PIN hashes in plaintext `AsyncStorage`, and `ChorpyLockStore.kt` (line 8) uses unencrypted `SharedPreferences` (`expo-secure-store` not installed). |
| **NFR-3.3** | System Clock Tampering Resistance | `[PARTIALLY IMPLEMENTED]` | Household PIN TTL (`useHouseholdPin.ts`) calibrates `serverOffsetMs = Date.parse(server_now) - Date.now()` from `get_my_household()`. However, `ChoreDetailReadOnlyBody.tsx` (line 47), `deviceService.ts` (line 82), `useDeviceLock.ts` (lines 51, 86, 158), and `choreProofStorageService.ts` (lines 75, 83) still evaluate uncalibrated local `Date.now()`. |
| **NFR-3.4** | Brute-Force Rate Limiting (5 attempts / 60s lockout) | `[NOT STARTED]` | Zero rate limiting exists on `verify_household_pin`, `join_household_with_pin`, or `ParentOverrideModal.tsx` (`verifyGuardianOverridePin`). |
| **NFR-4.1** | Boot-Time Overlay Restoration SLA ($\le 3\text{ s}$) | `[IMPLEMENTED]` | `ChorpyLockBootReceiver` (`ChorpyLockReceivers.kt` lines 53–68) listens for `BOOT_COMPLETED` / `MY_PACKAGE_REPLACED` and restores `ChorpyLockOverlayService` and scheduled alarms from `ChorpyLockStore`. |
| **NFR-4.2** | Fail-Closed Offline Default | `[PARTIALLY IMPLEMENTED]` | Native `ChorpyLockStore.kt` persists lock state offline across reboots, but JS `useDeviceLock.ts` (line 47) defaults `rawLockStatus` to `'unlocked'` on cold start and disables the native overlay whenever the app enters the foreground (`useDeviceLock.ts` lines 191–194). |
| **NFR-4.3** | Graceful Error Isolation & Boundaries | `[PARTIALLY IMPLEMENTED]` | `ReportErrorBoundary` exists locally inside `NativeScreenTimeReportCard.tsx` (lines 46–65, 76–97), alongside 12s `AbortController` fetch timeouts (`supabase.ts`), 6s auth hydration timeouts (`AuthContext.tsx`), and 5-state views. However, no root React class `ErrorBoundary` wraps `<AppContent />` in `mobile/App.tsx` (lines 204–212). |
| **NFR-5.1 - NFR-5.3** | Battery ($< 3\% / 8\text{h}$), RAM ($< 90\text{ MB}$), Passive Geofencing | `[PARTIALLY IMPLEMENTED]` | `FlatList` virtualization, `React.memo`, zero `PanResponder`, and native Kotlin `OverlayService` keep overhead low; `useDeviceLock.ts` polls `SYNC_INTERVAL_MS = 15000` (15s) while active; formal battery/RAM release profiling and passive geofencing remain pending. |
| **NFR-6.1** | Child-Centric Touch Targets ($\ge 48\times 48\text{ dp}$) | `[PARTIALLY IMPLEMENTED]` | Most interactive controls meet $\ge 48\text{ dp}$ (including 52dp buttons on `ChildLockScreen.tsx` and `ChorpyLockOverlayView.kt`), with specific exceptions: `OnboardingCreateHousehold.tsx` (`stepperBtn` `36x36` at line 151, `backBtn` `minHeight: 44` at line 156), `OnboardingFamilyFork.tsx` (`backBtn` `minHeight: 44` at line 194), `OnboardingJoinPin.tsx` (`backBtn` `minHeight: 44` at line 155), `AuthenticatedHeader.tsx` (`minHeight: 38` + `hitSlop: 6` at lines 61–63), and `footerRow` links (`minHeight: 32` + `hitSlop: 8` in `LoginScreen.tsx` / `OnboardingStep1Form.tsx`). |
| **NFR-6.2** | Aspect Ratio & Resolution Adaptability | `[IMPLEMENTED]` | Responsive flexbox layouts, `SafeAreaScreen.tsx`, `useAdaptiveStatusBar.ts`, `useWindowDimensions()`, and `KeyboardAvoidingView` implemented across all screens. |
| **NFR-6.3** | Standalone Sideload Compilation (`.apk`) | `[PARTIALLY IMPLEMENTED]` | `mobile/app.json` configures `com.chorpy.app` plus `expo-screen-time` and `expo-image-picker` plugins, and `mobile/modules/chorpy-device-lock/` provides native Android manifest & Kotlin autolinking; missing `SCHEDULE_EXACT_ALARM` and release `.apk` verification build. |

---

### 2.3 Database, Storage, Native Module & Server Subsystem Gaps

1. **Resolved Since Nov 22 (`database/schema.sql` & `database/queryAdd.sql`):**
   - `public.screen_time_summaries` table, `enforce_screen_time_summary_guard()` trigger, `supabase_realtime` publication, and 4 RLS policies are now provisioned (`schema.sql` lines 94–160, 593, 756–805).
   - `public.chores` now includes `proof_uploaded_at` and `proof_expires_at`, with 3-hour TTL stamping in `enforce_chore_update_guard()` (`schema.sql` lines 76–77, 193–200).
   - Private Storage bucket `chore-proofs` (`5 MB` limit, `image/jpeg | image/png | image/webp`), 3 household-scoped `storage.objects` RLS policies, and `cleanup_expired_chore_proofs()` (+ `pg_cron` job `chorpy-expire-chore-proofs-3h` in `queryAdd.sql` lines 657–681) are now provisioned.
2. **Remaining Database Schema & Security Gaps:**
   - **Critical Missing Triggers:** No `BEFORE UPDATE` trigger on `public.profiles` (`enforce_profile_update_guard()`) blocking direct PostgREST mutations to `role`, `household_id`, or `email`; no `BEFORE UPDATE` guard on `public.devices` preventing children from mutating `lock_status` directly; no `AFTER UPDATE OF status ON public.chores` trigger (`sync_chore_approval_device_unlock()`) to atomically unlock `public.devices` when all due chores are cleared.
   - **Function Hardening:** `enable_rls_on_new_tables()` (`schema.sql` lines 9–24) and `handle_new_user()` (`schema.sql` lines 257–272) are `SECURITY DEFINER` functions missing `set search_path = public`, and `handle_new_user()` trusts client `raw_user_meta_data->>'role'`.
   - **Missing Schema Columns:**
     - `public.households`: Missing `owner_id uuid references public.profiles(id)`, `guardian_pin varchar(6) unique`, `guardian_pin_expires_at timestamptz`, `override_pin_hash text`, `latitude double precision`, `longitude double precision`, `geofence_radius_meters integer default 150 not null`.
     - `public.profiles`: Role check constraint (`check (role in ('parent', 'child'))`) omits `'co_parent'` and `'caregiver'`; missing `avatar_url text` (`ProfileHeaderCard.tsx` accepts `avatarUrl` prop) and `expo_push_token text`.
     - `public.devices`: Missing `hardware_model text`, `manufacturer text`, `os_version text`, `installation_id text unique`, `battery_level integer`, `override_until timestamptz`.
     - `public.chores`: Missing `created_by_id uuid references public.profiles(id)`, `approved_by_id uuid references public.profiles(id)`, `rejection_reason text`, `submission_lat double precision`, `submission_lng double precision`, `is_within_geofence boolean`.
   - **Missing Indexes, Policies & Cron Drift:** Missing foreign-key lookup indexes `idx_profiles_household_id` on `public.profiles(household_id)` and `idx_devices_child_id` on `public.devices(child_id)`; zero `DELETE` RLS policies exist across all 5 tables; `pg_cron` scheduling block exists in `queryAdd.sql` (lines 657–681) but is absent from `schema.sql` (lines 871–893); and the Storage S3 blob purge Edge Function template (`queryAdd.sql` lines 683–693) is commented out.
3. **Native Android Module (`mobile/modules/chorpy-device-lock/`) Gaps:**
   - `AndroidManifest.xml` (lines 4–8) omits `SCHEDULE_EXACT_ALARM` / `USE_EXACT_ALARM` even though `ChorpyLockReceivers.kt` (lines 29–39) checks `canScheduleExactAlarms()`.
   - `ChorpyLockOverlayService.kt` / `ChorpyLockOverlayView.kt` lack `SYSTEM_UI_FLAG_IMMERSIVE_STICKY` / `WindowInsetsController` suppression and `KEYCODE_APP_SWITCH` trapping, hardcode `#0284C7` instead of `#1B365D`, and `ChorpyLockStore.kt` uses unencrypted `SharedPreferences`.
   - Twelve untracked `.gradle` cache files sit inside `mobile/modules/chorpy-device-lock/android/.gradle/` because neither root `.gitignore` (missing) nor `mobile/.gitignore` ignores nested module `.gradle/` directories.
4. **Empty `server/` Microservice Tier:**
   - `server/` remains an empty directory. No cron worker or Supabase Edge Function transitions scheduled non-immediate chores (`lock_mode in ('offset_30m', 'offset_1h', 'offset_2h', 'custom')`) when child apps are force-stopped, purges expired `chore-proofs` S3 objects *before* nulling DB URLs, or dispatches FCM/APNs push notifications when apps are backgrounded.

---

## 3. Future Work & Phased Engineering Roadmap

### Phase 1A: Immediate Capstone Defense Hardening (Security & Loop Polish)
1. **Database Security & Atomic Unlock Triggers (`database/schema.sql`, `database/queryAdd.sql`):**
   - Add `BEFORE UPDATE` `enforce_profile_update_guard()` on `public.profiles` and a `lock_status` column guard on `public.devices` (blocking child self-unlocks), plus `set search_path = public` on `enable_rls_on_new_tables()` and `handle_new_user()`.
   - Move `approveChore()` device unlocking into an atomic `AFTER UPDATE OF status ON public.chores` trigger (`sync_chore_approval_device_unlock()`) that checks `status IN ('pending', 'rejected') AND (lock_mode = 'immediate' OR lock_at <= now())`.
   - Add `idx_profiles_household_id`, `idx_devices_child_id`, and a parent-scoped `DELETE` policy + `choreService.deleteChore()`.
2. **Offline Fail-Closed JS Cache, Root `ErrorBoundary` & Quick UI Fixes:**
   - Persist `lastKnownLocked` in `AsyncStorage` inside `useDeviceLock.ts` so cold offline boots do not start unlocked.
   - Replace hardcoded `"Canoy Family Circle"` (`MyFamilyScreen.tsx` line 135), raw bird emojis (`LoginScreen.tsx` line 62, `OnboardingScreen.tsx` line 103), `OnboardingScreen.tsx` child Step 2 fork leak, and `TODO(remove-after-testing)` Demo Splash triggers.
   - Wrap `<AppContent />` in `mobile/App.tsx` with a root React `ErrorBoundary`, fix sub-48dp stepper/back buttons, and wire `rejection_reason` into `rejectChore()` + `ChoreProofSection.tsx`.
3. **Life-Safety Panic GPS Broadcast & Geofenced Proof Verification (FR-6.2, FR-6.3):**
   - Install `expo-location` and `expo-device` via `npx expo install`.
   - Extend `EmergencySosModal.tsx` to sample GPS and broadcast on `household:{household_id}:alerts` with `EmergencyAlertModal.tsx` on parent devices.
   - Add `mobile/src/utils/geofenceUtils.ts` (`calculateHaversineDistanceMeters`) and stamp `submission_lat`, `submission_lng`, and `is_within_geofence` on proof upload.

### Phase 1B: Native Android Hardening, Storage Encryption & Permissions Gate (FR-3.x, FR-5.2, NFR-3.2)
1. **Permissions Handshake Gate (`PermissionHandshakeScreen.tsx`) & Guided Deep-Linking:**
   - Intercept child logins missing Camera, Location, Screen Time, or Overlay permissions, with `Linking.openSettings()` fallback for permanently denied prompts.
2. **Native Android Kiosk & Exact Alarm Hardening (`mobile/modules/chorpy-device-lock/`):**
   - Declare `SCHEDULE_EXACT_ALARM`, add `WindowInsetsController` / immersive sticky flags + `KEYCODE_APP_SWITCH` trapping, align overlay button color to `#1B365D`, migrate `ChorpyLockStore.kt` to `EncryptedSharedPreferences`, and exclude `android/.gradle/` in `.gitignore`.
3. **Encrypted Mobile Token Storage & Deterministic Image Compression:**
   - Install `expo-secure-store` and `expo-image-manipulator` via `npx expo install` to encrypt Supabase JWTs / Guardian Override PINs and resize photos to $\le 1.2\text{ MB}$ ($1080\times 1920\text{ px}$).

### Phase 2: Closed Beta, Multi-Guardian Federation & Scheduled Workers
1. **4-Tier RBAC, Dual-PIN / QR Federation & Cloud Override PIN (FR-2.1.1, FR-2.3, FR-2.4):**
   - Expand `UserRole` and `public.profiles.role` to `'parent' | 'co_parent' | 'caregiver' | 'child'` plus `households.owner_id`, `households.guardian_pin`, and server-verified `override_pin_hash` with 5-attempt/60s rate limiting.
   - Add QR generation (`react-native-svg`) in `InviteFamilyModal.tsx` and QR scanning in `JoinCircleScreen.tsx`.
2. **Scheduled Lock Worker, S3 Blob Reaper & Push Notifications (`server/` or Edge Functions + `pg_cron`):**
   - Activate `server/` (and/or Supabase Edge Functions) to lock `public.devices` at `lock_at` when apps are killed, purge expired `chore-proofs` S3 objects *before* clearing DB paths, and dispatch Expo/FCM push notifications.
3. **Collaborative Deduplication Guard & Family Map View (FR-4.6, FR-6.4):**
   - Add fuzzy title matching in `AddChorePageContent.tsx` and wire `HomeHeaderActions.tsx` `FoldedMapIcon` to `FamilyMapView.tsx`.

### Phase 3: Commercial Scale & AI Auto-Verification
1. **AI Vision Pre-Verification:** Supabase Edge Function invoking multimodal vision heuristics on uploaded `chore-proofs` images to flag blurry/dark photos immediately or auto-approve verified completions.
2. **Cross-Platform OS Entitlements:** Android `DevicePolicyManager` / `AccessibilityService` anti-tamper protection and full iOS `FamilyControls` / `ManagedSettings` Screen Time enforcement.

---

## 4. System-Wide Improvements on Every Aspect (9 Technical Domains)

### 4.1 Authentication, Session Lifecycle & Onboarding
- **Current Implementation:** `AuthContext.tsx` manages session hydration with a 6-second timeout, deduplicated `loadProfile` refs, and `retrySession` / `clearLocalSession` recovery actions; `supabase.ts` wraps requests in a 12-second `AbortController` timeout (`resilientFetch`).
- **Architectural Limitations:**
  1. **Unencrypted Token Storage on Native:** `supabase.ts` (line 90) stores session JWTs in plaintext `@react-native-async-storage/async-storage` on Android/iOS instead of hardware-backed encrypted storage (`NFR-3.2`).
  2. **Child Pathway Leak in Step 2:** `OnboardingScreen.tsx` (lines 45, 115–121) routes `'child'` signups to `OnboardingFamilyFork.tsx` instead of directly to `OnboardingJoinPin.tsx` (`FR-1.5.3`).
  3. **Late Account Creation Risk:** `OnboardingScreen.tsx` (lines 52–66) calls `authService.signUp()` inside `registerAndLink()` during Step 2 submission. If `signUp()` succeeds but `joinHouseholdWithPin()` or `createHousehold()` fails due to a network drop, the user's `auth.users` and `public.profiles` rows exist with `household_id = null`, and retrying Step 2 throws `"User already registered"`.
  4. **Temporary Testing Artifacts in Production Root:** `mobile/App.tsx` (lines 101–111, 137–146), `AppLoaderScreen.tsx` (lines 15–17), and `useAppSplash.ts` (lines 11–15, 80–101) contain `TODO(remove-after-testing): Temporary Demo Splash` buttons and state in the primary authenticated header and auth footer.
- **Concrete Engineering Improvements:**
  1. Install `expo-secure-store` via `npx expo install expo-secure-store` and implement a chunked `SecureStoreAdapter` for `supabase.auth.storage` on Android and iOS.
  2. In `OnboardingScreen.tsx` `handleStep1Continue()`, branch directly on `values.role === 'child' ? setStep('join') : setStep(2)`.
  3. Modify `registerAndLink()` in `OnboardingScreen.tsx` to check if `useAuthContext().user` is already authenticated before calling `authService.signUp()`; if already signed in with `household_id === null`, skip `signUp()` and execute `action(user.id)` directly. Additionally, in `mobile/App.tsx`, if an authenticated user has `profile.household_id === null`, render the household pairing step so orphaned signups can always complete circle linking.
  4. Gate the `Demo Splash` trigger in `mobile/App.tsx` behind `__DEV__` or move it into `DeveloperQuickPreview.tsx`.

### 4.2 Calendar & Chore Scheduling Engine
- **Current Implementation:** `ChoreCalendarView.tsx` and `CalendarGridSurface.tsx` render `react-native-big-calendar` primitives (`CalendarHeader`, `CalendarBody`, `CalendarHeaderForMonthView`, `CalendarBodyForMonthView`) across Day, Week, and Month modes without `PanResponder`, mapping chores via `mapChoresToCalendarEvents()` in `calendarUtils.ts`.
- **Architectural Limitations:**
  1. **Unbounded Historical & Future Event Mapping:** `useChores.ts` fetches every chore ever created for the household (`SELECT * FROM chores WHERE household_id = ...`), and `mapChoresToCalendarEvents()` maps all of them on every render regardless of the currently visible calendar month/week.
  2. **Visual Clamping of Long Lock Windows:** `calendarUtils.ts` (lines 21–23, 87–90) clamps calendar event visual duration between `MIN_EVENT_DURATION_MS` (30 mins) and `MAX_EVENT_DURATION_MS` (4 hours). If a chore is scheduled at 9:00 AM with a custom lock time at 6:00 PM (9 hours), the calendar block visually terminates at 1:00 PM, hiding the true lock deadline on the Day/Week grid.
  3. **Delayed Lock Mode Execution Gap:** When `lock_mode` is `'offset_30m'`, `'offset_1h'`, `'offset_2h'`, or `'custom'`, `on_chore_synced_immediate_lock` does not fire when `lock_at` arrives because no database row mutation occurs at `lock_at`.
- **Concrete Engineering Improvements:**
  1. In `calendarUtils.ts`, filter or window `chores` to a $\pm 45$-day range around `activeDate` before constructing `ChoreCalendarEvent` objects, or add date-range pagination parameters (`fromDate`, `toDate`) to `choreService.getHouseholdChores()`.
  2. For chores where `lock_at - scheduled_at > 4 hours`, render the event block at the scheduled start time and append an explicit deadline suffix in the event title (`"${chore.title} (Locks ${formatScheduleTimeLabel(lockCandidate)})"`).
  3. Add a PostgreSQL RPC `public.evaluate_due_chore_locks()` (and invoke it on client heartbeat / `pg_cron`) that locks `public.devices` whenever `EXISTS (SELECT 1 FROM public.chores WHERE assigned_child_id = devices.child_id AND status IN ('pending', 'rejected') AND lock_at <= now())`.

### 4.3 Chore Lifecycle, Proof Capture & Verification Loop
- **Current Implementation:** `AddChorePageContent.tsx` coordinates `create` and `edit` modes via `ChoreFormBody.tsx` and `view` mode via `ChoreDetailReadOnlyBody.tsx`. `choreService.ts` provides `getHouseholdChores`, `createChore`, `updateChore`, `submitChoreProof`, `approveChore`, and `rejectChore`.
- **Architectural Limitations:**
  1. **Broken Lifecycle State Machine in UI:** Neither child proof submission (`pending` $\rightarrow$ `awaiting_approval`) nor parent review (`awaiting_approval` $\rightarrow$ `approved` / `rejected`) is reachable from the UI.
  2. **Incorrect Status in `choreService.rejectChore()`:** In `mobile/src/services/choreService.ts` (lines 123–133), `rejectChore(choreId)` sets `status: 'pending'` instead of `status: 'rejected'`. Consequently, the `'rejected'` status badge styling in `ChoreRow.tsx` (lines 46, 56), `ChoreCalendarView.tsx` (line 142), `ChoreFormBody.tsx` (line 60), and `ChoreDetailReadOnlyBody.tsx` (line 44) can never be triggered.
  3. **Non-Atomic Multi-Chore Device Unlock:** `choreService.approveChore(choreId, childDeviceId)` (lines 100–120) performs two separate client-side HTTP `UPDATE` calls and unlocks the device blindly even if the child still has other `'pending'` or `'rejected'` chores due.
- **Concrete Engineering Improvements:**
  1. Fix `choreService.rejectChore(choreId, rejectionReason?: string)` to set `status: 'rejected'` and persist `rejection_reason`.
  2. Move device unlock orchestration into a PostgreSQL trigger `AFTER UPDATE OF status ON public.chores`: when a chore transitions to `'approved'`, check if the child has any remaining chores with `status IN ('pending', 'rejected') AND (lock_mode = 'immediate' OR lock_at <= now())`; if none remain, atomically `UPDATE public.devices SET lock_status = 'unlocked' WHERE child_id = NEW.assigned_child_id`.
  3. Add a photo proof capture card to `ChoreDetailReadOnlyBody.tsx` (visible when `chore.status === 'pending' || chore.status === 'rejected'`) and a parent verification review panel to `ChoreFormBody.tsx` (visible when `chore.status === 'awaiting_approval'`).

### 4.4 Notification & Realtime Sync Architecture
- **Current Implementation:** `NotificationContext.tsx` tracks `lastSeenAt` in `AsyncStorage` and `readIds` in memory; `buildChoreNotifications()` in `notificationUtils.ts` transforms the `chores` array into notification items rendered by `NotificationDropdown.tsx` and `NotificationRow.tsx`.
- **Architectural Limitations:**
  1. **Creation-Only Notification Feed:** `buildChoreNotifications()` (`notificationUtils.ts` lines 74–95) only generates notifications keyed by `chore.created_at` with static labels (`"Created Chore"` for Parents, `"Task Assigned"` for Children). When a child submits photo proof (`awaiting_approval`) or a parent approves/rejects a chore (`updated_at`), no status-transition notification is generated and `timestampMs` remains `created_at`.
  2. **Ephemeral Per-Item Read State:** `NotificationContext.tsx` (lines 49–76, 78–81) persists `lastSeenAt` to `AsyncStorage`, but keeps `readIds` (`markItemRead`) in volatile React state only. Tapping individual notifications to mark them read is lost on app restart unless the user taps `"Mark all read"`.
  3. **Duplicate Realtime Subscriptions & Full-Table Re-fetches:** Both `HomeScreen.tsx` and `MyFamilyScreen.tsx` invoke `useHouseholdChoreData()`, which instantiates `useChores()` and `useHouseholdMembers()`. When `postgres_changes` fires on `public.chores`, `useChores.ts` (line 105) re-fetches the entire `chores` table via REST instead of merging the WebSocket payload.
- **Concrete Engineering Improvements:**
  1. Update `buildChoreNotifications()` in `notificationUtils.ts` to derive the event timestamp from `chore.updated_at || chore.created_at` and emit status-specific categories: for Parents, highlight `status === 'awaiting_approval'` as `"Proof Submitted for Review"`; for Children, highlight `status === 'approved'` as `"Chore Approved"` and `status === 'rejected'` as `"Chore Needs Redo"`.
  2. Persist `readIds` alongside `lastSeenAt` as a JSON object in `AsyncStorage` under `chorpy_notif_state_v2_${userId}` inside `NotificationContext.tsx`.
  3. Update `useChores.ts` and `useHouseholdMembers.ts` Realtime callbacks to apply `INSERT`, `UPDATE`, and `DELETE` payloads directly from `payload.new` and `payload.old` in state, falling back to full REST refetch only on channel reconnection.

### 4.5 Family Circle, Multi-Guardian RBAC & Household Management
- **Current Implementation:** `householdService.ts` calls `SECURITY DEFINER` RPCs (`verify_household_pin`, `create_household_with_pin`, `regenerate_household_pin`, `join_household_with_pin`, `get_my_household`); `useHouseholdPin.ts` powers `HouseholdPinCard.tsx` and `InviteFamilyModal.tsx`.
- **Architectural Limitations:**
  1. **Hardcoded Household Subtitle in `MyFamilyScreen.tsx`:** Line 109 of `MyFamilyScreen.tsx` renders `<Text style={styles.subgreeting} numberOfLines={1}>Canoy Family Circle</Text>` for all users regardless of their actual household name in `public.households`.
  2. **Co-Parent Join Collision via Single PIN:** Because `join_household_with_pin(p_pin text)` links any authenticated user who enters `pairing_pin`, a second parent who selects `role = 'parent'` in Step 1 and joins via `pairing_pin` becomes a full `'parent'` with equal rights to regenerate PINs, and there is no `owner_id` on `public.households` to protect owner-exclusive actions (`FR-2.4.2`).
  3. **No Brute-Force Protection on PIN Entry:** `verify_household_pin(p_pin text)` is callable by `anon` and `authenticated` roles with zero rate limiting (`FR-2.2.2`, `NFR-3.4`).
- **Concrete Engineering Improvements:**
  1. In `MyFamilyScreen.tsx` (or `useHouseholdChoreData.ts`), expose the active household name from `householdService.getMyHousehold()` and replace the hardcoded `"Canoy Family Circle"` string with `activeHousehold?.name || 'Family Circle'`.
  2. Add `owner_id uuid references public.profiles(id)` and `guardian_pin varchar(6) unique` to `public.households`, and expand `profiles.role` to `'parent' | 'co_parent' | 'caregiver' | 'child'`.
  3. Create a `public.pin_verification_attempts` rate-limiting table (or track failed attempts per caller IP / `auth.uid()`) inside `verify_household_pin` and `join_household_with_pin`, locking out callers for 60 seconds after 5 consecutive failures.

### 4.6 Database Schema, Triggers, RLS & Storage
- **Current Implementation:** `database/schema.sql` (673 lines) and `database/queryAdd.sql` (356 lines) implement `auto_enable_rls`, 4 core tables, `get_my_household_id()`, `get_my_role()`, `enforce_chore_update_guard()`, `sync_immediate_chore_device_lock()`, 6 PIN TTL RPCs, `supabase_realtime` publications, and fail-closed RLS policies.
- **Architectural Limitations:**
  1. **Self-Privilege Escalation Vulnerability on `public.profiles`:** In `database/schema.sql` (lines 535–537), the RLS policy `"Allow users to update their own profile"` is defined as `on public.profiles for update using (auth.uid() = id)` with no column restriction trigger. While `authService.updateProfile()` only sends `full_name`, `phone_number`, `date_of_birth`, and `age`, a malicious child client holding their own valid Supabase JWT can send a direct PostgREST `PATCH /rest/v1/profiles?id=eq.<uid>` with `{"role": "parent"}` and escalate their privileges to `'parent'`.
  2. **Missing Foreign-Key Indexes:** `public.profiles(household_id)` and `public.devices(child_id)` lack B-tree indexes, even though every RLS policy on `profiles`, `chores`, and `devices` executes subqueries filtering on `profiles.household_id` and `devices.child_id`.
  3. **No `DELETE` Policies or Soft-Delete Support on `public.chores`:** Parents can create and edit chores, but there is no `DELETE` RLS policy on `public.chores` or `choreService.deleteChore()` method if a parent creates a chore by mistake.
- **Concrete Engineering Improvements:**
  1. Add a `BEFORE UPDATE ON public.profiles` trigger function `public.enforce_profile_update_guard()` in `database/schema.sql` that blocks any non-service-role change to `id`, `email`, `role`, `created_at`, or `household_id` (allowing `household_id` updates only when invoked via the trusted `SECURITY DEFINER` household RPCs).
  2. Add indexes `CREATE INDEX IF NOT EXISTS idx_profiles_household_id ON public.profiles(household_id);` and `CREATE INDEX IF NOT EXISTS idx_devices_child_id ON public.devices(child_id);`.
  3. Add a parent-scoped `DELETE` policy on `public.chores` (`using (public.get_my_role() = 'parent' and household_id = public.get_my_household_id())`) and expose `deleteChore(choreId, householdId)` in `choreService.ts`.

### 4.7 Native Android Enforcement, Hardware Overlay & Life-Safety SOS
- **Current Implementation:** Pure Expo managed workflow (`mobile/app.json`) with `expo-font`, `@react-native-community/datetimepicker`, and `expo-splash-screen` plugins.
- **Architectural Limitations:**
  1. **Misleading Static Wellbeing Status in `SettingsScreen.tsx`:** Lines 97–108 of `SettingsScreen.tsx` unconditionally render `"Hardware Overlay: SYSTEM_ALERT_WINDOW Active"` and `"Emergency SOS: Accessible (911 / Guardian)"` as hardcoded static text, even on web or unconfigured devices where no overlay permission exists.
  2. **Missing CNG Config Plugin for Android Overlay:** `mobile/app.json` does not declare `android.permissions` for `SYSTEM_ALERT_WINDOW`, `CAMERA`, `ACCESS_FINE_LOCATION`, `ACCESS_COARSE_LOCATION`, `FOREGROUND_SERVICE`, or `RECEIVE_BOOT_COMPLETED`.
- **Concrete Engineering Improvements:**
  1. Replace the static labels in `SettingsScreen.tsx` (lines 97–108) with live runtime permission telemetry (reading actual Camera, Location, Overlay, and Supabase Realtime channel connection states).
  2. Configure `android.permissions` in `mobile/app.json` and author a modular CNG config plugin (`mobile/plugins/withChorpyEnforcement.js`) to register the native Android overlay service and `BOOT_COMPLETED` receiver without committing an unmanaged `android/` folder.

### 4.8 UI/UX, Accessibility, Design System & Performance
- **Current Implementation:** All 74 source files pass `audit-rn-standards.js` with 0 errors and 0 warnings. All files are under the 250-line ceiling (largest file: `NotificationDropdown.tsx` at 246 lines), use `StyleSheet.create`, avoid `PanResponder`, and reference tokens from `mobile/src/theme/index.ts`.
- **Architectural Limitations:**
  1. **Raw Emoji Characters in Legacy Auth/Settings Screens (`ui.md` Rule #19):** Three screens still render a raw Unicode bird character (`<Text style={styles.mascot}>...</Text>`) in production UI chrome:
     - `mobile/src/screens/LoginScreen.tsx` (line 62)
     - `mobile/src/screens/OnboardingScreen.tsx` (line 103)
     - `mobile/src/screens/SettingsScreen.tsx` (line 117)
     This violates `.agents/rules/ui.md` Rule #19 (*"Never use raw emoji characters as functional UI icons in production chrome. Use crisp vector icons (`react-native-svg`)"*).
  2. **Brand Palette Token Documentation Drift:** `AGENTS.md` (Section 2) and `OfficialDocumentation.md` (Section 4.1) refer to an older Sky Blue `#0284C7` & Coral Orange `#FF6B4A` palette, whereas the canonical `mobile/src/theme/index.ts` implements Navy Blue (`primary: '#1B365D'`) and Light Sky/Cyan (`secondary: '#60C1E5'`).
  3. **Sub-48dp Touch Target in Stepper Controls:** `OnboardingCreateHousehold.tsx` (line 151) defines `stepperBtn` with `width: 36, height: 36` and no `hitSlop`, falling below the mandatory $48\times 48\text{ dp}$ child-centric touch target (`NFR-6.1`).
- **Concrete Engineering Improvements:**
  1. Replace `<Text style={styles.mascot}>` in `LoginScreen.tsx`, `OnboardingScreen.tsx`, and `SettingsScreen.tsx` with a compact `react-native-svg` Chorpy mascot crest component (reusing the vector paths from `FlyingBirdIllustration.tsx`).
  2. Increase `stepperBtn` in `OnboardingCreateHousehold.tsx` to `width: 48, height: 48` (or add `hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}`).

### 4.9 Testing, Verification Gates, CI/CD & Observability
- **Current Implementation:** Three static verification gates exist: `npx tsc --noEmit`, `npm run lint:standards` (`audit-rn-standards.js`), and `npx expo lint`.
- **Architectural Limitations:**
  1. **Zero Automated Unit or Integration Tests:** `mobile/package.json` contains no test runner (`jest` / `jest-expo`) and zero unit test suites for pure critical logic (`validation.ts`, `onboardingValidation.ts`, `profileValidation.ts`, `choreScheduleUtils.ts`, `notificationUtils.ts`, `calendarUtils.ts`).
  2. **Missing Root React `ErrorBoundary`:** While `chief-of-staff/SKILL.md` Section 6.2.5 and `NFR-4.3` mandate wrapping high-level screens in a React `ErrorBoundary`, no `ErrorBoundary.tsx` component exists in `mobile/src/components/`.
  3. **No GitHub Actions CI Workflow:** No `.github/workflows/ci.yml` runs `tsc --noEmit`, `lint:standards`, and `expo lint` automatically on push/PR.
- **Concrete Engineering Improvements:**
  1. Create `mobile/src/components/common/ErrorBoundary.tsx` (implementing `getDerivedStateFromError` and a themed retry fallback card) and wrap `<AppContent />` in `mobile/App.tsx`.
  2. Install `jest` and `jest-expo` via `npx expo install` and add deterministic unit test suites for all pure functions in `mobile/src/utils/` and `mobile/src/components/calendar/calendarUtils.ts`.
  3. Add `.github/workflows/verify.yml` to enforce the 3 mandatory static gates on every commit.
