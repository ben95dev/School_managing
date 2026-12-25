-- Motif de refus et suivi de l'email envoyé au demandeur
alter table public.inscriptions
  add column if not exists motif_refus text not null default '' check (char_length(motif_refus) <= 500),
  add column if not exists repondu_le timestamptz,
  add column if not exists email_envoye_le timestamptz;

-- « not valid » : les anciennes demandes refusées sans motif sont conservées
alter table public.inscriptions drop constraint if exists inscriptions_motif_obligatoire;
alter table public.inscriptions add constraint inscriptions_motif_obligatoire
  check (statut <> 'refusee' or char_length(trim(motif_refus)) >= 5) not valid;

grant update (statut, motif_refus, repondu_le) on public.inscriptions to authenticated;

-- Le public ne peut pas remplir les colonnes réservées à l'école
revoke insert on public.inscriptions from anon, authenticated;
grant insert (ecole_id, eleve_nom, eleve_prenom, naissance, sexe, classe_souhaitee, ancienne_ecole,
  demandeur, parent_nom, telephone, email) on public.inscriptions to anon, authenticated;

-- L'envoi de l'email ne doit pas créer une deuxième ligne dans les activités
drop trigger if exists inscriptions_suivre on public.inscriptions;
create trigger inscriptions_suivre after insert or update of statut on public.inscriptions
  for each row execute function interne.suivre();
