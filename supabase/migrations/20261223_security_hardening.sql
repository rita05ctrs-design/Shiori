-- Correctifs de sécurité. À exécuter dans le SQL Editor de Supabase AVANT de déployer le code.
begin;

-- 1) Le créateur actuel garde son rôle (seulement s'il n'y a qu'un compte correspondant).
with owner as (
  select id from public.profiles
  where lower(regexp_replace(coalesce(username, ''), '[^a-zA-Z0-9]', '', 'g')) in ('6t79', 'enzolepg63')
     or lower(regexp_replace(coalesce(display_name, ''), '[^a-zA-Z0-9]', '', 'g')) in ('6t79', 'enzolepg63')
)
update public.profiles set role = 'creator'
where id in (select id from owner) and (select count(*) from owner) = 1;

-- 2) Un pseudo ne donne plus aucun droit.
create or replace function public.is_shiori_creator()
returns boolean language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'creator');
$$;

-- 3) Le rôle ne peut plus être choisi à la création ni modifié par son propriétaire.
-- security invoker : current_user doit être le rôle de l'appelant.
create or replace function public.prevent_role_self_escalation()
returns trigger language plpgsql security invoker set search_path = public
as $$
begin
  if current_user in ('anon', 'authenticated') and not public.is_shiori_creator() then
    if tg_op = 'INSERT' then
      new.role := 'user';
    else
      new.role := old.role;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists guard_profiles_role_change on public.profiles;
create trigger guard_profiles_role_change
  before insert or update on public.profiles
  for each row execute function public.prevent_role_self_escalation();

-- 4) Cache de traductions : lecture publique, écriture par le serveur uniquement.
drop policy if exists "Anyone can cache media translations" on public.media_translations;
drop policy if exists "Authenticated users can refresh cached media translations" on public.media_translations;
revoke insert, update, delete on public.media_translations from anon, authenticated;

-- 5) L'expéditeur n'a pas à modifier un message envoyé.
drop policy if exists "Recipients can mark direct messages read" on public.direct_messages;

commit;

-- Vérification : doit renvoyer exactement votre compte.
select username, role from public.profiles where role <> 'user';
