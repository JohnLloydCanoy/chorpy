import fs from 'node:fs';
import path from 'node:path';

export interface ServerConfig {
  supabaseUrl: string;
  supabaseServiceRoleKey: string;
  webhookSecret: string;
  port: number;
  lockPollIntervalMs: number;
  reaperIntervalMs: number;
}

function loadDotEnvIfPresent(): void {
  const envPath = path.resolve(process.cwd(), '.env');
  if (!fs.existsSync(envPath)) return;

  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
}

export function loadConfig(): ServerConfig {
  loadDotEnvIfPresent();

  const supabaseUrl = (process.env.SUPABASE_URL || '').trim();
  const supabaseServiceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

  if (!supabaseUrl || !supabaseServiceRoleKey) {
    throw new Error(
      'Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in environment.'
    );
  }

  return {
    supabaseUrl,
    supabaseServiceRoleKey,
    webhookSecret: (process.env.CHORPY_WEBHOOK_SECRET || '').trim(),
    port: parsePositiveInt(process.env.PORT, 8787),
    lockPollIntervalMs: parsePositiveInt(process.env.LOCK_POLL_INTERVAL_MS, 60_000),
    reaperIntervalMs: parsePositiveInt(process.env.REAPER_INTERVAL_MS, 300_000),
  };
}
