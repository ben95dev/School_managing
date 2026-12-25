-- Étape 4 : paiements et reçus en ligne (à exécuter après 07 ; peut être relancé sans risque)
begin;

alter table public.ecoles add column if not exists seq_recu int not null default 0;
alter table public.paiements
  add column if not exists mode text not null default 'Espèces',
  add column if not exists bordereau text not null default '',
  add column if not exists heure text not null default '00:00',
  add column if not exists recu text,
  add column if not exists cree_par uuid references public.profils(id) on delete set null,
  add column if not exists annule_le timestamptz,
  add column if not exists annule_par uuid references public.profils(id) on delete set null,
  add column if not exists motif_annulation text;
create unique index if not exists paiements_recu_unique on public.paiements (ecole_id, recu);

-- Plus d'écriture directe : tout passe par les deux fonctions ci-dessous
revoke insert, update, delete on public.paiements from authenticated;
drop policy if exists paiements_creer on public.paiements;

create or replace function public.enregistrer_paiement(
  p_id uuid, p_eleve uuid, p_montant numeric, p_mode text, p_bordereau text, p_date date, p_heure text)
returns public.paiements language plpgsql security definer set search_path = '' as $$
declare
  el record; an text; n int; deja numeric; p public.paiements;
begin
  select e.ecole_id, e.details, c.frais, c.devise into el
    from public.eleves e join public.classes c on c.id = e.classe_id where e.id = p_eleve;
  if not found or not coalesce(interne.a_role(el.ecole_id, '{admin,secretaire,comptable}'), false) then
    raise exception 'Vous n''avez pas le droit d''enregistrer ce paiement.';
  end if;
  -- Verrou sur l'école : deux caissiers ne peuvent pas obtenir le même numéro ni dépasser le solde
  select annee into an from public.ecoles where id = el.ecole_id for update;
  -- Double clic ou nouvel essai après une coupure : on renvoie le paiement déjà enregistré
  select * into p from public.paiements where id = p_id and ecole_id = el.ecole_id;
  if found then return p; end if;
  if coalesce(el.details->>'statut', 'actif') <> 'actif' then raise exception 'Cet élève n''est plus actif.'; end if;
  if p_montant is null or round(p_montant, 2) <= 0 then raise exception 'Le montant doit être supérieur à zéro.'; end if;
  if p_mode is null or p_mode not in ('Banque', 'Mobile Money', 'Espèces') then raise exception 'Mode de paiement inconnu.'; end if;
  if p_mode = 'Banque' and trim(coalesce(p_bordereau, '')) = '' then raise exception 'Le numéro de bordereau est obligatoire.'; end if;
  if p_date > current_date + 1 then raise exception 'La date ne peut pas être dans le futur.'; end if;
  select coalesce(sum(montant), 0) into deja from public.paiements
    where eleve_id = p_eleve and annee = an and devise = el.devise and annule_le is null;
  if el.frais > 0 and round(p_montant, 2) > el.frais - deja then
    raise exception 'Le montant dépasse le reste à payer.';
  end if;
  update public.ecoles set seq_recu = seq_recu + 1 where id = el.ecole_id returning seq_recu into n;
  insert into public.paiements (id, ecole_id, eleve_id, annee, montant, devise, date_paiement, mode, bordereau, heure, recu, cree_par)
  values (p_id, el.ecole_id, p_eleve, an, round(p_montant, 2), el.devise, coalesce(p_date, current_date), p_mode,
    trim(coalesce(p_bordereau, '')), coalesce(p_heure, '00:00'),
    'RP-' || to_char(coalesce(p_date, current_date), 'YYYY') || '-' || lpad(n::text, greatest(4, length(n::text)), '0'), auth.uid())
  returning * into p;
  return p;
end $$;

create or replace function public.annuler_paiement(p_id uuid, p_motif text)
returns void language plpgsql security definer set search_path = '' as $$
declare e uuid;
begin
  select ecole_id into e from public.paiements where id = p_id and annule_le is null;
  if not found or not coalesce(interne.a_role(e, '{admin}'), false) then
    raise exception 'Annulation réservée à l''administrateur, sur un paiement non annulé.';
  end if;
  if trim(coalesce(p_motif, '')) = '' then raise exception 'Indiquez le motif de l''annulation.'; end if;
  update public.paiements set annule_le = now(), annule_par = auth.uid(), motif_annulation = trim(p_motif) where id = p_id;
end $$;

revoke all on function public.enregistrer_paiement(uuid, uuid, numeric, text, text, date, text), public.annuler_paiement(uuid, text) from public, anon;
grant execute on function public.enregistrer_paiement(uuid, uuid, numeric, text, text, date, text), public.annuler_paiement(uuid, text) to authenticated;

-- Un élève qui a des paiements ne peut plus être supprimé : l'historique de caisse est conservé
create or replace function interne.garder_paiements() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.paiements where eleve_id = old.id) then
    raise exception 'Cet élève a des paiements enregistrés : il ne peut pas être supprimé.';
  end if;
  return old;
end $$;
drop trigger if exists eleves_garder_paiements on public.eleves;
create trigger eleves_garder_paiements before delete on public.eleves for each row execute function interne.garder_paiements();

commit;
