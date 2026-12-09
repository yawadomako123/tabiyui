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
