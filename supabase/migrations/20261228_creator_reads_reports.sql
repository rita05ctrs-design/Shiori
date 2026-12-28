-- Le site n'a plus la clé de service : le créateur lit les signalements avec son propre compte.
create policy "Creator can read reports" on public.content_reports
  for select to authenticated using ((select public.is_shiori_creator()));
