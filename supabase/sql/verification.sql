with attendu(type, nom, script) as (values
 ('table','activites','09'),('table','corbeille','09'),('fonction','supprimer_eleve','09'),('fonction','restaurer','09'),
 ('espace','photos','11'),('table','sections','12'),('table','niveaux','13'))
select script, nom, case when case type
  when 'table' then exists (select 1 from pg_tables where schemaname='public' and tablename=nom and rowsecurity)
  when 'fonction' then exists (select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and proname=nom)
  else exists (select 1 from storage.buckets where id=nom)
  end then 'OK' else 'MANQUE' end as etat
from attendu order by script, nom;
