-- Saisie des notes : enseignants, personnel autorisé et super admin
create or replace function interne.peut_saisir(e uuid) returns boolean language sql stable security definer set search_path = '' as
  $$ select exists (select 1 from public.profils where id = auth.uid() and not bloque and not desactive
       and (role = 'super' or (ecole_id = e and (role = 'enseignant' or (peut_modifier_notes and role in ('secretaire','comptable')))))) $$;
grant execute on function interne.peut_saisir(uuid) to authenticated;

alter policy notes_lire on public.notes using (interne.a_role(ecole_id, '{admin,secretaire,enseignant}')
  or interne.peut_saisir(ecole_id) or (valide and interne.est_mon_dossier(eleve_id)));
alter policy notes_creer on public.notes with check (interne.peut_saisir(ecole_id));
alter policy notes_modifier on public.notes
  using (interne.peut_saisir(ecole_id) and (not valide or interne.peut_corriger() or interne.role_actif() = 'super'))
  with check (interne.peut_saisir(ecole_id));
alter policy notes_supprimer on public.notes
  using (interne.peut_saisir(ecole_id) and (not valide or interne.peut_corriger() or interne.role_actif() = 'super'));
alter policy eleves_lire on public.eleves using (interne.a_role(ecole_id, '{admin,secretaire,comptable,enseignant}') or interne.est_mon_dossier(id));
