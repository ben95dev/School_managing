-- Étape 7 : photos dans Supabase Storage (après 09 ; peut être relancé sans risque)
begin;
-- Espace privé : images JPEG de 150 Ko au maximum
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 150000, '{image/jpeg}')
on conflict (id) do update set public = false, file_size_limit = 150000, allowed_mime_types = '{image/jpeg}';

create or replace function interne.mon_ecole() returns uuid language sql stable security definer set search_path = '' as
  $$ select ecole_id from public.profils where id = auth.uid() $$;
-- Chaque fichier s'appelle <école>/<profil>.jpg (« reseau » pour le super admin)
create or replace function interne.ma_photo(chemin text) returns boolean language sql stable security definer set search_path = '' as
  $$ select interne.role_actif() is not null and chemin = coalesce(interne.mon_ecole()::text, 'reseau') || '/' || auth.uid() || '.jpg' $$;
create or replace function interne.voit_photo(chemin text) returns boolean language sql stable security definer set search_path = '' as
  $$ select interne.ma_photo(chemin) or exists (select 1 from public.ecoles e
       where e.id::text = split_part(chemin, '/', 1) and interne.a_role(e.id, '{admin,secretaire}')) $$;
grant execute on function interne.mon_ecole(), interne.ma_photo(text), interne.voit_photo(text) to authenticated;

drop policy if exists photos_fichiers_lire on storage.objects;
create policy photos_fichiers_lire on storage.objects for select to authenticated
  using (bucket_id = 'photos' and interne.voit_photo(name));
drop policy if exists photos_fichiers_creer on storage.objects;
create policy photos_fichiers_creer on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and interne.ma_photo(name));
drop policy if exists photos_fichiers_modifier on storage.objects;
create policy photos_fichiers_modifier on storage.objects for update to authenticated
  using (bucket_id = 'photos' and interne.ma_photo(name)) with check (bucket_id = 'photos' and interne.ma_photo(name));
commit;
