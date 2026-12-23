// Comptes : super admins du réseau (racine.supers), personnel et élèves de chaque école (db.staff, db.students).
// [page, libellé du menu, icône, titre de la page]
const PAGES = [
  ["tableau", "Accueil", "home", "Tableau de bord"], ["eleves", "Élèves", "users", "Liste des élèves"],
  ["notes", "Notes", "notes", "Saisie des notes"], ["paiements", "Paiements", "card", "Paiements"],
  ["bulletins", "Bulletins", "doc", "Bulletins"], ["espace", "Mon espace", "home", "Mon espace"]
];
const ROLES = {
  admin: ["tableau", "eleves", "classes", "notes", "paiements", "historique", "recu", "rapports", "bulletins", "bulletin", "personnel"],
  secretaire: ["tableau", "eleves", "classes", "paiements", "historique", "recu", "bulletins", "bulletin"],
  comptable: ["tableau", "paiements", "historique", "recu", "rapports"],
  enseignant: ["tableau", "notes"],
  eleve: ["espace", "bulletin"]
};
const LIBELLES_ROLES = { admin: "Administrateur", secretaire: "Secrétaire", comptable: "Comptable", enseignant: "Enseignant", eleve: "Élève" };
// Sous-pages : [onglet du menu mis en avant, titre]
const SOUS = {
  bulletin: ["bulletins", "Bulletin scolaire"],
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
      if (type !== "super" && !db.etab.actif) return "Cet établissement est en pause. Contactez l’administration du réseau.";
      u = db.staff.find(x => x.login.toLowerCase() === id && x.mdp === mdp);
      if (!u) {
        const s = db.students.find(x => x.matricule.toLowerCase() === id && x.mdp === mdp);
        if (!s) return "Identifiant ou mot de passe incorrect.";
        if (s.statut !== "actif") return "Vos études dans cet établissement sont terminées : ce compte est fermé.";
        u = { login: s.matricule, nom: `${s.prenom} ${s.nom}`, role: "eleve", sid: s.id };
      }
    }
    const compte = sup || db.staff.find(x => x.login.toLowerCase() === id) || db.students.find(x => x.matricule.toLowerCase() === id);
    if (compte && compte.desactive) return "Ce compte est désactivé.";
    if (compte && compte.bloque) return "Ce compte est bloqué. Contactez l’administrateur.";
    const profil = u.super ? "super" : u.role === "eleve" ? "eleve" : u.role === "admin" ? "admin" : "personnel";
    if (type !== profil) return "Ce compte ne correspond pas à ce profil. Revenez choisir le bon bouton.";
    try { sessionStorage.setItem(SESSION, JSON.stringify({ login: u.login, nom: u.nom, role: u.role, sid: u.sid, super: !!u.super, eid: db.etab.id })); }
    catch (e) { return "Impossible d’ouvrir la session dans ce navigateur."; }
    return "";
  },
  logout() { try { sessionStorage.removeItem(SESSION); } catch (e) {} location.href = "login.html"; },
  can(page) {
    const u = this.user();
    if (!u) return false;
    if (page === "ecoles") return !!u.super;
    // Un personnel autorisé par l’administrateur accède aussi à la page Notes
    if (page === "notes" && db.staff.find(x => x.login === u.login)?.peutModifier) return true;
    return ROLES[u.role].includes(page);
  },
  // Le super admin ouvre un autre établissement
  changerEcole(eid) {
    const u = this.user(); u.eid = eid;
    try { sessionStorage.setItem(SESSION, JSON.stringify(u)); } catch (e) {}
    location.href = "tableau.html";
  },
  // Enregistrement du compte connecté (chacun ne modifie que sa propre photo)
  compte(u = this.user()) { return u.super ? racine.supers.find(x => x.login === u.login) : u.role === "eleve" ? byId(u.sid) : db.staff.find(x => x.login === u.login); },
  avatar(u) { const p = this.compte(u)?.photo; return `<button class="av" data-act="menu" aria-label="Mon compte">${p ? `<img src="${esc(p)}" alt="">` : esc(initials(u.nom))}</button>`; },
  // Recadre la photo en carré et la réduit avant de l’enregistrer
  async photo(fichier) {
    if (!fichier) return;
    try {
      const img = await createImageBitmap(fichier), c = document.createElement("canvas"), m = Math.min(img.width, img.height);
      c.width = c.height = 240;
      c.getContext("2d").drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, 0, 0, 240, 240);
      const rec = this.compte(), ancienne = rec.photo;
      rec.photo = c.toDataURL("image/jpeg", 0.8);
      try { localStorage.setItem(KEY, JSON.stringify(racine)); }
      catch (e) { rec.photo = ancienne; return toast("Mémoire du navigateur pleine : photo non enregistrée.", true); }
      location.reload();
    } catch (e) { toast("Ce fichier n’est pas une image lisible. Essayez un JPG ou un PNG.", true); }
  },
  header(titre) {
    return `<header class="top"><img class="logo" src="../assets/images/logo.svg" alt=""><div><h1>${esc(titre)}</h1><p>${esc(db.etab.nom)}<br>${esc(db.etab.ville)}</p></div>${this.avatar(this.user())}</header>`;
  },
  menu() {
    const u = this.user(), liens = [["personnel", "Gestion du personnel", "user"], ["ecoles", "Écoles du réseau", "cap"]].filter(x => this.can(x[0]));
    openModal(esc(u.nom), `<p class="muted">${esc(u.login)} · ${esc(LIBELLES_ROLES[u.role])}${u.super ? " · Super admin" : ""}<br>${esc(db.etab.nom)}</p>
      ${liens.map(x => `<a class="btn ghost block" href="${x[0]}.html" style="margin-bottom:10px">${icon(x[2], 20)} ${x[1]}</a>`).join("")}
      ${this.compte(u)?.photo ? `<img class="photo" src="${esc(this.compte(u).photo)}" alt="Ma photo">` : ""}
      <label class="btn ghost block" for="m-photo" style="margin-bottom:10px">Choisir une photo</label><input type="file" id="m-photo" accept="image/*" hidden>
      <button type="button" class="btn ghost block" id="m-pwd">Changer mon mot de passe</button>
      <button type="button" class="btn danger block" id="m-out" style="margin-top:10px">Se déconnecter</button>`, null);
    $("#m-photo").onchange = e => { const f = e.target.files[0]; closeModal(); Auth.photo(f); };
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
  // Après une création ou une réinitialisation, l’utilisateur choisit son propre mot de passe
  forcerMdp(rec) {
    document.body.innerHTML = `<main><form class="fcard" id="fm"><h3>Choisissez votre mot de passe</h3><p>Le mot de passe temporaire doit être remplacé avant de continuer.</p>
      ${field("Nouveau mot de passe (8 caractères minimum)", "a", "", "password", 'required minlength="8"')}${field("Confirmez le mot de passe", "b", "", "password", 'required minlength="8"')}
      <p class="msg" id="em" role="alert"></p><button class="btn block">Enregistrer mon mot de passe</button></form></main>`;
    $("#fm").onsubmit = e => {
      e.preventDefault();
      const d = Object.fromEntries(new FormData(e.target));
      if (d.a !== d.b) return $("#em").textContent = "Les deux mots de passe sont différents.";
      if (d.a === rec.mdp) return $("#em").textContent = "Choisissez un mot de passe différent du mot de passe temporaire.";
      rec.mdp = d.a; delete rec.mdpTemp; save(); location.reload();
    };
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
    const rec = u.super ? racine.supers.find(x => x.login === u.login) : u.role === "eleve" ? byId(u.sid) : db.staff.find(x => x.login === u.login);
    if (!rec || rec.bloque || rec.desactive) { this.logout(); throw new Error("Compte indisponible"); }
    if (rec.mdpTemp) { this.forcerMdp(rec); throw new Error("Mot de passe à définir"); }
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
