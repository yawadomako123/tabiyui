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
