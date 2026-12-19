// Les comptes du personnel sont dans db.staff, les comptes élèves dans db.students (voir data.js).
const PAGES = [["tableau", "Tableau de bord"], ["eleves", "Élèves"], ["notes", "Notes"], ["paiements", "Paiements"], ["bulletins", "Bulletins"], ["espace", "Mon espace"]];
const ROLES = {
  admin: ["tableau", "eleves", "notes", "paiements", "bulletins"],
  secretaire: ["tableau", "eleves", "paiements"],
  enseignant: ["tableau", "notes"],
  eleve: ["espace"]
};
const SESSION = "gestion-scolaire-session";

const Auth = {
  user() { try { return JSON.parse(sessionStorage.getItem(SESSION)); } catch (e) { return null; } },
  home() { const u = this.user(); return u && u.role === "eleve" ? "espace.html" : "tableau.html"; },
  // Retourne "" si la connexion réussit, sinon le message d’erreur
  login(login, mdp) {
    const id = login.toLowerCase();
    let u = db.staff.find(x => x.login.toLowerCase() === id && x.mdp === mdp);
    if (!u) {
      const s = db.students.find(x => x.matricule.toLowerCase() === id && x.mdp === mdp);
      if (!s) return "Identifiant ou mot de passe incorrect.";
      if (s.statut !== "actif") return "Vos études dans cet établissement sont terminées : ce compte est fermé.";
      u = { login: s.matricule, nom: `${s.prenom} ${s.nom}`, role: "eleve", sid: s.id };
    }
    try { sessionStorage.setItem(SESSION, JSON.stringify({ login: u.login, nom: u.nom, role: u.role, sid: u.sid })); }
    catch (e) { return "Impossible d’ouvrir la session dans ce navigateur."; }
    return "";
  },
  logout() { try { sessionStorage.removeItem(SESSION); } catch (e) {} location.href = "login.html"; },
  can(page) { const u = this.user(); return !!u && ROLES[u.role].includes(page); },
  // Changement de mot de passe, pour le personnel comme pour les élèves
  changePassword() {
    const u = this.user();
    const rec = u.role === "eleve" ? byId(u.sid) : db.staff.find(x => x.login === u.login);
    openModal("Changer mon mot de passe",
      `${field("Mot de passe actuel", "ancien", "", "password", "required")}${field("Nouveau mot de passe (6 caractères minimum)", "nouveau", "", "password", 'required minlength="6"')}`,
      d => {
        if (!rec || d.ancien !== rec.mdp) return toast("Le mot de passe actuel est incorrect.", true);
        rec.mdp = d.nouveau; save(); toast("Mot de passe modifié.");
      }, "Changer");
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
    document.getElementById("side").innerHTML =
      `<h1>${esc(db.etab.nom)}<span>Gestion scolaire</span></h1>
       <nav>${PAGES.filter(p => this.can(p[0])).map(p => `<a href="${p[0]}.html" class="${p[0] === page ? "on" : ""}">${p[1]}</a>`).join("")}</nav>
       <div class="me"><b>${esc(u.nom)}</b><span>${esc(u.role)}</span><button class="out" id="pwd">Changer mon mot de passe</button><button class="out" id="out">Se déconnecter</button></div>`;
    document.getElementById("pwd").onclick = () => Auth.changePassword();
    document.getElementById("out").onclick = () => Auth.logout();
    return u;
  }
};
