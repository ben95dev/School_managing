alter table public.profils add column if not exists mdp_temporaire boolean not null default false;
grant usage on schema public to service_role;
grant select, insert, update, delete on public.ecoles, public.profils to service_role;
alter table public.profils add column if not exists telephone text not null default '';
alter table public.profils add column if not exists email_contact text not null default '';
