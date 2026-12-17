-- Tabiyui database. Paste this whole file into Supabase -> SQL Editor -> Run.
-- Safe to run again: it drops and recreates the policies.

-- ---------- helpers ----------
create table if not exists public.verifications (
  user_id uuid primary key references auth.users on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  selfie_path text, id_path text, id_type text, pose text, note text,
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz
);
create table if not exists public.admins (user_id uuid primary key references auth.users on delete cascade);
create or replace function public.is_admin(uid uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins a where a.user_id = uid)
$$;

create or replace function public.is_verified(uid uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.verifications v where v.user_id = uid and v.status = 'approved')
$$;

-- ---------- tables ----------
-- People who review identity checks and reports. Add yourself after signing in once:
--   insert into public.admins (user_id) select id from auth.users where email = 'you@example.com';
create table if not exists public.admins (user_id uuid primary key references auth.users on delete cascade);

create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  data jsonb not null default '{}',
  updated_at timestamptz not null default now()
);

-- Identity checks. Only a reviewer (Supabase dashboard / service role) can approve.
create table if not exists public.verifications (
  user_id uuid primary key references auth.users on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  selfie_path text, id_path text, id_type text, pose text, note text,
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz
);

create table if not exists public.trips (
  id text primary key,
  owner_id uuid not null references auth.users on delete cascade,
  members uuid[] not null default '{}',
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.requests (
  id text primary key,
  trip_id text not null references public.trips on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  host_id uuid not null references auth.users on delete cascade,
  status text not null default 'pending',
  data jsonb not null,
  created_at timestamptz not null default now()
);

create table if not exists public.messages (
  id text primary key,
  trip_id text not null references public.trips on delete cascade,
  user_id uuid references auth.users on delete set null,
  data jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists messages_trip_idx on public.messages (trip_id, created_at);

create table if not exists public.notifications (
  id text primary key,
  user_id uuid not null references auth.users on delete cascade,
  data jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user_idx on public.notifications (user_id, created_at desc);

create table if not exists public.follows (
  follower uuid not null references auth.users on delete cascade,
  followee uuid not null references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower, followee)
);

create table if not exists public.blocks (
  blocker uuid not null references auth.users on delete cascade,
  blocked uuid not null references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker, blocked)
);

create table if not exists public.reports (
  id text primary key,
  reporter uuid not null references auth.users on delete cascade,
  data jsonb not null,
  status text not null default 'open',
  created_at timestamptz not null default now()
);

-- Private per-person state: saved trips, swipes, read markers.
create table if not exists public.user_state (
  user_id uuid primary key references auth.users on delete cascade,
  data jsonb not null default '{}',
  updated_at timestamptz not null default now()
);

-- ---------- row level security ----------
alter table public.profiles enable row level security;
alter table public.verifications enable row level security;
alter table public.trips enable row level security;
alter table public.requests enable row level security;
alter table public.messages enable row level security;
alter table public.notifications enable row level security;
alter table public.follows enable row level security;
alter table public.blocks enable row level security;
alter table public.reports enable row level security;
alter table public.user_state enable row level security;

do $$ declare r record; begin
  for r in select policyname, tablename from pg_policies where schemaname = 'public' loop
    execute format('drop policy %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;

-- profiles: anyone signed in can read; you edit only your own
create policy profiles_read on public.profiles for select to authenticated using (true);
create policy profiles_insert on public.profiles for insert to authenticated with check (id = auth.uid());
create policy profiles_update on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- verifications: everyone can see the status (for the tick); you can only submit or resubmit your own as 'pending'
create policy ver_read on public.verifications for select to authenticated using (true);
create policy ver_insert on public.verifications for insert to authenticated with check (user_id = auth.uid() and status = 'pending' and reviewed_at is null);
create policy ver_resubmit on public.verifications for update to authenticated
  using (user_id = auth.uid() and status = 'rejected') with check (user_id = auth.uid() and status = 'pending' and reviewed_at is null);

-- trips: verified people can post; the host and crew can update; only the host can delete
create policy trips_read on public.trips for select to authenticated using (true);
create policy trips_insert on public.trips for insert to authenticated with check (owner_id = auth.uid() and members = array[auth.uid()] and public.is_verified());
create policy trips_delete on public.trips for delete to authenticated using (owner_id = auth.uid());

-- requests: only the person asking and the host see them; only the host decides
create policy req_read on public.requests for select to authenticated using (user_id = auth.uid() or host_id = auth.uid());
create policy req_insert on public.requests for insert to authenticated with check (
  user_id = auth.uid() and status = 'pending' and public.is_verified()
  and host_id = (select owner_id from public.trips where id = trip_id));
create policy req_update on public.requests for update to authenticated using (host_id = auth.uid()) with check (host_id = auth.uid());
create policy req_delete on public.requests for delete to authenticated using (user_id = auth.uid() and status = 'pending');

-- messages: only the crew can read and post; the crew can update (poll votes); you delete your own
create policy msg_read on public.messages for select to authenticated using (
  exists (select 1 from public.trips t where t.id = trip_id and auth.uid() = any(t.members)));
create policy msg_insert on public.messages for insert to authenticated with check (
  (user_id = auth.uid() or user_id is null)
  and exists (select 1 from public.trips t where t.id = trip_id and auth.uid() = any(t.members)));
create policy msg_update on public.messages for update to authenticated using (
  exists (select 1 from public.trips t where t.id = trip_id and auth.uid() = any(t.members)));
create policy msg_delete on public.messages for delete to authenticated using (user_id = auth.uid());

-- notifications: you read and clear your own; any signed-in person can send one
create policy notif_read on public.notifications for select to authenticated using (user_id = auth.uid());
create policy notif_insert on public.notifications for insert to authenticated with check (true);
create policy notif_update on public.notifications for update to authenticated using (user_id = auth.uid());
create policy notif_delete on public.notifications for delete to authenticated using (user_id = auth.uid());

-- follows: public; you follow/unfollow, and you can remove a follower
create policy follows_read on public.follows for select to authenticated using (true);
create policy follows_insert on public.follows for insert to authenticated with check (follower = auth.uid());
create policy follows_delete on public.follows for delete to authenticated using (follower = auth.uid() or followee = auth.uid());

-- blocks: both people can see a block (so each side hides the other); only the blocker changes it
create policy blocks_read on public.blocks for select to authenticated using (blocker = auth.uid() or blocked = auth.uid());
create policy blocks_insert on public.blocks for insert to authenticated with check (blocker = auth.uid());
create policy blocks_delete on public.blocks for delete to authenticated using (blocker = auth.uid());

-- reports: write-only for users; the safety team reads them in the dashboard
create policy reports_insert on public.reports for insert to authenticated with check (reporter = auth.uid());
create policy reports_read on public.reports for select to authenticated using (reporter = auth.uid() or public.is_admin());
create policy reports_update on public.reports for update to authenticated using (public.is_admin());
alter table public.admins enable row level security;
create policy admins_read on public.admins for select to authenticated using (user_id = auth.uid());

-- user_state: private
create policy state_all on public.user_state for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ---------- server functions ----------
-- Trip changes (plan, photos, flights, calls, crew) go through here so people can only change
-- what they're allowed to: the host can add or remove crew; anyone else can only remove themselves.
create or replace function public.patch_trip(p_id text, p_patch jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare t public.trips; new_members uuid[];
begin
  select * into t from public.trips where id = p_id for update;
  if not found then raise exception 'trip not found'; end if;
  if not (t.owner_id = auth.uid() or auth.uid() = any(t.members)) then raise exception 'not in this trip'; end if;
  p_patch := p_patch - 'id' - 'ownerId' - 'createdAt';
  new_members := t.members;
  if p_patch ? 'members' then
    select coalesce(array_agg(x::uuid), '{}') into new_members from jsonb_array_elements_text(p_patch->'members') x;
    if t.owner_id <> auth.uid() and not (new_members <@ t.members and not auth.uid() = any(new_members)
         and cardinality(new_members) = cardinality(t.members) - 1) then
      raise exception 'only the host can change the crew';
    end if;
    if not t.owner_id = any(new_members) then raise exception 'the host stays in the crew'; end if;
  end if;
  update public.trips set data = data || p_patch, members = new_members, updated_at = now() where id = p_id;
end $$;

-- Approve or reject an identity check (admins only) and tell the person.
create or replace function public.review_verification(p_user uuid, p_approve boolean, p_note text default '')
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  update public.verifications set status = case when p_approve then 'approved' else 'rejected' end,
    note = p_note, reviewed_at = now() where user_id = p_user;
  insert into public.notifications (id, user_id, data) values ('n_' || replace(gen_random_uuid()::text, '-', ''), p_user,
    jsonb_build_object('type', 'verified', 'read', false, 'createdAt', (extract(epoch from now()) * 1000)::bigint,
      'text', case when p_approve then 'You''re verified. Welcome to the community.'
               else 'Your verification needs another try' || case when coalesce(p_note, '') <> '' then ': ' || p_note else '' end end));
end $$;

grant select, insert, update, delete on all tables in schema public to authenticated;
grant execute on function public.is_verified(uuid), public.is_admin(uuid), public.patch_trip(text, jsonb),
  public.review_verification(uuid, boolean, text) to authenticated;

-- ---------- live updates ----------
do $$ declare t text; begin
  foreach t in array array['profiles','verifications','trips','requests','messages','notifications','follows','blocks'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
alter table public.follows replica identity full;
alter table public.blocks replica identity full;

-- ---------- storage ----------
-- media: trip photos, chat photos, voice notes (public to read, you upload into your own folder)
-- verification: selfies and ID photos (private; only you and the safety team can open them)
insert into storage.buckets (id, name, public, file_size_limit)
values ('media', 'media', true, 10485760), ('verification', 'verification', false, 10485760)
on conflict (id) do nothing;

drop policy if exists "media upload own folder" on storage.objects;
drop policy if exists "media delete own" on storage.objects;
drop policy if exists "verification upload own folder" on storage.objects;
drop policy if exists "verification read own" on storage.objects;
create policy "media upload own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "media delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "verification upload own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'verification' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "verification read own" on storage.objects for select to authenticated
  using (bucket_id = 'verification' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));

-- ---------- push notifications ----------
-- One row per phone/browser that turned alerts on. Only the owner can see or change theirs;
-- the push server function reads them with the service role.
create table if not exists public.push_subscriptions (
  endpoint text primary key,
  user_id uuid not null references auth.users on delete cascade,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now()
);
create index if not exists push_subscriptions_user_idx on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;
drop policy if exists push_own on public.push_subscriptions;
create policy push_own on public.push_subscriptions for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on public.push_subscriptions to authenticated;

-- ---------- push: once-only log and triggers (project URL is specific to this project) ----------
-- Each notification/message is pushed at most once. Only the push function (service role) uses this.
create table if not exists public.push_log (
  key text primary key,
  at timestamptz not null default now()
);
alter table public.push_log enable row level security;

-- Tell the push function about new rows. pg_net sends the request after the insert commits,
-- without slowing down the insert.
create extension if not exists pg_net with schema extensions;
create or replace function public.notify_push() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform net.http_post(
    url := 'https://gnzlpafdauqpofxgniow.supabase.co/functions/v1/push',
    body := jsonb_build_object('table', tg_table_name, 'id', new.id),
    -- The project's public anon key (the same one in the web app); it only gets past the gateway.
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImduemxwYWZkYXVxcG9meGduaW93Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY3NzI3OTAsImV4cCI6MjExMjM0ODc5MH0.wP3kKhAq8DtBdlq6nsvCxWL6cQ2gn8MIthA7OM5sKB4')
  );
  return new;
end $$;
revoke all on function public.notify_push() from public, anon, authenticated;
drop trigger if exists push_on_notification on public.notifications;
create trigger push_on_notification after insert on public.notifications for each row execute function public.notify_push();
drop trigger if exists push_on_message on public.messages;
create trigger push_on_message after insert on public.messages for each row execute function public.notify_push();
-- Old log entries are no use after a few minutes; clear them now and then.
delete from public.push_log where at < now() - interval '1 day';

-- ======================================================================================
-- Account deletion, spam limits and admin stats. Safe to run more than once.
-- (Also appended to schema.sql so a fresh project gets everything in one go.)
-- ======================================================================================

-- ---------- delete account ----------
-- Removes everything about one person. Called only by the `delete-account` Edge Function
-- (service role), after it has deleted their photos from Storage; it then deletes the login itself.
-- Trips they host with other people in the crew pass to the next person who joined, so the crew
-- keeps its chat and plan. Trips with nobody else are deleted. Their own messages are deleted.
create or replace function public.delete_account_data(p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
declare t record; heir uuid; who text;
begin
  select coalesce(data->>'name', 'The host') into who from public.profiles where id = p_user;
  for t in select * from public.trips where owner_id = p_user for update loop
    select x into heir from unnest(t.members) with ordinality as m(x, i) where x <> p_user order by i limit 1;
    if heir is null then
      delete from public.trips where id = t.id;
    else
      update public.trips set owner_id = heir, members = array_remove(members, p_user), updated_at = now() where id = t.id;
      update public.requests set host_id = heir where trip_id = t.id;
      insert into public.messages (id, trip_id, user_id, data) values (
        'm_' || replace(gen_random_uuid()::text, '-', ''), t.id, null,
        jsonb_build_object('system', true, 'kind', 'text', 'createdAt', (extract(epoch from now()) * 1000)::bigint,
          'text', coalesce(who, 'The host') || ' left Tabiyui. ' ||
            coalesce((select data->>'name' from public.profiles where id = heir), 'Someone in the crew') || ' is hosting now.'));
    end if;
  end loop;
  update public.trips set members = array_remove(members, p_user), updated_at = now() where p_user = any(members);
  delete from public.messages where user_id = p_user;
  -- Everything else (profile, verification, requests, notifications, follows, blocks, own reports,
  -- saved state, push subscriptions) is removed by "on delete cascade" when the login is deleted.
end $$;
revoke all on function public.delete_account_data(uuid) from public, anon, authenticated;
grant execute on function public.delete_account_data(uuid) to service_role;

-- Let people delete their own selfie and ID photos (the function does this for them).
drop policy if exists "verification delete own" on storage.objects;
create policy "verification delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'verification' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------- spam limits ----------
-- Every add by a signed-in person is counted in a private log (no one can read or change it from the app).
-- Going over a limit per minute, hour or day is refused with the error "rate_limit". Admins and the
-- server itself are not limited.
create table if not exists public.rate_events (
  user_id uuid not null,
  kind text not null,
  at timestamptz not null default now()
);
create index if not exists rate_events_idx on public.rate_events (user_id, kind, at);
alter table public.rate_events enable row level security;

create or replace function public.rate_limit() returns trigger
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); per_min int := tg_argv[0]::int; per_hour int := tg_argv[1]::int; per_day int := tg_argv[2]::int;
  m int; h int; d int;
begin
  if me is null or public.is_admin(me) then return new; end if;
  select count(*) filter (where at > now() - interval '1 minute'),
         count(*) filter (where at > now() - interval '1 hour'),
         count(*)
    into m, h, d
    from public.rate_events where user_id = me and kind = tg_table_name and at > now() - interval '1 day';
  if m >= per_min or h >= per_hour or d >= per_day then
    raise exception 'rate_limit' using hint = tg_table_name;
  end if;
  insert into public.rate_events (user_id, kind) values (me, tg_table_name);
  if random() < 0.005 then delete from public.rate_events where at < now() - interval '1 day'; end if;
  return new;
end $$;
revoke all on function public.rate_limit() from public, anon, authenticated;

--                                                               per minute, hour, day
drop trigger if exists limit_messages on public.messages;
create trigger limit_messages before insert on public.messages for each row execute function public.rate_limit('30', '400', '3000');
drop trigger if exists limit_requests on public.requests;
create trigger limit_requests before insert on public.requests for each row execute function public.rate_limit('6', '25', '60');
drop trigger if exists limit_trips on public.trips;
create trigger limit_trips before insert on public.trips for each row execute function public.rate_limit('2', '5', '10');
drop trigger if exists limit_follows on public.follows;
create trigger limit_follows before insert on public.follows for each row execute function public.rate_limit('20', '100', '300');
drop trigger if exists limit_reports on public.reports;
create trigger limit_reports before insert on public.reports for each row execute function public.rate_limit('3', '10', '20');
drop trigger if exists limit_notifications on public.notifications;
create trigger limit_notifications before insert on public.notifications for each row execute function public.rate_limit('40', '300', '2000');
drop trigger if exists limit_blocks on public.blocks;
create trigger limit_blocks before insert on public.blocks for each row execute function public.rate_limit('10', '60', '200');

-- ---------- admin stats ----------
-- "Last active" for the stats: the private state row is saved whenever someone reads chats or swipes.
create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists user_state_touch on public.user_state;
create trigger user_state_touch before update on public.user_state for each row execute function public.touch_updated_at();

-- Counts only, no personal details. Admins only.
create or replace function public.admin_stats() returns jsonb
language plpgsql security definer set search_path = public as $$
declare r jsonb;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  with active as (
    select user_id as id, updated_at as at from public.user_state
    union all select user_id, created_at from public.messages where user_id is not null
    union all select user_id, created_at from public.requests
    union all select owner_id, created_at from public.trips
  ), days as (
    select d::date as day from generate_series(current_date - 13, current_date, interval '1 day') d
  )
  select jsonb_build_object(
    'people', (select count(*) from auth.users),
    'people7', (select count(*) from auth.users where created_at > now() - interval '7 days'),
    'profiles', (select count(*) from public.profiles),
    'verified', (select count(*) from public.verifications where status = 'approved'),
    'pending', (select count(*) from public.verifications where status = 'pending'),
    'active1', (select count(distinct id) from active where at > now() - interval '1 day'),
    'active7', (select count(distinct id) from active where at > now() - interval '7 days'),
    'active30', (select count(distinct id) from active where at > now() - interval '30 days'),
    'trips', (select count(*) from public.trips),
    'trips7', (select count(*) from public.trips where created_at > now() - interval '7 days'),
    'upcoming', (select count(*) from public.trips where coalesce(data->>'end', '') >= to_char(current_date, 'YYYY-MM-DD')),
    'requests', (select count(*) from public.requests),
    'accepted', (select count(*) from public.requests where status = 'accepted'),
    'messages7', (select count(*) from public.messages where created_at > now() - interval '7 days' and user_id is not null),
    'alertsOn', (select count(distinct user_id) from public.push_subscriptions),
    'openReports', (select count(*) from public.reports where status = 'open'),
    'daily', (select jsonb_agg(jsonb_build_object(
        'day', day,
        'signups', (select count(*) from auth.users u where u.created_at::date = day),
        'active', (select count(distinct id) from active a where a.at::date = day),
        'trips', (select count(*) from public.trips t where t.created_at::date = day),
        'messages', (select count(*) from public.messages m where m.created_at::date = day and m.user_id is not null)
      ) order by day) from days)
  ) into r;
  return r;
end $$;
revoke all on function public.admin_stats() from public, anon;
grant execute on function public.admin_stats() to authenticated;

-- ======================================================================================
-- Visa rules, buddy reviews, dream-place alerts and trip reminders. Safe to run more than once.
-- ======================================================================================

-- ---------- visa rules (from the Passport Index dataset, refreshed weekly) ----------
-- req is what the dataset says: a number of visa-free days, 'visa free', 'visa on arrival',
-- 'e-visa', 'eta', 'visa required', 'no admission', or '-1' (your own country).
create table if not exists public.visa_countries (code text primary key, name text not null);
create table if not exists public.visa_rules (
  passport text not null,
  dest text not null,
  req text not null,
  updated_at timestamptz not null default now(),
  primary key (passport, dest)
);
create table if not exists public.visa_changes (
  id bigserial primary key,
  passport text not null,
  dest text not null,
  old_req text,
  new_req text not null,
  changed_at timestamptz not null default now()
);
create index if not exists visa_changes_idx on public.visa_changes (passport, changed_at desc);
create table if not exists public.visa_meta (key text primary key, value text);
alter table public.visa_countries enable row level security;
alter table public.visa_rules enable row level security;
alter table public.visa_changes enable row level security;
alter table public.visa_meta enable row level security;
drop policy if exists visa_countries_read on public.visa_countries;
drop policy if exists visa_rules_read on public.visa_rules;
drop policy if exists visa_changes_read on public.visa_changes;
drop policy if exists visa_meta_read on public.visa_meta;
create policy visa_countries_read on public.visa_countries for select to anon, authenticated using (true);
create policy visa_rules_read on public.visa_rules for select to anon, authenticated using (true);
create policy visa_changes_read on public.visa_changes for select to anon, authenticated using (true);
create policy visa_meta_read on public.visa_meta for select to anon, authenticated using (true);
grant select on public.visa_countries, public.visa_rules, public.visa_changes, public.visa_meta to anon, authenticated;

insert into public.visa_countries (code, name) values ('AD', 'Andorra'), ('AE', 'United Arab Emirates'), ('AF', 'Afghanistan'), ('AG', 'Antigua & Barbuda'), ('AL', 'Albania'), ('AM', 'Armenia'), ('AO', 'Angola'), ('AR', 'Argentina'), ('AT', 'Austria'), ('AU', 'Australia'), ('AZ', 'Azerbaijan'), ('BA', 'Bosnia & Herzegovina'), ('BB', 'Barbados'), ('BD', 'Bangladesh'), ('BE', 'Belgium'), ('BF', 'Burkina Faso'), ('BG', 'Bulgaria'), ('BH', 'Bahrain'), ('BI', 'Burundi'), ('BJ', 'Benin'), ('BN', 'Brunei'), ('BO', 'Bolivia'), ('BR', 'Brazil'), ('BS', 'Bahamas'), ('BT', 'Bhutan'), ('BW', 'Botswana'), ('BY', 'Belarus'), ('BZ', 'Belize'), ('CA', 'Canada'), ('CD', 'DR Congo'), ('CF', 'Central African Republic'), ('CG', 'Congo'), ('CH', 'Switzerland'), ('CI', 'Côte d''Ivoire'), ('CL', 'Chile'), ('CM', 'Cameroon'), ('CN', 'China'), ('CO', 'Colombia'), ('CR', 'Costa Rica'), ('CU', 'Cuba'), ('CV', 'Cape Verde'), ('CY', 'Cyprus'), ('CZ', 'Czechia'), ('DE', 'Germany'), ('DJ', 'Djibouti'), ('DK', 'Denmark'), ('DM', 'Dominica'), ('DO', 'Dominican Republic'), ('DZ', 'Algeria'), ('EC', 'Ecuador'), ('EE', 'Estonia'), ('EG', 'Egypt'), ('ER', 'Eritrea'), ('ES', 'Spain'), ('ET', 'Ethiopia'), ('FI', 'Finland'), ('FJ', 'Fiji'), ('FM', 'Micronesia'), ('FR', 'France'), ('GA', 'Gabon'), ('GB', 'United Kingdom'), ('GD', 'Grenada'), ('GE', 'Georgia'), ('GH', 'Ghana'), ('GM', 'Gambia'), ('GN', 'Guinea'), ('GQ', 'Equatorial Guinea'), ('GR', 'Greece'), ('GT', 'Guatemala'), ('GW', 'Guinea-Bissau'), ('GY', 'Guyana'), ('HK', 'Hong Kong'), ('HN', 'Honduras'), ('HR', 'Croatia'), ('HT', 'Haiti'), ('HU', 'Hungary'), ('ID', 'Indonesia'), ('IE', 'Ireland'), ('IL', 'Israel'), ('IN', 'India'), ('IQ', 'Iraq'), ('IR', 'Iran'), ('IS', 'Iceland'), ('IT', 'Italy'), ('JM', 'Jamaica'), ('JO', 'Jordan'), ('JP', 'Japan'), ('KE', 'Kenya'), ('KG', 'Kyrgyzstan'), ('KH', 'Cambodia'), ('KI', 'Kiribati'), ('KM', 'Comoros'), ('KN', 'St. Kitts & Nevis'), ('KP', 'North Korea'), ('KR', 'South Korea'), ('KW', 'Kuwait'), ('KZ', 'Kazakhstan'), ('LA', 'Laos'), ('LB', 'Lebanon'), ('LC', 'St. Lucia'), ('LI', 'Liechtenstein'), ('LK', 'Sri Lanka'), ('LR', 'Liberia'), ('LS', 'Lesotho'), ('LT', 'Lithuania'), ('LU', 'Luxembourg'), ('LV', 'Latvia'), ('LY', 'Libya'), ('MA', 'Morocco'), ('MC', 'Monaco'), ('MD', 'Moldova'), ('ME', 'Montenegro'), ('MG', 'Madagascar'), ('MH', 'Marshall Islands'), ('MK', 'North Macedonia'), ('ML', 'Mali'), ('MM', 'Myanmar'), ('MN', 'Mongolia'), ('MO', 'Macau'), ('MR', 'Mauritania'), ('MT', 'Malta'), ('MU', 'Mauritius'), ('MV', 'Maldives'), ('MW', 'Malawi'), ('MX', 'Mexico'), ('MY', 'Malaysia'), ('MZ', 'Mozambique'), ('NA', 'Namibia'), ('NE', 'Niger'), ('NG', 'Nigeria'), ('NI', 'Nicaragua'), ('NL', 'Netherlands'), ('NO', 'Norway'), ('NP', 'Nepal'), ('NR', 'Nauru'), ('NZ', 'New Zealand'), ('OM', 'Oman'), ('PA', 'Panama'), ('PE', 'Peru'), ('PG', 'Papua New Guinea'), ('PH', 'Philippines'), ('PK', 'Pakistan'), ('PL', 'Poland'), ('PS', 'Palestine'), ('PT', 'Portugal'), ('PW', 'Palau'), ('PY', 'Paraguay'), ('QA', 'Qatar'), ('RO', 'Romania'), ('RS', 'Serbia'), ('RU', 'Russia'), ('RW', 'Rwanda'), ('SA', 'Saudi Arabia'), ('SB', 'Solomon Islands'), ('SC', 'Seychelles'), ('SD', 'Sudan'), ('SE', 'Sweden'), ('SG', 'Singapore'), ('SI', 'Slovenia'), ('SK', 'Slovakia'), ('SL', 'Sierra Leone'), ('SM', 'San Marino'), ('SN', 'Senegal'), ('SO', 'Somalia'), ('SR', 'Suriname'), ('SS', 'South Sudan'), ('ST', 'São Tomé and Príncipe'), ('SV', 'El Salvador'), ('SY', 'Syria'), ('SZ', 'Eswatini'), ('TD', 'Chad'), ('TG', 'Togo'), ('TH', 'Thailand'), ('TJ', 'Tajikistan'), ('TL', 'Timor-Leste'), ('TM', 'Turkmenistan'), ('TN', 'Tunisia'), ('TO', 'Tonga'), ('TR', 'Türkiye'), ('TT', 'Trinidad & Tobago'), ('TV', 'Tuvalu'), ('TW', 'Taiwan'), ('TZ', 'Tanzania'), ('UA', 'Ukraine'), ('UG', 'Uganda'), ('US', 'United States'), ('UY', 'Uruguay'), ('UZ', 'Uzbekistan'), ('VA', 'Vatican City'), ('VC', 'St. Vincent & Grenadines'), ('VE', 'Venezuela'), ('VN', 'Vietnam'), ('VU', 'Vanuatu'), ('WS', 'Samoa'), ('XK', 'Kosovo'), ('YE', 'Yemen'), ('ZA', 'South Africa'), ('ZM', 'Zambia'), ('ZW', 'Zimbabwe') on conflict (code) do update set name = excluded.name;

create or replace function public.visa_label(req text) returns text language sql immutable as $$
  select case
    when req ~ '^\d+$' then 'visa free (' || req || ' days)'
    when req = 'visa free' then 'visa free'
    when req = 'visa on arrival' then 'visa on arrival'
    when req = 'e-visa' then 'e-visa (apply online)'
    when req = 'eta' then 'online travel authorization (eTA)'
    when req = 'no admission' then 'not admitting visitors'
    else 'visa required' end
$$;

-- Called by the visa-sync Edge Function with the whole dataset as [[passport, dest, req], ...].
-- Saves new rules, logs every change and tells the people whose passport is affected.
create or replace function public.visa_apply(p_rows jsonb, p_source text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare first_run boolean := not exists (select 1 from public.visa_rules);
  ms bigint := (extract(epoch from now()) * 1000)::bigint; changed int := 0; total int;
begin
  create temp table incoming on commit drop as
    select upper(r->>0) as passport, upper(r->>1) as dest, r->>2 as req from jsonb_array_elements(p_rows) r;
  select count(*) into total from incoming;
  if total < 30000 then raise exception 'visa data looks incomplete (% rows)', total; end if;

  if not first_run then
    insert into public.visa_changes (passport, dest, old_req, new_req)
      select i.passport, i.dest, v.req, i.req from incoming i join public.visa_rules v using (passport, dest)
      where v.req is distinct from i.req and i.req <> '-1';
    get diagnostics changed = row_count;
  end if;
  insert into public.visa_rules (passport, dest, req, updated_at) select passport, dest, req, now() from incoming
    on conflict (passport, dest) do update set req = excluded.req, updated_at = now()
    where public.visa_rules.req is distinct from excluded.req;
  insert into public.visa_meta (key, value) values ('last_sync', now()::text), ('source_updated', coalesce(p_source, ''))
    on conflict (key) do update set value = excluded.value;

  -- One alert per person: "Visa update for your Ghana passport: Kenya is now visa free (90 days), and 2 more changes."
  if changed > 0 then
    insert into public.notifications (id, user_id, data)
    select 'n_visa_' || replace(gen_random_uuid()::text, '-', ''), p.id, jsonb_build_object(
      'type', 'visa', 'read', false, 'createdAt', ms, 'passport', c.passport,
      'text', 'Visa update for your ' || coalesce(pn.name, c.passport) || ' passport: ' || coalesce(dn.name, c.dest)
        || ' is now ' || public.visa_label(c.new_req) || case when c.n > 1 then ', and ' || (c.n - 1) || ' more change' || case when c.n > 2 then 's' else '' end || '.' else '.' end)
    from public.profiles p
    join (select passport, count(*) as n, (array_agg(dest order by dest))[1] as dest, (array_agg(new_req order by dest))[1] as new_req
          from public.visa_changes where changed_at = now() group by passport) c
      on c.passport = upper(coalesce(nullif(p.data->>'passport', ''), p.data->>'countryCode'))
    left join public.visa_countries pn on pn.code = c.passport
    left join public.visa_countries dn on dn.code = c.dest;
  end if;
  return jsonb_build_object('rows', total, 'changes', changed, 'firstRun', first_run);
end $$;
revoke all on function public.visa_apply(jsonb, text) from public, anon, authenticated;
grant execute on function public.visa_apply(jsonb, text) to service_role;

-- ---------- travel buddy reviews ----------
-- After a trip, people in the crew can give each other a thumbs up or down with a short note.
create table if not exists public.reviews (
  id text primary key,
  trip_id text references public.trips on delete set null,
  reviewer uuid not null references auth.users on delete cascade,
  reviewee uuid not null references auth.users on delete cascade,
  data jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index if not exists reviews_reviewee_idx on public.reviews (reviewee);
alter table public.reviews enable row level security;
drop policy if exists reviews_read on public.reviews;
drop policy if exists reviews_insert on public.reviews;
drop policy if exists reviews_update on public.reviews;
drop policy if exists reviews_delete on public.reviews;
create policy reviews_read on public.reviews for select to authenticated using (true);
create policy reviews_insert on public.reviews for insert to authenticated with check (
  reviewer = auth.uid() and reviewer <> reviewee
  and exists (select 1 from public.trips t where t.id = trip_id and t.data->>'end' <= to_char(current_date + 1, 'YYYY-MM-DD')
              and reviewer = any(t.members) and reviewee = any(t.members)));
create policy reviews_update on public.reviews for update to authenticated using (reviewer = auth.uid()) with check (reviewer = auth.uid());
create policy reviews_delete on public.reviews for delete to authenticated using (reviewer = auth.uid());
grant select, insert, update, delete on public.reviews to authenticated;
drop trigger if exists limit_reviews on public.reviews;
create trigger limit_reviews before insert on public.reviews for each row execute function public.rate_limit('15', '60', '200');
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'reviews') then
    alter publication supabase_realtime add table public.reviews;
  end if;
end $$;

-- ---------- dream places ----------
-- People pick places they dream of going (profile data 'dreams', country codes). When someone posts a
-- trip to one of them, they get an alert.
create or replace function public.notify_dream_trip() returns trigger
language plpgsql security definer set search_path = public as $$
declare ms bigint := (extract(epoch from now()) * 1000)::bigint; host text;
begin
  select coalesce(data->>'name', 'Someone') into host from public.profiles where id = new.owner_id;
  insert into public.notifications (id, user_id, data)
  select 'n_dream_' || new.id || '_' || p.id, p.id, jsonb_build_object(
    'type', 'dreamTrip', 'read', false, 'createdAt', ms, 'tripId', new.id, 'fromId', new.owner_id,
    'text', 'New trip to ' || coalesce(new.data->>'destination', 'a dream place') || ', one of your dream places. ' || host || ' is hosting.')
  from public.profiles p
  where p.id <> new.owner_id
    and coalesce(p.data->'dreams', '[]'::jsonb) ? lower(coalesce(new.data->>'country', ''))
    and not exists (select 1 from public.blocks b where (b.blocker = p.id and b.blocked = new.owner_id) or (b.blocker = new.owner_id and b.blocked = p.id))
  limit 1000
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists dream_on_trip on public.trips;
create trigger dream_on_trip after insert on public.trips for each row execute function public.notify_dream_trip();

-- ---------- daily trip alerts ----------
-- A week before and the day before a trip, everyone in the crew gets a reminder. The day after it ends,
-- they're asked to rate their travel buddies. Ids are fixed, so running it twice sends nothing new.
create or replace function public.daily_trip_alerts() returns void
language plpgsql security definer set search_path = public as $$
declare ms bigint := (extract(epoch from now()) * 1000)::bigint;
begin
  insert into public.notifications (id, user_id, data)
  select 'n_soon_' || t.id || '_' || d.n || '_' || m, m, jsonb_build_object(
    'type', 'tripSoon', 'read', false, 'createdAt', ms, 'tripId', t.id,
    'text', case d.n when 1 then coalesce(t.data->>'destination', 'Your trip') || ' is tomorrow! Check the plan and packing list with your crew.'
            else 'One week until ' || coalesce(t.data->>'destination', 'your trip') || '. Time to sort visas, tickets and the packing list.' end)
  from public.trips t cross join (values (1), (7)) as d(n) cross join unnest(t.members) as m
  where t.data->>'start' = to_char(current_date + d.n, 'YYYY-MM-DD')
  on conflict (id) do nothing;

  insert into public.notifications (id, user_id, data)
  select 'n_rate_' || t.id || '_' || m, m, jsonb_build_object(
    'type', 'rateCrew', 'read', false, 'createdAt', ms, 'tripId', t.id,
    'text', 'How was ' || coalesce(t.data->>'destination', 'the trip') || '? Rate your travel buddies so others know who''s great to travel with.')
  from public.trips t cross join unnest(t.members) as m
  where t.data->>'end' = to_char(current_date - 1, 'YYYY-MM-DD') and cardinality(t.members) > 1
  on conflict (id) do nothing;
end $$;
revoke all on function public.daily_trip_alerts() from public, anon, authenticated;

-- ---------- schedules ----------
create extension if not exists pg_cron;
select cron.unschedule(jobid) from cron.job where jobname in ('tabiyui-trip-alerts', 'tabiyui-visa-sync');
select cron.schedule('tabiyui-trip-alerts', '0 7 * * *', 'select public.daily_trip_alerts()');
select cron.schedule('tabiyui-visa-sync', '0 5 * * 1', $job$
  select net.http_post(
    url := 'https://gnzlpafdauqpofxgniow.supabase.co/functions/v1/visa-sync',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImduemxwYWZkYXVxcG9meGduaW93Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY3NzI3OTAsImV4cCI6MjExMjM0ODc5MH0.wP3kKhAq8DtBdlq6nsvCxWL6cQ2gn8MIthA7OM5sKB4'),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000)
$job$);

-- ======================================================================================
-- Trip ideas and safety check-ins. Safe to run more than once.
-- ======================================================================================

-- ---------- trip ideas ----------
-- A light post: "I want to go to Zanzibar in March, anyone?" Others tap "I'm in"; the poster can turn
-- it into a real trip, and everyone interested hears about it.
create table if not exists public.ideas (
  id text primary key,
  user_id uuid not null references auth.users on delete cascade,
  data jsonb not null,
  created_at timestamptz not null default now()
);
create table if not exists public.idea_interest (
  idea_id text not null references public.ideas on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  primary key (idea_id, user_id)
);
alter table public.ideas enable row level security;
alter table public.idea_interest enable row level security;
drop policy if exists ideas_read on public.ideas;
drop policy if exists ideas_insert on public.ideas;
drop policy if exists ideas_update on public.ideas;
drop policy if exists ideas_delete on public.ideas;
create policy ideas_read on public.ideas for select to authenticated using (true);
create policy ideas_insert on public.ideas for insert to authenticated with check (user_id = auth.uid() and public.is_verified());
create policy ideas_update on public.ideas for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy ideas_delete on public.ideas for delete to authenticated using (user_id = auth.uid());
drop policy if exists interest_read on public.idea_interest;
drop policy if exists interest_insert on public.idea_interest;
drop policy if exists interest_delete on public.idea_interest;
create policy interest_read on public.idea_interest for select to authenticated using (true);
create policy interest_insert on public.idea_interest for insert to authenticated with check (user_id = auth.uid() and public.is_verified());
create policy interest_delete on public.idea_interest for delete to authenticated using (user_id = auth.uid());
grant select, insert, update, delete on public.ideas, public.idea_interest to authenticated;
drop trigger if exists limit_ideas on public.ideas;
create trigger limit_ideas before insert on public.ideas for each row execute function public.rate_limit('2', '5', '10');
drop trigger if exists limit_interest on public.idea_interest;
create trigger limit_interest before insert on public.idea_interest for each row execute function public.rate_limit('20', '100', '300');
-- Realtime needs the old row on delete to know which interest was removed.
alter table public.idea_interest replica identity full;

-- ---------- safety check-ins ----------
-- "I'm meeting my crew at the café, check in by 8 pm." Private to the person who set it.
-- If they don't tap "I'm safe" in time, they get an alert, then a second one 20 minutes later.
create table if not exists public.checkins (
  id text primary key,
  user_id uuid not null references auth.users on delete cascade,
  due_at timestamptz not null,
  status text not null default 'active' check (status in ('active', 'safe', 'cancelled')),
  alerted int not null default 0,
  data jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index if not exists checkins_due_idx on public.checkins (due_at) where status = 'active';
alter table public.checkins enable row level security;
drop policy if exists checkins_own on public.checkins;
create policy checkins_own on public.checkins for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on public.checkins to authenticated;

create or replace function public.checkin_alerts() returns void
language plpgsql security definer set search_path = public as $$
declare ms bigint := (extract(epoch from now()) * 1000)::bigint;
begin
  with due as (
    update public.checkins set alerted = 1 where status = 'active' and alerted = 0 and due_at <= now() returning *
  )
  insert into public.notifications (id, user_id, data)
  select 'n_checkin_' || id || '_1', user_id, jsonb_build_object('type', 'checkin', 'read', false, 'createdAt', ms,
    'text', 'Time to check in. Are you OK? Open Tabiyui and tap "I''m safe", or give yourself more time.')
  from due on conflict (id) do nothing;

  with late as (
    update public.checkins set alerted = 2 where status = 'active' and alerted = 1 and due_at <= now() - interval '20 minutes' returning *
  )
  insert into public.notifications (id, user_id, data)
  select 'n_checkin_' || id || '_2', user_id, jsonb_build_object('type', 'checkin', 'read', false, 'createdAt', ms,
    'text', 'You still haven''t checked in. If you''re OK, tap "I''m safe". If you need help, call your emergency contact or local emergency services.')
  from late on conflict (id) do nothing;
end $$;
revoke all on function public.checkin_alerts() from public, anon, authenticated;

select cron.unschedule(jobid) from cron.job where jobname = 'tabiyui-checkins';
select cron.schedule('tabiyui-checkins', '* * * * *', 'select public.checkin_alerts()');

-- Live updates for the new tables.
do $$ declare t text; begin
  foreach t in array array['ideas', 'idea_interest', 'checkins'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
-- Moments: likes on trip photos and videos, and room for short videos in the media bucket.
-- Safe to run more than once.

create table if not exists public.likes (
  user_id uuid not null references auth.users on delete cascade,
  trip_id text not null references public.trips on delete cascade,
  photo_id text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, trip_id, photo_id)
);
create index if not exists likes_trip_idx on public.likes (trip_id);
alter table public.likes enable row level security;

drop policy if exists likes_read on public.likes;
drop policy if exists likes_insert on public.likes;
drop policy if exists likes_delete on public.likes;
-- Everyone signed in sees like counts; you add and remove only your own likes.
create policy likes_read on public.likes for select to authenticated using (true);
create policy likes_insert on public.likes for insert to authenticated with check (user_id = auth.uid());
create policy likes_delete on public.likes for delete to authenticated using (user_id = auth.uid());

-- Spam limit (same helper as messages and follows): at most 60 a minute, 600 an hour, 3000 a day.
drop trigger if exists limit_likes on public.likes;
create trigger limit_likes before insert on public.likes for each row execute function public.rate_limit('60', '600', '3000');

alter table public.likes replica identity full;
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'likes') then
    alter publication supabase_realtime add table public.likes;
  end if;
end $$;

-- Short trip videos: allow files up to 50 MB in the public media bucket (the app caps videos at 60 seconds).
update storage.buckets set file_size_limit = 52428800 where id = 'media';
-- Comments on moments (a finished trip's album in Explore). Safe to run more than once.

create table if not exists public.comments (
  id text primary key,
  trip_id text not null references public.trips on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  text text not null check (char_length(text) between 1 and 500),
  reply_to text,
  created_at timestamptz not null default now()
);
create index if not exists comments_trip_idx on public.comments (trip_id, created_at);
alter table public.comments enable row level security;

drop policy if exists comments_read on public.comments;
drop policy if exists comments_insert on public.comments;
drop policy if exists comments_delete on public.comments;
-- Everyone signed in can read comments; you post as yourself; you can delete your own comment,
-- the trip's host can remove comments on their trip, and the safety team can remove any.
create policy comments_read on public.comments for select to authenticated using (true);
create policy comments_insert on public.comments for insert to authenticated with check (user_id = auth.uid());
create policy comments_delete on public.comments for delete to authenticated using (
  user_id = auth.uid() or public.is_admin()
  or exists (select 1 from public.trips t where t.id = trip_id and t.owner_id = auth.uid()));

-- Spam limit: at most 10 a minute, 120 an hour, 500 a day.
drop trigger if exists limit_comments on public.comments;
create trigger limit_comments before insert on public.comments for each row execute function public.rate_limit('10', '120', '500');

alter table public.comments replica identity full;
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'comments') then
    alter publication supabase_realtime add table public.comments;
  end if;
end $$;

-- ======================================================================================
-- Admin usage screen: counts only, no personal details. Admins only. Safe to run more than once.
-- admin_usage(p_days) compares the last p_days days with the p_days before them.
-- ======================================================================================

create or replace function public.admin_usage(p_days int default 30) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  n int := least(greatest(coalesce(p_days, 30), 1), 365);
  t0 date := current_date - (n - 1);   -- first day of this period
  p0 date := t0 - n;                   -- first day of the period before
  r jsonb;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  with active as (
    select user_id as id, updated_at as at from public.user_state
    union all select user_id, created_at from public.messages where user_id is not null
    union all select user_id, created_at from public.requests
    union all select owner_id, created_at from public.trips
    union all select user_id, created_at from public.likes
    union all select user_id, created_at from public.comments
  ), ev as (
    select 'signups' as k, created_at as at from auth.users
    union all select 'trips', created_at from public.trips
    union all select 'requests', created_at from public.requests
    union all select 'accepted', created_at from public.requests where status = 'accepted'
    union all select 'messages', created_at from public.messages where user_id is not null
    union all select 'likes', created_at from public.likes
    union all select 'comments', created_at from public.comments
  ), days as (
    select d::date as day from generate_series(t0, current_date, interval '1 day') d
  )
  select jsonb_build_object(
    'days', n,
    'totals', jsonb_build_object(
      'people', (select count(*) from auth.users),
      'trips', (select count(*) from public.trips),
      'upcoming', (select count(*) from public.trips where coalesce(data->>'end', '') >= to_char(current_date, 'YYYY-MM-DD')),
      'pending', (select count(*) from public.verifications where status = 'pending'),
      'openReports', (select count(*) from public.reports where status = 'open'),
      'activeToday', (select count(distinct id) from active where at >= current_date)
    ),
    'now', coalesce((select jsonb_object_agg(k, c) from (select k, count(*) c from ev where at >= t0 group by k) x), '{}'::jsonb)
           || jsonb_build_object('active', (select count(distinct id) from active where at >= t0)),
    'prev', coalesce((select jsonb_object_agg(k, c) from (select k, count(*) c from ev where at >= p0 and at < t0 group by k) x), '{}'::jsonb)
           || jsonb_build_object('active', (select count(distinct id) from active where at >= p0 and at < t0)),
    'daily', (select jsonb_agg(x.j order by x.day) from (
        select d.day, jsonb_build_object('day', d.day, 'active', (select count(distinct id) from active a where a.at >= d.day and a.at < d.day + 1))
          || coalesce((select jsonb_object_agg(k, c) from (select k, count(*) c from ev where at >= d.day and at < d.day + 1 group by k) y), '{}'::jsonb) as j
        from days d) x),
    'funnel', jsonb_build_object(
      'signedUp', (select count(*) from auth.users),
      'profile', (select count(*) from public.profiles),
      'verified', (select count(*) from public.verifications where status = 'approved'),
      'inTrip', (select count(distinct u) from (select owner_id as u from public.trips union select unnest(members) from public.trips) m),
      'alerts', (select count(distinct user_id) from public.push_subscriptions)
    ),
    'top', (select coalesce(jsonb_agg(jsonb_build_object('name', name, 'trips', c) order by c desc, name), '[]'::jsonb) from (
        select data->>'destination' as name, count(*) as c from public.trips
        where coalesce(data->>'end', '') >= to_char(current_date, 'YYYY-MM-DD') and coalesce(data->>'destination', '') <> ''
        group by 1 order by 2 desc, 1 limit 6) t)
  ) into r;
  return r;
end $$;
revoke all on function public.admin_usage(int) from public, anon;
grant execute on function public.admin_usage(int) to authenticated;

-- Posts: travel videos and photos anyone signed in can share in Explore, with likes and comments.
-- Safe to run more than once.

create table if not exists public.posts (
  id text primary key,
  user_id uuid not null references auth.users on delete cascade,
  data jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists posts_user_idx on public.posts (user_id, created_at desc);
create index if not exists posts_time_idx on public.posts (created_at desc);
alter table public.posts enable row level security;

drop policy if exists posts_read on public.posts;
drop policy if exists posts_insert on public.posts;
drop policy if exists posts_delete on public.posts;
-- Everyone signed in sees posts; you post as yourself; you (or the safety team) can delete a post.
create policy posts_read on public.posts for select to authenticated using (true);
create policy posts_insert on public.posts for insert to authenticated with check (user_id = auth.uid());
create policy posts_delete on public.posts for delete to authenticated using (user_id = auth.uid() or public.is_admin());

-- Spam limit: at most 3 a minute, 15 an hour, 30 a day.
drop trigger if exists limit_posts on public.posts;
create trigger limit_posts before insert on public.posts for each row execute function public.rate_limit('3', '15', '30');

create table if not exists public.post_likes (
  user_id uuid not null references auth.users on delete cascade,
  post_id text not null references public.posts on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);
create index if not exists post_likes_post_idx on public.post_likes (post_id);
alter table public.post_likes enable row level security;
drop policy if exists post_likes_read on public.post_likes;
drop policy if exists post_likes_insert on public.post_likes;
drop policy if exists post_likes_delete on public.post_likes;
create policy post_likes_read on public.post_likes for select to authenticated using (true);
create policy post_likes_insert on public.post_likes for insert to authenticated with check (user_id = auth.uid());
create policy post_likes_delete on public.post_likes for delete to authenticated using (user_id = auth.uid());
drop trigger if exists limit_post_likes on public.post_likes;
create trigger limit_post_likes before insert on public.post_likes for each row execute function public.rate_limit('60', '600', '3000');

create table if not exists public.post_comments (
  id text primary key,
  post_id text not null references public.posts on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  text text not null check (char_length(text) between 1 and 500),
  reply_to text,
  created_at timestamptz not null default now()
);
create index if not exists post_comments_post_idx on public.post_comments (post_id, created_at);
alter table public.post_comments enable row level security;
drop policy if exists post_comments_read on public.post_comments;
drop policy if exists post_comments_insert on public.post_comments;
drop policy if exists post_comments_delete on public.post_comments;
-- You can delete your own comment; the person who posted can remove comments on their post; so can the safety team.
create policy post_comments_read on public.post_comments for select to authenticated using (true);
create policy post_comments_insert on public.post_comments for insert to authenticated with check (user_id = auth.uid());
create policy post_comments_delete on public.post_comments for delete to authenticated using (
  user_id = auth.uid() or public.is_admin()
  or exists (select 1 from public.posts p where p.id = post_id and p.user_id = auth.uid()));
drop trigger if exists limit_post_comments on public.post_comments;
create trigger limit_post_comments before insert on public.post_comments for each row execute function public.rate_limit('10', '120', '500');

-- Live updates.
alter table public.posts replica identity full;
alter table public.post_likes replica identity full;
alter table public.post_comments replica identity full;
do $$
declare t text;
begin
  foreach t in array array['posts', 'post_likes', 'post_comments'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
