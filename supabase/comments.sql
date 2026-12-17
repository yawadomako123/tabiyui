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
