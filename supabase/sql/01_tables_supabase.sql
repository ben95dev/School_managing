-- School Management : tables et règles d'accès (à exécuter une seule fois)
begin;

create table public.ecoles (
  id uuid primary key default gen_random_uuid(),
  code text not null unique, nom text not null, ville text not null default '',
  actif boolean not null default true,
  annee text not null default '2026-2027',
  trimestres jsonb, date_limite date
);
create table public.profils (
  id uuid primary key references auth.users(id) on delete cascade,
  ecole_id uuid references public.ecoles(id),
  identifiant text not null, nom text not null,
  role text not null check (role in ('super','admin','secretaire','comptable','enseignant','eleve')),
  peut_modifier_notes boolean not null default false,
  bloque boolean not null default false, desactive boolean not null default false,
  unique (ecole_id, identifiant),
  check (role = 'super' or ecole_id is not null)
);
create table public.classes (
  id uuid primary key default gen_random_uuid(),
  ecole_id uuid not null references public.ecoles(id),
  niveau text not null, section text not null default '',
  devise text not null default 'BIF', frais numeric(14,2) not null default 0 check (frais >= 0),
  unique (ecole_id, niveau, section), unique (ecole_id, id)
);
create table public.eleves (
  id uuid primary key default gen_random_uuid(),
  ecole_id uuid not null references public.ecoles(id),
  classe_id uuid not null, profil_id uuid unique references public.profils(id),
  matricule text not null, nom text not null, prenom text not null,
  details jsonb not null default '{}',
  unique (ecole_id, matricule), unique (ecole_id, id),
  foreign key (ecole_id, classe_id) references public.classes(ecole_id, id)
);
create table public.notes (
  id uuid primary key default gen_random_uuid(),
  ecole_id uuid not null, eleve_id uuid not null, annee text not null,
  matiere text not null, note numeric(4,2) not null check (note between 0 and 20),
  coef int not null check (coef between 1 and 10),
  date_note date not null default current_date, valide boolean not null default false,
  foreign key (ecole_id, eleve_id) references public.eleves(ecole_id, id)
);
create table public.paiements (
  id uuid primary key default gen_random_uuid(),
  ecole_id uuid not null, eleve_id uuid not null, annee text not null,
  montant numeric(14,2) not null check (montant > 0), devise text not null,
  date_paiement date not null default current_date,
  foreign key (ecole_id, eleve_id) references public.eleves(ecole_id, id)
);

-- Fonctions internes : elles ignorent les comptes bloqués ou désactivés
create schema if not exists interne;
create function interne.role_actif() returns text language sql stable security definer set search_path = '' as
  $$ select role from public.profils where id = auth.uid() and not bloque and not desactive $$;
create function interne.a_role(e uuid, roles text[]) returns boolean language sql stable security definer set search_path = '' as
  $$ select exists (select 1 from public.profils where id = auth.uid() and not bloque and not desactive
       and (role = 'super' or (ecole_id = e and role = any(roles)))) $$;
create function interne.est_mon_dossier(el uuid) returns boolean language sql stable security definer set search_path = '' as
  $$ select exists (select 1 from public.eleves where id = el and profil_id = auth.uid()) and interne.role_actif() = 'eleve' $$;
create function interne.peut_corriger() returns boolean language sql stable security definer set search_path = '' as
  $$ select coalesce((select peut_modifier_notes from public.profils where id = auth.uid()), false) $$;
grant usage on schema interne to authenticated;
grant execute on all functions in schema interne to authenticated;

alter table public.ecoles enable row level security;
alter table public.profils enable row level security;
alter table public.classes enable row level security;
alter table public.eleves enable row level security;
alter table public.notes enable row level security;
alter table public.paiements enable row level security;

revoke all on public.ecoles, public.profils, public.classes, public.eleves, public.notes, public.paiements from anon, authenticated;
grant select (id, nom, ville, actif) on public.ecoles to anon;
grant select, insert, update on public.ecoles, public.classes, public.eleves to authenticated;
grant select on public.profils to authenticated;
grant select, insert, update, delete on public.notes to authenticated;
grant select, insert on public.paiements to authenticated;

-- Écoles : la liste active est visible à la connexion
create policy ecoles_liste on public.ecoles for select to anon using (actif);
create policy ecoles_lire on public.ecoles for select to authenticated using (actif or interne.role_actif() = 'super');
create policy ecoles_creer on public.ecoles for insert to authenticated with check (interne.role_actif() = 'super');
create policy ecoles_modifier on public.ecoles for update to authenticated
  using (interne.a_role(id, '{admin}')) with check (interne.a_role(id, '{admin}'));

-- Comptes : lecture seulement. Leur gestion passera par une fonction sécurisée.
create policy profils_lire on public.profils for select to authenticated
  using (id = auth.uid() or interne.a_role(ecole_id, '{admin}'));

create policy classes_lire on public.classes for select to authenticated
  using (interne.a_role(ecole_id, '{admin,secretaire,comptable,enseignant,eleve}'));
create policy classes_creer on public.classes for insert to authenticated with check (interne.a_role(ecole_id, '{admin}'));
create policy classes_modifier on public.classes for update to authenticated
  using (interne.a_role(ecole_id, '{admin}')) with check (interne.a_role(ecole_id, '{admin}'));

create policy eleves_lire on public.eleves for select to authenticated
  using (interne.a_role(ecole_id, '{admin,secretaire,comptable,enseignant}') or interne.est_mon_dossier(id));
create policy eleves_creer on public.eleves for insert to authenticated with check (interne.a_role(ecole_id, '{admin,secretaire}'));
create policy eleves_modifier on public.eleves for update to authenticated
  using (interne.a_role(ecole_id, '{admin,secretaire}')) with check (interne.a_role(ecole_id, '{admin,secretaire}'));

-- Notes : l'administrateur consulte seulement ; a_role inclut toujours le super admin
create policy notes_lire on public.notes for select to authenticated
  using (interne.a_role(ecole_id, '{admin,secretaire,enseignant}') or (valide and interne.est_mon_dossier(eleve_id)));
create policy notes_creer on public.notes for insert to authenticated with check (interne.a_role(ecole_id, '{enseignant}'));
create policy notes_modifier on public.notes for update to authenticated
  using (interne.a_role(ecole_id, '{enseignant}') and (not valide or interne.peut_corriger() or interne.role_actif() = 'super'))
  with check (interne.a_role(ecole_id, '{enseignant}'));
create policy notes_supprimer on public.notes for delete to authenticated
  using (interne.a_role(ecole_id, '{enseignant}') and (not valide or interne.peut_corriger() or interne.role_actif() = 'super'));

create policy paiements_lire on public.paiements for select to authenticated
  using (interne.a_role(ecole_id, '{admin,secretaire,comptable}') or interne.est_mon_dossier(eleve_id));
create policy paiements_creer on public.paiements for insert to authenticated
  with check (interne.a_role(ecole_id, '{admin,secretaire,comptable}'));

commit;
