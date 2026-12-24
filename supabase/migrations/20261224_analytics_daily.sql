-- Mesure d'audience sans cookie : des totaux par jour, aucune donnée personnelle.
-- À exécuter dans le SQL Editor de Supabase.
-- Lecture : select * from public.analytics_daily order by day desc, event;
create table if not exists public.analytics_daily (
  day date not null default current_date,
  event text not null,
  count bigint not null default 0,
  primary key (day, event)
);

alter table public.analytics_daily enable row level security;
revoke all on public.analytics_daily from anon, authenticated;
grant select on public.analytics_daily to authenticated;

drop policy if exists "Only creator can read analytics" on public.analytics_daily;
create policy "Only creator can read analytics"
  on public.analytics_daily for select to authenticated using (public.is_shiori_creator());

create or replace function public.track_event(event_name text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if event_name in ('new_visitor', 'return_7d', 'list_add', 'signup', 'share') then
    insert into public.analytics_daily as a (day, event, count)
    values (current_date, event_name, 1)
    on conflict (day, event) do update set count = a.count + 1;
  end if;
end;
$$;

revoke all on function public.track_event(text) from public;
grant execute on function public.track_event(text) to anon, authenticated;
