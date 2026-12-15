import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { ServerConfig } from './config';

export function createSupabaseAdmin(config: ServerConfig): SupabaseClient {
  return createClient(config.supabaseUrl, config.supabaseServiceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}
