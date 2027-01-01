-- Render answers robots.txt itself while the site sleeps, so the old job never woke it: ask a real file.
-- Same name: cron.schedule replaces the job.
select cron.schedule(
  'shiori-keep-awake',
  '*/5 * * * *',
  $$
    -- the free sites share 750 h a month: in 31-day months, 3 h of sleep on the last 10 nights keeps a margin
    select net.http_get(
      url := 'https://shiori-ba4a.onrender.com/manifest.json',
      timeout_milliseconds := 90000
    )
    where not (
      extract(hour from now() at time zone 'utc') between 2 and 4
      and extract(day from now() at time zone 'utc') >= 22
      and extract(day from date_trunc('month', now() at time zone 'utc') + interval '1 month - 1 day') = 31
    );
  $$
);
