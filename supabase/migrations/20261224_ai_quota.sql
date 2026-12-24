-- Limite quotidienne de l'IA, partagée entre tous les serveurs.
-- À exécuter dans le SQL Editor de Supabase. N'efface aucune donnée existante.
-- `bucket` contient une empreinte, jamais une adresse IP ; les lignes sont effacées après un jour.
create table if not exists public.ai_usage_daily (
  day date not null default current_date,
  bucket text not null,
  count integer not null default 0,
  primary key (day, bucket)
);

alter table public.ai_usage_daily enable row level security;
revoke all on public.ai_usage_daily from public, anon, authenticated;

-- Ajoute une demande et répond vrai, ou répond faux si la limite du jour est atteinte.
create or replace function public.consume_ai_quota(p_bucket text, p_limit integer)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  delete from public.ai_usage_daily where day < current_date - 1;
  insert into public.ai_usage_daily as u (day, bucket, count)
  values (current_date, p_bucket, 1)
  on conflict (day, bucket) do update set count = u.count + 1 where u.count < p_limit
  returning u.count into v_count;
  return v_count is not null;
end;
$$;

revoke all on function public.consume_ai_quota(text, integer) from public, anon, authenticated;
grant execute on function public.consume_ai_quota(text, integer) to service_role;
