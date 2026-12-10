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
