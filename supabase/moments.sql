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
