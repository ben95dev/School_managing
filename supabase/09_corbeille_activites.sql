-- Étape 5 : corbeille et journal des activités (après 08 ; peut être relancé sans risque)
begin;

alter table public.profils add column if not exists supprime boolean not null default false;
alter table public.profils add column if not exists modifie_par uuid;
alter table public.eleves add column if not exists cree_par uuid;

create table if not exists public.activites (
  id bigint generated always as identity primary key,
  ecole_id uuid not null references public.ecoles(id) on delete cascade,
  cree_le timestamptz not null default now(),
  auteur_id uuid, auteur text not null default '', type text not null, texte text not null
);
create index if not exists activites_ecole on public.activites (ecole_id, cree_le desc);
create table if not exists public.corbeille (
  id uuid primary key default gen_random_uuid(),
  ecole_id uuid not null references public.ecoles(id) on delete cascade,
  genre text not null check (genre in ('eleve','note','classe')),
  libelle text not null, donnees jsonb not null,
  supprime_le timestamptz not null default now(), supprime_par text not null default ''
);
alter table public.activites enable row level security;
alter table public.corbeille enable row level security;
-- Aucune écriture depuis le navigateur : seuls les déclencheurs et fonctions écrivent
revoke all on public.activites, public.corbeille from anon, authenticated;
grant select on public.activites, public.corbeille to authenticated;
drop policy if exists activites_lire on public.activites;
create policy activites_lire on public.activites for select to authenticated using (
  interne.a_role(ecole_id, '{admin}')
  or (type in ('eleve','classe','bulletin','paiement') and interne.a_role(ecole_id, '{secretaire}'))
  or (type = 'paiement' and interne.a_role(ecole_id, '{comptable}')));
drop policy if exists corbeille_lire on public.corbeille;
create policy corbeille_lire on public.corbeille for select to authenticated using (interne.a_role(ecole_id, '{admin}'));

create or replace function interne.noter(e uuid, t text, x text, qui uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare a uuid := coalesce(auth.uid(), qui);
begin
  if e is null or current_setting('app.restauration', true) = '1' then return; end if;
  insert into public.activites (ecole_id, auteur_id, auteur, type, texte)
  values (e, a, coalesce((select nom from public.profils where id = a), ''), t, x);
end $$;

create or replace function interne.suivre() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  n jsonb := case when tg_op = 'DELETE' then '{}' else to_jsonb(new) end;
  o jsonb := case when tg_op = 'INSERT' then '{}' else to_jsonb(old) end;
  l jsonb; nom_eleve text;
begin
  l := case when tg_op = 'DELETE' then o else n end;
  if l ? 'eleve_id' then select nom || ' ' || prenom into nom_eleve from public.eleves where id = (l->>'eleve_id')::uuid; end if;

  if tg_table_name = 'eleves' then
    if tg_op = 'INSERT' then perform interne.noter(new.ecole_id, 'eleve', 'Élève inscrit : ' || new.nom || ' ' || new.prenom, new.cree_par);
    elsif n <> o then perform interne.noter(new.ecole_id, 'eleve', 'Élève modifié : ' || new.nom || ' ' || new.prenom); end if;
  elsif tg_table_name = 'notes' then
    -- nom_eleve est vide quand la note part avec son élève : déjà noté
    if nom_eleve is not null and n <> o then
      perform interne.noter((l->>'ecole_id')::uuid, 'bulletin',
        case tg_op when 'INSERT' then 'Note ajoutée' when 'DELETE' then 'Note supprimée'
          else case when n->>'valide' <> o->>'valide' then 'Note validée' else 'Note modifiée' end end
        || ' : ' || nom_eleve || ', ' || (l->>'matiere') || ' ' || (l->>'note') || '/20'
        || case when tg_op = 'UPDATE' and n->>'note' <> o->>'note' then ' (avant : ' || (o->>'note') || ')' else '' end);
    end if;
  elsif tg_table_name = 'decisions' then
    perform interne.noter(new.ecole_id, 'bulletin', 'Bulletin validé : ' || coalesce(nom_eleve, '') || ' (' || new.decision || ')');
  elsif tg_table_name = 'classes' then
    if n <> o then perform interne.noter((l->>'ecole_id')::uuid, 'classe',
      case tg_op when 'INSERT' then 'Classe créée' when 'DELETE' then 'Classe supprimée' else 'Classe modifiée' end
      || ' : ' || (l->>'niveau') || ' ' || (l->>'section') || ' (frais ' || (l->>'frais') || ' ' || (l->>'devise') || ')'); end if;
  elsif tg_table_name = 'paiements' then
    if tg_op = 'INSERT' then
      perform interne.noter(new.ecole_id, 'paiement', 'Paiement de ' || new.montant || ' ' || new.devise || ' : ' || coalesce(nom_eleve, '') || ' (' || coalesce(new.recu, '') || ')');
    elsif o->>'annule_le' is null and n->>'annule_le' is not null then
      perform interne.noter(new.ecole_id, 'paiement', 'Paiement ' || coalesce(new.recu, '') || ' annulé : ' || coalesce(new.motif_annulation, ''));
    end if;
  elsif tg_table_name = 'profils' then
    if tg_op = 'INSERT' then
      if new.role <> 'eleve' then perform interne.noter(new.ecole_id, 'personnel', 'Compte créé : ' || new.nom || ' (' || new.role || ')', new.modifie_par); end if;
    elsif new.supprime = old.supprime
      and (n - 'modifie_par' - 'mdp_temporaire' <> o - 'modifie_par' - 'mdp_temporaire' or (new.mdp_temporaire and not old.mdp_temporaire)) then
      perform interne.noter(new.ecole_id, 'personnel', case
        when new.bloque <> old.bloque then case when new.bloque then 'Compte bloqué' else 'Compte débloqué' end
        when new.desactive <> old.desactive then case when new.desactive then 'Compte désactivé' else 'Compte réactivé' end
        when new.peut_modifier_notes <> old.peut_modifier_notes then case when new.peut_modifier_notes then 'Correction des notes accordée' else 'Correction des notes retirée' end
        when new.mdp_temporaire and not old.mdp_temporaire then 'Mot de passe réinitialisé'
        else 'Compte modifié' end || ' : ' || new.nom, new.modifie_par);
    end if;
  elsif tg_table_name = 'ecoles' then
    if new.annee <> old.annee then perform interne.noter(new.id, 'bulletin', 'Année ' || old.annee || ' clôturée'); end if;
    if new.trimestres is distinct from old.trimestres and new.annee = old.annee then perform interne.noter(new.id, 'classe', 'Dates des trimestres modifiées'); end if;
    if new.date_limite is distinct from old.date_limite and new.date_limite is not null then perform interne.noter(new.id, 'classe', 'Date limite de paiement : ' || to_char(new.date_limite, 'DD/MM/YYYY')); end if;
  elsif tg_table_name = 'inscriptions' then
    perform interne.noter(new.ecole_id, 'eleve', case when tg_op = 'INSERT' then 'Demande d’inscription reçue' else 'Demande d’inscription ' || new.statut end
      || ' : ' || new.eleve_nom || ' ' || new.eleve_prenom);
  end if;
  return null;
end $$;

do $$ declare t record; begin
  for t in select * from (values ('eleves','insert or update'), ('notes','insert or update or delete'), ('decisions','insert'),
      ('classes','insert or update or delete'), ('paiements','insert or update'), ('profils','insert or update'),
      ('ecoles','update'), ('inscriptions','insert or update')) v(nom, quand) loop
    execute format('drop trigger if exists %I on public.%I', t.nom || '_suivre', t.nom);
    execute format('create trigger %I after %s on public.%I for each row execute function interne.suivre()', t.nom || '_suivre', t.quand, t.nom);
  end loop;
end $$;

-- Tout ce qui est supprimé est d'abord copié dans la corbeille
create or replace function interne.jeter() returns trigger
language plpgsql security definer set search_path = '' as $$
declare qui text := coalesce((select nom from public.profils where id = auth.uid()), ''); el text; compte boolean;
begin
  if tg_table_name = 'eleves' then
    select desactive into compte from public.profils where id = old.profil_id;
    insert into public.corbeille (ecole_id, genre, libelle, donnees, supprime_par) values (old.ecole_id, 'eleve',
      old.nom || ' ' || old.prenom || ' (' || old.matricule || ')',
      jsonb_build_object('eleve', to_jsonb(old), 'desactive', coalesce(compte, false),
        'notes', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.notes x where x.eleve_id = old.id),
        'decisions', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.decisions x where x.eleve_id = old.id)), qui);
    update public.profils set desactive = true, supprime = true where id = old.profil_id;
    perform interne.noter(old.ecole_id, 'eleve', 'Élève mis à la corbeille : ' || old.nom || ' ' || old.prenom);
  elsif tg_table_name = 'notes' then
    select nom || ' ' || prenom into el from public.eleves where id = old.eleve_id;
    if el is not null then
      insert into public.corbeille (ecole_id, genre, libelle, donnees, supprime_par)
      values (old.ecole_id, 'note', el || ' : ' || old.matiere || ' ' || old.note || '/20', to_jsonb(old), qui);
    end if;
  else
    insert into public.corbeille (ecole_id, genre, libelle, donnees, supprime_par)
    values (old.ecole_id, 'classe', trim(old.niveau || ' ' || old.section), to_jsonb(old), qui);
  end if;
  return old;
end $$;
do $$ declare t text; begin
  foreach t in array array['eleves','notes','classes'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_jeter', t);
    execute format('create trigger %I before delete on public.%I for each row execute function interne.jeter()', t || '_jeter', t);
  end loop;
end $$;

create or replace function public.supprimer_eleve(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare e uuid;
begin
  select ecole_id into e from public.eleves where id = p_id;
  if not found or not coalesce(interne.a_role(e, '{admin}'), false) then raise exception 'Suppression réservée à l''administrateur.'; end if;
  delete from public.eleves where id = p_id;
end $$;

create or replace function public.restaurer(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.corbeille; el public.eleves;
begin
  select * into c from public.corbeille where id = p_id for update;
  if not found or not coalesce(interne.a_role(c.ecole_id, '{admin}'), false) then raise exception 'Restauration réservée à l''administrateur.'; end if;
  perform set_config('app.restauration', '1', true);
  if c.genre = 'classe' then
    insert into public.classes select * from jsonb_populate_record(null::public.classes, c.donnees);
  elsif c.genre = 'note' then
    if not exists (select 1 from public.eleves where id = (c.donnees->>'eleve_id')::uuid) then raise exception 'Restaurez d''abord l''élève.'; end if;
    insert into public.notes select * from jsonb_populate_record(null::public.notes, c.donnees);
  else
    el := jsonb_populate_record(null::public.eleves, c.donnees->'eleve');
    if not exists (select 1 from public.classes where id = el.classe_id) then raise exception 'Restaurez d''abord la classe de cet élève.'; end if;
    if not exists (select 1 from public.profils where id = el.profil_id) then el.profil_id := null; end if;
    insert into public.eleves select el.*;
    insert into public.notes select * from jsonb_populate_recordset(null::public.notes, c.donnees->'notes');
    insert into public.decisions select * from jsonb_populate_recordset(null::public.decisions, c.donnees->'decisions');
    update public.profils set desactive = (c.donnees->>'desactive')::boolean, supprime = false where id = el.profil_id;
  end if;
  delete from public.corbeille where id = p_id;
  perform set_config('app.restauration', '', true);
  perform interne.noter(c.ecole_id, case c.genre when 'note' then 'bulletin' else c.genre end, 'Restauré depuis la corbeille : ' || c.libelle);
exception when unique_violation then
  raise exception 'Impossible : un élément identique existe déjà.';
end $$;
revoke all on function public.supprimer_eleve(uuid), public.restaurer(uuid) from public, anon;
grant execute on function public.supprimer_eleve(uuid), public.restaurer(uuid) to authenticated;

commit;
