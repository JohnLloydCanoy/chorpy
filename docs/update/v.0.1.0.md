# CHORPY — System Audit & Engineering Plan (`v.0.1.0`)

> **Release Target:** `v.0.1.0` — Security-Hardened, Fail-Closed Capstone Defense Release  
> **Audit Date:** December 11, 2026  
> **Audited By:** Chorpy System Auditor (`system-auditor` read-only ground-truth verification)  
> **Primary Context Baselines:** [`.agents/instructions.md`](../../.agents/instructions.md), [`OfficialDocumentation.md`](../../OfficialDocumentation.md), [`LackingRequirements.md`](../../LackingRequirements.md) *(Nov 29, 2026 baseline)*, and `.agents/rules/` (`global-rule.md`, `security.md`, `ui.md`, `ux.md`, `testing-quality.md`)  
> **Audited Scope:** `mobile/src/` (105 files), `mobile/App.tsx` (106 total client files), `mobile/modules/chorpy-device-lock/` (10 native Android Kotlin/config files), `mobile/package.json`, `mobile/app.json`, `database/schema.sql` (893 lines), `database/queryAdd.sql` (693 lines), and `server/` (empty)  
> **Current Verified MVP Completion:** **72.85%** *(Net delta Nov 29 → Dec 11, 2026: `0.00%`)*  
> **Target `v.0.1.0` Completion:** **93–95%** *(Zero Critical/High security blockers; full documentation parity)*

---

## 1. Executive Summary & Verified Scorecard

Direct ground-truth inspection of the Chorpy repository on **December 11, 2026** confirms that Chorpy remains at **72.85%** of its Academic Capstone Defense MVP specification. All core subsystems built through November 29, 2026 are active—including Supabase Auth & 2-step onboarding, 30-minute TTL household PIN pairing, interactive Day/Week/Month `react-native-big-calendar` scheduling, private `chore-proofs` photo capture & guardian Approve/Reject review, root-gated `ChildLockScreen.tsx`, local Expo native Android `WindowManager` overlay (`mobile/modules/chorpy-device-lock/`), Emergency SOS dialer bypass (`EmergencySosModal.tsx`), local Guardian Override PIN, and `expo-screen-time` analytics.

However, **every Critical and High security blocker, offline fail-closed gap, geolocation/SOS broadcast gap, and governance documentation drift item remains unresolved** as of December 11, 2026. This `v.0.1.0` System Plan consolidates those verified findings into an actionable, 6-phase engineering blueprint.

### 1.1 Weighted MVP Completion Scorecard (Verified Dec 11, 2026)

| Category | Weight | Nov 22 Baseline | Dec 11 Verified | Weighted Contribution | Target `v.0.1.0` | Current Status |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| **FR-1.x:** Account Onboarding & Role Selection | 15% | 92.0% | **95.0%** | 14.25% | 100% | `[SUBSTANTIALLY IMPLEMENTED]` |
| **FR-2.x:** Family Circle, Multi-Guardian & RBAC | 15% | 62.0% | **68.0%** | 10.20% | 95% | `[PARTIALLY IMPLEMENTED]` |
| **FR-3.x:** Device Permissions & System Handshake | 10% | 0.0% | **55.0%** | 5.50% | 95% | `[PARTIALLY IMPLEMENTED]` |
| **FR-4.x:** Chore Creation & Task Management | 15% | 68.0% | **82.0%** | 12.30% | 95% | `[SUBSTANTIALLY IMPLEMENTED]` |
| **FR-5.x:** Hardware Enforcement & Verification Release | 15% | 20.0% | **76.0%** | 11.40% | 95% | `[SUBSTANTIALLY IMPLEMENTED]` |
| **FR-6.x:** Geolocation, Geofencing & Life-Safety SOS | 10% | 0.0% | **22.0%** | 2.20% | 90% | `[PARTIALLY IMPLEMENTED]` |
| **Database & RLS:** Schema, Triggers, Publications & Storage | 10% | 82.0% | **90.0%** | 9.00% | 100% | `[SUBSTANTIALLY IMPLEMENTED]` |
| **Native Android:** Modules, Config Plugins & Permissions | 10% | 5.0% | **80.0%** | 8.00% | 95% | `[SUBSTANTIALLY IMPLEMENTED]` |
| **TOTAL WEIGHTED COMPLETION** | **100%** | **45.00%** | **72.85%** | **72.85%** | **~95%** | `[IN ACTIVE DEVELOPMENT]` |

---

## 2. Target `v.0.1.0` Fail-Closed Architecture & Enforcement Flow

```mermaid
sequenceDiagram
    autonumber
    actor Guardian as Parent / Co-Parent / Caregiver
    participant DB as Supabase Postgres + RLS Triggers
    participant Storage as Private Storage (chore-proofs)
    actor Child as Child Device (Android CNG + Encrypted Store)

    Guardian->>DB: Insert chore (immediate or scheduled lock_at)
    DB->>DB: Trigger sync_immediate_chore_device_lock() / cron evaluate_due_chore_locks()
    DB-->>Child: Realtime delta -> devices.lock_status = 'locked'
    Child->>Child: Persist encrypted lock state + inflate SYSTEM_ALERT_WINDOW (Immersive Sticky + Exact Alarm)
    Note over Child: Offline cold-boot defaults FAIL-CLOSED.<br/>Emergency SOS (tel: + GPS panic broadcast) stays unobstructed.
    Child->>Child: Capture & resize photo (<= 1.2 MB, 1080x1920) + Haversine geofence check
    Child->>Storage: Upload proof image (<householdId>/<choreId>/<ts>.jpg)
    Child->>DB: Update chore -> status = 'awaiting_approval' + submission_lat/lng
    DB-->>Guardian: Realtime alert + signed URL preview (3h TTL)
    Guardian->>DB: Approve chore (or Reject with rejection_reason)
    DB->>DB: Atomic Trigger sync_chore_approval_device_unlock() checks due chores only
    DB-->>Child: Realtime delta -> devices.lock_status = 'unlocked'
    Child->>Child: Dissolve overlay + show Chorpy celebration modal
```

---

## 3. Critical Security, Database & Native Android Vulnerability Register

### 3.1 Database & RLS Findings (`database/schema.sql` & `database/queryAdd.sql`)

| Severity | Issue | Verified Evidence | Required `v.0.1.0` Fix |
| :---: | :--- | :--- | :--- |
| **CRITICAL** | **`public.profiles` Self-Privilege Escalation & Household Hopping** | `database/schema.sql` L616–618 (`"Allow users to update their own profile"`) uses `using (auth.uid() = id)` with no `WITH CHECK` and zero `BEFORE UPDATE` trigger. `handle_new_user()` (L257–272) trusts client `raw_user_meta_data->>'role'` without server-side age `< 18` enforcement. Any child JWT can `PATCH /rest/v1/profiles` to set `role = 'parent'` or hop `household_id`. | Add `BEFORE UPDATE` trigger `enforce_profile_update_guard()` blocking client mutations to `id`, `email`, `role`, `household_id`, and `created_at`; add `WITH CHECK (auth.uid() = id)`; enforce `age < 18 => 'child'` in `handle_new_user()`. |
| **HIGH** | **`public.devices` Child Self-Unlock Vulnerability** | `database/schema.sql` L721–747 & `database/queryAdd.sql` L330–356 permit `child_id = auth.uid()` updates with no `BEFORE UPDATE` trigger protecting `lock_status`. A child JWT can directly `PATCH /rest/v1/devices` with `{"lock_status":"unlocked"}`. | Add `BEFORE UPDATE` trigger `enforce_device_update_guard()` permitting children to update only `device_name`, `last_seen`, and hardware telemetry—never `lock_status` or `override_until`. |
| **HIGH** | **Non-Atomic Client-Side Unlock & Future-Chore Lockout Bug** | `mobile/src/services/choreService.ts` L101–145 counts remaining `status in ('pending','rejected')` chores in a second client query without filtering out future `lock_at > now()` chores, then unlocks `public.devices` via a separate HTTP call. Network drops leave the child locked; future chores block unlocking today's cleared tasks. | Move unlock logic into an atomic `AFTER UPDATE OF status ON public.chores` trigger (`sync_chore_approval_device_unlock()`) checking `status IN ('pending','rejected') AND (lock_mode = 'immediate' OR lock_at <= now())`. |
| **MEDIUM** | **`SECURITY DEFINER` Functions Missing `set search_path = public`** | `database/schema.sql` L9–24 (`enable_rls_on_new_tables()`) and L257–272 (`handle_new_user()`). | Add `set search_path = public` to both functions. |
| **MEDIUM** | **Zero Brute-Force Rate Limiting on PIN RPCs** | `database/schema.sql` L321–345 (`verify_household_pin`, executable by `anon, authenticated`) and L468–522 (`join_household_with_pin`) enforce zero attempt limits (`FR-2.2.2`, `NFR-3.4`). | Add `public.pin_rate_limits` (auto-RLS) and enforce a strict 5-attempt / 60-second lockout inside `verify_household_pin`, `join_household_with_pin`, and `verify_guardian_override_pin`. |
| **MEDIUM** | **Missing Indexes, `DELETE` Policies, Columns & S3 Orphan Drift** | Missing `idx_profiles_household_id` and `idx_devices_child_id`; zero `DELETE` RLS policies across all 5 tables; `pg_cron` job `chorpy-expire-chore-proofs-3h` is in `queryAdd.sql` L657–681 but missing from `schema.sql` L871–893; `cleanup_expired_chore_proofs()` nulls DB URLs without deleting `chore-proofs` S3 blobs (`queryAdd.sql` L683–693 commented out). | Create missing indexes, add parent-scoped `DELETE` policy on `public.chores`, sync `pg_cron` block into `schema.sql`, and deploy S3 blob reaper *before* nulling DB URLs. |

### 3.2 Native Android (`mobile/modules/chorpy-device-lock/`) & Client Security Findings

| Severity | Issue | Verified Evidence | Required `v.0.1.0` Fix |
| :---: | :--- | :--- | :--- |
| **HIGH** | **Offline Fail-Closed Cold-Start Bug** | `mobile/src/hooks/useDeviceLock.ts` L47 initializes `rawLockStatus` as `'unlocked'`; L191–194 calls `setAppForegroundVisibility(true)` immediately on launch, dismissing the native overlay before offline chores/lock status hydrate. No `@react-native-community/netinfo` reconnect sync exists. | Cache `lastKnownLocked` + pending chore IDs in encrypted storage; hold native overlay active until hydrated; subscribe to NetInfo reconnects for immediate resync (`FR-1.3.2`, `NFR-4.2`). |
| **HIGH** | **Plaintext JWTs & Weak Local Guardian Override PIN** | `mobile/src/lib/supabase.ts` L3, L90 stores auth JWTs in plaintext `AsyncStorage`; `mobile/src/services/guardianOverrideService.ts` L18–48, L63–82 uses `Math.random()` salt + 256-round FNV-1a in plaintext `AsyncStorage` (local device only, no cross-device sync); `ParentOverrideModal.tsx` L93–127 allows unlimited PIN guesses; `ChorpyLockStore.kt` L8 uses unencrypted `SharedPreferences`. | Install `expo-secure-store` & `expo-crypto`; implement chunked `SecureStoreAdapter` for Supabase Auth; move override PIN to `households.override_pin_hash` + server RPC with 5-attempt/60s lockout; migrate `ChorpyLockStore.kt` to `EncryptedSharedPreferences`. |
| **MEDIUM** | **Missing `SCHEDULE_EXACT_ALARM` & Kiosk Suppression** | `mobile/modules/chorpy-device-lock/android/src/main/AndroidManifest.xml` L4–8 omits `SCHEDULE_EXACT_ALARM` / `USE_EXACT_ALARM` even though `ChorpyLockReceivers.kt` L29–39 checks `canScheduleExactAlarms()`. `ChorpyLockOverlayService.kt` L114–144 & `ChorpyLockOverlayView.kt` L82–87 lack `WindowInsetsController` / immersive sticky flags and `KEYCODE_APP_SWITCH`. | Declare `SCHEDULE_EXACT_ALARM`, add `WindowInsetsController` immersive sticky + `KEYCODE_APP_SWITCH` trapping, update CTA color from `#0284C7` to `#1B365D` (`ChorpyLockOverlayView.kt` L50), and mirror permissions in `mobile/app.json`. |
| **MEDIUM** | **Uncalibrated Local Clock Evaluation (`NFR-3.3`)** | Uncalibrated `Date.now()` evaluated in `useDeviceLock.ts` (L51, L86, L158, L178–183), `deviceService.ts` (L82), `choreProofStorageService.ts` (L75, L83), and `ChoreDetailReadOnlyBody.tsx` (L47). | Share calibrated `serverOffsetMs` from `get_my_household()` across lock timing and proof TTL evaluations. |
| **LOW** | **Untracked `.gradle` Build Artifacts** | `mobile/.gitignore` L40–41 only ignores `/ios` and `/android` (leaving 12 `.gradle` cache files inside `mobile/modules/chorpy-device-lock/android/.gradle/`); no root `.gitignore` exists. | Add root `.gitignore` and append `**/.gradle/` to `mobile/.gitignore`. |

---

## 4. Verified Missing Requirements Gap Matrix

### 4.1 Functional Requirements (`FR-1.x` – `FR-6.x`)

| Req ID | Requirement | Status | Verified Codebase Gap |
| :--- | :--- | :---: | :--- |
| **FR-1.2.2** | Role Immutability & Hardware Binding | `[PARTIAL]` | Missing `enforce_profile_update_guard()` trigger (`schema.sql` L616–618); `handle_new_user()` trusts client role. |
| **FR-1.3.1** | Multi-Stage Lifecycle Routing | `[PARTIAL]` | `mobile/App.tsx` L147–185 does not intercept authenticated users with `profile.household_id === null` or child accounts missing mandatory permissions. |
| **FR-1.3.2** | Fail-Closed Offline Enforcement | `[PARTIAL]` | `useDeviceLock.ts` L47 cold-starts `'unlocked'`; L191–194 hides native overlay on foreground before sync; no NetInfo auto-resync. |
| **FR-1.5.2** | Secondary Adult Federation Pathway | `[NOT STARTED]` | `JoinCircleScreen.tsx` (QR scan + secondary guardian tier selection) does not exist. |
| **FR-1.5.3** | Child Node Pathway Restriction | `[PARTIAL]` | `OnboardingScreen.tsx` L45, L115–121 still routes `'child'` signups to `OnboardingFamilyFork` instead of directly to `OnboardingJoinPin`; L52–66 creates auth user during Step 2, failing on retry if linking fails. |
| **FR-2.1.1** | Dual-PIN Architecture Generation | `[PARTIAL]` | `public.households` has single `pairing_pin` only; lacks `guardian_pin` & `guardian_pin_expires_at`. |
| **FR-2.1.2** | Circle Metadata Persistence | `[PARTIAL]` | `householdService.ts` L34 ignores `_metadata` (`numChildren`, `numCoParents`). |
| **FR-2.2.1** | Child-Friendly PIN UX & QR Scanner | `[PARTIAL]` | `OnboardingJoinPin.tsx` L40–50 uses one `TextInput` (no 6 auto-advancing boxes, no auto-submit, no QR scanner). |
| **FR-2.2.2** | Rate-Limited PIN Validation | `[NOT STARTED]` | No 5-attempt / 60-second lockout in `verify_household_pin` or `join_household_with_pin`. |
| **FR-2.2.3** | Hardware Fingerprint Ingestion | `[PARTIAL]` | `expo-device` / `expo-application` uninstalled; `deviceLockUtils.ts` L10–14 defaults to `'Android Child Device'`. |
| **FR-2.2.4** | Post-Pairing Permissions Handoff | `[NOT STARTED]` | No welcome screen → `PermissionHandshakeScreen.tsx` flow after pairing. |
| **FR-2.3.x** | Multi-Guardian QR Federation | `[NOT STARTED]` | No QR code generator in `InviteFamilyModal.tsx`, no native `Share.share()`, no QR camera scanner. |
| **FR-2.4.x** | 4-Tier RBAC (`parent`, `co_parent`, `caregiver`, `child`) | `[PARTIAL]` | `schema.sql` L54 & `mobile/src/types/index.ts` L1 support only `'parent' \| 'child'`; missing `households.owner_id`. |
| **FR-2.5.x** | Collaborative Approval Attribution | `[PARTIAL]` | Missing `chores.created_by_id`, `chores.approved_by_id`, *"Approved by Dad"* toast, concurrency badge, and atomic DB unlock trigger. |
| **FR-2.6.x** | Live Circle Telemetry & Remote Controls | `[PARTIAL]` | `MyFamilyScreen.tsx` L135 hardcodes `"Canoy Family Circle"`; no child device health/lock/battery card or cloud remote unlock toggle. |
| **FR-3.1.x** | Camera Permission Recovery | `[PARTIAL]` | `ChoreProofSection.tsx` L39–43 lacks `Linking.openSettings()` fallback when `canAskAgain === false`. |
| **FR-3.2.x** | Geolocation Permission Flow | `[NOT STARTED]` | `expo-location` is not installed in `mobile/package.json`. |
| **FR-3.4.x** | Guided Overlay Deep-Link Sheet | `[PARTIAL]` | Deep-link wired (`ChorpyDeviceLockModule.kt` L23–39), missing pre-redirect visual guidance sheet. |
| **FR-3.5.x** | Fail-Closed Permissions Gateway | `[NOT STARTED]` | No blocking `PermissionHandshakeScreen.tsx` route gate in `mobile/App.tsx` (only banner in `ChildLockHeader.tsx` L57–75). |
| **FR-4.3** | Embedded Camera Viewfinder | `[PARTIAL]` | `ChoreProofSection.tsx` L44–48 launches system camera intent (`expo-image-picker`) instead of embedded `expo-camera`. |
| **FR-4.4** | Deterministic Image Compression | `[PARTIAL]` | `expo-image-manipulator` not installed to guarantee $1080\times 1920\text{ px}$ / $\le 1.2\text{ MB}$ (`NFR-1.2`). |
| **FR-4.6.x** | Chore Deduplication & Queue Progress | `[PARTIAL]` | Missing fuzzy title match (`choreDedupeUtils.ts`), duplicate conflict modal, merged single-proof submission, and `"X of Y Chores Completed"` bar on `ChildLockScreen.tsx`. |
| **FR-5.1.x** | Exact Alarm & Killed-App Lock Cron | `[PARTIAL]` | Missing `SCHEDULE_EXACT_ALARM` in native manifest and no server/`pg_cron` evaluator for `lock_at` when child app is force-stopped. |
| **FR-5.2.x** | Immersive Kiosk & App-Switch Trap | `[PARTIAL]` | Missing `WindowInsetsController` / `SYSTEM_UI_FLAG_IMMERSIVE_STICKY` and `KEYCODE_APP_SWITCH`. |
| **FR-5.3.x** | Verification Proof Telemetry | `[PARTIAL]` | `ChoreProofSection.tsx` L139–179 omits submission timestamp, device name badge, and geofence badge. |
| **FR-5.4.x** | Rejection Reason & Atomic Unlock | `[PARTIAL]` | Missing `chores.rejection_reason` column/UI (`choreService.ts` L148–164, `ChoreProofSection.tsx` L93–95) and atomic DB unlock trigger. |
| **FR-5.5.x** | Unlock Celebration & Wellbeing View | `[PARTIAL]` | Missing Chorpy unlock celebration modal and `DigitalWellbeingCompanionView`. |
| **FR-6.2.x** | Real-Time Panic GPS Broadcast | `[NOT STARTED]` | No `expo-location` high-accuracy GPS capture, no `household:{id}:alerts` Realtime broadcast, no `EmergencyAlertModal.tsx`. |
| **FR-6.3.x** | Geofenced Chore Verification | `[NOT STARTED]` | Missing `households.latitude/longitude/geofence_radius_meters`, `chores.submission_lat/lng/is_within_geofence`, and Haversine `geofenceUtils.ts`. |
| **FR-6.4.x** | Passive Telemetry & Interactive Map | `[NOT STARTED]` | `HomeHeaderActions.tsx` L135–143 `FoldedMapIcon` has no `onPressLocation` wired in `HomeScreen.tsx` L135–145 or `MyFamilyScreen.tsx` L138–148; `FamilyMapView.tsx` missing. |

### 4.2 Non-Functional Requirements (`NFR-1.x` – `NFR-6.x`), Screen Time & Rule Violations

| Category / Rule | Verified Codebase Finding |
| :--- | :--- |
| **NFR-1.1 (Realtime $< 500\text{ ms}$)** | `useChores.ts` L105–107 & `useHouseholdMembers.ts` L107–109 trigger full HTTP `SELECT *` refetches on every WebSocket event instead of merging `payload.new`/`payload.old`. |
| **NFR-4.3 (Root ErrorBoundary)** | No root React class `ErrorBoundary` wraps `<AppContent />` in `mobile/App.tsx` L204–212. |
| **NFR-6.1 (48dp Touch Targets)** | Sub-48dp targets in `OnboardingCreateHousehold.tsx` (L151 `stepperBtn` `36x36`, L156 `backBtn` `44`), `OnboardingFamilyFork.tsx` (L194 `backBtn` `44`), `OnboardingJoinPin.tsx` (L155 `backBtn` `44`), `AuthenticatedHeader.tsx` (L61–63 `38`), and `LoginScreen.tsx` L153 / `OnboardingStep1Form.tsx` L230 (`footerRow` `32`). |
| **`ui.md` Rule #19 (No Raw Emojis)** | `<Text style={styles.mascot}>🐦</Text>` remains in `LoginScreen.tsx` L62 and `OnboardingScreen.tsx` L103. |
| **Test-Artifact Leakage** | Unconditional (not `__DEV__`-gated) `Demo Splash` / `DeveloperQuickPreview` controls & `TODO(remove-after-testing)` markers in `App.tsx` L131–141, `AuthenticatedHeader.tsx` L29–37, `AppLoaderScreen.tsx` L17, `useAppSplash.ts` L11, `LoginScreen.tsx` L119, and `OnboardingStep1Form.tsx` L210. |
| **Static Telemetry Strings** | `SettingsScreen.tsx` L104–113 hardcodes `"Accessible (911 / Guardian)"` and `"Supabase WebSockets Active"` instead of live channel & emergency-phone checks. |
| **Screen Time Subsystem** | `useScreenTime.ts` L153–156 includes `summariesByUserId` in `refreshScreenTime` deps (callback churn) and L184–192 skips Realtime subscription for children; `ScreenTimePieChart.tsx` L174 lacks a parent daily-limit editor UI despite DB RLS support (`schema.sql` L792–805); `nativeScreenTimeBridge.ts` L84–92 estimates `thresholdHits * 15` minutes and re-calls `startMonitoring()` each pass. |
| **Testing & CI/CD** | Zero automated test runner (`jest` / `jest-expo` absent from `mobile/package.json`), zero unit test suites, no `.github/workflows/verify.yml`, and empty `server/` directory. |

---

## 5. Documentation & Governance Drift Matrix

| Document | Stale / Drifted Content | Verified Ground Truth (Dec 11, 2026) |
| :--- | :--- | :--- |
| [`.agents/instructions.md`](../../.agents/instructions.md) (L13–147) | Lists `SYSTEM_ALERT_WINDOW` & Storage as pending; describes `HomeScreen.tsx` as static mascot CTA card, `ChildLockScreen.tsx` as an unhooked placeholder, and a `CHILD` tab in `MainNavBar`. | `HomeScreen` hosts Screen Time Pie Chart + Day/Week/Month Calendar (`HomeFloatingSwitch`); `ChildLockScreen` is live via root gate in `App.tsx` (`MainNavBar` has 3 tabs: `HOME`, `MY FAMILY`, `SETTING`); `chore-proofs` Storage & `mobile/modules/chorpy-device-lock/` are active. |
| [`OfficialDocumentation.md`](../../OfficialDocumentation.md) (L43–165, L229, L892–939) | Pinned to Nov 22 (`45.00%`, 74 files); marks `chore-proofs`, `SYSTEM_ALERT_WINDOW`, `expo-image-picker`, `expo-screen-time`, and `react-native-safe-area-context` as unbuilt/unlisted; L229 cites legacy `#0284C7`/`#FF6B4A`. | Live codebase is **72.85%** (106 client + 10 native module files); `expo-image-picker ~58.0.10`, `expo-screen-time ^0.4.0`, `react-native-safe-area-context ~5.11.1`, `public.screen_time_summaries`, and `chore-proofs` are live. |
| [`README.md`](../../README.md) (L10–129) | Badge & milestone tracker pinned to Nov 22 (`45.00%`, 74 files); claims static `ChildLockScreen.tsx` was removed and `chore-proofs` / SOS are `[PLANNED]`. | Live `ChildLockScreen.tsx`, `EmergencySosModal.tsx`, `ParentOverrideModal.tsx`, `chore-proofs`, and native overlay module exist. |
| [`.agents/skills/chief-of-staff/FileStructure.md`](../../.agents/skills/chief-of-staff/FileStructure.md) (L128–311) | Describes `chores`/`devices` RLS as permissive `using (true)` stubs and says no Storage bucket exists; omits `modules/chorpy-device-lock/`, `calendar/`, `home/`, `lock/`, `navigation/`, `screenTimeService`, `choreProofStorageService`, `guardianOverrideService`, `nativeDeviceLockService`, and `NotificationContext`. | Fail-closed RLS across all 5 tables + `chore-proofs` Storage RLS are active; 106 client + 10 native module files exist. |
| [`AGENTS.md`](../../AGENTS.md) (L27) | Lists legacy theme colors `#0284C7` (Sky Blue) and `#FF6B4A` (Coral Orange). | Canonical `mobile/src/theme/index.ts` uses Navy `#1B365D` (`primary`) and Light Sky/Cyan `#60C1E5` (`secondary`/`accent`). |

---

## 6. Phased `v.0.1.0` System Implementation Plan

```mermaid
flowchart LR
    P0["Phase 0: Governance & Hygiene"] --> P1["Phase 1: DB Security & Atomic Triggers"]
    P1 --> P2["Phase 2: Mobile Fail-Closed & Encryption"]
    P2 --> P3["Phase 3: Native Kiosk & Permissions Gate"]
    P3 --> P4["Phase 4: GPS SOS, Geofencing & Map"]
    P4 --> P5["Phase 5: 4-Tier RBAC, Server & Tests"]
```

### Phase 0 — Governance Sync & Repo Hygiene *(Day 1 | Zero New Dependencies)*
- **Objective:** Align all AI/developer documentation with verified Dec 11 ground truth, eliminate untracked Gradle cache noise, and gate temporary test UI behind `__DEV__`.
- **Files:**
  - Create root `.gitignore` and add `**/.gradle/` to `mobile/.gitignore`.
  - Update `.agents/instructions.md`, `OfficialDocumentation.md`, `README.md`, `.agents/skills/chief-of-staff/FileStructure.md`, and `AGENTS.md` to canonical `#1B365D` / `#60C1E5` palette and live architecture.
  - Gate `Demo Splash` and `DeveloperQuickPreview` behind `__DEV__` (or remove temporary test hooks) in `mobile/App.tsx`, `AuthenticatedHeader.tsx`, `AppLoaderScreen.tsx`, `useAppSplash.ts`, `LoginScreen.tsx`, and `OnboardingStep1Form.tsx`.

### Phase 1 — Critical Database Security, Atomic Unlock & Rate Limiting *(Days 1–2 | Zero New Dependencies)*
- **Objective:** Eliminate all Critical/High database privilege-escalation, self-unlock, non-atomic unlock, and PIN brute-force risks.
- **Files:** `database/schema.sql`, `database/queryAdd.sql`, `mobile/src/services/choreService.ts`, `mobile/src/types/index.ts`.
- **Deliverables:**
  1. Add `enforce_profile_update_guard()` `BEFORE UPDATE` trigger on `public.profiles` + `WITH CHECK (auth.uid() = id)` on profile update policy; harden `handle_new_user()` to force `'child'` when `age < 18`.
  2. Add `enforce_device_update_guard()` `BEFORE UPDATE` trigger on `public.devices` blocking child mutations to `lock_status` and `override_until`.
  3. Add atomic `sync_chore_approval_device_unlock()` `AFTER UPDATE OF status ON public.chores` trigger checking `status IN ('pending','rejected') AND (lock_mode = 'immediate' OR lock_at <= now())`; remove non-atomic client unlock query from `choreService.approveChore()`.
  4. Add `set search_path = public` to `enable_rls_on_new_tables()` and `handle_new_user()`.
  5. Add `idx_profiles_household_id`, `idx_devices_child_id`, parent-scoped `DELETE` RLS policy on `public.chores` (+ `choreService.deleteChore()`), and columns `chores.rejection_reason`, `chores.created_by_id`, `chores.approved_by_id`.
  6. Add `public.pin_rate_limits` (auto-protected by `auto_enable_rls`) enforcing 5-attempt / 60-second cooldown in `verify_household_pin()` and `join_household_with_pin()`; mirror `pg_cron` expiration job into `database/schema.sql`.

### Phase 2 — Mobile Fail-Closed Hardening, Storage Encryption & UI/UX Remediation *(Days 2–4)*
- **Dependencies (strictly via `cd mobile && npx expo install`):**
  ```bash
  cd mobile && npx expo install expo-secure-store expo-crypto expo-image-manipulator @react-native-community/netinfo expo-device
  ```
- **Files & Deliverables:**
  1. `mobile/src/lib/supabase.ts`: Implement chunked `SecureStoreAdapter` on Android/iOS for Supabase Auth JWTs (`NFR-3.2`).
  2. `mobile/src/hooks/useDeviceLock.ts`: Persist fail-closed `lastKnownLocked` + pending chore IDs; keep native overlay engaged until hydrated; subscribe to NetInfo reconnect events (`FR-1.3.2`, `NFR-4.2`); adopt calibrated `serverOffsetMs` (`NFR-3.3`).
  3. `mobile/src/services/guardianOverrideService.ts` + `ParentOverrideModal.tsx`: Sync override PIN via `households.override_pin_hash` + `verify_guardian_override_pin` RPC (5-attempt/60s lockout) with `expo-secure-store`/`expo-crypto` offline cache.
  4. `mobile/src/components/common/ErrorBoundary.tsx` *(new)* + `mobile/App.tsx`: Wrap `<AppContent />` in a root React `ErrorBoundary` (`NFR-4.3`) and intercept authenticated users with `profile.household_id === null` (`FR-1.3.1`).
  5. `MyFamilyScreen.tsx`: Replace hardcoded `"Canoy Family Circle"` with live household name from `useHouseholdPin` / `householdService.getMyHousehold()`; add live child device health/lock status card.
  6. `LoginScreen.tsx` & `OnboardingScreen.tsx`: Replace raw `🐦` emoji with compact `react-native-svg` Chorpy crest (`ui.md` #19); route `'child'` directly to `OnboardingJoinPin` (`FR-1.5.3`); reuse authenticated session on Step 2 retry.
  7. `OnboardingCreateHousehold.tsx`, `OnboardingFamilyFork.tsx`, `OnboardingJoinPin.tsx`, `AuthenticatedHeader.tsx`, `LoginScreen.tsx`, `OnboardingStep1Form.tsx`: Raise all interactive touch targets to $\ge 48\text{ dp}$ (`NFR-6.1`).
  8. `ChoreProofSection.tsx` & `choreProofStorageService.ts`: Resize captured images via `expo-image-manipulator` ($1080\times 1920$ max, $\le 1.2\text{ MB}$), add `Linking.openSettings()` camera recovery button, and wire `rejection_reason` prompt/display (`FR-5.4.2`).
  9. `useChores.ts` & `useHouseholdMembers.ts`: Merge Realtime `payload.new`/`payload.old` deltas directly instead of full HTTP refetches (`NFR-1.1`).
  10. `useScreenTime.ts` & `ScreenTimePieChart.tsx`: Enable child Realtime subscription, fix `refreshScreenTime` dependency churn via ref/functional update, and add parent daily-limit editor UI (`15–1440m`).
  11. `ChildLockScreen.tsx` & `SettingsScreen.tsx`: Add `"X of Y Chores Completed"` progress indicator + Chorpy unlock celebration modal (`FR-5.5.2`), and wire live Realtime channel & parent emergency phone status in `SettingsScreen.tsx`.

### Phase 3 — Native Android Kiosk Hardening & Permissions Handshake Gate *(Days 4–6)*
- **Files & Deliverables:**
  1. `mobile/modules/chorpy-device-lock/android/src/main/AndroidManifest.xml`: Declare `SCHEDULE_EXACT_ALARM`.
  2. `ChorpyLockOverlayService.kt` & `ChorpyLockOverlayView.kt`: Add `WindowInsetsController` / `SYSTEM_UI_FLAG_IMMERSIVE_STICKY`, intercept `KEYCODE_APP_SWITCH`, and replace legacy `#0284C7` CTA color with canonical `#1B365D`.
  3. `ChorpyLockStore.kt` & `mobile/modules/chorpy-device-lock/android/build.gradle`: Migrate to `EncryptedSharedPreferences` (`androidx.security:security-crypto`).
  4. `mobile/app.json`: Mirror native Android permissions explicitly for CNG transparency.
  5. `mobile/src/screens/PermissionHandshakeScreen.tsx` *(new)* + `mobile/App.tsx`: Blocking child route gate inspecting Overlay, Screen Time, Camera, and Location permissions with guided deep-links (`FR-3.5`).

### Phase 4 — Life-Safety GPS Panic Broadcast, Geofencing & Family Map *(Days 6–8)*
- **Dependencies:**
  ```bash
  cd mobile && npx expo install expo-location
  ```
- **Files & Deliverables:**
  1. `database/schema.sql` & `database/queryAdd.sql`: Add `households.latitude`, `longitude`, `geofence_radius_meters`, `chores.submission_lat`, `submission_lng`, `is_within_geofence`, and fail-closed `public.panic_alerts` table.
  2. `mobile/src/utils/geofenceUtils.ts` *(new)*: Implement `calculateHaversineDistanceMeters()`.
  3. `EmergencySosModal.tsx` & `EmergencyAlertModal.tsx` *(new)*: Sample `Location.Accuracy.Highest`, broadcast on `household:{household_id}:alerts` with offline retry queue (`FR-6.2`, `NFR-2.2`).
  4. `ChoreProofSection.tsx` & `choreService.ts`: Stamp geofence coordinates & display verification badge on proof review (`FR-6.3`).
  5. `HomeScreen.tsx`, `MyFamilyScreen.tsx` & `FamilyMapView.tsx` *(new)*: Wire `HomeHeaderActions.tsx` `FoldedMapIcon` to live family map (`FR-6.4`).

### Phase 5 — 4-Tier Multi-Guardian RBAC, `server/` Workers & Automated Testing *(Days 8–10)*
- **Dependencies:**
  ```bash
  cd mobile && npx expo install jest jest-expo @testing-library/react-native
  ```
  *(Server worker dependencies isolated inside `server/package.json`.)*
- **Files & Deliverables:**
  1. Expand `UserRole` and `public.profiles.role` to `'parent' | 'co_parent' | 'caregiver' | 'child'`, add `households.owner_id` and `households.guardian_pin` / `guardian_pin_expires_at`, and update RLS policies across all tables (`FR-2.1.1`, `FR-2.4`).
  2. Add QR code generation (`react-native-svg`) + `Share.share()` in `InviteFamilyModal.tsx` and QR scanning + role tier selection in `JoinCircleScreen.tsx` (`FR-2.3`).
  3. Add `mobile/src/utils/choreDedupeUtils.ts` *(new)* for fuzzy duplicate chore warnings in `AddChorePageContent.tsx` (`FR-4.6.1`).
  4. Scaffold `server/` (and/or Supabase Edge Functions): scheduled `evaluate_due_chore_locks()` cron, `chore-proofs` S3 expired blob reaper (purge Storage *before* DB null), and push notifications (`expo-notifications` + `profiles.expo_push_token`).
  5. Add Jest unit test suites for `validation.ts`, `choreScheduleUtils.ts`, `deviceLockUtils.ts`, `geofenceUtils.ts`, `screenTimeUtils.ts`, and `notificationUtils.ts`, plus `.github/workflows/verify.yml`.

---

## 7. Mandatory 5-Tier Verification & Definition of Done (DoD)

No phase of `v.0.1.0` may be marked complete until all five gates pass:

1. **Tier 1 — Strict TypeScript Typecheck:**
   ```bash
   cd mobile && npx tsc --noEmit
   ```
   *(Must exit `0` with 0 errors.)*
2. **Tier 2 — Expo/RN Standards & Lag Audit:**
   ```bash
   cd mobile && npm run lint:standards
   ```
   *(Must exit `0` with 0 errors, 0 warnings, `MANAGED (Pure CNG compliant)`, and all files $\le 250$ lines.)*
3. **Tier 3 — Expo ESLint:**
   ```bash
   cd mobile && npx expo lint
   ```
   *(Must exit `0` with 0 errors.)*
4. **Tier 4 — Database Security & RLS Penetration Verification:**
   - Confirm 100% RLS enabled + explicit `SELECT`/`INSERT`/`UPDATE`/`DELETE` policies on all tables.
   - Verify via live Supabase JWT tests that a child JWT receives an authorization error when attempting `PATCH /rest/v1/profiles` (`role`/`household_id`) or `PATCH /rest/v1/devices` (`lock_status`).
   - Verify all `SECURITY DEFINER` functions declare `set search_path = public`.
5. **Tier 5 — Automated Unit Tests & Physical Android E2E Walkthrough:**
   - Jest unit test suite green.
   - Physical Android Dev Build `.apk` walkthrough verified end-to-end: `Sign Up → Pair → Permissions Gate → Create Immediate & Scheduled Chore → Lock + Offline Cold-Boot → SOS GPS + Dialer → Capture Compressed Proof → Reject w/ Reason → Resubmit → Approve → Atomic Sub-Second Unlock`.
