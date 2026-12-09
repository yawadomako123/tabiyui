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
