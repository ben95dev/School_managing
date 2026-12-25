// Comptes : super admins du réseau (racine.supers), personnel et élèves de chaque école (db.staff, db.students).
// [page, libellé du menu, icône, titre de la page]
const PAGES = [
  ["tableau", "Accueil", "home", "Tableau de bord"], ["eleves", "Élèves", "users", "Liste des élèves"],
  ["notes", "Notes", "notes", "Saisie des notes"], ["paiements", "Paiements", "card", "Paiements"],
  ["bulletins", "Bulletins", "doc", "Bulletins"], ["espace", "Mon espace", "home", "Mon espace"]
];
const ROLES = {
  admin: ["tableau", "eleves", "classes", "notes", "paiements", "historique", "recu", "rapports", "bulletins", "bulletin", "personnel", "corbeille"],
  secretaire: ["tableau", "personnel", "eleves", "classes", "paiements", "historique", "recu", "bulletins", "bulletin"],
  comptable: ["tableau", "paiements", "historique", "recu", "rapports"],
  enseignant: ["tableau", "notes"],
  eleve: ["espace", "bulletin"]
};
const LIBELLES_ROLES = { admin: "Administrateur", secretaire: "Secrétaire", comptable: "Comptable", enseignant: "Enseignant", eleve: "Élève" };
// Sous-pages : [onglet du menu mis en avant, titre]
const SOUS = {
  bulletin: ["bulletins", "Bulletin scolaire"],
  historique: ["paiements", "Historique des paiements"], rapports: ["paiements", "Rapports financiers"], recu: ["paiements", "Reçu de paiement"],
  classes: ["eleves", "Gestion des classes"], personnel: ["", "Comptes et inscriptions"], corbeille: ["", "Corbeille"], ecoles: ["", "Écoles du réseau"]
};
const SESSION = "gestion-scolaire-session";

const Auth = {
  user() { try { return JSON.parse(sessionStorage.getItem(SESSION)); } catch (e) { return null; } },
  home() { const u = this.user(); return u && u.role === "eleve" ? "espace.html" : "tableau.html"; },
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
    const u = this.user(), liens = [["personnel", "Comptes et inscriptions", "user"], ["ecoles", "Écoles du réseau", "cap"], ["corbeille", "Corbeille", "doc"]].filter(x => this.can(x[0]));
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
    if (!this.can(page)) { location.replace(this.home()); throw new Error("Accès refusé"); }
    const sous = SOUS[page], actif = sous ? sous[0] : page, titre = sous ? sous[1] : PAGES.find(x => x[0] === page)[3];
    const auth = this, liens = PAGES.filter(x => this.can(x[0]));
    Vue.createApp({
      data: () => ({ liens, actif }), methods: { ic: n => icon(n) },
      template: `<div class="brand"><img src="../assets/images/logo.svg" alt="">School Management</div>
        <nav class="tabs"><a v-for="x in liens" :key="x[0]" :href="x[0] + '.html'" :class="{ on: x[0] === actif }"><span v-html="ic(x[2])"></span><span>{{ x[1] }}</span></a></nav>`
    }).mount("#side");
    if (page !== "tableau") {
      const zone = document.createElement("div");
      document.querySelector("main").prepend(zone);
      Vue.createApp({
        data: () => ({ titre, etab: db.etab }), methods: { avatar: () => auth.avatar(u) },
        template: `<header class="top"><img class="logo" src="../assets/images/logo.svg" alt=""><div><h1>{{ titre }}</h1><p>{{ etab.nom }}<br>{{ etab.ville }}</p></div><span v-html="avatar()"></span></header>`
      }).mount(zone);
    }
    return u;
  }
};
document.addEventListener("click", e => { if (e.target.closest('[data-act="menu"]')) Auth.menu(); });
