# Chorpy Background Workers (`server/`)

Standalone TypeScript Node.js worker service for Chorpy:
1. **Scheduled Lock Enforcer (`lockEnforcer.ts`)** — Locks child devices in `public.devices` when `chores.lock_at <= now()` (or `lock_mode = 'immediate'`) even when the child app is force-stopped, and sends a push alert.
2. **S3-First Proof Reaper (`proofReaper.ts`)** — Deletes expired `chore-proofs` Storage objects **before** nulling `proof_image_url`, `proof_uploaded_at`, and `proof_expires_at` in `public.chores`.
3. **Push Notification Webhook Controller (`webhookHandler.ts`)** — Verifies `x-chorpy-webhook-secret` and dispatches FCM/APNs push alerts via the Expo Push API for `chores` and `panic_alerts` events.

## Setup

```bash
cd server
cp .env.example .env
npm install
```

Fill in `.env`:
- `SUPABASE_URL`: Your Supabase project URL.
- `SUPABASE_SERVICE_ROLE_KEY`: Service role key (never use in `mobile/`).
- `CHORPY_WEBHOOK_SECRET`: Shared secret for Supabase Database Webhooks (`x-chorpy-webhook-secret` header).

## Running

```bash
# Development server + interval workers
npm run dev

# Single-pass cron execution (lock enforcer + proof reaper, then exit)
npm run run:once

# Production build & start
npm run build
npm start
```

## Supabase Database Webhooks

In **Supabase Dashboard -> Database -> Webhooks**, create webhooks pointing to `POST https://<your-server-host>/webhooks/supabase` with HTTP header:
- `x-chorpy-webhook-secret`: `<same value as CHORPY_WEBHOOK_SECRET>`

Recommended tables & events:
1. `public.chores` — `INSERT`, `UPDATE`
2. `public.panic_alerts` — `INSERT`
