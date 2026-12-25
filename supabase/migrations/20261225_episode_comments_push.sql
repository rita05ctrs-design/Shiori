-- Discussions par épisode et notifications push. N'efface et ne modifie aucune donnée existante.
begin;

-- 1. Discussions par épisode ---------------------------------------------------------------
create table if not exists public.episode_comments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  media_id integer not null check (media_id > 0),
  episode integer not null check (episode between 1 and 5000),
  body text not null check (char_length(trim(body)) between 1 and 600),
  created_at timestamptz not null default now()
);

create index if not exists idx_episode_comments_episode
  on public.episode_comments (media_id, episode, created_at desc);
create index if not exists idx_episode_comments_user on public.episode_comments (user_id);

alter table public.episode_comments enable row level security;
revoke all on public.episode_comments from public, anon, authenticated;
grant select on public.episode_comments to anon, authenticated;
grant insert (user_id, media_id, episode, body), delete on public.episode_comments to authenticated;

drop policy if exists "Visitors can read episode comments" on public.episode_comments;
create policy "Visitors can read episode comments"
  on public.episode_comments for select to anon using (true);

-- Deux membres dont l'un a bloqué l'autre ne se lisent pas
drop policy if exists "Members can read episode comments" on public.episode_comments;
create policy "Members can read episode comments"
  on public.episode_comments for select to authenticated
  using (not public.is_pair_blocked((select auth.uid()), user_id));

drop policy if exists "Members can write episode comments" on public.episode_comments;
create policy "Members can write episode comments"
  on public.episode_comments for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Authors and staff can delete episode comments" on public.episode_comments;
create policy "Authors and staff can delete episode comments"
  on public.episode_comments for delete to authenticated
  using ((select auth.uid()) = user_id or public.is_shiori_staff());

-- Les signalements s'affichent dans la page de modération
grant select on public.content_reports to service_role;

-- 2. Notifications push --------------------------------------------------------------------
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  -- Seulement les serveurs de notification des navigateurs : le site écrit à cette adresse
  endpoint text not null unique check (
    char_length(endpoint) <= 1000
    and endpoint ~ '^https://(fcm\.googleapis\.com|web\.push\.apple\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.notify\.windows\.com)/'
  ),
  p256dh text not null check (char_length(p256dh) between 80 and 100),
  auth text not null check (char_length(auth) between 16 and 40),
  lang text not null default 'fr' check (lang in ('fr', 'en', 'es', 'de', 'it', 'pt', 'ja')),
  created_at timestamptz not null default now()
);

create index if not exists idx_push_subscriptions_user on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from public, anon, authenticated, service_role;
grant select, insert, delete on public.push_subscriptions to authenticated;
grant select, delete on public.push_subscriptions to service_role;

drop policy if exists "Members manage their own push subscriptions" on public.push_subscriptions;
create policy "Members manage their own push subscriptions"
  on public.push_subscriptions for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Épisodes déjà annoncés à chaque membre : jamais deux fois le même
create table if not exists public.push_deliveries (
  user_id uuid not null references public.profiles(id) on delete cascade,
  media_id integer not null,
  episode integer not null,
  created_at timestamptz not null default now(),
  primary key (user_id, media_id, episode)
);

alter table public.push_deliveries enable row level security;
revoke all on public.push_deliveries from public, anon, authenticated, service_role;

-- Clés du service, une seule ligne, lisible uniquement par le serveur du site.
-- Les clés VAPID sont créées par le serveur à sa première utilisation.
create table if not exists public.push_config (
  id boolean primary key default true check (id),
  vapid_public text,
  vapid_private text,
  cron_secret text not null default encode(extensions.gen_random_bytes(32), 'hex')
);

alter table public.push_config enable row level security;
revoke all on public.push_config from public, anon, authenticated, service_role;
grant select, update (vapid_public, vapid_private) on public.push_config to service_role;
insert into public.push_config default values on conflict do nothing;

-- Reçoit les épisodes qui viennent de sortir, réserve les annonces à faire et les renvoie.
create or replace function public.claim_episode_alerts(p_aired jsonb)
returns table (
  subscription_id uuid, endpoint text, p256dh text, auth text, lang text,
  media_id integer, episode integer, title text, cover_image text
)
language sql
security definer
set search_path = ''
as $$
  with aired as (
    select (x ->> 'mediaId')::integer as media_id, max((x ->> 'episode')::integer) as episode
    from jsonb_array_elements(p_aired) x
    group by 1
  ),
  claimed as (
    insert into public.push_deliveries (user_id, media_id, episode)
    select l.user_id, a.media_id, a.episode
    from aired a
    join public.library_entries l
      on l.media_id = a.media_id and l.media_type = 'ANIME' and l.status = 'WATCHING'
      and l.progress < a.episode
    where exists (select 1 from public.push_subscriptions s where s.user_id = l.user_id)
    on conflict do nothing
    returning push_deliveries.user_id, push_deliveries.media_id, push_deliveries.episode
  )
  select s.id, s.endpoint, s.p256dh, s.auth, s.lang, c.media_id, c.episode, l.title, l.cover_image
  from claimed c
  join public.library_entries l on l.user_id = c.user_id and l.media_id = c.media_id
  cross join lateral (
    select * from public.push_subscriptions p
    where p.user_id = c.user_id order by p.created_at desc limit 5
  ) s;
$$;

revoke all on function public.claim_episode_alerts(jsonb) from public, anon, authenticated;
grant execute on function public.claim_episode_alerts(jsonb) to service_role;

-- 3. Réveil du site toutes les 10 minutes --------------------------------------------------
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

select cron.schedule(
  'shiori-episode-alerts',
  '*/10 * * * *',
  $job$
    select net.http_post(
      url := 'https://shiori-lac.vercel.app/api/push/send',
      headers := jsonb_build_object('Authorization', 'Bearer ' || (select cron_secret from public.push_config)),
      timeout_milliseconds := 30000
    )
    where exists (select 1 from public.push_subscriptions);
  $job$
);

select cron.schedule(
  'shiori-push-cleanup',
  '17 4 * * *',
  $job$
    delete from public.push_deliveries where created_at < now() - interval '14 days';
    delete from cron.job_run_details where end_time < now() - interval '3 days';
  $job$
);

commit;
