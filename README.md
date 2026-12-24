# Gestion scolaire

Application web de gestion d’une école : élèves, notes, paiements, bulletins et tableau de bord, avec connexion par rôle. Elle fonctionne dans le navigateur (HTML, CSS, JavaScript) et enregistre les données dans le `localStorage`.

## Structure du projet

```
gestion-scolaire/
├── index.html              Point d’entrée (redirige vers la connexion)
├── README.md
├── pages/                  login, tableau, eleves, notes, paiements, bulletins, espace (.html)
├── assets/images/         Logo et illustration (SVG)
├── css/
│   └── style.css
└── js/
    ├── core/data.js        Données, calculs, comptes élèves, fenêtres modales
    ├── auth/               auth.js (comptes, session, accès) et login.js
    └── pages/              un script par page
```

## Comptes élèves

- Un compte est créé automatiquement à l’inscription : l’identifiant est le matricule (ex. `HOR26-0006`, code de l’établissement + année d’inscription + numéro) et un mot de passe provisoire est affiché une seule fois.
- L’élève se connecte à son espace : notes, moyenne, bulletins, frais restants, changement de mot de passe.
- La direction valide le bulletin de chaque élève (page Bulletins), puis clôture l’année : les admis passent dans la classe suivante, les autres redoublent. **Le compte ne change pas.**
- Les admis du dernier niveau terminent leurs études : leur compte est fermé et ils apparaissent dans le filtre « Diplômés ».
- L’ordre des classes se règle dans `NIVEAUX` (`js/core/data.js`).

## Fonctionnement (plusieurs écoles)

- **Vue 3** : les pages Connexion, Notes, Écoles, Espace élève, Élèves, Classes, Bulletins, Bulletin, Tableau de bord, Paiements, Reçu, Historique, Rapports, Inscription, Administration en ligne, le menu et les fenêtres utilisent Vue (chargé par CDN, sans installation).
- **Connexion** : les profils Super admin, Admin et Personnel se connectent avec leur compte Supabase. Les comptes se créent dans « Administration en ligne ». Les classes, élèves, notes et bulletins sont dans Supabase (script `07_eleves_notes.sql`). Les paiements et reçus aussi (script `08_paiements.sql`). Les photos et activités restent pour l’instant dans le navigateur.
- **Choix de l’établissement** puis **connexion** : chaque école a son bandeau de connexion personnalisé.
- **Rôles** : administrateur (tout), comptable (paiements, historique, rapports), secrétaire (élèves, paiements), enseignant (notes), élève (son espace). Les comptes du personnel se créent dans *Gestion du personnel* (menu du compte, administrateur).
- **Paiements** : *Payé*, *En attente* (reste à payer avant la date limite) ou *En retard* (après la date limite, réglable dans la page Classes). Chaque paiement génère un reçu numéroté (ex. `RP-2026-0001`).
- Le tableau de bord affiche les paiements reçus, en attente et en retard, et les **dernières activités**.

## Frais de scolarité

Les frais sont définis **par classe** (page Classes, réservée à l’admin) : tous les élèves d’une même classe paient le même montant. À l’inscription, l’élève choisit sa classe. À la clôture de l’année, les classes d’arrivée manquantes sont créées sans frais, à renseigner.

## Sécurité

Le code du site est lisible par tous, y compris sur GitHub : les comptes par défaut et les mots de passe de départ ne sont donc pas secrets. De plus, les données et les changements de mot de passe sont enregistrés dans le navigateur de chaque utilisateur, pas sur un serveur. Pour une vraie école, il faut un serveur avec une base de données et des mots de passe chiffrés.
