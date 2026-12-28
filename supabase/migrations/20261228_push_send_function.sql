-- Les alertes d'épisodes partent maintenant de la fonction Supabase `push-send`
-- (l'ancienne adresse du site ne répond plus). Aucune donnée n'est modifiée.
select cron.schedule(
  'shiori-episode-alerts',
  '*/10 * * * *',
  $job$
    select net.http_post(
      url := 'https://cjdjagfanqmetoqoqzes.supabase.co/functions/v1/push-send',
      headers := jsonb_build_object('Authorization', 'Bearer ' || (select cron_secret from public.push_config)),
      timeout_milliseconds := 30000
    )
    where exists (select 1 from public.push_subscriptions);
  $job$
);
