create table if not exists public.inscriptions (
  id uuid primary key default gen_random_uuid(),
  ecole_id uuid not null references public.ecoles(id),
  eleve_nom text not null check (char_length(eleve_nom) between 2 and 80),
  eleve_prenom text not null check (char_length(eleve_prenom) between 2 and 80),
  naissance date not null, sexe text not null check (sexe in ('F','M')),
  classe_souhaitee text not null check (char_length(classe_souhaitee) <= 40),
  ancienne_ecole text not null default '' check (char_length(ancienne_ecole) <= 120),
  demandeur text not null check (demandeur in ('parent','eleve')),
  parent_nom text not null check (char_length(parent_nom) between 2 and 120),
  telephone text not null check (char_length(telephone) between 6 and 30),
  email text not null default '' check (char_length(email) <= 120),
  statut text not null default 'nouvelle' check (statut in ('nouvelle','acceptee','refusee')),
  cree_le timestamptz not null default now()
);
alter table public.inscriptions enable row level security;
revoke all on public.inscriptions from anon, authenticated;
grant insert on public.inscriptions to anon, authenticated;
grant select on public.inscriptions to authenticated;
grant update (statut) on public.inscriptions to authenticated;
-- Tout le monde peut déposer une demande ; seuls la direction et le secrétariat peuvent la lire
create policy inscriptions_deposer on public.inscriptions for insert to anon, authenticated
  with check (statut = 'nouvelle' and exists (select 1 from public.ecoles e where e.id = ecole_id and e.actif));
create policy inscriptions_lire on public.inscriptions for select to authenticated
  using (interne.a_role(ecole_id, '{admin,secretaire}'));
create policy inscriptions_traiter on public.inscriptions for update to authenticated
  using (interne.a_role(ecole_id, '{admin,secretaire}')) with check (interne.a_role(ecole_id, '{admin,secretaire}'));
