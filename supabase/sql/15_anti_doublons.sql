-- Refuse les nouveaux doublons (élèves et demandes en attente), sans toucher aux données existantes
create schema if not exists interne;

-- Compare les noms sans tenir compte des majuscules, des accents courants ni des espaces en trop
create or replace function interne.cle(t text) returns text language sql immutable set search_path = '' as $$
  select translate(lower(trim(regexp_replace(coalesce(t, ''), '\s+', ' ', 'g'))),
    'àâäÀÂÄéèêëÉÈÊËîïÎÏôöÔÖùûüÙÛÜçÇ', 'aaaaaaeeeeeeeeiiiioooouuuuuucc')
$$;

create or replace function interne.bloquer_doublon_demande() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.statut <> 'nouvelle' then return new; end if;
  -- deux envois simultanés passent l'un après l'autre
  perform pg_advisory_xact_lock(hashtext('demande' || new.ecole_id::text));
  if exists (select 1 from public.inscriptions i where i.ecole_id = new.ecole_id and i.statut = 'nouvelle'
      and interne.cle(i.eleve_nom) = interne.cle(new.eleve_nom) and interne.cle(i.eleve_prenom) = interne.cle(new.eleve_prenom)
      and i.naissance::text = new.naissance::text) then
    raise exception 'Une demande pour cet élève est déjà en attente.' using errcode = 'unique_violation';
  end if;
  return new;
end $$;

create or replace function interne.bloquer_doublon_eleve() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(new.details->>'naissance', '') = '' then return new; end if; -- homonymes possibles sans date
  if tg_op = 'UPDATE' then
    if interne.cle(new.nom) = interne.cle(old.nom) and interne.cle(new.prenom) = interne.cle(old.prenom)
       and new.details->>'naissance' is not distinct from old.details->>'naissance' then return new; end if;
  end if;
  perform pg_advisory_xact_lock(hashtext('eleve' || new.ecole_id::text));
  if exists (select 1 from public.eleves e where e.ecole_id = new.ecole_id and e.id <> new.id
      and interne.cle(e.nom) = interne.cle(new.nom) and interne.cle(e.prenom) = interne.cle(new.prenom)
      and e.details->>'naissance' = new.details->>'naissance') then
    raise exception 'Un élève avec ce nom, ce prénom et cette date de naissance existe déjà.' using errcode = 'unique_violation';
  end if;
  return new;
end $$;

drop trigger if exists inscriptions_doublon on public.inscriptions;
create trigger inscriptions_doublon before insert on public.inscriptions
  for each row execute function interne.bloquer_doublon_demande();
drop trigger if exists eleves_doublon on public.eleves;
create trigger eleves_doublon before insert or update of nom, prenom, details on public.eleves
  for each row execute function interne.bloquer_doublon_eleve();
