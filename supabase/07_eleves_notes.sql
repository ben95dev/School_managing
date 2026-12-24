-- Étapes 2 et 3 : classes, élèves, trimestres, notes et bulletins en ligne (après 01, installer, 04 et 05)
begin;

alter table public.ecoles add column if not exists seq_eleve int not null default 0;

-- Supprimer un élève supprime aussi ses notes et paiements
do $$ declare r record; begin
  for r in select conname, conrelid::regclass as t from pg_constraint
           where contype = 'f' and confrelid = 'public.eleves'::regclass and conrelid in ('public.notes'::regclass, 'public.paiements'::regclass) loop
    execute format('alter table %s drop constraint %I', r.t, r.conname);
    execute format('alter table %s add foreign key (ecole_id, eleve_id) references public.eleves(ecole_id, id) on delete cascade', r.t);
  end loop;
end $$;

create table if not exists public.decisions (
  id uuid primary key default gen_random_uuid(),
  ecole_id uuid not null, eleve_id uuid not null, annee text not null,
  classe text not null, moyenne numeric(4,2) not null, decision text not null check (decision in ('admis','redouble')),
  date_decision date not null default current_date,
  unique (eleve_id, annee),
  foreign key (ecole_id, eleve_id) references public.eleves(ecole_id, id) on delete cascade
);
create table if not exists public.archives (
  ecole_id uuid not null references public.ecoles(id), annee text not null, lignes jsonb not null,
  primary key (ecole_id, annee)
);
alter table public.decisions enable row level security;
alter table public.archives enable row level security;
revoke all on public.decisions, public.archives from anon, authenticated;
grant select, insert, update, delete on public.decisions to authenticated;
grant select on public.archives to authenticated;
drop policy if exists decisions_lire on public.decisions;
create policy decisions_lire on public.decisions for select to authenticated
  using (interne.a_role(ecole_id, '{admin,secretaire,comptable,enseignant}') or interne.est_mon_dossier(eleve_id));
drop policy if exists decisions_ecrire on public.decisions;
create policy decisions_ecrire on public.decisions for all to authenticated
  using (interne.a_role(ecole_id, '{admin}')) with check (interne.a_role(ecole_id, '{admin}'));
drop policy if exists archives_lire on public.archives;
create policy archives_lire on public.archives for select to authenticated using (interne.a_role(ecole_id, '{admin,secretaire}'));

grant delete on public.classes to authenticated;
drop policy if exists classes_supprimer on public.classes;
create policy classes_supprimer on public.classes for delete to authenticated using (interne.a_role(ecole_id, '{admin}'));

-- La fonction gerer-comptes crée et supprime les comptes élèves
grant select, insert, delete on public.eleves to service_role;
create or replace function public.prochain_matricule(e uuid) returns text language sql security definer set search_path = '' as
  $$ update public.ecoles set seq_eleve = seq_eleve + 1 where id = e
     returning code || substr(annee, 3, 2) || '-' || lpad(seq_eleve::text, 4, '0') $$;
revoke all on function public.prochain_matricule(uuid) from public, anon, authenticated;
grant execute on function public.prochain_matricule(uuid) to service_role;

-- Un élève connaît sa place sans lire les notes des autres : seules des moyennes sans nom sont renvoyées
create or replace function public.moyennes_classe(fins date[]) returns table (moi boolean, numero bigint, periode int, moyenne numeric)
language sql stable security definer set search_path = '' as $$
  with m as (select el.id, el.ecole_id, el.classe_id, ec.annee from public.eleves el join public.ecoles ec on ec.id = el.ecole_id
             where el.profil_id = auth.uid() and interne.role_actif() = 'eleve'),
  groupe as (select el.id, row_number() over (order by random()) as numero from public.eleves el join m on el.ecole_id = m.ecole_id and el.classe_id = m.classe_id
             where coalesce(el.details->>'statut', 'actif') = 'actif'),
  par_matiere as (select n.eleve_id, case when n.date_note <= fins[1] then 1 when n.date_note <= fins[2] then 2 else 3 end as periode,
             sum(n.note * n.coef) / sum(n.coef) as note, max(n.coef) as coef
             from public.notes n join m on n.ecole_id = m.ecole_id and n.annee = m.annee
             where n.valide group by 1, 2, n.matiere),
  par_periode as (select eleve_id, periode, sum(note * coef) / sum(coef) as moyenne from par_matiere group by 1, 2)
  select g.id = m.id, g.numero, p.periode, p.moyenne from groupe g cross join m left join par_periode p on p.eleve_id = g.id
$$;
revoke all on function public.moyennes_classe(date[]) from public, anon;
grant execute on function public.moyennes_classe(date[]) to authenticated;

-- Clôture de l'année en une seule opération : tout réussit, ou rien ne change
create or replace function public.cloturer_annee(e uuid, lignes jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare
  niveaux text[] := '{6e,5e,4e,3e,2nde,1re,Tle}'; an text; r record; i int; c uuid;
begin
  if not coalesce(interne.a_role(e, '{admin}'), false) then raise exception 'Réservé à l''administrateur.'; end if;
  select annee into an from public.ecoles where id = e for update;
  if exists (select 1 from public.eleves el where el.ecole_id = e and coalesce(el.details->>'statut', 'actif') = 'actif'
             and not exists (select 1 from public.decisions d where d.eleve_id = el.id and d.annee = an)) then
    raise exception 'Des bulletins restent à valider.';
  end if;
  insert into public.archives (ecole_id, annee, lignes) values (e, an, lignes);
  for r in select el.id, el.profil_id, cl.niveau, cl.section from public.eleves el
           join public.classes cl on cl.id = el.classe_id join public.decisions d on d.eleve_id = el.id and d.annee = an
           where el.ecole_id = e and d.decision = 'admis' and coalesce(el.details->>'statut', 'actif') = 'actif' loop
    i := array_position(niveaux, r.niveau);
    if i is null then continue; end if;
    if i < array_length(niveaux, 1) then
      insert into public.classes (ecole_id, niveau, section) values (e, niveaux[i + 1], r.section) on conflict (ecole_id, niveau, section) do nothing;
      select id into c from public.classes where ecole_id = e and niveau = niveaux[i + 1] and section = r.section;
      update public.eleves set classe_id = c where id = r.id;
    else
      update public.eleves set details = details || jsonb_build_object('statut', 'diplome', 'sortie', an) where id = r.id;
      update public.profils set desactive = true where id = r.profil_id;
    end if;
  end loop;
  update public.ecoles set annee = (split_part(an, '-', 1)::int + 1) || '-' || (split_part(an, '-', 2)::int + 1),
    trimestres = jsonb_build_object('trims', trimestres->'suivants'), date_limite = null where id = e;
end $$;
revoke all on function public.cloturer_annee(uuid, jsonb) from public, anon;
grant execute on function public.cloturer_annee(uuid, jsonb) to authenticated;

commit;
