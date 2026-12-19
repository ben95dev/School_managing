// Comptes : super admins du réseau (racine.supers), personnel et élèves de chaque école (db.staff, db.students).
// [page, libellé du menu, icône, titre de la page]
const PAGES = [
  ["tableau", "Accueil", "home", "Tableau de bord"], ["eleves", "Élèves", "users", "Liste des élèves"],
  ["notes", "Notes", "notes", "Saisie des notes"], ["paiements", "Paiements", "card", "Paiements"],
  ["bulletins", "Bulletins", "doc", "Validation des bulletins"], ["espace", "Mon espace", "home", "Mon espace"]
];
const ROLES = {
  admin: ["tableau", "eleves", "classes", "notes", "paiements", "historique", "recu", "rapports", "bulletins", "personnel"],
  secretaire: ["tableau", "eleves", "paiements", "historique", "recu"],
  comptable: ["tableau", "paiements", "historique", "recu", "rapports"],
  enseignant: ["tableau", "notes"],
  eleve: ["espace"]
};
const LIBELLES_ROLES = { admin: "Administrateur", secretaire: "Secrétaire", comptable: "Comptable", enseignant: "Enseignant", eleve: "Élève" };
// Sous-pages : [onglet du menu mis en avant, titre]
const SOUS = {
  historique: ["paiements", "Historique des paiements"], rapports: ["paiements", "Rapports financiers"], recu: ["paiements", "Reçu de paiement"],
  classes: ["eleves", "Gestion des classes"], personnel: ["", "Gestion du personnel"], ecoles: ["", "Écoles du réseau"]
};
const SESSION = "gestion-scolaire-session";

const Auth = {
  user() { try { return JSON.parse(sessionStorage.getItem(SESSION)); } catch (e) { return null; } },
  home() { const u = this.user(); return u && u.role === "eleve" ? "espace.html" : "tableau.html"; },
  // type = "personnel" ou "eleve" (onglet choisi). Retourne "" si la connexion réussit, sinon le message d’erreur.
  login(login, mdp, type) {
    const id = login.toLowerCase();
    const sup = racine.supers.find(x => x.login.toLowerCase() === id && x.mdp === mdp);
    let u;
    if (sup) u = { login: sup.login, nom: sup.nom, role: "admin", super: true };
    else {
      if (!db.etab.actif) return "Cet établissement est en pause. Contactez l’administration du réseau.";
      u = db.staff.find(x => x.login.toLowerCase() === id && x.mdp === mdp);
      if (!u) {
        const s = db.students.find(x => x.matricule.toLowerCase() === id && x.mdp === mdp);
        if (!s) return "Identifiant ou mot de passe incorrect.";
        if (s.statut !== "actif") return "Vos études dans cet établissement sont terminées : ce compte est fermé.";
        u = { login: s.matricule, nom: `${s.prenom} ${s.nom}`, role: "eleve", sid: s.id };
      }
    }
    if (type === "eleve" && u.role !== "eleve") return "Ce compte est un compte du personnel : choisissez l’onglet « Personnel ».";
    if (type === "personnel" && u.role === "eleve") return "Ce compte est un compte élève : choisissez l’onglet « Élève ».";
    try { sessionStorage.setItem(SESSION, JSON.stringify({ login: u.login, nom: u.nom, role: u.role, sid: u.sid, super: !!u.super, eid: db.etab.id })); }
    catch (e) { return "Impossible d’ouvrir la session dans ce navigateur."; }
    return "";
  },
  logout() { try { sessionStorage.removeItem(SESSION); } catch (e) {} location.href = "login.html"; },
  can(page) {
    const u = this.user();
    if (!u) return false;
    if (page === "ecoles") return !!u.super;
    return ROLES[u.role].includes(page);
  },
  // Le super admin ouvre un autre établissement
  changerEcole(eid) {
    const u = this.user(); u.eid = eid;
    try { sessionStorage.setItem(SESSION, JSON.stringify(u)); } catch (e) {}
    location.href = "tableau.html";
  },
  avatar(u) { return `<button class="av" data-act="menu" aria-label="Mon compte">${esc(initials(u.nom))}</button>`; },
  header(titre) {
    return `<header class="top"><img class="logo" src="../assets/images/logo.svg" alt=""><div><h1>${esc(titre)}</h1><p>${esc(db.etab.nom)}<br>${esc(db.etab.ville)}</p></div>${this.avatar(this.user())}</header>`;
  },
  menu() {
    const u = this.user(), liens = [["personnel", "Gestion du personnel", "user"], ["ecoles", "Écoles du réseau", "cap"]].filter(x => this.can(x[0]));
    openModal(esc(u.nom), `<p class="muted">${esc(u.login)} · ${esc(LIBELLES_ROLES[u.role])}${u.super ? " · Super admin" : ""}<br>${esc(db.etab.nom)}</p>
      ${liens.map(x => `<a class="btn ghost block" href="${x[0]}.html" style="margin-bottom:10px">${icon(x[2], 20)} ${x[1]}</a>`).join("")}
      <button type="button" class="btn ghost block" id="m-pwd">Changer mon mot de passe</button>
      <button type="button" class="btn danger block" id="m-out" style="margin-top:10px">Se déconnecter</button>`, null);
    $("#m-pwd").onclick = () => { closeModal(); Auth.changePassword(); };
    $("#m-out").onclick = () => Auth.logout();
  },
  changePassword() {
    const u = this.user();
    const rec = u.super ? racine.supers.find(x => x.login === u.login) : u.role === "eleve" ? byId(u.sid) : db.staff.find(x => x.login === u.login);
    openModal("Changer mon mot de passe",
      `${field("Mot de passe actuel", "ancien", "", "password", "required")}${field("Nouveau mot de passe (6 caractères minimum)", "nouveau", "", "password", 'required minlength="6"')}`,
      d => {
        if (!rec || d.ancien !== rec.mdp) return toast("Le mot de passe actuel est incorrect.", true);
        rec.mdp = d.nouveau; save(); toast("Mot de passe modifié.");
      }, "Changer");
  },
  // Onglets d’une section : Élèves / Classes, ou Nouveau / Historique / Rapports
  sousNav(page) {
    const g = ["eleves", "classes"].includes(page) ? [["eleves", "Élèves"], ["classes", "Classes"]] : [["paiements", "Nouveau"], ["historique", "Historique"], ["rapports", "Rapports"]];
    const l = g.filter(x => this.can(x[0]));
    return l.length < 2 ? "" : `<nav class="subnav">${l.map(x => `<a href="${x[0]}.html" class="${x[0] === page ? "on" : ""}">${x[1]}</a>`).join("")}</nav>`;
  },
  // À appeler en tête de chaque page protégée
  guard(page) {
    const u = this.user();
    if (!u) { location.replace("login.html"); throw new Error("Connexion requise"); }
    if (u.role === "eleve") {
      const s = byId(u.sid);
      if (!s || s.statut !== "actif") { this.logout(); throw new Error("Compte fermé"); }
    }
    if (!this.can(page)) { location.replace(this.home()); throw new Error("Accès refusé"); }
    const sous = SOUS[page], actif = sous ? sous[0] : page, titre = sous ? sous[1] : PAGES.find(x => x[0] === page)[3];
    document.getElementById("side").innerHTML =
      `<div class="brand"><img src="../assets/images/logo.svg" alt="">School Management</div>
       <nav class="tabs">${PAGES.filter(x => this.can(x[0])).map(x => `<a href="${x[0]}.html" class="${x[0] === actif ? "on" : ""}">${icon(x[2])}<span>${x[1]}</span></a>`).join("")}</nav>`;
    if (page !== "tableau") document.querySelector("main").insertAdjacentHTML("afterbegin", this.header(titre));
    return u;
  }
};
document.addEventListener("click", e => { if (e.target.closest('[data-act="menu"]')) Auth.menu(); });
