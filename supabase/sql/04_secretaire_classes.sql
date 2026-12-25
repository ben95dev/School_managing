alter policy classes_creer on public.classes
  with check (interne.a_role(ecole_id, '{admin,secretaire}'));
