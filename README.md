# Gestion scolaire

Application web de gestion d’une école : élèves, notes, paiements, bulletins et tableau de bord, avec connexion par rôle. Elle fonctionne dans le navigateur (HTML, CSS, JavaScript) et enregistre les données dans le `localStorage`.

## Structure du projet

```
gestion-scolaire/
├── index.html              Point d’entrée (redirige vers la connexion)
├── README.md
├── pages/                  login, tableau, eleves, notes, paiements, bulletins, espace (.html)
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

## Comptes par défaut

Deux comptes sont créés au premier lancement (définis dans `seed()` de `js/core/data.js`) :

- un compte **admin** (accès à toutes les pages) ;
- un compte **élève** de démonstration, à modifier dans la page Élèves.

Chaque utilisateur peut changer son mot de passe avec le bouton « Changer mon mot de passe » du menu. Les rôles `secretaire` et `enseignant` existent dans `js/auth/auth.js` mais n’ont pas encore de compte.

## Sécurité

Le code du site est lisible par tous, y compris sur GitHub : les comptes par défaut et les mots de passe de départ ne sont donc pas secrets. De plus, les données et les changements de mot de passe sont enregistrés dans le navigateur de chaque utilisateur, pas sur un serveur. Pour une vraie école, il faut un serveur avec une base de données et des mots de passe chiffrés.
