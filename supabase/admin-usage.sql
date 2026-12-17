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
