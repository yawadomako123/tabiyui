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
