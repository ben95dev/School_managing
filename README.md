# Gestion scolaire

Application web de gestion d’école (élèves, notes, paiements, bulletins, inscriptions) pour le primaire, le fondamental et le post-fondamental. Les données sont enregistrées dans Supabase.

## Structure

```
index.html            Point d’entrée
pages/                Une page HTML par écran
css/  assets/         Styles et images
js/core/              data.js (calculs, fenêtres) et supa.js (Supabase)
js/auth/              Connexion et droits
js/pages/             Un script par écran
supabase/sql/         Scripts SQL, à exécuter dans l’ordre des numéros
supabase/functions/   Fonctions serveur (creer-ecole, gerer-comptes)
outils/               Sauvegarde de la base
```

## Installation de Supabase

1. SQL Editor : 01, 02, 04, 05, 06, 07, 08, 09, 11, 12, 13, 14, 15, puis verification.sql. Ne relancez pas 07 ni 12 après 13.
2. Edge Functions : déployez `creer-ecole`, `gerer-comptes` et `repondre-demande`.
3. Secrets (Edge Functions) : `GMAIL_USER` (adresse Gmail de l’école) et `GMAIL_APP_PASSWORD` (mot de passe d’application Google).

## Sauvegarde (offre gratuite)

`node outils/sauvegarder.mjs` (Node.js et Docker Desktop requis). Les sauvegardes contiennent des données personnelles : ne les publiez jamais.
