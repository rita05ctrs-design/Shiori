-- Permet à chaque membre de supprimer son propre compte, et seulement le sien.
-- À exécuter dans le SQL Editor de Supabase AVANT de déployer le code.
-- La suppression de l'identifiant efface en cascade le profil et toutes les tables liées.
create or replace function public.delete_own_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentification requise';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

revoke all on function public.delete_own_account() from public, anon;
grant execute on function public.delete_own_account() to authenticated;
