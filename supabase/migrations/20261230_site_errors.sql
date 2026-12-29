-- Erreurs rencontrées par les visiteurs : des totaux, sans compte, adresse IP ni titre consulté.
-- Une ligne par erreur différente, effacée 30 jours après sa dernière apparition.
create table if not exists public.site_errors (
  kind text not null,
  page text not null,
  message text not null,
  browser text not null,
  count bigint not null default 1,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  primary key (kind, page, message, browser)
);

alter table public.site_errors enable row level security;
revoke all on public.site_errors from public, anon, authenticated;
grant select on public.site_errors to authenticated, service_role;

create policy "Only creator can read site errors"
  on public.site_errors for select to authenticated using ((select public.is_shiori_creator()));

create or replace function public.report_site_error(p_kind text, p_page text, p_message text, p_browser text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_page text := left(coalesce(p_page, ''), 60);
  v_message text := left(coalesce(p_message, ''), 200);
  v_browser text := left(coalesce(p_browser, ''), 40);
begin
  if p_kind is null or p_kind not in ('page', 'script', 'server') or v_message = '' then
    return;
  end if;

  delete from public.site_errors where last_seen_at < now() - interval '30 days';

  update public.site_errors
  set count = count + 1, last_seen_at = now()
  where kind = p_kind and page = v_page and message = v_message and browser = v_browser;

  -- Anyone can call this function: 500 different errors at most
  if not found and (select count(*) from public.site_errors) < 500 then
    insert into public.site_errors as e (kind, page, message, browser)
    values (p_kind, v_page, v_message, v_browser)
    on conflict (kind, page, message, browser) do update set count = e.count + 1, last_seen_at = now();
  end if;
end;
$$;

revoke all on function public.report_site_error(text, text, text, text) from public;
grant execute on function public.report_site_error(text, text, text, text) to anon, authenticated;
