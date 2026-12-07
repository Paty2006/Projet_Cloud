-- =====================================================================================
-- Outil Marie - Stockage des pièces justificatives dans Supabase (2e partie de l'hébergement)
-- À exécuter une fois dans : Supabase > SQL Editor > New query > coller tout > Run
-- Peut être relancé sans danger (il remplace ce qu'il a déjà créé).
--
-- Prérequis : Supabase > Authentication > Sign In / Providers > Third-Party Auth > Firebase,
-- avec l'identifiant de projet  projet-cloud-73e07.  Ainsi, Supabase accepte la connexion Firebase
-- de l'application : il n'y a pas de deuxième mot de passe.
--
-- Qui a accès ?
--   - Lecture (voir, télécharger) : les membres de l'équipe listés dans public.team_members.
--   - Écriture (ajouter, remplacer, supprimer) : seulement le rôle full_access.
--   - Tout le reste (visiteurs, comptes d'un autre projet Firebase) : refusé.
-- La liste team_members reprend la collection allowed_users de Firestore : quand on ajoute ou
-- retire une personne de l'équipe, il faut le faire aux deux endroits (voir README.md).
-- =====================================================================================

-- 1) Liste de l'équipe, modifiable dans Supabase > Table Editor > team_members.
create table if not exists public.team_members (
  email      text primary key check (email = lower(email)),
  role       text not null check (role in ('full_access', 'dashboard_only')),
  created_at timestamptz not null default now()
);

-- Personne ne peut lire cette table par l'API : seule la fonction ci-dessous la consulte.
alter table public.team_members enable row level security;
revoke all on public.team_members from anon, authenticated;

-- 2) Rôle de la personne connectée, ou null si elle ne fait pas partie de l'équipe.
--    Le jeton doit venir du projet Firebase de l'application (iss + aud).
create or replace function public.firebase_team_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select tm.role
  from public.team_members tm
  where (auth.jwt() ->> 'iss') = 'https://securetoken.google.com/projet-cloud-73e07'
    and (auth.jwt() ->> 'aud') = 'projet-cloud-73e07'
    and tm.email = lower(auth.jwt() ->> 'email')
$$;

revoke all on function public.firebase_team_role() from public;
grant execute on function public.firebase_team_role() to anon, authenticated;

-- 3) Espace de stockage privé : un dossier par activité, 25 Mo maximum par fichier.
insert into storage.buckets (id, name, public, file_size_limit)
values ('pieces-justificatives', 'pieces-justificatives', false, 26214400)
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit;

-- 4) Règles d'accès aux fichiers.
drop policy if exists "pieces_select_equipe" on storage.objects;
drop policy if exists "pieces_insert_full_access" on storage.objects;
drop policy if exists "pieces_update_full_access" on storage.objects;
drop policy if exists "pieces_delete_full_access" on storage.objects;

create policy "pieces_select_equipe"
on storage.objects for select
to anon, authenticated
using (
  bucket_id = 'pieces-justificatives'
  and (select public.firebase_team_role()) in ('full_access', 'dashboard_only')
);

create policy "pieces_insert_full_access"
on storage.objects for insert
to anon, authenticated
with check (
  bucket_id = 'pieces-justificatives'
  and (select public.firebase_team_role()) = 'full_access'
);

create policy "pieces_update_full_access"
on storage.objects for update
to anon, authenticated
using (
  bucket_id = 'pieces-justificatives'
  and (select public.firebase_team_role()) = 'full_access'
)
with check (
  bucket_id = 'pieces-justificatives'
  and (select public.firebase_team_role()) = 'full_access'
);

create policy "pieces_delete_full_access"
on storage.objects for delete
to anon, authenticated
using (
  bucket_id = 'pieces-justificatives'
  and (select public.firebase_team_role()) = 'full_access'
);

-- 5) Membres de l'équipe (mêmes comptes que allowed_users dans Firestore).
insert into public.team_members (email, role) values
  ('admin@example.com', 'full_access'),
  ('gestionnaire@example.com', 'dashboard_only')
on conflict (email) do update set role = excluded.role;
