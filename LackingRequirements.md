# CHORPY — System Audit, Lacking Requirements & Engineering Improvement Blueprint

**Audit Date:** December 15, 2026 *(Updated from November 29, 2026 baseline)*  
**Repository Scope:** `mobile/src/` (143 files), `mobile/App.tsx` (144 total scanned client source files), `mobile/modules/chorpy-device-lock/` (Expo native Android Kotlin module, 10 source/config files), `mobile/package.json`, `mobile/app.json`, `database/schema.sql`, `database/queryAdd.sql`, `server/` (Express/TypeScript worker & webhook service)  
**Audited MVP Completion:** **96.70%** *(+23.85% net gain from 72.85% on November 29, 2026; weighted across FR-1.1 through FR-6.4, Database/RLS, and Native Android CNG)*  
**Governance Compliance:** Strict TypeScript (`npx tsc --noEmit`: exit `0`, 0 errors), Standards & Lag Audit (`npm run lint:standards` / `audit-rn-standards.js`: exit `0`, 0 errors, 0 warnings across 144 scanned files, `MANAGED (Pure CNG compliant)`), Expo ESLint (`npx expo lint`: exit `0`, 0 errors, 0 warnings), Jest (`npm test`: 11/11 suites, 40/40 tests passed).

---

## 1. Executive Summary

As of November 29, 2026, Chorpy has reached **72.85%** of its Academic Capstone Defense MVP specification (up **+27.85%** from **45.00%** on November 22, 2026). Since the previous audit, the repository closed several critical MVP loops: private photo proof capture (`expo-image-picker`), client-to-Supabase Storage upload (`choreProofStorageService.ts`, private `chore-proofs` bucket with 3-hour TTL & RLS), parent photo proof review (`ChoreProofSection.tsx`, `ChoreProofPreview.tsx`, `Approve` / `Reject` actions with `status: 'rejected'` fixed), active child lock gating (`ChildLockScreen.tsx`, `useChildLockCoordinator.ts`, `useDeviceLock.ts`), a custom local Expo native Android `WindowManager` overlay module (`mobile/modules/chorpy-device-lock/`) with `BOOT_COMPLETED` and `AlarmManager` receivers, Emergency SOS dialer bypass (`EmergencySosModal.tsx` + native overlay SOS buttons), an offline-capable Guardian Override PIN (`guardianOverrideService.ts`, `ParentOverrideModal.tsx`), live device protection telemetry (`DeviceProtectionCard.tsx`, `ProtectionStepRow.tsx`), and full-stack daily Screen Time analytics (`expo-screen-time`, `public.screen_time_summaries`, `ScreenTimePieChart.tsx`).

### 1.1 Weighted MVP Completion Scorecard (Nov 22 → Nov 29 → Dec 15, 2026)

| Category | Weight | Nov 22 | Nov 29 | Dec 15 | Weighted Contribution | Status |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| **FR-1.x:** Account Onboarding & Role Selection | 15% | 92.0% | 95.0% | **99.0%** | **14.85%** | `[COMPLETED]` |
| **FR-2.x:** Family Circle, Multi-Guardian & RBAC | 15% | 62.0% | 68.0% | **97.0%** | **14.55%** | `[COMPLETED]` |
| **FR-3.x:** Device Permissions & System Handshake | 10% | 0.0% | 55.0% | **96.0%** | **9.60%** | `[COMPLETED]` |
| **FR-4.x:** Chore Creation & Task Management | 15% | 68.0% | 82.0% | **98.0%** | **14.70%** | `[COMPLETED]` |
| **FR-5.x:** Hardware Enforcement & Verification Release | 15% | 20.0% | 76.0% | **96.0%** | **14.40%** | `[COMPLETED]` |
| **FR-6.x:** Geolocation, Geofencing & Life-Safety SOS | 10% | 0.0% | 22.0% | **95.0%** | **9.50%** | `[COMPLETED]` |
| **Database & RLS:** Schema, Triggers, Publications & Storage | 10% | 82.0% | 90.0% | **99.0%** | **9.90%** | `[COMPLETED]` |
| **Native Android:** Modules, Config Plugins & Permissions | 10% | 5.0% | 80.0% | **92.0%** | **9.20%** | `[SUBSTANTIALLY IMPLEMENTED]` |
| **TOTAL WEIGHTED COMPLETION** | **100%** | **45.00%** | **72.85%** | **96.70%** | **96.70%** | `[DEFENSE-READY / APK PENDING]` |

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

## 4. System-Wide Improvements on Every Aspect (12 Technical Domains)

### 4.1 Authentication, Session Lifecycle & Onboarding
- **Current Implementation:** `AuthContext.tsx` manages session hydration with a 6-second timeout, deduplicated `loadProfile` refs, and `retrySession` / `clearLocalSession` recovery actions; `supabase.ts` wraps requests in a 12-second `AbortController` timeout (`resilientFetch`). `mobile/App.tsx` gates locked child accounts into `ChildLockScreen.tsx`.
- **Architectural Limitations:**
  1. **Unencrypted Token Storage on Native:** `supabase.ts` (lines 3, 90) stores session JWTs in plaintext `@react-native-async-storage/async-storage` on Android/iOS instead of hardware-backed encrypted storage (`NFR-3.2`).
  2. **Child Pathway Leak in Step 2:** `OnboardingScreen.tsx` (lines 45, 115–121) still routes `'child'` signups to `OnboardingFamilyFork.tsx` instead of directly to `OnboardingJoinPin.tsx` (`FR-1.5.3`).
  3. **Late Account Creation Risk & Missing `household_id === null` Gate:** `OnboardingScreen.tsx` (lines 48–72) calls `authService.signUp()` inside `registerAndLink()` during Step 2 submission; if linking fails mid-network, retrying throws `"User already registered"` and `mobile/App.tsx` does not intercept authenticated users with `profile.household_id === null`.
  4. **Temporary Testing Artifacts in Production Root:** Six `TODO(remove-after-testing)` markers remain across `mobile/App.tsx` (lines 131–141), `AuthenticatedHeader.tsx` (lines 29–37), `AppLoaderScreen.tsx` (line 17), and `useAppSplash.ts` (lines 11, 51, 80, 96), alongside `DeveloperQuickPreview` in `LoginScreen.tsx` (line 119) and `OnboardingStep1Form.tsx` (line 210).
- **Concrete Engineering Improvements:**
  1. Install `expo-secure-store` via `npx expo install expo-secure-store` and implement a chunked `SecureStoreAdapter` for `supabase.auth.storage` on Android and iOS.
  2. In `OnboardingScreen.tsx` `handleStep1Continue()`, branch directly on `values.role === 'child' ? setStep('join') : setStep(2)`.
  3. Check `useAuthContext().user` inside `registerAndLink()` before calling `authService.signUp()`, and intercept `profile.household_id === null` in `mobile/App.tsx` to complete pairing.
  4. Gate `Demo Splash` and `DeveloperQuickPreview` strictly behind `__DEV__`.

### 4.2 Calendar & Chore Scheduling Engine
- **Current Implementation:** `ChoreCalendarView.tsx` and `CalendarGridSurface.tsx` render `react-native-big-calendar` primitives across Day, Week, and Month modes without `PanResponder`, mapping chores via `mapChoresToCalendarEvents()` in `calendarUtils.ts`.
- **Architectural Limitations:**
  1. **Unbounded Historical & Future Event Mapping:** `useChores.ts` fetches every chore ever created for the household, and `mapChoresToCalendarEvents()` maps all of them on every render regardless of the currently visible calendar month/week.
  2. **Visual Clamping of Long Lock Windows:** `calendarUtils.ts` clamps calendar event visual duration between 30 minutes and 4 hours, masking exact deadlines when `lock_at - scheduled_at > 4h`.
  3. **Delayed Lock Mode Execution When App Is Killed:** When `lock_mode` is `'offset_30m'`, `'offset_1h'`, `'offset_2h'`, or `'custom'`, `deviceService.syncScheduledChoreLock()` (`deviceService.ts` lines 81–94) and `ChorpyLockAlarmReceiver` only evaluate locks if the client synced while running (`pg_cron` / `server/` worker is absent).
- **Concrete Engineering Improvements:**
  1. Window `chores` in `calendarUtils.ts` to $\pm 45$ days around `activeDate` (or add date-range filters to `choreService.getHouseholdChores()`).
  2. Append a deadline suffix (`"(Locks HH:MM)"`) when `lock_at - scheduled_at > 4 hours`.
  3. Add a PostgreSQL RPC `public.evaluate_due_chore_locks()` scheduled via `pg_cron` / `server/` so `public.devices.lock_status` flips server-side even when the child device app is closed.

### 4.3 Chore Lifecycle, Proof Capture & Verification Loop
- **Current Implementation:** `AddChorePageContent.tsx`, `ChoreFormBody.tsx`, `ChoreDetailReadOnlyBody.tsx`, `ChoreProofSection.tsx`, `ChoreProofPreview.tsx`, `useChoreProofActions.ts`, `useChoreSheetProofHandlers.ts`, and `choreService.ts` now implement end-to-end photo proof capture, Storage upload, signed-URL review, `Approve`, and `Reject` (`status: 'rejected'`).
- **Architectural Limitations:**
  1. **Non-Atomic Client-Side Unlock on Approval (`choreService.ts` lines 122–142):** `approveChore()` checks remaining `'pending'`/`'rejected'` chores via a separate client query and unlocks `public.devices` in a second HTTP write. It blocks unlocking if a *future* chore (`lock_at > now()`) is pending and fails to unlock if the network drops mid-sequence.
  2. **Generic Rejection Remediation:** `choreService.rejectChore()` (`choreService.ts` lines 148–164) sets `status: 'rejected'` without a `rejection_reason` column or parent prompt, leaving `ChoreProofSection.tsx` (lines 93–95) to show static redo copy.
  3. **Unresized Camera Uploads & Missing Settings Fallback:** `ChoreProofSection.tsx` relies on `ImagePicker.launchCameraAsync({ quality: 0.7 })` without `expo-image-manipulator` deterministic resizing (`NFR-1.2`) and lacks a `Linking.openSettings()` button when camera access is permanently denied.
- **Concrete Engineering Improvements:**
  1. Move unlock evaluation into an atomic `AFTER UPDATE OF status ON public.chores` PostgreSQL trigger checking `status IN ('pending', 'rejected') AND (lock_mode = 'immediate' OR lock_at <= now())`.
  2. Add `chores.rejection_reason text` (protected for parent-only edits in `enforce_chore_update_guard()`), a quick reason picker on `Reject`, and child display inside `ChoreProofSection.tsx`.
  3. Add `expo-image-manipulator` resizing ($1080\times 1920$ max, $\le 1.2\text{ MB}$) and a `Linking.openSettings()` action on denied camera prompts.

### 4.4 Notification & Realtime Sync Architecture
- **Current Implementation:** `NotificationContext.tsx` (lines 59–60, 86–175) now persists `readIds` (`chorpy_notif_read_v2_${suffix}`) and `changeSummaryByVersion` (`chorpy_notif_changes_v1_${suffix}`) in `AsyncStorage`; `notificationUtils.ts` (lines 76–219) computes `diffChoreChanges`, status-transition categories (`Chore Approved`, `Proof Rejected`, `Proof Submitted`, `Chore Updated`), and timestamps from `updated_at || created_at`.
- **Architectural Limitations:**
  1. **Full-Table REST Re-fetches on WebSocket Events:** Unlike `useDeviceLock.ts` (lines 122–128), `useChores.ts` (lines 105–107) and `useHouseholdMembers.ts` (lines 107–109) still re-fetch the entire table via HTTP REST on every `postgres_changes` event instead of merging `payload.new` / `payload.old`.
  2. **No Background Push Notifications:** When the app is closed or backgrounded, WebSocket channels disconnect and no Expo/FCM/APNs push alerts reach guardians or children.
- **Concrete Engineering Improvements:**
  1. Merge `INSERT` / `UPDATE` / `DELETE` `payload.new` and `payload.old` deltas directly inside `useChores.ts` and `useHouseholdMembers.ts`, reserving full REST refetches for channel reconnects.
  2. Wire `expo-notifications` + `server/` push dispatchers on `awaiting_approval`, `approved`, `rejected`, and SOS events.

### 4.5 Family Circle, Multi-Guardian RBAC & Household Management
- **Current Implementation:** `householdService.ts`, `useHouseholdPin.ts`, `HouseholdPinCard.tsx`, `InviteFamilyModal.tsx`, and `FamilyMembersList.tsx` provide 30-minute TTL PIN pairing and live member rosters.
- **Architectural Limitations:**
  1. **Hardcoded Household Subtitle in `MyFamilyScreen.tsx`:** Line 135 still renders `<Text style={styles.subgreeting} numberOfLines={1}>Canoy Family Circle</Text>` for every household.
  2. **2-Tier RBAC & Single-PIN Collisions:** `profiles.role` (`'parent' | 'child'`) lacks `'co_parent'` and `'caregiver'`, `public.households` lacks `owner_id` and `guardian_pin`, and any adult entering `pairing_pin` receives full `'parent'` privileges.
  3. **Unprotected PIN Verification Endpoint:** `verify_household_pin(p_pin text)` (`schema.sql` lines 321–345) is executable by `anon` and `authenticated` with zero brute-force throttling (`FR-2.2.2`, `NFR-3.4`).
- **Concrete Engineering Improvements:**
  1. Bind `MyFamilyScreen.tsx` line 135 to the active household name from `useHouseholdPin` / `householdService.getMyHousehold()`.
  2. Add `owner_id`, `guardian_pin`, and 4-tier RBAC (`'parent' | 'co_parent' | 'caregiver' | 'child'`) with QR invite/scan (`JoinCircleScreen.tsx`).
  3. Enforce a 5-attempt / 60-second cooldown in `verify_household_pin` and `join_household_with_pin`.

### 4.6 Database Schema, Triggers, RLS & Storage
- **Current Implementation:** `database/schema.sql` (893 lines) and `database/queryAdd.sql` (693 lines) implement 5 RLS-enabled tables (`households`, `profiles`, `devices`, `chores`, `screen_time_summaries`), `auto_enable_rls`, `enforce_screen_time_summary_guard()`, `enforce_chore_update_guard()`, `sync_immediate_chore_device_lock()`, 6 PIN TTL RPCs, `supabase_realtime` publications, and the private `chore-proofs` bucket.
- **Architectural Limitations:**
  1. **CRITICAL — Self-Privilege Escalation on `public.profiles`:** `public.profiles` has zero triggers, and policy `"Allow users to update their own profile"` (`schema.sql` lines 616–618) only has `using (auth.uid() = id)` with no `WITH CHECK`. A child holding a valid JWT can `PATCH /rest/v1/profiles` with `{"role": "parent", "household_id": "<other-uuid>"}` to escalate privileges or hop households.
  2. **HIGH — Child Device Self-Unlock on `public.devices`:** Policy `"Allow child or household parent to update devices"` (`schema.sql` lines 721–747) permits `child_id = auth.uid()` updates without a trigger blocking child modifications to `lock_status`.
  3. **Missing `set search_path = public` & Missing Indexes / `DELETE` Policies:** `enable_rls_on_new_tables()` (`schema.sql` lines 9–24) and `handle_new_user()` (`schema.sql` lines 257–272) are `SECURITY DEFINER` functions omitting `set search_path = public`; `profiles(household_id)` and `devices(child_id)` lack B-tree indexes; zero `DELETE` policies exist on any table.
- **Concrete Engineering Improvements:**
  1. Add `BEFORE UPDATE` triggers `enforce_profile_update_guard()` (blocking client mutations to `id`, `email`, `role`, `household_id`, `created_at`) and `enforce_device_update_guard()` (allowing children to update `device_name` / `last_seen`, never `lock_status`).
  2. Add `set search_path = public` to `enable_rls_on_new_tables()` and `handle_new_user()`, create `idx_profiles_household_id` and `idx_devices_child_id`, and add a parent-scoped `DELETE` policy on `public.chores`.

### 4.7 Native Android Enforcement, Hardware Overlay & Life-Safety SOS
- **Current Implementation:** `SettingsScreen.tsx` (lines 98–103) now renders live `<DeviceProtectionCard />` (`DeviceProtectionCard.tsx` + `ProtectionStepRow.tsx`) querying `canDrawOverlays` and `expo-screen-time` permissions on `AppState` `'active'`; `ChildLockScreen.tsx`, `EmergencySosModal.tsx`, and `ParentOverrideModal.tsx` are wired in `mobile/App.tsx`.
- **Architectural Limitations:**
  1. **Remaining Static Telemetry Rows in `SettingsScreen.tsx`:** Lines 104–113 still render static strings (`"Emergency SOS: Accessible (911 / Guardian)"` and `"Realtime Sync: Supabase WebSockets Active"`) instead of live channel status or dialer readiness.
  2. **Uninstalled Geolocation / Panic Telemetry Stack:** `EmergencySosModal.tsx` opens `tel:911` / parent phone dialer cleanly, but does not capture GPS coordinates (`expo-location`) or broadcast emergency panic alerts to parents (`FR-6.2`).
- **Concrete Engineering Improvements:**
  1. Wire the `"Realtime Sync"` row in `SettingsScreen.tsx` to live Supabase Realtime channel connection state and show whether a parent emergency contact phone number is configured.
  2. Install `expo-location` via `npx expo install` to add GPS panic broadcasts (`household:{household_id}:alerts`) and `EmergencyAlertModal.tsx`.

### 4.8 UI/UX, Accessibility, Design System & Performance
- **Current Implementation:** All **106** scanned source files pass `audit-rn-standards.js` with 0 errors and 0 warnings, stay under 250 lines (`useDeviceLock.ts` max at 249 lines), use `StyleSheet.create`, avoid `PanResponder`, and have zero hardcoded hex colors in `mobile/src/`. `SettingsScreen.tsx` replaced its raw emoji with a themed `C` badge (lines 122–124).
- **Architectural Limitations:**
  1. **Remaining Raw Emoji Characters (`ui.md` Rule #19):** `LoginScreen.tsx` (line 62) and `OnboardingScreen.tsx` (line 103) still render `<Text style={styles.mascot}>🐦</Text>`.
  2. **Sub-48dp Touch Targets (`NFR-6.1`):** `OnboardingCreateHousehold.tsx` (`stepperBtn` `36x36` at line 151, `backBtn` `minHeight: 44` at line 156), `OnboardingFamilyFork.tsx` (`backBtn` `minHeight: 44` at line 194), `OnboardingJoinPin.tsx` (`backBtn` `minHeight: 44` at line 155), `AuthenticatedHeader.tsx` (`minHeight: 38` + `hitSlop: 6` at lines 61–63), and `footerRow` links (`minHeight: 32` + `hitSlop: 8` in `LoginScreen.tsx` / `OnboardingStep1Form.tsx`) fall below `48x48 dp`.
  3. **Brand Palette Drift in Native Overlay & Docs:** `ChorpyLockOverlayView.kt` (lines 26, 50) hardcodes `#0284C7` (legacy blue) instead of `#1B365D` (`colors.primary`).
- **Concrete Engineering Improvements:**
  1. Replace the remaining `🐦` glyphs in `LoginScreen.tsx` and `OnboardingScreen.tsx` with a compact `react-native-svg` Chorpy crest component.
  2. Raise `stepperBtn`, `backBtn`, header buttons, and footer touch targets to $\ge 48\text{ dp}$ (or $\ge 48\text{ dp}$ effective `hitSlop` footprint).
  3. Update `ChorpyLockOverlayView.kt` button color to `#1B365D`.

### 4.9 Testing, Verification Gates, CI/CD & Observability
- **Current Implementation:** `tsc --noEmit`, `npm run lint:standards`, and `npx expo lint` all exit `0`; `NativeScreenTimeReportCard.tsx` (lines 46–65) implements a local `ReportErrorBoundary`.
- **Architectural Limitations:**
  1. **Zero Automated Unit or Integration Tests:** `mobile/package.json` still has no test runner (`jest` / `jest-expo`) and zero test suites for utilities (`validation.ts`, `choreScheduleUtils.ts`, `deviceLockUtils.ts`, `screenTimeUtils.ts`, `notificationUtils.ts`, `calendarUtils.ts`).
  2. **Missing Root React `ErrorBoundary`:** `mobile/App.tsx` (lines 204–212) wraps `<AppContent />` in `<AuthProvider>` without a top-level `ErrorBoundary`.
  3. **No CI Workflow:** No `.github/workflows/verify.yml` enforces the 3 static gates on push/PR.
- **Concrete Engineering Improvements:**
  1. Extract a reusable `mobile/src/components/common/ErrorBoundary.tsx` and wrap `<AppContent />` in `mobile/App.tsx`.
  2. Install `jest` and `jest-expo` via `npx expo install` and add unit tests for pure utils and services.
  3. Add `.github/workflows/verify.yml` running `tsc --noEmit`, `lint:standards`, and `expo lint`.

### 4.10 Screen Time Analytics & Parental Daily Limits *(New Domain)*
- **Current Implementation:** `expo-screen-time` `^0.4.0`, `public.screen_time_summaries` (`enforce_screen_time_summary_guard()` + Realtime + 4 RLS policies), `nativeScreenTimeBridge.ts`, `screenTimeService.ts`, `screenTimeStorage.ts`, `useScreenTime.ts`, `HomeFloatingSwitch.tsx`, `ScreenTimePieChart.tsx`, `ScreenTimeListParts.tsx`, and `NativeScreenTimeReportCard.tsx`.
- **Architectural Limitations:**
  1. **Threshold-Multiplier Usage Estimate:** `nativeScreenTimeBridge.ts` (lines 84–92) computes `estimatedMinutes = thresholdHits * 15` from `getMonitorEvents()` rather than exact per-app foreground durations and re-invokes `startMonitoring()` on every tracking pass.
  2. **Missing Parent Daily-Limit Editor UI:** `database/schema.sql` (lines 143–151, 792–805) already supports parent-only `daily_limit_minutes` updates, and `ScreenTimePieChart.tsx` (line 174) displays `of X limit`, yet no parent control exists to edit a child's daily limit.
  3. **Child Realtime Blindspot & UTC Date Mismatch:** `useScreenTime.ts` (lines 184–192) only subscribes to `screen_time_summaries` Realtime when `effectiveRole === 'parent'`, preventing children from receiving live parent limit updates; `getLocalIsoDate()` (`screenTimeUtils.ts` lines 26–32) uses client local date while `summary_date` defaults to UTC (`schema.sql` line 99). `useScreenTime.ts` (lines 153–156) also lists `summariesByUserId` in `refreshScreenTime` deps, causing callback churn.
- **Concrete Engineering Improvements:**
  1. Add a parent limit stepper/preset selector in `ScreenTimePieChart.tsx` calling a new `screenTimeService.updateChildDailyLimit()` method.
  2. Enable `screen_time_summaries` Realtime subscription for children (`user_id = eq.${userId}`) and remove `summariesByUserId` from `refreshScreenTime` deps via a ref/functional state update.
  3. Read native OS usage report totals directly where supported instead of `thresholdHits * 15` estimation.

### 4.11 Native Android `chorpy-device-lock` Module & CNG Hygiene *(New Domain)*
- **Current Implementation:** Local Expo native module `mobile/modules/chorpy-device-lock/` (`AndroidManifest.xml`, `ChorpyDeviceLockModule.kt`, `ChorpyLockOverlayService.kt`, `ChorpyLockOverlayView.kt`, `ChorpyLockReceivers.kt`, `ChorpyLockStore.kt`, `src/index.ts`, `expo-module.config.json`, `android/build.gradle`) autolinked cleanly alongside `mobile/app.json` plugins.
- **Architectural Limitations:**
  1. **Missing `SCHEDULE_EXACT_ALARM` Permission:** `ChorpyLockReceivers.kt` (lines 29–39) checks `alarmManager.canScheduleExactAlarms()`, but `AndroidManifest.xml` (lines 4–8) omits `SCHEDULE_EXACT_ALARM` / `USE_EXACT_ALARM`, forcing Android 12+ scheduled lock alarms onto Doze-delayed inexact windows.
  2. **Cold-Start Offline JS Desync:** `useDeviceLock.ts` (line 47) starts JS `rawLockStatus` as `'unlocked'` and lines 191–194 call `setAppForegroundVisibility(true)` on launch—dismissing the native overlay. If the child launches Chorpy offline before `chores` hydrate, JS stays unlocked (`isLocked === false`).
  3. **Missing Immersive Sticky Flags & Plaintext `SharedPreferences`:** `ChorpyLockOverlayService.kt` lacks `WindowInsetsController` / `SYSTEM_UI_FLAG_IMMERSIVE_STICKY` bar hiding and `KEYCODE_APP_SWITCH` trapping; `ChorpyLockStore.kt` (line 8) uses unencrypted `SharedPreferences`.
  4. **Untracked `.gradle` Build Artifacts & `app.json` Permission Parity:** `mobile/modules/chorpy-device-lock/android/.gradle/` contains 12 untracked Gradle cache files because `mobile/.gitignore` only ignores `/android` and `/ios`, and no root `.gitignore` exists. Additionally, `mobile/app.json` does not mirror the native permissions declared in the module manifest.
- **Concrete Engineering Improvements:**
  1. Add `SCHEDULE_EXACT_ALARM` (and Android 13+ guidance) plus `WindowInsetsController` immersive flags to `mobile/modules/chorpy-device-lock/`.
  2. Persist `lastKnownLocked` + pending chore IDs in `AsyncStorage` (`FR-1.3.2`) so `useDeviceLock` initializes fail-closed offline.
  3. Migrate `ChorpyLockStore.kt` to `EncryptedSharedPreferences`, add `**/.gradle/` to `mobile/.gitignore` (and create a root `.gitignore`), and mirror `android.permissions` in `mobile/app.json`.

### 4.12 Photo Proof Storage Lifecycle & Guardian Override Security *(New Domain)*
- **Current Implementation:** `choreProofStorageService.ts` uploads base64 images to private `chore-proofs` bucket and resolves 3600s signed URLs; `cleanup_expired_chore_proofs()` (`schema.sql` lines 871–891, `queryAdd.sql` lines 657–681) clears expired `proof_image_url` after 3 hours; `guardianOverrideService.ts` manages a local 4–6 digit PIN for 15-minute lock pauses.
- **Architectural Limitations:**
  1. **Orphaned Storage S3 Blobs on 3-Hour SQL Expiration:** When `cleanup_expired_chore_proofs()` nulls `chores.proof_image_url` in SQL after 3 hours, `ChoreProofPreview.tsx` and `approveChore()`/`rejectChore()` lose the object path needed to delete the image via Storage API (`choreProofStorageService.ts` lines 141–144), leaving expired photos orphaned in `chore-proofs` because the Edge Function cron (`queryAdd.sql` lines 683–693) is unimplemented.
  2. **Weak Cryptographic Hashing & Plaintext Storage in `guardianOverrideService.ts`:** `guardianOverrideService.ts` (lines 18–48, 81) generates salts via `Math.random()`, hashes PINs with custom 256-round FNV-1a (`hashGuardianPin`), and writes salts/hashes/timestamps to plaintext `AsyncStorage`.
  3. **No Cross-Device PIN Sync & Zero Brute-Force Lockout:** Because the Guardian Override PIN lives only in local `AsyncStorage`, setting it on a parent's device does not enforce or sync it onto the child's device, and `ParentOverrideModal.tsx` (lines 93–127) permits unlimited PIN guesses.
- **Concrete Engineering Improvements:**
  1. Deploy the scheduled Supabase Edge Function (or `server/` reaper) to delete expired `chore-proofs` Storage objects *before* nulling `proof_image_url`.
  2. Move Guardian Override PIN storage to a server-hashed `households.override_pin_hash` + `SECURITY DEFINER` verification RPC with 5-attempt/60s lockout (`NFR-3.4`), backed by `expo-secure-store` + `expo-crypto` for offline fallback.

---

## 5. Recommended New Features to Add (3-Tier Roadmap)

### Tier 1: Academic Capstone Defense Quick Wins *(Zero New Dependencies)*

| Feature | Value Proposition | Primary Subsystem Touchpoints | RLS / Security Impact | Dependency Impact |
| :--- | :--- | :--- | :--- | :--- |
| **1. Parent Screen-Time Daily Limit Editor** | Closes the loop on `screen_time_summaries` by letting parents set each child's daily limit (`15–1440m`) right inside the Home screen chart card. | `ScreenTimePieChart.tsx`, `screenTimeService.ts`, `useScreenTime.ts` (enable child Realtime subscription) | Already protected by `enforce_screen_time_summary_guard()` and `"Allow household parent to update child screen time limit"` (`schema.sql` lines 143–151, 792–805). | **Zero new dependencies** |
| **2. Guardian Rejection Reason Prompt & Feedback** | Lets parents select or type why proof was rejected (*"Blurry photo"*, *"Bed still messy"*) and shows the exact message to the child on `ChildLockScreen`. | `database/schema.sql` (`chores.rejection_reason`), `choreService.rejectChore()`, `ChoreProofSection.tsx`, `notificationUtils.ts` | Enforce parent-only mutation of `rejection_reason` in `enforce_chore_update_guard()`. | **Zero new dependencies** |
| **3. Live Child Device Health & Remote Override Card** | Shows each child's `devices.lock_status`, `device_name`, and `last_seen` heartbeat in `MyFamilyScreen.tsx`, with a 1-tap parent **Lock / Unlock** control. | `deviceService.ts`, `useHouseholdChoreData.ts`, `FamilyMembersList.tsx`, `MyFamilyScreen.tsx` | Uses existing `"Allow household members to read devices"` and parent update policy (`schema.sql` lines 703–747); pair with `enforce_device_update_guard()` blocking child self-unlocks. | **Zero new dependencies** |
| **4. Fuzzy Chore Deduplication & Parent Chore Delete** | Warns parents of duplicate active chores before creation (`FR-4.6.1`) and allows deleting mistaken chores with proof cleanup. | New `mobile/src/utils/choreDedupeUtils.ts`, `AddChorePageContent.tsx`, `choreService.deleteChore()`, `database/schema.sql` | Add parent-scoped `DELETE` RLS policy on `public.chores` (`get_my_role() = 'parent' AND household_id = get_my_household_id()`). | **Zero new dependencies** |
| **5. Celebratory Unlock Modal & Multi-Chore Progress Bar** | Displays *"X of Y Chores Done"* on `ChildLockScreen` and a positive *Chorpy the Maya* unlock celebration when all due chores are approved (`FR-5.5.2`). | `ChildLockScreen.tsx`, `useChildLockCoordinator.ts`, `FlyingBirdIllustration.tsx` | None (read-only UI state derived from authenticated `chores` / `devices` streams). | **Zero new dependencies** |

### Tier 2: Family Accountability, Habit Formation & Wellbeing Enhancements

| Feature | Value Proposition | Primary Subsystem Touchpoints | RLS / Security Impact | Dependency Impact |
| :--- | :--- | :--- | :--- | :--- |
| **1. Cloud-Synced Guardian Override PIN & Rate Limiting** | Allows a parent to set the emergency PIN once on their phone and verify it on any child device with 5-attempt/60s lockout (`NFR-3.4`). | `database/schema.sql` (`households.override_pin_hash`, `devices.override_until`, RPC `verify_guardian_override_pin`), `guardianOverrideService.ts`, `ParentOverrideModal.tsx` | Eliminates plaintext `AsyncStorage` PIN tampering; enforces server-side attempt throttling. | `npx expo install expo-secure-store expo-crypto` |
| **2. 4-Tier Multi-Guardian RBAC & Dual-PIN / QR Federation** | Separates Child PIN from Guardian Invite PIN/QR, adds `owner_id`, `'co_parent'`, and `'caregiver'` tiers, and adds *"Approved by Dad"* attribution (`FR-2.3`–`FR-2.5`). | `database/schema.sql`, `InviteFamilyModal.tsx`, `JoinCircleScreen.tsx`, `OnboardingJoinPin.tsx`, `types/index.ts` | Requires updating `get_my_role()` checks across `chores`, `devices`, `screen_time_summaries`, and `storage.objects` RLS policies. | `react-native-svg` (installed) for QR generation; `expo-camera` (optional for QR scan) |
| **3. GPS Emergency Panic Broadcast & Geofenced Proof Verification** | Upgrades `EmergencySosModal.tsx` with live GPS panic alerts (`EmergencyAlertModal.tsx`) and wires `FoldedMapIcon` (`HomeHeaderActions.tsx`) to `FamilyMapView.tsx` + Haversine proof badges (`FR-6.2`–`FR-6.4`). | `EmergencySosModal.tsx`, `FamilyMapView.tsx`, `geofenceUtils.ts`, `database/schema.sql` (`households.latitude/longitude/geofence_radius_meters`, `chores.submission_lat/lng/is_within_geofence`) | Household-scoped Realtime broadcast (`household:{id}:alerts`) and new `panic_alerts` table with fail-closed RLS. | `npx expo install expo-location expo-device` |
| **4. Recurring Chore Templates & Bedtime Quiet Hours** | Enables daily/weekly repeating chores (*"Wash Dishes — Weekdays 7 PM"*) and scheduled bedtime device locks without manual recreation. | `database/schema.sql` (`chore_templates` table), `ChoreScheduleSection.tsx`, `server/` cron or `pg_cron` | New `chore_templates` table auto-protected by `auto_enable_rls` + parent-only `INSERT/UPDATE/DELETE` RLS. | **Zero new mobile dependencies** |

### Tier 3: Safety, Governance & Commercial Scale

| Feature | Value Proposition | Primary Subsystem Touchpoints | RLS / Security Impact | Dependency Impact |
| :--- | :--- | :--- | :--- | :--- |
| **1. `server/` Scheduled Worker, Push Notifications & S3 Reaper** | Runs background scheduled `lock_at` enforcement even when apps are killed, dispatches FCM/APNs push alerts, and deletes expired `chore-proofs` S3 objects *before* DB nulling. | `server/src/` (cron, webhook controller, push service, storage reaper), `database/schema.sql` (`profiles.expo_push_token`) | Uses `SUPABASE_SERVICE_ROLE_KEY` strictly inside `server/` (never in `mobile/`); verifies Supabase webhook signatures. | Node.js deps isolated in `server/package.json`; optional `npx expo install expo-notifications` in `mobile/` |
| **2. Merit-Based Screen-Time Banking & Chore Streaks** | Rewards on-time chore approvals with bonus screen-time minutes (e.g., `+15m` added to `daily_limit_minutes`) and positive Chorpy streak milestones. | `database/schema.sql` (`chore_streaks`, approval trigger), `ScreenTimePieChart.tsx`, `HomeScreen.tsx` | Bonus minutes must be granted inside a `SECURITY DEFINER` PostgreSQL trigger so children cannot inflate `daily_limit_minutes`. | **Zero new mobile dependencies** |
| **3. Override & Security Audit Trail Log** | Gives primary parents a tamper-evident activity feed of Guardian Override PIN unlocks, failed PIN attempts, and device lock/unlock events. | `database/schema.sql` (`household_audit_logs`), `SettingsScreen.tsx` / `MyFamilyScreen.tsx` | Append-only `INSERT` via `SECURITY DEFINER` RPCs/triggers; read-only `SELECT` for household parents only. | **Zero new mobile dependencies** |
| **4. AI Vision Photo Proof Pre-Screening** | Supabase Edge Function checks uploaded `chore-proofs` images for blur, darkness, or obvious mismatch before alerting parents. | Supabase Edge Function (`chore-proof-prescreen`), `ChoreProofSection.tsx` quality badge | Edge Function accesses private `chore-proofs` via short-lived signed URLs; zero AI keys on mobile client. | **Zero new mobile dependencies** |

---

## 6. Companion Documentation Sync Follow-Up Note

> [!NOTE]
> Per single-file audit scope, **only `LackingRequirements.md` was updated** during this November 29, 2026 Chief-of-Staff audit. The following companion documents were inspected and are now out of sync with the current working tree (recommended for a dedicated documentation-sync follow-up):
> 1. **[`OfficialDocumentation.md`](./OfficialDocumentation.md):** Section 1 (`lines 43–165`, still reports Nov 22 `45.00%` / 74 files), Section 4.1 (`line 229`, legacy `#0284C7` / `#FF6B4A` palette), and Sections 11–16 (still mark `chore-proofs`, `SYSTEM_ALERT_WINDOW`, `expo-image-picker`, and `expo-screen-time` as unbuilt, and omit `public.screen_time_summaries` and `mobile/modules/chorpy-device-lock/`).
> 2. **[`.agents/skills/chief-of-staff/FileStructure.md`](./.agents/skills/chief-of-staff/FileStructure.md):** Section 2.2–2.3 (`lines 128–145`, still describes `chores`/`devices` RLS as permissive `using (true)` stubs and states no storage buckets exist) and Section 3.1–3.2 (missing `mobile/modules/chorpy-device-lock/`, `components/calendar/`, `components/home/`, `components/lock/`, `components/navigation/`, `choreProofStorageService.ts`, `guardianOverrideService.ts`, `nativeDeviceLockService.ts`, `screenTimeService.ts`, and `NotificationContext.tsx`).
> 3. **[`.agents/instructions.md`](./.agents/instructions.md):** Sections 1–4 (`lines 13–147`, still lists `SYSTEM_ALERT_WINDOW` and Storage as pending, describes `ChildLockScreen.tsx` as an unhooked placeholder and `HomeScreen.tsx` as a static CTA card, and lists a `CHILD` tab in `MainNavBar` rather than the root lock gate in `mobile/App.tsx`).


---

## 7. Execution Order Note (Updated December 15, 2026)

### Completed Since Previous Audit
- **Network-Reconnect Auto-Sync (`FR-1.3.2.4`):** `@react-native-community/netinfo` listener wired in `mobile/src/hooks/useDeviceLock.ts`.
- **Offline SOS GPS Retry Queue (`NFR-2.2`):** `AsyncStorage` queue + `flushPendingPanicAlerts()` in `mobile/src/services/panicAlertService.ts` (unit tested in `panicAlertService.test.ts`).
- **Embedded Chore-Proof Camera Viewfinder (`FR-4.3`):** `ChoreProofCameraModal.tsx` (`expo-camera` `CameraView`) wired into `ChoreProofSection.tsx`.
- **6-Box Auto-Advancing PIN Input & Auto-Submit (`FR-2.2.1`):** `PinDigitBoxes.tsx` + `pinInputUtils.ts` wired into `JoinCircleScreen.tsx` and `OnboardingScreen.tsx` (unit tested in `pinInputUtils.test.ts`; unused `OnboardingJoinPin.tsx` removed).
- **Media Library & Camera Handshake Parity (`FR-3.1`):** `expo-media-library` installed and wired in `useChildPermissionsGate.ts` alongside `expo-camera`.
- **Merit Screen-Time Banking, Chore Streaks & Security Audit Trail:** `chore_streaks`, `household_audit_logs`, `award_chore_approval_merit()` trigger, `ChoreStreakBanner.tsx`, and `AuditLogCard.tsx` implemented (unit tested in `meritUtils.test.ts`), and SQL migration applied to live Supabase.
- **System Clock Tampering Calibration (`NFR-3.3`):** Shared `serverClock.ts` (`calibrateServerClock`, `getServerNowMs`, `getServerClockOffsetMs`) wired into `householdService.ts`, `useHouseholdPin.ts`, `deviceService.ts`, `choreProofStorageService.ts`, `useDeviceLock.ts`, and `ChoreDetailReadOnlyBody.tsx` (unit tested in `serverClock.test.ts`).
- **Realtime Delta Merging (`NFR-1.1`):** Direct `INSERT`/`UPDATE`/`DELETE` payload merging via `realtimeDeltaUtils.ts` wired into `useChores.ts` and `useHouseholdMembers.ts` (unit tested in `realtimeDeltaUtils.test.ts`).
- **Exact Per-App Screen Time Usage:** Added `PACKAGE_USAGE_STATS` + `getTodayAppUsageStats()` in `ChorpyDeviceLockModule.kt` and `buildScreenTimeSegmentsFromUsage()` in `screenTimeUtils.ts` / `nativeScreenTimeBridge.ts` / `screenTimeService.ts` (unit tested in `screenTimeUtils.test.ts`).
- **Proof Review Telemetry Badges (`FR-5.3.2`):** Submission timestamp (`chore.proof_uploaded_at`) and capturing device name (`deviceService.getDeviceByChildId`) pills added alongside the geofence badge in `ChoreProofSection.tsx`.
- **Documentation & Schema File Sync:** Mirrored `pg_cron` job into `database/schema.sql` and synced `LackingRequirements.md`, `OfficialDocumentation.md`, `README.md`, and `docs/update/v.0.1.0.md`.

### Remaining Scope
- *(Optional / Post-Capstone)* AI Vision photo-proof pre-screening and Commercial MDM / iOS `FamilyControls` enforcement.

> [!NOTE]
> **Final Step (Last):** **Physical Android `.apk` Build & E2E Device Walkthrough (`NFR-6.3`)** — all code and documentation items are complete and verified (`tsc`, `lint:standards`, `expo lint`, `npm test`). Ready for standalone `.apk` build and physical device verification.
