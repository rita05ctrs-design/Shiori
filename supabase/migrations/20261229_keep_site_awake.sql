-- Garde le site gratuit réveillé : le réveil prévu chez GitHub part en retard ou pas du tout.
-- Pause de 2 h à 5 h UTC, car Render offre 750 h par mois. Aucune donnée n'est modifiée.
select cron.schedule(
  'shiori-keep-awake',
  '*/10 0-1,5-23 * * *',
  $job$
    select net.http_get(
      url := 'https://shiori-ba4a.onrender.com/robots.txt',
      timeout_milliseconds := 60000
    );
  $job$
);
