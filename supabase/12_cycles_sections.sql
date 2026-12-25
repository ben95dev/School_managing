-- Étape 8 : cycles et sections (après 09 ; peut être relancé sans risque)
begin;
create table if not exists public.sections (
  id uuid primary key default gen_random_uuid(),
  ecole_id uuid not null references public.ecoles(id) on delete cascade,
  nom text not null check (char_length(trim(nom)) between 2 and 60),
  unique (ecole_id, nom)
);
alter table public.sections enable row level security;
revoke all on public.sections from anon, authenticated;
grant select, insert, delete on public.sections to authenticated;
drop policy if exists sections_lire on public.sections;
create policy sections_lire on public.sections for select to authenticated
  using (interne.a_role(ecole_id, '{admin,secretaire,comptable,enseignant,eleve}'));
-- a_role laisse toujours passer le super admin
drop policy if exists sections_creer on public.sections;
create policy sections_creer on public.sections for insert to authenticated with check (interne.a_role(ecole_id, '{admin}'));
drop policy if exists sections_supprimer on public.sections;
create policy sections_supprimer on public.sections for delete to authenticated using (interne.a_role(ecole_id, '{admin}'));

-- Fin de 6ème primaire ou de 9ème : classe choisie pour l'an prochain (vide = l'élève quitte l'école)
alter table public.decisions add column if not exists classe_suivante uuid;

create or replace function public.cloturer_annee(e uuid, lignes jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare
  niveaux text[] := array['1ère primaire','2ème primaire','3ème primaire','4ème primaire','5ème primaire','6ème primaire',
    '7ème fondamentale','8ème fondamentale','9ème fondamentale',
    '1ère post-fondamentale','2ème post-fondamentale','3ème post-fondamentale'];
  an text; r record; i int; c uuid;
begin
  if not coalesce(interne.a_role(e, '{admin}'), false) then raise exception 'Réservé à l''administrateur.'; end if;
  select annee into an from public.ecoles where id = e for update;
  if exists (select 1 from public.eleves el where el.ecole_id = e and coalesce(el.details->>'statut', 'actif') = 'actif'
             and not exists (select 1 from public.decisions d where d.eleve_id = el.id and d.annee = an)) then
    raise exception 'Des bulletins restent à valider.';
  end if;
  if exists (select 1 from public.eleves el join public.classes cl on cl.id = el.classe_id
             where el.ecole_id = e and coalesce(el.details->>'statut', 'actif') = 'actif' and not (cl.niveau = any(niveaux))) then
    raise exception 'Des classes ont encore un ancien niveau : modifiez-les dans la page Classes.';
  end if;
  insert into public.archives (ecole_id, annee, lignes) values (e, an, lignes);
  for r in select el.id, el.profil_id, cl.niveau, cl.section, d.classe_suivante from public.eleves el
           join public.classes cl on cl.id = el.classe_id join public.decisions d on d.eleve_id = el.id and d.annee = an
           where el.ecole_id = e and d.decision = 'admis' and coalesce(el.details->>'statut', 'actif') = 'actif' loop
    i := array_position(niveaux, r.niveau);
    c := null;
    if r.niveau in ('6ème primaire', '9ème fondamentale') then
      if r.classe_suivante is not null then
        select id into c from public.classes where id = r.classe_suivante and ecole_id = e and niveau = niveaux[i + 1];
        if c is null then raise exception 'Une classe choisie pour l''an prochain n''existe plus : revalidez le bulletin.'; end if;
      end if;
    elsif i < array_length(niveaux, 1) then
      insert into public.classes (ecole_id, niveau, section) values (e, niveaux[i + 1], r.section) on conflict (ecole_id, niveau, section) do nothing;
      select id into c from public.classes where ecole_id = e and niveau = niveaux[i + 1] and section = r.section;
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
