-- Étape 9 : cycles et niveaux dans la base (après 12 ; peut être relancé sans risque)
begin;
create table if not exists public.niveaux (
  nom text primary key, cycle text not null, ordre int not null unique
);
insert into public.niveaux (ordre, cycle, nom) values
  (1,'Primaire','1ère primaire'), (2,'Primaire','2ème primaire'), (3,'Primaire','3ème primaire'),
  (4,'Primaire','4ème primaire'), (5,'Primaire','5ème primaire'), (6,'Primaire','6ème primaire'),
  (7,'Fondamental','7ème fondamentale'), (8,'Fondamental','8ème fondamentale'), (9,'Fondamental','9ème fondamentale'),
  (10,'Post-fondamental','1ère post-fondamentale'), (11,'Post-fondamental','2ème post-fondamentale'), (12,'Post-fondamental','3ème post-fondamentale')
on conflict do nothing;
alter table public.niveaux enable row level security;
revoke all on public.niveaux from anon, authenticated;
-- Liste commune à toutes les écoles : lisible par tous, modifiable par le super admin seulement
grant select on public.niveaux to anon, authenticated;
grant insert, update, delete on public.niveaux to authenticated;
drop policy if exists niveaux_lire on public.niveaux;
create policy niveaux_lire on public.niveaux for select to anon, authenticated using (true);
drop policy if exists niveaux_gerer on public.niveaux;
create policy niveaux_gerer on public.niveaux for all to authenticated
  using (interne.role_actif() = 'super') with check (interne.role_actif() = 'super');

create or replace function public.cloturer_annee(e uuid, lignes jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare
  ordre_niveaux text[] := array(select nom from public.niveaux order by ordre);
  an text; r record; i int; c uuid;
begin
  if not coalesce(interne.a_role(e, '{admin}'), false) then raise exception 'Réservé à l''administrateur.'; end if;
  select annee into an from public.ecoles where id = e for update;
  if exists (select 1 from public.eleves el where el.ecole_id = e and coalesce(el.details->>'statut', 'actif') = 'actif'
             and not exists (select 1 from public.decisions d where d.eleve_id = el.id and d.annee = an)) then
    raise exception 'Des bulletins restent à valider.';
  end if;
  if exists (select 1 from public.eleves el join public.classes cl on cl.id = el.classe_id
             where el.ecole_id = e and coalesce(el.details->>'statut', 'actif') = 'actif' and not (cl.niveau = any(ordre_niveaux))) then
    raise exception 'Des classes ont encore un ancien niveau : modifiez-les dans la page Classes.';
  end if;
  insert into public.archives (ecole_id, annee, lignes) values (e, an, lignes);
  for r in select el.id, el.profil_id, cl.niveau, cl.section, d.classe_suivante from public.eleves el
           join public.classes cl on cl.id = el.classe_id join public.decisions d on d.eleve_id = el.id and d.annee = an
           where el.ecole_id = e and d.decision = 'admis' and coalesce(el.details->>'statut', 'actif') = 'actif' loop
    i := array_position(ordre_niveaux, r.niveau);
    c := null;
    if (select cycle from public.niveaux where nom = r.niveau) <> (select cycle from public.niveaux where nom = ordre_niveaux[i + 1]) then
      if r.classe_suivante is not null then
        select id into c from public.classes where id = r.classe_suivante and ecole_id = e and niveau = ordre_niveaux[i + 1];
        if c is null then raise exception 'Une classe choisie pour l''an prochain n''existe plus : revalidez le bulletin.'; end if;
      end if;
    elsif i < array_length(ordre_niveaux, 1) then
      insert into public.classes (ecole_id, niveau, section) values (e, ordre_niveaux[i + 1], r.section) on conflict (ecole_id, niveau, section) do nothing;
      select id into c from public.classes where ecole_id = e and niveau = ordre_niveaux[i + 1] and section = r.section;
    end if;
    if c is not null then update public.eleves set classe_id = c where id = r.id;
    else
      update public.eleves set details = details || jsonb_build_object('statut', 'diplome', 'sortie', an) where id = r.id;
      update public.profils set desactive = true where id = r.profil_id;
    end if;
  end loop;
  update public.ecoles set annee = (split_part(an, '-', 1)::int + 1) || '-' || (split_part(an, '-', 2)::int + 1),
    trimestres = jsonb_build_object('trims', trimestres->'suivants'), date_limite = null where id = e;
end $$;
commit;
