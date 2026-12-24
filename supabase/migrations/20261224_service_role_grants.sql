-- Droits de la clé serveur (service_role), limités à ce que le site utilise.
-- À exécuter dans le SQL Editor de Supabase. Ne modifie aucune donnée.

-- Réglages du site, annonces et registre des badges
grant select, insert, update on public.site_settings to service_role;
grant select on public.public_profiles to service_role;

-- Profils : colonnes utiles seulement, jamais les jetons AniList
grant select (id, username, display_name, avatar_url, accent_color, role, unlocked_badges, pinned_badges, created_at, stats_summary) on public.profiles to service_role;
grant update (role, unlocked_badges, pinned_badges, stats_summary) on public.profiles to service_role;

-- Badges attribués ou retirés par l'administration
grant select, insert, update, delete on public.user_badges to service_role;

-- Modération
grant select, delete on public.activity_events, public.activity_comments to service_role;

-- Traductions partagées
grant select, insert, update on public.media_translations to service_role;
