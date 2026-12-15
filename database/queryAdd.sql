-- ================================================================
-- CHORPY INCREMENTAL MIGRATION: CO-MEMBER PROFILES RLS & REALTIME
-- Paste and run this entire script in the Supabase SQL Editor.
-- ================================================================

-- 1. Household Member Read Helper (Prevents RLS Self-Recursion on public.profiles)
create or replace function public.get_my_household_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select household_id
  from public.profiles
  where id = auth.uid()
  limit 1;
$$;

revoke all on function public.get_my_household_id() from public;
grant execute on function public.get_my_household_id() to authenticated;

-- 2. Allow Authenticated Household Members to Read Co-Member Profiles
drop policy if exists "Allow users to read their own profile" on public.profiles;
drop policy if exists "Allow household members to read co-member profiles" on public.profiles;

create policy "Allow household members to read co-member profiles"
  on public.profiles for select
  to authenticated
  using (
    auth.uid() = id
    or (
      household_id is not null
      and household_id = public.get_my_household_id()
    )
  );

-- 3. Publish public.profiles to Supabase Realtime (Idempotent)
do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'profiles'
  ) then
    alter publication supabase_realtime add table public.profiles;
  end if;
end;
$$;

-- ================================================================
-- CHORPY INCREMENTAL MIGRATION: CHORE SCHEDULE & PHONE LOCK TIMING
-- Idempotent: Safe to paste and re-run in the Supabase SQL Editor.
-- ================================================================

-- 1. Add scheduling & phone lock timing columns to public.chores
alter table public.chores
  add column if not exists scheduled_at timestamp with time zone,
  add column if not exists lock_at timestamp with time zone,
  add column if not exists lock_mode text;

-- 2. Backfill existing chores safely using created_at
update public.chores
set
  scheduled_at = coalesce(scheduled_at, created_at, timezone('utc'::text, now())),
  lock_at      = coalesce(lock_at, scheduled_at, created_at, timezone('utc'::text, now())),
  lock_mode    = coalesce(lock_mode, 'immediate')
where scheduled_at is null
   or lock_at is null
   or lock_mode is null;

-- 3. Enforce defaults and NOT NULL guarantees
alter table public.chores
  alter column scheduled_at set default timezone('utc'::text, now()),
  alter column scheduled_at set not null,
  alter column lock_at set default timezone('utc'::text, now()),
  alter column lock_at set not null,
  alter column lock_mode set default 'immediate',
  alter column lock_mode set not null;

-- 4. Validate lock_mode enum values and temporal ordering (idempotent)
alter table public.chores
  drop constraint if exists chores_lock_mode_chk;

alter table public.chores
  add constraint chores_lock_mode_chk
  check (lock_mode in ('immediate', 'offset_30m', 'offset_1h', 'offset_2h', 'custom'));

alter table public.chores
  drop constraint if exists chores_lock_after_schedule_chk;

alter table public.chores
  add constraint chores_lock_after_schedule_chk
  check (lock_at >= scheduled_at);

-- 5. Indexes for household calendar scheduling and pending lock evaluation
create index if not exists idx_chores_household_scheduled
  on public.chores (household_id, scheduled_at desc);

create index if not exists idx_chores_pending_lock_at
  on public.chores (assigned_child_id, lock_at)
  where status in ('pending', 'rejected');

-- 6. Immediate device lock sync when a 'Right Now' ('immediate') chore is inserted
create or replace function public.sync_immediate_chore_device_lock()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.lock_mode = 'immediate' and new.status = 'pending' then
    update public.devices
      set lock_status = 'locked',
          last_seen = timezone('utc'::text, now())
      where child_id = new.assigned_child_id;
  end if;
  return new;
end;
$$;

drop trigger if exists on_chore_created_immediate_lock on public.chores;
create trigger on_chore_created_immediate_lock
  after insert on public.chores
  for each row execute function public.sync_immediate_chore_device_lock();

-- 7. Confirm fail-closed RLS remains enabled on public.chores and public.devices
alter table public.chores enable row level security;
alter table public.devices enable row level security;

-- ================================================================
-- CHORPY INCREMENTAL MIGRATION: FAIL-CLOSED CHORE EDIT RLS & UPDATE SYNC
-- Idempotent: Safe to paste and re-run in the Supabase SQL Editor.
-- ================================================================

-- 1. Role lookup helper (prevents RLS self-recursion on public.profiles)
create or replace function public.get_my_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role
  from public.profiles
  where id = auth.uid()
  limit 1;
$$;

revoke all on function public.get_my_role() from public;
grant execute on function public.get_my_role() to authenticated;

-- 2. BEFORE UPDATE guard: stamps updated_at, freezes household_id,
--    and prevents children from editing chore details (proof submission only)
create or replace function public.enforce_chore_update_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text;
begin
  new.updated_at := timezone('utc'::text, now());

  if new.household_id is distinct from old.household_id then
    raise exception 'Chore household cannot be changed.';
  end if;

  if auth.uid() is not null then
    v_role := public.get_my_role();
    if v_role is distinct from 'parent' then
      if new.title is distinct from old.title
        or new.description is distinct from old.description
        or new.assigned_child_id is distinct from old.assigned_child_id
        or new.scheduled_at is distinct from old.scheduled_at
        or new.lock_at is distinct from old.lock_at
        or new.lock_mode is distinct from old.lock_mode
        or new.created_at is distinct from old.created_at
      then
        raise exception 'Only parents and co-parents can edit chore details.';
      end if;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists on_chore_before_update_guard on public.chores;
create trigger on_chore_before_update_guard
  before update on public.chores
  for each row execute function public.enforce_chore_update_guard();

-- 3. Extend immediate device lock sync to INSERT and relevant UPDATEs
create or replace function public.sync_immediate_chore_device_lock()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.lock_mode = 'immediate' and new.status in ('pending', 'rejected') then
    if tg_op = 'INSERT'
      or old.lock_mode is distinct from new.lock_mode
      or old.assigned_child_id is distinct from new.assigned_child_id
      or old.status is distinct from new.status
    then
      update public.devices
        set lock_status = 'locked',
            last_seen = timezone('utc'::text, now())
        where child_id = new.assigned_child_id;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists on_chore_created_immediate_lock on public.chores;
drop trigger if exists on_chore_synced_immediate_lock on public.chores;
create trigger on_chore_synced_immediate_lock
  after insert or update of lock_mode, assigned_child_id, status on public.chores
  for each row execute function public.sync_immediate_chore_device_lock();

-- 4. Fail-closed household-scoped & role-scoped RLS on public.chores
alter table public.chores enable row level security;

drop policy if exists "Allow users to read household chores" on public.chores;
drop policy if exists "Allow household members to read household chores" on public.chores;
create policy "Allow household members to read household chores"
  on public.chores for select
  to authenticated
  using (
    household_id is not null
    and household_id = public.get_my_household_id()
    and (
      public.get_my_role() = 'parent'
      or assigned_child_id = auth.uid()
    )
  );

drop policy if exists "Allow users to insert chores" on public.chores;
drop policy if exists "Allow household parents to insert chores" on public.chores;
create policy "Allow household parents to insert chores"
  on public.chores for insert
  to authenticated
  with check (
    public.get_my_role() = 'parent'
    and household_id = public.get_my_household_id()
    and exists (
      select 1
      from public.profiles p
      where p.id = assigned_child_id
        and p.household_id = public.get_my_household_id()
        and p.role = 'child'
    )
  );

drop policy if exists "Allow users to update chores" on public.chores;
drop policy if exists "Allow household parents to update chores" on public.chores;
create policy "Allow household parents to update chores"
  on public.chores for update
  to authenticated
  using (
    public.get_my_role() = 'parent'
    and household_id = public.get_my_household_id()
  )
  with check (
    public.get_my_role() = 'parent'
    and household_id = public.get_my_household_id()
    and exists (
      select 1
      from public.profiles p
      where p.id = assigned_child_id
        and p.household_id = public.get_my_household_id()
        and p.role = 'child'
    )
  );

drop policy if exists "Allow assigned child to submit chore proof" on public.chores;
create policy "Allow assigned child to submit chore proof"
  on public.chores for update
  to authenticated
  using (
    public.get_my_role() = 'child'
    and household_id = public.get_my_household_id()
    and assigned_child_id = auth.uid()
    and status in ('pending', 'rejected')
  )
  with check (
    public.get_my_role() = 'child'
    and household_id = public.get_my_household_id()
    and assigned_child_id = auth.uid()
    and status = 'awaiting_approval'
    and proof_image_url is not null
  );

-- 5. Fail-closed household-scoped RLS on public.devices
alter table public.devices enable row level security;

drop policy if exists "Allow authenticated users to read devices" on public.devices;
drop policy if exists "Allow household members to read devices" on public.devices;
create policy "Allow household members to read devices"
  on public.devices for select
  to authenticated
  using (
    child_id = auth.uid()
    or (
      public.get_my_role() = 'parent'
      and exists (
        select 1
        from public.profiles p
        where p.id = child_id
          and p.household_id = public.get_my_household_id()
      )
    )
  );

drop policy if exists "Allow authenticated users to register devices" on public.devices;
drop policy if exists "Allow child to register own device" on public.devices;
create policy "Allow child to register own device"
  on public.devices for insert
  to authenticated
  with check (child_id = auth.uid());

drop policy if exists "Allow authenticated users to update devices" on public.devices;
drop policy if exists "Allow child or household parent to update devices" on public.devices;
create policy "Allow child or household parent to update devices"
  on public.devices for update
  to authenticated
  using (
    child_id = auth.uid()
    or (
      public.get_my_role() = 'parent'
      and exists (
        select 1
        from public.profiles p
        where p.id = child_id
          and p.household_id = public.get_my_household_id()
      )
    )
  )
  with check (
    child_id = auth.uid()
    or (
      public.get_my_role() = 'parent'
      and exists (
        select 1
        from public.profiles p
        where p.id = child_id
          and p.household_id = public.get_my_household_id()
      )
    )
  );

-- ================================================================
-- CHORPY INCREMENTAL MIGRATION: SCREEN TIME SUMMARIES SYNC & RLS
-- Idempotent: Safe to paste and re-run in the Supabase SQL Editor.
-- ================================================================

-- 1. Create public.screen_time_summaries for daily phone screen time tracking
create table if not exists public.screen_time_summaries (
    id uuid primary key default uuid_generate_v4(),
    household_id uuid not null references public.households(id) on delete cascade,
    user_id uuid not null references public.profiles(id) on delete cascade,
    summary_date date not null default (timezone('utc'::text, now()))::date,
    total_minutes integer not null default 0 check (total_minutes >= 0 and total_minutes <= 1440),
    daily_limit_minutes integer not null default 120 check (daily_limit_minutes >= 15 and daily_limit_minutes <= 1440),
    segments jsonb not null default '[]'::jsonb check (jsonb_typeof(segments) = 'array'),
    platform text not null default 'unknown' check (platform in ('ios', 'android', 'web', 'unknown')),
    source text not null default 'expo-screen-time',
    created_at timestamp with time zone not null default timezone('utc'::text, now()),
    updated_at timestamp with time zone not null default timezone('utc'::text, now()),
    constraint screen_time_summaries_user_date_uidx unique (user_id, summary_date)
);

create index if not exists idx_screen_time_summaries_household_date
  on public.screen_time_summaries (household_id, summary_date desc, updated_at desc);

-- 2. BEFORE INSERT OR UPDATE guard: freezes immutable keys, clamps durations,
--    and prevents parents from overwriting another member's raw usage payload
create or replace function public.enforce_screen_time_summary_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.total_minutes := greatest(0, least(1440, coalesce(new.total_minutes, 0)));
  new.daily_limit_minutes := greatest(15, least(1440, coalesce(new.daily_limit_minutes, 120)));

  if tg_op = 'INSERT' then
    new.created_at := timezone('utc'::text, now());
    new.updated_at := timezone('utc'::text, now());
    return new;
  end if;

  new.updated_at := timezone('utc'::text, now());
  if new.household_id is distinct from old.household_id then
    raise exception 'Screen time summary household cannot be changed.';
  end if;
  if new.user_id is distinct from old.user_id then
    raise exception 'Screen time summary owner cannot be changed.';
  end if;
  if new.summary_date is distinct from old.summary_date then
    raise exception 'Screen time summary date cannot be changed.';
  end if;
  if new.created_at is distinct from old.created_at then
    new.created_at := old.created_at;
  end if;

  if auth.uid() is not null and auth.uid() <> old.user_id then
    if public.get_my_role() is distinct from 'parent' then
      raise exception 'Only household parents can update daily screen time limits.';
    end if;
    new.total_minutes := old.total_minutes;
    new.segments := old.segments;
    new.platform := old.platform;
    new.source := old.source;
  end if;

  return new;
end;
$$;

drop trigger if exists on_screen_time_summary_guard on public.screen_time_summaries;
create trigger on_screen_time_summary_guard
  before insert or update on public.screen_time_summaries
  for each row execute function public.enforce_screen_time_summary_guard();

-- 3. Publish public.screen_time_summaries to Supabase Realtime (Idempotent)
do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'screen_time_summaries'
  ) then
    alter publication supabase_realtime add table public.screen_time_summaries;
  end if;
end;
$$;

-- 4. Fail-closed RLS on public.screen_time_summaries
alter table public.screen_time_summaries enable row level security;

drop policy if exists "Allow household parents or owner to read screen time summaries" on public.screen_time_summaries;
create policy "Allow household parents or owner to read screen time summaries"
  on public.screen_time_summaries for select
  to authenticated
  using (
    user_id = auth.uid()
    or (
      household_id is not null
      and household_id = public.get_my_household_id()
      and public.get_my_role() = 'parent'
    )
  );

drop policy if exists "Allow user to insert own screen time summary" on public.screen_time_summaries;
create policy "Allow user to insert own screen time summary"
  on public.screen_time_summaries for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and household_id is not null
    and household_id = public.get_my_household_id()
  );

drop policy if exists "Allow user to update own screen time summary" on public.screen_time_summaries;
create policy "Allow user to update own screen time summary"
  on public.screen_time_summaries for update
  to authenticated
  using (
    user_id = auth.uid()
    and household_id = public.get_my_household_id()
  )
  with check (
    user_id = auth.uid()
    and household_id = public.get_my_household_id()
  );

drop policy if exists "Allow household parent to update child screen time limit" on public.screen_time_summaries;
create policy "Allow household parent to update child screen time limit"
  on public.screen_time_summaries for update
  to authenticated
  using (
    public.get_my_role() = 'parent'
    and household_id is not null
    and household_id = public.get_my_household_id()
  )
  with check (
    public.get_my_role() = 'parent'
    and household_id is not null
    and household_id = public.get_my_household_id()
  );

-- ================================================================
-- CHORPY INCREMENTAL MIGRATION: CHORE PHOTO PROOFS BUCKET & 3-HOUR TTL
-- Idempotent: Safe to paste and re-run in the Supabase SQL Editor.
-- ================================================================

-- 1. Track upload & 3-hour expiration timestamps on public.chores
alter table public.chores
  add column if not exists proof_uploaded_at timestamp with time zone,
  add column if not exists proof_expires_at timestamp with time zone;

-- 2. Update enforce_chore_update_guard() so proof timestamps auto-stamp a 3-hour TTL
--    whenever proof_image_url is set or replaced, and clear when proof_image_url is NULL
create or replace function public.enforce_chore_update_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text;
begin
  new.updated_at := timezone('utc'::text, now());

  if new.household_id is distinct from old.household_id then
    raise exception 'Chore household cannot be changed.';
  end if;

  if new.proof_image_url is null or trim(new.proof_image_url) = '' then
    new.proof_image_url := null;
    new.proof_uploaded_at := null;
    new.proof_expires_at := null;
  elsif new.proof_image_url is distinct from old.proof_image_url then
    new.proof_uploaded_at := timezone('utc'::text, now());
    new.proof_expires_at := timezone('utc'::text, now()) + interval '3 hours';
  end if;

  if auth.uid() is not null then
    v_role := public.get_my_role();
    if v_role is distinct from 'parent' then
      if new.title is distinct from old.title
        or new.description is distinct from old.description
        or new.assigned_child_id is distinct from old.assigned_child_id
        or new.scheduled_at is distinct from old.scheduled_at
        or new.lock_at is distinct from old.lock_at
        or new.lock_mode is distinct from old.lock_mode
        or new.created_at is distinct from old.created_at
      then
        raise exception 'Only parents and co-parents can edit chore details.';
      end if;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists on_chore_before_update_guard on public.chores;
create trigger on_chore_before_update_guard
  before update on public.chores
  for each row execute function public.enforce_chore_update_guard();

-- 3. Create private 'chore-proofs' Storage bucket (5 MB max, JPEG/PNG/WebP only)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'chore-proofs',
  'chore-proofs',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- 4. Household-scoped Storage RLS policies on storage.objects for 'chore-proofs'
--    Expected object path format: <household_id>/<chore_id>/<filename>
drop policy if exists "Allow household members to read chore proofs" on storage.objects;
create policy "Allow household members to read chore proofs"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'chore-proofs'
    and (storage.foldername(name))[1] = public.get_my_household_id()::text
    and (
      public.get_my_role() = 'parent'
      or exists (
        select 1
        from public.chores c
        where c.id::text = (storage.foldername(name))[2]
          and c.household_id = public.get_my_household_id()
          and c.assigned_child_id = auth.uid()
      )
    )
  );

drop policy if exists "Allow assigned child to upload chore proofs" on storage.objects;
create policy "Allow assigned child to upload chore proofs"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'chore-proofs'
    and (storage.foldername(name))[1] = public.get_my_household_id()::text
    and exists (
      select 1
      from public.chores c
      where c.id::text = (storage.foldername(name))[2]
        and c.household_id = public.get_my_household_id()
        and c.assigned_child_id = auth.uid()
        and c.status in ('pending', 'rejected')
    )
  );

drop policy if exists "Allow household parent or uploader to delete chore proofs" on storage.objects;
create policy "Allow household parent or uploader to delete chore proofs"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'chore-proofs'
    and (storage.foldername(name))[1] = public.get_my_household_id()::text
    and (
      public.get_my_role() = 'parent'
      or owner = auth.uid()
    )
  );

-- 5. 3-Hour Proof Expiration Cleanup Function & Safe pg_cron Schedule
--    Note: Supabase blocks raw SQL `DELETE FROM storage.objects` (which would orphan S3 blobs),
--    so SQL clears expired chore proof references after 3 hours and the mobile app / Edge Function
--    removes the corresponding Storage object via the Supabase Storage API.
create or replace function public.cleanup_expired_chore_proofs()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cleared integer;
begin
  update public.chores
    set proof_image_url = null,
        proof_uploaded_at = null,
        proof_expires_at = null
    where proof_image_url is not null
      and proof_expires_at is not null
      and proof_expires_at <= timezone('utc'::text, now());

  get diagnostics v_cleared = row_count;
  return v_cleared;
end;
$$;

revoke all on function public.cleanup_expired_chore_proofs() from public;

do $$
declare
  v_job_id bigint;
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    select jobid into v_job_id
      from cron.job
      where jobname = 'chorpy-expire-chore-proofs-3h'
      limit 1;

    if v_job_id is not null then
      perform cron.unschedule(v_job_id);
    end if;

    perform cron.schedule(
      'chorpy-expire-chore-proofs-3h',
      '*/15 * * * *',
      $cron$select public.cleanup_expired_chore_proofs();$cron$
    );
  end if;
exception
  when others then
    raise notice 'Skipping pg_cron schedule setup (%). Enable pg_cron extension to run automated 15-minute cleanup.', sqlerrm;
end;
$$;

-- Optional Edge Function + pg_net Storage Blob Purge Template (uncomment if deploying an Edge Function):
-- select cron.schedule(
--   'chorpy-purge-chore-proof-blobs-3h',
--   '*/15 * * * *',
--   $$
--   select net.http_post(
--     url := 'https://<YOUR_PROJECT_REF>.supabase.co/functions/v1/cleanup-expired-chore-proofs',
--     headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer <YOUR_SERVICE_ROLE_KEY>')
--   );
--   $$
-- );


-- ================================================================
-- 6. Privilege-Escalation Guards & SECURITY DEFINER Hardening
--    (profiles/devices BEFORE UPDATE guards + search_path = public)
-- ================================================================

create or replace function public.enable_rls_on_new_tables()
returns event_trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  obj record;
begin
  for obj in select * from pg_event_trigger_ddl_commands() where command_tag in ('CREATE TABLE', 'CREATE TABLE AS')
  loop
    if obj.schema_name = 'public' then
      execute format('alter table %s enable row level security;', obj.object_identity);
    end if;
  end loop;
end;
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, phone_number, date_of_birth, age, role)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', 'User'),
    new.raw_user_meta_data->>'phone_number',
    (new.raw_user_meta_data->>'date_of_birth')::date,
    (new.raw_user_meta_data->>'age')::integer,
    coalesce(new.raw_user_meta_data->>'role', 'child')
  );
  return new;
end;
$$;

create or replace function public.enforce_profile_update_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null then
    if new.id is distinct from old.id then
      raise exception 'Profile ID cannot be changed.';
    end if;
    if new.email is distinct from old.email then
      raise exception 'Profile email cannot be changed directly.';
    end if;
    if new.role is distinct from old.role then
      raise exception 'Profile role cannot be changed directly.';
    end if;
    if new.created_at is distinct from old.created_at then
      raise exception 'Profile creation timestamp cannot be changed.';
    end if;
    if new.household_id is distinct from old.household_id
      and current_setting('chorpy.allow_profile_household_mutation', true) is distinct from 'on'
    then
      raise exception 'Household membership must be updated through a valid household RPC.';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists on_profile_before_update_guard on public.profiles;
create trigger on_profile_before_update_guard
  before update on public.profiles
  for each row execute function public.enforce_profile_update_guard();

create or replace function public.create_household_with_pin(p_name text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_role text;
  v_name text;
  v_pin varchar(6);
  v_now timestamp with time zone;
  v_expires timestamp with time zone;
  v_household public.households%rowtype;
begin
  v_uid := auth.uid();
  if v_uid is null then
    raise exception 'Authentication required.';
  end if;

  select role
    into v_role
    from public.profiles
    where id = v_uid;

  if v_role is distinct from 'parent' then
    raise exception 'Only parent accounts can create a household.';
  end if;

  v_name := trim(coalesce(p_name, ''));
  if v_name = '' then
    raise exception 'Household name is required.';
  end if;

  v_pin := public.allocate_household_pin();
  v_now := now();
  v_expires := v_now + interval '30 minutes';

  insert into public.households (name, pairing_pin, pin_expires_at)
  values (v_name, v_pin, v_expires)
  returning * into v_household;

  perform set_config('chorpy.allow_profile_household_mutation', 'on', true);
  update public.profiles
    set household_id = v_household.id
    where id = v_uid;
  perform set_config('chorpy.allow_profile_household_mutation', 'off', true);

  return jsonb_build_object(
    'id', v_household.id,
    'name', v_household.name,
    'pairing_pin', v_household.pairing_pin,
    'pin_expires_at', v_household.pin_expires_at,
    'created_at', v_household.created_at,
    'server_now', v_now
  );
end;
$$;

create or replace function public.join_household_with_pin(p_pin text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_role text;
  v_pin text;
  v_household public.households%rowtype;
begin
  v_uid := auth.uid();
  if v_uid is null then
    raise exception 'Authentication required.';
  end if;

  v_pin := trim(coalesce(p_pin, ''));
  if v_pin !~ '^\d{6}$' then
    raise exception 'Invalid or expired Family PIN.';
  end if;

  select *
    into v_household
    from public.households
    where pairing_pin = v_pin
      and pin_expires_at > now()
    limit 1;

  if not found then
    raise exception 'Invalid or expired Family PIN.';
  end if;

  select role
    into v_role
    from public.profiles
    where id = v_uid;

  perform set_config('chorpy.allow_profile_household_mutation', 'on', true);
  update public.profiles
    set household_id = v_household.id
    where id = v_uid;
  perform set_config('chorpy.allow_profile_household_mutation', 'off', true);

  return jsonb_build_object(
    'id', v_household.id,
    'name', v_household.name,
    'pairing_pin', case when v_role = 'parent' then v_household.pairing_pin else null end,
    'pin_expires_at', case when v_role = 'parent' then v_household.pin_expires_at else null end,
    'created_at', v_household.created_at,
    'server_now', now()
  );
end;
$$;

drop policy if exists "Allow users to update their own profile" on public.profiles;
create policy "Allow users to update their own profile"
  on public.profiles for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

create or replace function public.enforce_device_update_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null then
    if new.id is distinct from old.id then
      raise exception 'Device ID cannot be changed.';
    end if;
    if new.child_id is distinct from old.child_id then
      raise exception 'Device owner cannot be changed.';
    end if;
    if public.get_my_role() is distinct from 'parent'
      and new.lock_status is distinct from old.lock_status
      and new.lock_status <> 'locked'
    then
      raise exception 'Only household parents can unlock a child device.';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists on_device_before_update_guard on public.devices;
create trigger on_device_before_update_guard
  before update on public.devices
  for each row execute function public.enforce_device_update_guard();


-- ================================================================
-- 7. Atomic Device Unlock on Chore Approval
-- ================================================================

create or replace function public.sync_chore_approval_device_unlock()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'approved' and old.status is distinct from 'approved' then
    if not exists (
      select 1
      from public.chores c
      where c.assigned_child_id = new.assigned_child_id
        and c.id <> new.id
        and c.status in ('pending', 'rejected', 'awaiting_approval')
        and (
          c.lock_mode = 'immediate'
          or c.lock_at <= timezone('utc'::text, now())
        )
    ) then
      update public.devices
        set lock_status = 'unlocked',
            last_seen = timezone('utc'::text, now())
        where child_id = new.assigned_child_id
          and lock_status = 'locked';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists on_chore_approved_device_unlock on public.chores;
create trigger on_chore_approved_device_unlock
  after update of status on public.chores
  for each row execute function public.sync_chore_approval_device_unlock();


-- ================================================================
-- 8. PIN Brute-Force Rate Limiting (5 Attempts / 60s Lockout)
-- ================================================================

create table if not exists public.pin_verification_attempts (
  bucket_key text primary key,
  failed_attempts integer not null default 0,
  locked_until timestamp with time zone,
  updated_at timestamp with time zone not null default timezone('utc'::text, now())
);

alter table public.pin_verification_attempts enable row level security;

create or replace function public.get_pin_rate_limit_bucket()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_headers jsonb;
  v_ip text;
begin
  v_uid := auth.uid();
  if v_uid is not null then
    return 'uid:' || v_uid::text;
  end if;

  begin
    v_headers := coalesce(nullif(current_setting('request.headers', true), '')::jsonb, '{}'::jsonb);
  exception when others then
    v_headers := '{}'::jsonb;
  end;

  v_ip := coalesce(
    nullif(trim(split_part(coalesce(v_headers->>'x-forwarded-for', ''), ',', 1)), ''),
    nullif(trim(coalesce(v_headers->>'cf-connecting-ip', '')), ''),
    nullif(trim(coalesce(v_headers->>'x-real-ip', '')), ''),
    'anon'
  );
  return 'ip:' || v_ip;
end;
$$;

revoke all on function public.get_pin_rate_limit_bucket() from public;
revoke all on function public.get_pin_rate_limit_bucket() from anon, authenticated;

create or replace function public.record_pin_failure(p_bucket text)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_attempts integer;
begin
  insert into public.pin_verification_attempts (bucket_key, failed_attempts, locked_until, updated_at)
  values (p_bucket, 1, null, now())
  on conflict (bucket_key) do update
    set failed_attempts = case
          when public.pin_verification_attempts.locked_until is not null
            and public.pin_verification_attempts.locked_until <= now()
            then 1
          when public.pin_verification_attempts.updated_at < now() - interval '15 minutes'
            then 1
          else public.pin_verification_attempts.failed_attempts + 1
        end,
        locked_until = case
          when (
            case
              when public.pin_verification_attempts.locked_until is not null
                and public.pin_verification_attempts.locked_until <= now()
                then 1
              when public.pin_verification_attempts.updated_at < now() - interval '15 minutes'
                then 1
              else public.pin_verification_attempts.failed_attempts + 1
            end
          ) >= 5
            then now() + interval '60 seconds'
          else null
        end,
        updated_at = now()
  returning failed_attempts into v_attempts;

  return v_attempts;
end;
$$;

revoke all on function public.record_pin_failure(text) from public;
revoke all on function public.record_pin_failure(text) from anon, authenticated;

create or replace function public.verify_household_pin(p_pin text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_pin text;
  v_bucket text;
  v_locked_until timestamp with time zone;
  v_wait integer;
  v_valid boolean;
begin
  v_bucket := public.get_pin_rate_limit_bucket();
  select locked_until
    into v_locked_until
    from public.pin_verification_attempts
    where bucket_key = v_bucket;

  if v_locked_until is not null and v_locked_until > now() then
    v_wait := greatest(1, ceil(extract(epoch from (v_locked_until - now())))::integer);
    raise exception 'Too many failed PIN attempts. Try again in % seconds.', v_wait;
  end if;

  v_pin := trim(coalesce(p_pin, ''));
  v_valid := v_pin ~ '^\d{6}$' and exists (
    select 1
      from public.households
      where pairing_pin = v_pin
        and pin_expires_at > now()
  );

  if v_valid then
    delete from public.pin_verification_attempts where bucket_key = v_bucket;
    return true;
  end if;

  perform public.record_pin_failure(v_bucket);
  return false;
end;
$$;

create or replace function public.join_household_with_pin(p_pin text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_role text;
  v_pin text;
  v_bucket text;
  v_locked_until timestamp with time zone;
  v_wait integer;
  v_attempts integer;
  v_household public.households%rowtype;
begin
  v_uid := auth.uid();
  if v_uid is null then
    raise exception 'Authentication required.';
  end if;

  v_bucket := public.get_pin_rate_limit_bucket();
  select locked_until
    into v_locked_until
    from public.pin_verification_attempts
    where bucket_key = v_bucket;

  if v_locked_until is not null and v_locked_until > now() then
    v_wait := greatest(1, ceil(extract(epoch from (v_locked_until - now())))::integer);
    raise exception 'Too many failed PIN attempts. Try again in % seconds.', v_wait;
  end if;

  v_pin := trim(coalesce(p_pin, ''));
  if v_pin !~ '^\d{6}$' then
    v_attempts := public.record_pin_failure(v_bucket);
    if v_attempts >= 5 then
      return jsonb_build_object(
        'error', 'Too many failed PIN attempts. Try again in 60 seconds.',
        'retry_after_seconds', 60
      );
    end if;
    return jsonb_build_object(
      'error', 'Invalid or expired Family PIN.',
      'remaining_attempts', 5 - v_attempts
    );
  end if;

  select *
    into v_household
    from public.households
    where pairing_pin = v_pin
      and pin_expires_at > now()
    limit 1;

  if not found then
    v_attempts := public.record_pin_failure(v_bucket);
    if v_attempts >= 5 then
      return jsonb_build_object(
        'error', 'Too many failed PIN attempts. Try again in 60 seconds.',
        'retry_after_seconds', 60
      );
    end if;
    return jsonb_build_object(
      'error', 'Invalid or expired Family PIN.',
      'remaining_attempts', 5 - v_attempts
    );
  end if;

  delete from public.pin_verification_attempts where bucket_key = v_bucket;

  select role
    into v_role
    from public.profiles
    where id = v_uid;

  perform set_config('chorpy.allow_profile_household_mutation', 'on', true);
  update public.profiles
    set household_id = v_household.id
    where id = v_uid;
  perform set_config('chorpy.allow_profile_household_mutation', 'off', true);

  return jsonb_build_object(
    'id', v_household.id,
    'name', v_household.name,
    'pairing_pin', case when v_role = 'parent' then v_household.pairing_pin else null end,
    'pin_expires_at', case when v_role = 'parent' then v_household.pin_expires_at else null end,
    'created_at', v_household.created_at,
    'server_now', now()
  );
end;
$$;


-- ================================================================
-- 9. Allow Household Parent to Insert Child Screen Time Limit
-- ================================================================

drop policy if exists "Allow household parent to insert child screen time limit" on public.screen_time_summaries;
create policy "Allow household parent to insert child screen time limit"
  on public.screen_time_summaries for insert
  to authenticated
  with check (
    public.get_my_role() = 'parent'
    and household_id is not null
    and household_id = public.get_my_household_id()
    and exists (
      select 1
      from public.profiles p
      where p.id = user_id
        and p.household_id = public.get_my_household_id()
        and p.role = 'child'
    )
  );


-- ================================================================
-- 10. Chore Rejection Reason Column & Guard
-- ================================================================

alter table public.chores
  add column if not exists rejection_reason text;

create or replace function public.enforce_chore_update_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text;
begin
  new.updated_at := timezone('utc'::text, now());

  if new.household_id is distinct from old.household_id then
    raise exception 'Chore household cannot be changed.';
  end if;

  if new.proof_image_url is null or trim(new.proof_image_url) = '' then
    new.proof_image_url := null;
    new.proof_uploaded_at := null;
    new.proof_expires_at := null;
  elsif new.proof_image_url is distinct from old.proof_image_url then
    new.proof_uploaded_at := timezone('utc'::text, now());
    new.proof_expires_at := timezone('utc'::text, now()) + interval '3 hours';
  end if;

  if auth.uid() is not null then
    v_role := public.get_my_role();
    if v_role is distinct from 'parent' then
      if new.title is distinct from old.title
        or new.description is distinct from old.description
        or new.assigned_child_id is distinct from old.assigned_child_id
        or new.scheduled_at is distinct from old.scheduled_at
        or new.lock_at is distinct from old.lock_at
        or new.lock_mode is distinct from old.lock_mode
        or new.rejection_reason is distinct from old.rejection_reason
        or new.created_at is distinct from old.created_at
      then
        raise exception 'Only parents and co-parents can edit chore details.';
      end if;
    end if;
  end if;

  if new.status = 'rejected' then
    new.rejection_reason := nullif(left(trim(coalesce(new.rejection_reason, '')), 200), '');
  elsif new.status in ('approved', 'awaiting_approval') then
    new.rejection_reason := null;
  end if;

  return new;
end;
$$;


-- ================================================================
-- 11. Parent Chore Delete RLS & Atomic Device Unlock on Delete
-- ================================================================

create or replace function public.sync_chore_delete_device_unlock()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1
    from public.chores c
    where c.assigned_child_id = old.assigned_child_id
      and c.status in ('pending', 'rejected', 'awaiting_approval')
      and (
        c.lock_mode = 'immediate'
        or c.lock_at <= timezone('utc'::text, now())
      )
  ) then
    update public.devices
      set lock_status = 'unlocked',
          last_seen = timezone('utc'::text, now())
      where child_id = old.assigned_child_id
        and lock_status = 'locked';
  end if;
  return old;
end;
$$;

drop trigger if exists on_chore_deleted_device_unlock on public.chores;
create trigger on_chore_deleted_device_unlock
  after delete on public.chores
  for each row execute function public.sync_chore_delete_device_unlock();

drop policy if exists "Allow household parents to delete chores" on public.chores;
create policy "Allow household parents to delete chores"
  on public.chores for delete
  to authenticated
  using (
    public.get_my_role() = 'parent'
    and household_id is not null
    and household_id = public.get_my_household_id()
  );


-- ================================================================
-- 12. Household Geofence, Chore Proof GPS & Panic Alerts
-- ================================================================

alter table public.households
  add column if not exists latitude double precision,
  add column if not exists longitude double precision,
  add column if not exists geofence_radius_meters integer not null default 150;

alter table public.chores
  add column if not exists submission_lat double precision,
  add column if not exists submission_lng double precision,
  add column if not exists is_within_geofence boolean;

create or replace function public.enforce_chore_update_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text;
begin
  new.updated_at := timezone('utc'::text, now());

  if new.household_id is distinct from old.household_id then
    raise exception 'Chore household cannot be changed.';
  end if;

  if new.proof_image_url is null or trim(new.proof_image_url) = '' then
    new.proof_image_url := null;
    new.proof_uploaded_at := null;
    new.proof_expires_at := null;
    new.submission_lat := null;
    new.submission_lng := null;
    new.is_within_geofence := null;
  elsif new.proof_image_url is distinct from old.proof_image_url then
    new.proof_uploaded_at := timezone('utc'::text, now());
    new.proof_expires_at := timezone('utc'::text, now()) + interval '3 hours';
  end if;

  if auth.uid() is not null then
    v_role := public.get_my_role();
    if v_role is distinct from 'parent' then
      if new.title is distinct from old.title
        or new.description is distinct from old.description
        or new.assigned_child_id is distinct from old.assigned_child_id
        or new.scheduled_at is distinct from old.scheduled_at
        or new.lock_at is distinct from old.lock_at
        or new.lock_mode is distinct from old.lock_mode
        or new.rejection_reason is distinct from old.rejection_reason
        or new.created_at is distinct from old.created_at
      then
        raise exception 'Only parents and co-parents can edit chore details.';
      end if;
    end if;
  end if;

  if new.status = 'rejected' then
    new.rejection_reason := nullif(left(trim(coalesce(new.rejection_reason, '')), 200), '');
  elsif new.status in ('approved', 'awaiting_approval') then
    new.rejection_reason := null;
  end if;

  return new;
end;
$$;

create or replace function public.get_my_household()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_role text;
  v_household_id uuid;
  v_household public.households%rowtype;
begin
  v_uid := auth.uid();
  if v_uid is null then
    raise exception 'Authentication required.';
  end if;

  select role, household_id
    into v_role, v_household_id
    from public.profiles
    where id = v_uid;

  if v_household_id is null then
    return null;
  end if;

  select *
    into v_household
    from public.households
    where id = v_household_id;

  if not found then
    return null;
  end if;

  return jsonb_build_object(
    'id', v_household.id,
    'name', v_household.name,
    'pairing_pin', case when v_role = 'parent' then v_household.pairing_pin else null end,
    'pin_expires_at', case when v_role = 'parent' then v_household.pin_expires_at else null end,
    'latitude', v_household.latitude,
    'longitude', v_household.longitude,
    'geofence_radius_meters', v_household.geofence_radius_meters,
    'created_at', v_household.created_at,
    'server_now', now()
  );
end;
$$;

create or replace function public.update_household_location(
  p_latitude double precision,
  p_longitude double precision,
  p_radius_meters integer default 150
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_role text;
  v_household_id uuid;
  v_radius integer;
  v_household public.households%rowtype;
begin
  v_uid := auth.uid();
  if v_uid is null then
    raise exception 'Authentication required.';
  end if;

  select role, household_id
    into v_role, v_household_id
    from public.profiles
    where id = v_uid;

  if v_role is distinct from 'parent' then
    raise exception 'Only parent accounts can update household location.';
  end if;

  if v_household_id is null then
    raise exception 'No household is linked to your profile.';
  end if;

  if p_latitude is null or p_latitude < -90 or p_latitude > 90
    or p_longitude is null or p_longitude < -180 or p_longitude > 180 then
    raise exception 'Invalid coordinates.';
  end if;

  v_radius := greatest(50, least(2000, coalesce(p_radius_meters, 150)));

  update public.households
    set latitude = p_latitude,
        longitude = p_longitude,
        geofence_radius_meters = v_radius
    where id = v_household_id
    returning * into v_household;

  return jsonb_build_object(
    'id', v_household.id,
    'name', v_household.name,
    'pairing_pin', v_household.pairing_pin,
    'pin_expires_at', v_household.pin_expires_at,
    'latitude', v_household.latitude,
    'longitude', v_household.longitude,
    'geofence_radius_meters', v_household.geofence_radius_meters,
    'created_at', v_household.created_at,
    'server_now', now()
  );
end;
$$;

revoke all on function public.update_household_location(double precision, double precision, integer) from public;
grant execute on function public.update_household_location(double precision, double precision, integer) to authenticated;

create table if not exists public.panic_alerts (
    id uuid primary key default uuid_generate_v4(),
    household_id uuid not null references public.households(id) on delete cascade,
    child_id uuid not null references public.profiles(id) on delete cascade,
    child_name text not null,
    dialed_number text not null,
    latitude double precision,
    longitude double precision,
    accuracy_meters double precision,
    acknowledged_at timestamp with time zone,
    created_at timestamp with time zone not null default timezone('utc'::text, now())
);

create index if not exists idx_panic_alerts_household_created
  on public.panic_alerts (household_id, created_at desc);

alter table public.panic_alerts enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'panic_alerts'
  ) then
    alter publication supabase_realtime add table public.panic_alerts;
  end if;
end $$;

drop policy if exists "Allow household member to insert own panic alert" on public.panic_alerts;
create policy "Allow household member to insert own panic alert"
  on public.panic_alerts for insert
  to authenticated
  with check (
    child_id = auth.uid()
    and household_id is not null
    and household_id = public.get_my_household_id()
  );

drop policy if exists "Allow household members to read panic alerts" on public.panic_alerts;
create policy "Allow household members to read panic alerts"
  on public.panic_alerts for select
  to authenticated
  using (
    household_id is not null
    and household_id = public.get_my_household_id()
  );

drop policy if exists "Allow household parent to acknowledge panic alerts" on public.panic_alerts;
create policy "Allow household parent to acknowledge panic alerts"
  on public.panic_alerts for update
  to authenticated
  using (
    public.get_my_role() = 'parent'
    and household_id = public.get_my_household_id()
  )
  with check (
    public.get_my_role() = 'parent'
    and household_id = public.get_my_household_id()
  );


-- ================================================================
-- 13. Four-Tier RBAC, Dual-PIN Federation & Household Owner
-- ================================================================

alter table public.households
  add column if not exists owner_id uuid references public.profiles(id) on delete set null,
  add column if not exists guardian_pin varchar(6) unique,
  add column if not exists guardian_pin_expires_at timestamp with time zone;

create index if not exists idx_households_active_guardian_pin
  on public.households (guardian_pin)
  where guardian_pin is not null;

alter table public.profiles
  drop constraint if exists profiles_role_check;
alter table public.profiles
  add constraint profiles_role_check check (role in ('parent', 'co_parent', 'caregiver', 'child'));

create or replace function public.is_my_role_guardian()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.get_my_role() in ('parent', 'co_parent', 'caregiver'), false);
$$;

revoke all on function public.is_my_role_guardian() from public;
grant execute on function public.is_my_role_guardian() to authenticated;

create or replace function public.is_parent_or_coparent()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.get_my_role() in ('parent', 'co_parent'), false);
$$;

revoke all on function public.is_parent_or_coparent() from public;
grant execute on function public.is_parent_or_coparent() to authenticated;

create or replace function public.enforce_profile_update_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null then
    if new.id is distinct from old.id then
      raise exception 'Profile ID cannot be changed.';
    end if;
    if new.email is distinct from old.email then
      raise exception 'Profile email cannot be changed directly.';
    end if;
    if new.role is distinct from old.role
      and current_setting('chorpy.allow_profile_household_mutation', true) is distinct from 'on'
    then
      raise exception 'Profile role cannot be changed directly.';
    end if;
    if new.created_at is distinct from old.created_at then
      raise exception 'Profile creation timestamp cannot be changed.';
    end if;
    if new.household_id is distinct from old.household_id
      and current_setting('chorpy.allow_profile_household_mutation', true) is distinct from 'on'
    then
      raise exception 'Household membership must be updated through a valid household RPC.';
    end if;
  end if;

  return new;
end;
$$;

create or replace function public.enforce_device_update_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null then
    if new.id is distinct from old.id then
      raise exception 'Device ID cannot be changed.';
    end if;
    if new.child_id is distinct from old.child_id then
      raise exception 'Device owner cannot be changed.';
    end if;
    if not public.is_my_role_guardian()
      and new.lock_status is distinct from old.lock_status
      and new.lock_status <> 'locked'
    then
      raise exception 'Only household parents can unlock a child device.';
    end if;
  end if;

  return new;
end;
$$;

create or replace function public.enforce_chore_update_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text;
begin
  new.updated_at := timezone('utc'::text, now());

  if new.household_id is distinct from old.household_id then
    raise exception 'Chore household cannot be changed.';
  end if;

  if new.proof_image_url is null or trim(new.proof_image_url) = '' then
    new.proof_image_url := null;
    new.proof_uploaded_at := null;
    new.proof_expires_at := null;
    new.submission_lat := null;
    new.submission_lng := null;
    new.is_within_geofence := null;
  elsif new.proof_image_url is distinct from old.proof_image_url then
    new.proof_uploaded_at := timezone('utc'::text, now());
    new.proof_expires_at := timezone('utc'::text, now()) + interval '3 hours';
  end if;

  if auth.uid() is not null then
    v_role := public.get_my_role();
    if v_role not in ('parent', 'co_parent') then
      if new.title is distinct from old.title
        or new.description is distinct from old.description
        or new.assigned_child_id is distinct from old.assigned_child_id
        or new.scheduled_at is distinct from old.scheduled_at
        or new.lock_at is distinct from old.lock_at
        or new.lock_mode is distinct from old.lock_mode
        or (v_role is distinct from 'caregiver' and new.rejection_reason is distinct from old.rejection_reason)
        or new.created_at is distinct from old.created_at
      then
        raise exception 'Only parents and co-parents can edit chore details.';
      end if;
    end if;
  end if;

  if new.status = 'rejected' then
    new.rejection_reason := nullif(left(trim(coalesce(new.rejection_reason, '')), 200), '');
  elsif new.status in ('approved', 'awaiting_approval') then
    new.rejection_reason := null;
  end if;

  return new;
end;
$$;

create or replace function public.enforce_screen_time_summary_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.total_minutes := greatest(0, least(1440, coalesce(new.total_minutes, 0)));
  new.daily_limit_minutes := greatest(15, least(1440, coalesce(new.daily_limit_minutes, 120)));

  if tg_op = 'INSERT' then
    new.created_at := timezone('utc'::text, now());
    new.updated_at := timezone('utc'::text, now());
    return new;
  end if;

  new.updated_at := timezone('utc'::text, now());
  if new.household_id is distinct from old.household_id then
    raise exception 'Screen time summary household cannot be changed.';
  end if;
  if new.user_id is distinct from old.user_id then
    raise exception 'Screen time summary owner cannot be changed.';
  end if;
  if new.summary_date is distinct from old.summary_date then
    raise exception 'Screen time summary date cannot be changed.';
  end if;
  if new.created_at is distinct from old.created_at then
    new.created_at := old.created_at;
  end if;

  if auth.uid() is not null and auth.uid() <> old.user_id then
    if not public.is_parent_or_coparent() then
      raise exception 'Only household parents can update daily screen time limits.';
    end if;
    new.total_minutes := old.total_minutes;
    new.segments := old.segments;
    new.platform := old.platform;
    new.source := old.source;
  end if;

  return new;
end;
$$;

create or replace function public.allocate_household_pin()
returns varchar(6)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_attempt integer;
  v_pin varchar(6);
  v_existing public.households%rowtype;
begin
  for v_attempt in 1..20 loop
    v_pin := (100000 + floor(random() * 900000)::integer)::varchar(6);

    select *
      into v_existing
      from public.households
      where pairing_pin = v_pin
         or guardian_pin = v_pin
      for update;

    if not found then
      return v_pin;
    end if;

    if v_existing.pairing_pin = v_pin and (v_existing.pin_expires_at is null or v_existing.pin_expires_at <= now()) then
      update public.households
        set pairing_pin = null,
            pin_expires_at = null
        where id = v_existing.id;
      return v_pin;
    end if;

    if v_existing.guardian_pin = v_pin and (v_existing.guardian_pin_expires_at is null or v_existing.guardian_pin_expires_at <= now()) then
      update public.households
        set guardian_pin = null,
            guardian_pin_expires_at = null
        where id = v_existing.id;
      return v_pin;
    end if;
  end loop;

  raise exception 'Unable to allocate a unique active Family PIN. Please try again.';
end;
$$;

create or replace function public.verify_household_pin(p_pin text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_pin text;
  v_bucket text;
  v_locked_until timestamp with time zone;
  v_wait integer;
  v_valid boolean;
begin
  v_bucket := public.get_pin_rate_limit_bucket();
  select locked_until
    into v_locked_until
    from public.pin_verification_attempts
    where bucket_key = v_bucket;

  if v_locked_until is not null and v_locked_until > now() then
    v_wait := greatest(1, ceil(extract(epoch from (v_locked_until - now())))::integer);
    raise exception 'Too many failed PIN attempts. Try again in % seconds.', v_wait;
  end if;

  v_pin := trim(coalesce(p_pin, ''));
  v_valid := v_pin ~ '^\d{6}$' and exists (
    select 1
      from public.households
      where (pairing_pin = v_pin and pin_expires_at > now())
         or (guardian_pin = v_pin and guardian_pin_expires_at > now())
  );

  if v_valid then
    delete from public.pin_verification_attempts where bucket_key = v_bucket;
    return true;
  end if;

  perform public.record_pin_failure(v_bucket);
  return false;
end;
$$;

create or replace function public.create_household_with_pin(p_name text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_role text;
  v_name text;
  v_pin varchar(6);
  v_guardian_pin varchar(6);
  v_now timestamp with time zone;
  v_expires timestamp with time zone;
  v_household public.households%rowtype;
begin
  v_uid := auth.uid();
  if v_uid is null then
    raise exception 'Authentication required.';
  end if;

  select role
    into v_role
    from public.profiles
    where id = v_uid;

  if v_role not in ('parent', 'co_parent') then
    raise exception 'Only parent accounts can create a household.';
  end if;

  v_name := trim(coalesce(p_name, ''));
  if v_name = '' then
    raise exception 'Household name is required.';
  end if;

  v_pin := public.allocate_household_pin();
  v_guardian_pin := public.allocate_household_pin();
  v_now := now();
  v_expires := v_now + interval '30 minutes';

  insert into public.households (owner_id, name, pairing_pin, pin_expires_at, guardian_pin, guardian_pin_expires_at)
  values (v_uid, v_name, v_pin, v_expires, v_guardian_pin, v_expires)
  returning * into v_household;

  perform set_config('chorpy.allow_profile_household_mutation', 'on', true);
  update public.profiles
    set household_id = v_household.id
    where id = v_uid;
  perform set_config('chorpy.allow_profile_household_mutation', 'off', true);

  return jsonb_build_object(
    'id', v_household.id,
    'owner_id', v_household.owner_id,
    'name', v_household.name,
    'pairing_pin', v_household.pairing_pin,
    'pin_expires_at', v_household.pin_expires_at,
    'guardian_pin', v_household.guardian_pin,
    'guardian_pin_expires_at', v_household.guardian_pin_expires_at,
    'latitude', v_household.latitude,
    'longitude', v_household.longitude,
    'geofence_radius_meters', v_household.geofence_radius_meters,
    'created_at', v_household.created_at,
    'server_now', v_now
  );
end;
$$;

create or replace function public.regenerate_household_pin()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_role text;
  v_household_id uuid;
  v_pin varchar(6);
  v_now timestamp with time zone;
  v_expires timestamp with time zone;
  v_household public.households%rowtype;
begin
  v_uid := auth.uid();
  if v_uid is null then
    raise exception 'Authentication required.';
  end if;

  select role, household_id
    into v_role, v_household_id
    from public.profiles
    where id = v_uid;

  if v_role not in ('parent', 'co_parent') then
    raise exception 'Only parent accounts can regenerate the Family PIN.';
  end if;

  if v_household_id is null then
    raise exception 'No household is linked to your profile.';
  end if;

  v_pin := public.allocate_household_pin();
  v_now := now();
  v_expires := v_now + interval '30 minutes';

  update public.households
    set pairing_pin = v_pin,
        pin_expires_at = v_expires
    where id = v_household_id
    returning * into v_household;

  if not found then
    raise exception 'Household not found.';
  end if;

  return jsonb_build_object(
    'id', v_household.id,
    'owner_id', v_household.owner_id,
    'name', v_household.name,
    'pairing_pin', v_household.pairing_pin,
    'pin_expires_at', v_household.pin_expires_at,
    'guardian_pin', v_household.guardian_pin,
    'guardian_pin_expires_at', v_household.guardian_pin_expires_at,
    'latitude', v_household.latitude,
    'longitude', v_household.longitude,
    'geofence_radius_meters', v_household.geofence_radius_meters,
    'created_at', v_household.created_at,
    'server_now', v_now
  );
end;
$$;

create or replace function public.regenerate_guardian_pin()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_role text;
  v_household_id uuid;
  v_pin varchar(6);
  v_now timestamp with time zone;
  v_expires timestamp with time zone;
  v_household public.households%rowtype;
begin
  v_uid := auth.uid();
  if v_uid is null then
    raise exception 'Authentication required.';
  end if;

  select role, household_id
    into v_role, v_household_id
    from public.profiles
    where id = v_uid;

  if v_role not in ('parent', 'co_parent') then
    raise exception 'Only parent accounts can regenerate the Guardian PIN.';
  end if;

  if v_household_id is null then
    raise exception 'No household is linked to your profile.';
  end if;

  v_pin := public.allocate_household_pin();
  v_now := now();
  v_expires := v_now + interval '30 minutes';

  update public.households
    set guardian_pin = v_pin,
        guardian_pin_expires_at = v_expires
    where id = v_household_id
    returning * into v_household;

  if not found then
    raise exception 'Household not found.';
  end if;

  return jsonb_build_object(
    'id', v_household.id,
    'owner_id', v_household.owner_id,
    'name', v_household.name,
    'pairing_pin', v_household.pairing_pin,
    'pin_expires_at', v_household.pin_expires_at,
    'guardian_pin', v_household.guardian_pin,
    'guardian_pin_expires_at', v_household.guardian_pin_expires_at,
    'latitude', v_household.latitude,
    'longitude', v_household.longitude,
    'geofence_radius_meters', v_household.geofence_radius_meters,
    'created_at', v_household.created_at,
    'server_now', v_now
  );
end;
$$;

revoke all on function public.regenerate_guardian_pin() from public;
grant execute on function public.regenerate_guardian_pin() to authenticated;

drop function if exists public.join_household_with_pin(text);
create or replace function public.join_household_with_pin(
  p_pin text,
  p_requested_role text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_role text;
  v_target_role text;
  v_pin text;
  v_bucket text;
  v_locked_until timestamp with time zone;
  v_wait integer;
  v_attempts integer;
  v_matched_guardian boolean := false;
  v_household public.households%rowtype;
begin
  v_uid := auth.uid();
  if v_uid is null then
    raise exception 'Authentication required.';
  end if;

  v_bucket := public.get_pin_rate_limit_bucket();
  select locked_until
    into v_locked_until
    from public.pin_verification_attempts
    where bucket_key = v_bucket;

  if v_locked_until is not null and v_locked_until > now() then
    v_wait := greatest(1, ceil(extract(epoch from (v_locked_until - now())))::integer);
    raise exception 'Too many failed PIN attempts. Try again in % seconds.', v_wait;
  end if;

  v_pin := trim(coalesce(p_pin, ''));
  if v_pin !~ '^\d{6}$' then
    v_attempts := public.record_pin_failure(v_bucket);
    if v_attempts >= 5 then
      return jsonb_build_object(
        'error', 'Too many failed PIN attempts. Try again in 60 seconds.',
        'retry_after_seconds', 60
      );
    end if;
    return jsonb_build_object(
      'error', 'Invalid or expired Family PIN.',
      'remaining_attempts', 5 - v_attempts
    );
  end if;

  select *
    into v_household
    from public.households
    where guardian_pin = v_pin
      and guardian_pin_expires_at > now()
    limit 1;

  if found then
    v_matched_guardian := true;
  else
    select *
      into v_household
      from public.households
      where pairing_pin = v_pin
        and pin_expires_at > now()
      limit 1;
  end if;

  if v_household.id is null then
    v_attempts := public.record_pin_failure(v_bucket);
    if v_attempts >= 5 then
      return jsonb_build_object(
        'error', 'Too many failed PIN attempts. Try again in 60 seconds.',
        'retry_after_seconds', 60
      );
    end if;
    return jsonb_build_object(
      'error', 'Invalid or expired Family PIN.',
      'remaining_attempts', 5 - v_attempts
    );
  end if;

  delete from public.pin_verification_attempts where bucket_key = v_bucket;

  select role
    into v_role
    from public.profiles
    where id = v_uid;

  if v_matched_guardian then
    v_target_role := case
      when p_requested_role in ('co_parent', 'caregiver') then p_requested_role
      else 'co_parent'
    end;
  else
    v_target_role := 'child';
  end if;

  perform set_config('chorpy.allow_profile_household_mutation', 'on', true);
  update public.profiles
    set household_id = v_household.id,
        role = v_target_role
    where id = v_uid;
  perform set_config('chorpy.allow_profile_household_mutation', 'off', true);

  return jsonb_build_object(
    'id', v_household.id,
    'owner_id', v_household.owner_id,
    'name', v_household.name,
    'pairing_pin', case when v_target_role in ('parent', 'co_parent') then v_household.pairing_pin else null end,
    'pin_expires_at', case when v_target_role in ('parent', 'co_parent') then v_household.pin_expires_at else null end,
    'guardian_pin', case when v_target_role in ('parent', 'co_parent') then v_household.guardian_pin else null end,
    'guardian_pin_expires_at', case when v_target_role in ('parent', 'co_parent') then v_household.guardian_pin_expires_at else null end,
    'latitude', v_household.latitude,
    'longitude', v_household.longitude,
    'geofence_radius_meters', v_household.geofence_radius_meters,
    'created_at', v_household.created_at,
    'server_now', now()
  );
end;
$$;

revoke all on function public.join_household_with_pin(text, text) from public;
grant execute on function public.join_household_with_pin(text, text) to authenticated;

create or replace function public.get_my_household()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_role text;
  v_household_id uuid;
  v_household public.households%rowtype;
begin
  v_uid := auth.uid();
  if v_uid is null then
    raise exception 'Authentication required.';
  end if;

  select role, household_id
    into v_role, v_household_id
    from public.profiles
    where id = v_uid;

  if v_household_id is null then
    return null;
  end if;

  select *
    into v_household
    from public.households
    where id = v_household_id;

  if not found then
    return null;
  end if;

  return jsonb_build_object(
    'id', v_household.id,
    'owner_id', v_household.owner_id,
    'name', v_household.name,
    'pairing_pin', case when v_role in ('parent', 'co_parent') then v_household.pairing_pin else null end,
    'pin_expires_at', case when v_role in ('parent', 'co_parent') then v_household.pin_expires_at else null end,
    'guardian_pin', case when v_role in ('parent', 'co_parent') then v_household.guardian_pin else null end,
    'guardian_pin_expires_at', case when v_role in ('parent', 'co_parent') then v_household.guardian_pin_expires_at else null end,
    'latitude', v_household.latitude,
    'longitude', v_household.longitude,
    'geofence_radius_meters', v_household.geofence_radius_meters,
    'created_at', v_household.created_at,
    'server_now', now()
  );
end;
$$;

create or replace function public.update_household_location(
  p_latitude double precision,
  p_longitude double precision,
  p_radius_meters integer default 150
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_role text;
  v_household_id uuid;
  v_radius integer;
  v_household public.households%rowtype;
begin
  v_uid := auth.uid();
  if v_uid is null then
    raise exception 'Authentication required.';
  end if;

  select role, household_id
    into v_role, v_household_id
    from public.profiles
    where id = v_uid;

  if v_role not in ('parent', 'co_parent') then
    raise exception 'Only parent accounts can update household location.';
  end if;

  if v_household_id is null then
    raise exception 'No household is linked to your profile.';
  end if;

  if p_latitude is null or p_latitude < -90 or p_latitude > 90
    or p_longitude is null or p_longitude < -180 or p_longitude > 180 then
    raise exception 'Invalid coordinates.';
  end if;

  v_radius := greatest(50, least(2000, coalesce(p_radius_meters, 150)));

  update public.households
    set latitude = p_latitude,
        longitude = p_longitude,
        geofence_radius_meters = v_radius
    where id = v_household_id
    returning * into v_household;

  return jsonb_build_object(
    'id', v_household.id,
    'owner_id', v_household.owner_id,
    'name', v_household.name,
    'pairing_pin', v_household.pairing_pin,
    'pin_expires_at', v_household.pin_expires_at,
    'guardian_pin', v_household.guardian_pin,
    'guardian_pin_expires_at', v_household.guardian_pin_expires_at,
    'latitude', v_household.latitude,
    'longitude', v_household.longitude,
    'geofence_radius_meters', v_household.geofence_radius_meters,
    'created_at', v_household.created_at,
    'server_now', now()
  );
end;
$$;

drop policy if exists "Allow household members to read household chores" on public.chores;
create policy "Allow household members to read household chores"
  on public.chores for select
  to authenticated
  using (
    household_id is not null
    and household_id = public.get_my_household_id()
    and (public.is_my_role_guardian() or assigned_child_id = auth.uid())
  );

drop policy if exists "Allow household parents to insert chores" on public.chores;
create policy "Allow household parents to insert chores"
  on public.chores for insert
  to authenticated
  with check (
    public.is_parent_or_coparent()
    and household_id = public.get_my_household_id()
    and exists (
      select 1 from public.profiles p
      where p.id = assigned_child_id and p.household_id = public.get_my_household_id() and p.role = 'child'
    )
  );

drop policy if exists "Allow household parents to update chores" on public.chores;
create policy "Allow household parents to update chores"
  on public.chores for update
  to authenticated
  using (public.is_my_role_guardian() and household_id = public.get_my_household_id())
  with check (
    public.is_my_role_guardian()
    and household_id = public.get_my_household_id()
    and exists (
      select 1 from public.profiles p
      where p.id = assigned_child_id and p.household_id = public.get_my_household_id() and p.role = 'child'
    )
  );

drop policy if exists "Allow household parents to delete chores" on public.chores;
create policy "Allow household parents to delete chores"
  on public.chores for delete
  to authenticated
  using (public.is_parent_or_coparent() and household_id is not null and household_id = public.get_my_household_id());

drop policy if exists "Allow household members to read devices" on public.devices;
create policy "Allow household members to read devices"
  on public.devices for select
  to authenticated
  using (
    child_id = auth.uid()
    or (public.is_my_role_guardian() and exists (
      select 1 from public.profiles p where p.id = child_id and p.household_id = public.get_my_household_id()
    ))
  );

drop policy if exists "Allow child or household parent to update devices" on public.devices;
create policy "Allow child or household parent to update devices"
  on public.devices for update
  to authenticated
  using (
    child_id = auth.uid()
    or (public.is_my_role_guardian() and exists (
      select 1 from public.profiles p where p.id = child_id and p.household_id = public.get_my_household_id()
    ))
  )
  with check (
    child_id = auth.uid()
    or (public.is_my_role_guardian() and exists (
      select 1 from public.profiles p where p.id = child_id and p.household_id = public.get_my_household_id()
    ))
  );

drop policy if exists "Allow household parents or owner to read screen time summaries" on public.screen_time_summaries;
create policy "Allow household parents or owner to read screen time summaries"
  on public.screen_time_summaries for select
  to authenticated
  using (
    user_id = auth.uid()
    or (household_id is not null and household_id = public.get_my_household_id() and public.is_my_role_guardian())
  );

drop policy if exists "Allow household parent to insert child screen time limit" on public.screen_time_summaries;
create policy "Allow household parent to insert child screen time limit"
  on public.screen_time_summaries for insert
  to authenticated
  with check (
    public.is_parent_or_coparent()
    and household_id is not null
    and household_id = public.get_my_household_id()
    and exists (
      select 1 from public.profiles p
      where p.id = user_id and p.household_id = public.get_my_household_id() and p.role = 'child'
    )
  );

drop policy if exists "Allow household parent to update child screen time limit" on public.screen_time_summaries;
create policy "Allow household parent to update child screen time limit"
  on public.screen_time_summaries for update
  to authenticated
  using (public.is_parent_or_coparent() and household_id is not null and household_id = public.get_my_household_id())
  with check (public.is_parent_or_coparent() and household_id is not null and household_id = public.get_my_household_id());

drop policy if exists "Allow household parent to acknowledge panic alerts" on public.panic_alerts;
create policy "Allow household parent to acknowledge panic alerts"
  on public.panic_alerts for update
  to authenticated
  using (public.is_my_role_guardian() and household_id = public.get_my_household_id())
  with check (public.is_my_role_guardian() and household_id = public.get_my_household_id());

drop policy if exists "Allow household members to read chore proofs" on storage.objects;
create policy "Allow household members to read chore proofs"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'chore-proofs'
    and (storage.foldername(name))[1] = public.get_my_household_id()::text
    and (
      public.is_my_role_guardian()
      or exists (
        select 1 from public.chores c
        where c.id::text = (storage.foldername(name))[2]
          and c.household_id = public.get_my_household_id()
          and c.assigned_child_id = auth.uid()
      )
    )
  );

drop policy if exists "Allow household parent or uploader to delete chore proofs" on storage.objects;
create policy "Allow household parent or uploader to delete chore proofs"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'chore-proofs'
    and (storage.foldername(name))[1] = public.get_my_household_id()::text
    and (public.is_my_role_guardian() or owner = auth.uid())
  );


-- ---------------------------------------------------------------------------
-- 14. Cloud-Synced Guardian Override PIN & Background Worker Push/Reaper Support
-- ---------------------------------------------------------------------------
alter table public.households
  add column if not exists override_pin_hash text,
  add column if not exists override_pin_updated_at timestamp with time zone;

alter table public.profiles
  add column if not exists expo_push_token text;

create index if not exists idx_chores_expired_proofs
  on public.chores (proof_expires_at)
  where proof_image_url is not null and proof_expires_at is not null;

create or replace function public.get_my_household()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_role text;
  v_household_id uuid;
  v_household public.households%rowtype;
begin
  v_uid := auth.uid();
  if v_uid is null then
    raise exception 'Authentication required.';
  end if;

  select role, household_id
    into v_role, v_household_id
    from public.profiles
    where id = v_uid;

  if v_household_id is null then
    return null;
  end if;

  select *
    into v_household
    from public.households
    where id = v_household_id;

  if not found then
    return null;
  end if;

  return jsonb_build_object(
    'id', v_household.id,
    'owner_id', v_household.owner_id,
    'name', v_household.name,
    'pairing_pin', case when v_role in ('parent', 'co_parent') then v_household.pairing_pin else null end,
    'pin_expires_at', case when v_role in ('parent', 'co_parent') then v_household.pin_expires_at else null end,
    'guardian_pin', case when v_role in ('parent', 'co_parent') then v_household.guardian_pin else null end,
    'guardian_pin_expires_at', case when v_role in ('parent', 'co_parent') then v_household.guardian_pin_expires_at else null end,
    'has_override_pin', (v_household.override_pin_hash is not null),
    'override_pin_hash', v_household.override_pin_hash,
    'override_pin_updated_at', v_household.override_pin_updated_at,
    'latitude', v_household.latitude,
    'longitude', v_household.longitude,
    'geofence_radius_meters', v_household.geofence_radius_meters,
    'created_at', v_household.created_at,
    'server_now', now()
  );
end;
$$;

revoke all on function public.get_my_household() from public;
grant execute on function public.get_my_household() to authenticated;

create or replace function public.set_household_override_pin_hash(
  p_override_pin_hash text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_household_id uuid;
  v_updated_at timestamp with time zone;
begin
  v_uid := auth.uid();
  if v_uid is null then
    raise exception 'Authentication required.';
  end if;

  if not public.is_parent_or_coparent() then
    raise exception 'Only parents and co-parents can update the Guardian Override PIN.';
  end if;

  select household_id
    into v_household_id
    from public.profiles
    where id = v_uid;

  if v_household_id is null then
    raise exception 'No household linked to this profile.';
  end if;

  if p_override_pin_hash is null
     or p_override_pin_hash !~ '^sha256-v1:[0-9a-f]{32}:[0-9a-f]{64}$'
  then
    raise exception 'Invalid Guardian Override PIN hash format.';
  end if;

  update public.households
    set override_pin_hash = p_override_pin_hash,
        override_pin_updated_at = timezone('utc'::text, now())
    where id = v_household_id
    returning override_pin_updated_at into v_updated_at;

  if not found then
    raise exception 'Household not found.';
  end if;

  return jsonb_build_object(
    'has_override_pin', true,
    'override_pin_updated_at', v_updated_at
  );
end;
$$;

revoke all on function public.set_household_override_pin_hash(text) from public;
grant execute on function public.set_household_override_pin_hash(text) to authenticated;


-- ================================================================
-- 10. Merit Screen-Time Banking, Chore Streaks & Security Audit Trail
-- ================================================================

create table if not exists public.chore_streaks (
    child_id uuid primary key references public.profiles(id) on delete cascade,
    household_id uuid not null references public.households(id) on delete cascade,
    current_streak integer not null default 0 check (current_streak >= 0),
    longest_streak integer not null default 0 check (longest_streak >= 0),
    total_approved integer not null default 0 check (total_approved >= 0),
    bonus_minutes_earned integer not null default 0 check (bonus_minutes_earned >= 0),
    last_approved_date date,
    updated_at timestamp with time zone default timezone('utc'::text, now()) not null
);

create index if not exists idx_chore_streaks_household
  on public.chore_streaks (household_id, current_streak desc);

alter table public.chore_streaks enable row level security;

drop policy if exists "Allow household members to read chore streaks" on public.chore_streaks;
create policy "Allow household members to read chore streaks"
  on public.chore_streaks for select
  to authenticated
  using (household_id = public.get_my_household_id());

create table if not exists public.household_audit_logs (
    id uuid primary key default uuid_generate_v4(),
    household_id uuid not null references public.households(id) on delete cascade,
    actor_id uuid references public.profiles(id) on delete set null,
    event_type text not null check (
      event_type in (
        'chore_approved',
        'chore_rejected',
        'device_locked',
        'device_unlocked',
        'override_activated',
        'override_failed',
        'override_pin_updated'
      )
    ),
    summary text not null,
    metadata jsonb not null default '{}'::jsonb,
    created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

create index if not exists idx_household_audit_logs_household_created
  on public.household_audit_logs (household_id, created_at desc);

alter table public.household_audit_logs enable row level security;

drop policy if exists "Allow household guardians to read audit logs" on public.household_audit_logs;
create policy "Allow household guardians to read audit logs"
  on public.household_audit_logs for select
  to authenticated
  using (
    household_id = public.get_my_household_id()
    and public.is_my_role_guardian()
  );

create or replace function public.log_household_audit_event(
  p_event_type text,
  p_summary text,
  p_metadata jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_household_id uuid;
  v_clean_summary text;
begin
  v_uid := auth.uid();
  if v_uid is null then
    raise exception 'Authentication required.';
  end if;

  v_household_id := public.get_my_household_id();
  if v_household_id is null then
    return;
  end if;

  if p_event_type not in (
    'chore_approved',
    'chore_rejected',
    'device_locked',
    'device_unlocked',
    'override_activated',
    'override_failed',
    'override_pin_updated'
  ) then
    raise exception 'Unsupported audit event type.';
  end if;

  v_clean_summary := coalesce(nullif(left(trim(p_summary), 240), ''), p_event_type);

  insert into public.household_audit_logs (
    household_id,
    actor_id,
    event_type,
    summary,
    metadata
  )
  values (
    v_household_id,
    v_uid,
    p_event_type,
    v_clean_summary,
    coalesce(p_metadata, '{}'::jsonb)
  );
end;
$$;

revoke all on function public.log_household_audit_event(text, text, jsonb) from public;
grant execute on function public.log_household_audit_event(text, text, jsonb) to authenticated;

create or replace function public.award_chore_approval_merit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_today date;
  v_existing public.chore_streaks%rowtype;
  v_next_streak integer;
begin
  if new.status = 'approved' and old.status is distinct from 'approved' then
    v_today := (timezone('utc'::text, now()))::date;

    select *
      into v_existing
      from public.chore_streaks
      where child_id = new.assigned_child_id;

    if not found then
      v_next_streak := 1;
      insert into public.chore_streaks (
        child_id,
        household_id,
        current_streak,
        longest_streak,
        total_approved,
        bonus_minutes_earned,
        last_approved_date,
        updated_at
      )
      values (
        new.assigned_child_id,
        new.household_id,
        1,
        1,
        1,
        15,
        v_today,
        timezone('utc'::text, now())
      );
    else
      if v_existing.last_approved_date = v_today then
        v_next_streak := greatest(1, v_existing.current_streak);
      elsif v_existing.last_approved_date = (v_today - 1) then
        v_next_streak := v_existing.current_streak + 1;
      else
        v_next_streak := 1;
      end if;

      update public.chore_streaks
        set household_id = new.household_id,
            current_streak = v_next_streak,
            longest_streak = greatest(v_existing.longest_streak, v_next_streak),
            total_approved = v_existing.total_approved + 1,
            bonus_minutes_earned = v_existing.bonus_minutes_earned + 15,
            last_approved_date = v_today,
            updated_at = timezone('utc'::text, now())
        where child_id = new.assigned_child_id;
    end if;

    insert into public.screen_time_summaries (
      household_id,
      user_id,
      summary_date,
      total_minutes,
      daily_limit_minutes,
      platform,
      source
    )
    values (
      new.household_id,
      new.assigned_child_id,
      v_today,
      0,
      135,
      'unknown',
      'chore-merit'
    )
    on conflict (user_id, summary_date) do update
      set daily_limit_minutes = least(1440, public.screen_time_summaries.daily_limit_minutes + 15),
          updated_at = timezone('utc'::text, now());

    insert into public.household_audit_logs (
      household_id,
      actor_id,
      event_type,
      summary,
      metadata
    )
    values (
      new.household_id,
      auth.uid(),
      'chore_approved',
      left('Approved "' || coalesce(new.title, 'Chore') || '" (+15m screen time)', 240),
      jsonb_build_object('chore_id', new.id, 'child_id', new.assigned_child_id, 'bonus_minutes', 15)
    );
  elsif new.status = 'rejected' and old.status is distinct from 'rejected' then
    insert into public.household_audit_logs (
      household_id,
      actor_id,
      event_type,
      summary,
      metadata
    )
    values (
      new.household_id,
      auth.uid(),
      'chore_rejected',
      left('Rejected "' || coalesce(new.title, 'Chore') || '"', 240),
      jsonb_build_object(
        'chore_id', new.id,
        'child_id', new.assigned_child_id,
        'reason', coalesce(new.rejection_reason, '')
      )
    );
  end if;

  return new;
end;
$$;

drop trigger if exists on_chore_merit_and_audit on public.chores;
create trigger on_chore_merit_and_audit
  after update of status on public.chores
  for each row execute function public.award_chore_approval_merit();
