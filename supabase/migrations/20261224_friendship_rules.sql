-- Seul le destinataire peut accepter une demande d'ami. À exécuter dans le SQL Editor de Supabase.
-- N'efface aucune donnée. Prérequis : 20261123_shiori_v2_enhancements.sql (is_pair_blocked).
begin;

-- Anciennes règles en double, dont une laissait l'auteur accepter sa propre demande.
drop policy if exists "Users can update own friendships" on public.friendships;

drop policy if exists "Users can send friend requests" on public.friendships;
create policy "Users can send friend requests"
  on public.friendships for insert to authenticated
  with check (
    auth.uid() = requester_id
    and status = 'PENDING'
    and not public.is_pair_blocked(requester_id, addressee_id)
  );

drop policy if exists "Addressees can accept friend requests" on public.friendships;
create policy "Addressees can accept friend requests"
  on public.friendships for update to authenticated
  using (auth.uid() = addressee_id)
  with check (
    auth.uid() = addressee_id
    and not public.is_pair_blocked(requester_id, addressee_id)
  );

-- Accepter une demande ne permet pas d'en changer les participants.
revoke update on public.friendships from anon, authenticated;
grant update (status, updated_at) on public.friendships to authenticated;

commit;

-- Vérification : une seule règle INSERT et une seule règle UPDATE.
select policyname, cmd, qual, with_check from pg_policies
where schemaname = 'public' and tablename = 'friendships' order by cmd;
