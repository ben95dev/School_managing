// Connexion du site à Supabase (étape 1). La clé « publishable » est publique : les règles d'accès protègent les données.
const sbSite = window.supabase
  ? window.supabase.createClient("https://enzenritxxlresbbmxuq.supabase.co", "sb_publishable_oT8UKEXbp0fdWC2bkSDPGQ_gM7RNSET",
      { auth: { storage: window.sessionStorage } })
  : null;

const emailDe = qui => qui.includes("@") ? qui.trim() : qui.trim().toLowerCase() + "@ecole.example.com";
async function erreurFonction(error) {
  const d = await error.context?.json?.().catch(() => null);
  return d?.erreur || d?.message || error.message;
}
async function monProfil() {
  const { data: { session } } = await sbSite.auth.getSession();
  if (!session) return null;
  const { data, error } = await sbSite.from("profils").select("*").eq("id", session.user.id).single();
  if (error) throw error;
  return data;
}

// Les données scolaires restent encore dans le navigateur : on les rattache aux écoles de Supabase
function rattacherEcoles(lignes) {
  lignes.forEach(e => {
    let d = racine.ecoles.find(x => x.etab.id === e.id) || racine.ecoles.find(x => !x.etab.enLigne && x.etab.code === e.code);
    if (!d) {
      d = completer({ etab: { id: e.id }, annee: e.annee, seq: 0, seqRecu: 0, classes: [], students: [], grades: [], payments: [], bulletins: [] });
      racine.ecoles.push(d);
    }
    Object.assign(d.etab, { id: e.id, nom: e.nom, ville: e.ville, code: e.code, actif: e.actif, enLigne: true });
  });
}

// Ouvre la session du site à partir du profil Supabase (aucun mot de passe n'est gardé par le site)
async function ouvrirSession(p) {
  const { data: ecoles, error } = await sbSite.from("ecoles").select("id, code, nom, ville, actif, annee").order("nom");
  if (error) throw error;
  rattacherEcoles(ecoles);
  const estSuper = p.role === "super";
  const eid = estSuper ? ecoles[0]?.id : p.ecole_id;
  if (eid) choisirEcole(eid);
  let sid;
  if (p.role === "eleve") {
    const r = await sbSite.from("eleves").select("id").eq("profil_id", p.id).single();
    if (r.error) throw r.error;
    sid = r.data.id;
  } else if (estSuper) {
    const ancien = racine.supers.find(x => x.login === p.identifiant);
    racine.supers = [{ login: p.identifiant, nom: p.nom, photo: ancien?.photo }];
  } else {
    let c = db.staff.find(x => x.login === p.identifiant);
    if (!c) db.staff.push(c = { login: p.identifiant, tel: "", email: "" });
    Object.assign(c, { nom: p.nom, role: p.role, peutModifier: p.peut_modifier_notes, bloque: false, desactive: false });
    delete c.mdp; delete c.mdpTemp;
  }
  save();
  sessionStorage.setItem(SESSION, JSON.stringify({ login: p.identifiant, nom: p.nom, role: estSuper ? "admin" : p.role, super: estSuper, eid: db.etab.id, sid }));
}

// Déconnexion des deux sessions (site et Supabase)
Auth.logout = async function () {
  try { sessionStorage.removeItem(SESSION); } catch (e) {}
  try { await sbSite?.auth.signOut({ scope: "local" }); } catch (e) {}
  location.href = "login.html";
};

Auth.changePassword = function () {
  openModal("Changer mon mot de passe",
    `${field("Mot de passe actuel", "ancien", "", "password", "required")}${field("Nouveau mot de passe (8 caractères minimum)", "nouveau", "", "password", 'required minlength="8"')}`,
    async d => {
      if (!sbSite) return toast("Connexion Internet nécessaire.", true);
      const { data: { session } } = await sbSite.auth.getSession();
      if (!session) return Auth.logout();
      const email = session.user.email;
      if ((await sbSite.auth.signInWithPassword({ email, password: d.ancien })).error) return toast("Le mot de passe actuel est incorrect.", true);
      const { error } = await sbSite.functions.invoke("gerer-comptes", { body: { action: "mon_mdp", motDePasse: d.nouveau } });
      if (error) return toast(await erreurFonction(error), true);
      await sbSite.auth.signInWithPassword({ email, password: d.nouveau });
      toast("Mot de passe modifié.");
    }, "Changer");
};

/* ----- Photos : fichiers privés dans Supabase Storage ----- */
async function envoyerPhoto(image, remplacer = true) {
  const p = await monProfil(), fichier = await (await fetch(image)).blob();
  return sbSite.storage.from("photos").upload(`${p.ecole_id || "reseau"}/${p.id}.jpg`, fichier, { contentType: "image/jpeg", upsert: remplacer });
}
const enTexte = fichier => new Promise((ok, non) => { const l = new FileReader(); l.onload = () => ok(l.result); l.onerror = non; l.readAsDataURL(fichier); });
// Ma photo vient de Storage ; une ancienne photo (navigateur ou table) y est copiée, sans rien écraser
async function chargerMaPhoto() {
  const p = await monProfil(), moi = Auth.compte();
  if (!p || !moi) return;
  const { data } = await sbSite.storage.from("photos").download(`${p.ecole_id || "reseau"}/${p.id}.jpg`);
  if (data) { moi.photo = await enTexte(data); return ecrireLocal(); }
  const ancienne = (await sbSite.from("photos").select("image").eq("profil_id", p.id).maybeSingle()).data?.image || moi.photo;
  if (ancienne) await envoyerPhoto(ancienne, false);
}
// Photos des élèves : liens temporaires, demandés quand on affiche la liste
const images = new Map();
async function chargerPhotosEleves() {
  const liste = db.students.filter(s => s.profilId);
  for (let i = 0; i < liste.length; i += 200) {
    const lot = liste.slice(i, i + 200);
    const { data, error } = await sbSite.storage.from("photos").createSignedUrls(lot.map(s => `${db.etab.id}/${s.profilId}.jpg`), 3600);
    if (error) return toast("Photos non chargées : " + error.message, true);
    data.forEach((x, j) => { if (x.signedUrl && !x.error) images.set(lot[j].profilId, x.signedUrl); });
  }
}
Auth.photo = async function (fichier) {
  if (!fichier) return;
  let image;
  try {
    const img = await createImageBitmap(fichier), c = document.createElement("canvas"), m = Math.min(img.width, img.height);
    c.width = c.height = 240;
    c.getContext("2d").drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, 0, 0, 240, 240);
    image = c.toDataURL("image/jpeg", 0.8);
  } catch (e) { return toast("Ce fichier n’est pas une image lisible. Essayez un JPG ou un PNG.", true); }
  const { error } = await envoyerPhoto(image);
  if (error) return toast("Photo non enregistrée : " + error.message, true);
  this.compte().photo = image; ecrireLocal(); location.reload();
};

/* ----- Classes, élèves, trimestres, notes et bulletins ----- */
const verifie = r => { if (r.error) throw r.error; return r.data; };
// Supabase renvoie au plus 1000 lignes à la fois : on lit par tranches
async function toutLire(table, eid) {
  const lignes = [];
  for (let i = 0; ; i += 1000) {
    const l = verifie(await sbSite.from(table).select("*").eq("ecole_id", eid).order("id").range(i, i + 999));
    lignes.push(...l);
    if (l.length < 1000) return lignes;
  }
}
const isoJour = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const CHAMPS = ["naissance", "lieu", "sexe", "adresse", "ancienne", "docs", "parent", "tel", "statut", "sortie"];

// Forme des données telles qu'elles sont dans Supabase
const versBase = {
  classes: c => ({ niveau: c.niveau, section: c.section || "", devise: c.devise || "BIF", frais: c.frais || 0 }),
  students: s => ({ classe_id: classeDef(s.niveau, s.section)?.id, nom: s.nom, prenom: s.prenom,
    details: Object.fromEntries(CHAMPS.filter(k => s[k] !== undefined).map(k => [k, s[k]])) }),
  grades: g => ({ eleve_id: g.sid, annee: g.annee, matiere: g.matiere, note: g.note, coef: g.coef, date_note: g.date, valide: !!g.valide }),
  bulletins: b => ({ eleve_id: b.sid, annee: b.annee, classe: b.classe, moyenne: Math.round(b.moyenne * 100) / 100, decision: b.decision, date_decision: b.date, classe_suivante: b.suivante || null }),
  ecole: () => ({ trimestres: { trims: db.trims || null, suivants: db.trimsSuivants || null }, date_limite: db.limite || null })
};
const TABLES = { classes: "classes", students: "eleves", grades: "notes", bulletins: "decisions" };
let copie = null; // dernier état connu de la base

function photographier() {
  copie = { ecole: JSON.stringify(versBase.ecole()) };
  Object.keys(TABLES).forEach(k => copie[k] = new Map(db[k].filter(x => !x.anonyme).map(x => [x.id, JSON.stringify(versBase[k](x))])));
}

async function charger() {
  const eid = db.etab.id, role = Auth.user().role;
  const ecole = verifie(await sbSite.from("ecoles").select("*").eq("id", eid).single());
  const [classesB, elevesB, notesB, decisionsB, paiementsB] = await Promise.all(["classes", "eleves", "notes", "decisions", "paiements"].map(t => toutLire(t, eid)));
  const archives = ["admin", "secretaire"].includes(role) ? verifie(await sbSite.from("archives").select("annee, lignes").eq("ecole_id", eid).order("annee", { ascending: false })) : [];
  const profils = role === "admin" ? verifie(await sbSite.from("profils").select("id, bloque").eq("ecole_id", eid)) : [];
  const photos = new Map(db.students.map(s => [s.id, s.photo]));
  // Une copie des anciennes données du navigateur est gardée avant le premier remplacement
  try { if (!localStorage.getItem("gestion-scolaire-avant-supabase")) localStorage.setItem("gestion-scolaire-avant-supabase", JSON.stringify(racine)); } catch (e) {}
  try { if (!localStorage.getItem("gestion-scolaire-avant-etape4")) localStorage.setItem("gestion-scolaire-avant-etape4", JSON.stringify(racine)); } catch (e) {}
  db.annee = ecole.annee; db.debut = db.fin = null; db.limite = ecole.date_limite;
  db.trims = ecole.trimestres?.trims || null; db.trimsSuivants = ecole.trimestres?.suivants || null;
  db.classes = classesB.map(c => ({ id: c.id, niveau: c.niveau, section: c.section, devise: c.devise, frais: Number(c.frais) }));
  db.students = elevesB.map(e => {
    const c = db.classes.find(x => x.id === e.classe_id) || {};
    return { statut: "actif", ...e.details, id: e.id, profilId: e.profil_id, matricule: e.matricule, nom: e.nom, prenom: e.prenom,
      niveau: c.niveau, section: c.section, bloque: !!profils.find(p => p.id === e.profil_id)?.bloque, photo: photos.get(e.id) };
  });
  db.grades = notesB.map(n => ({ id: n.id, sid: n.eleve_id, annee: n.annee, matiere: n.matiere, note: Number(n.note), coef: n.coef, date: n.date_note, valide: n.valide }));
  db.bulletins = decisionsB.map(b => ({ id: b.id, sid: b.eleve_id, annee: b.annee, classe: b.classe, moyenne: Number(b.moyenne), decision: b.decision, date: b.date_decision, suivante: b.classe_suivante }));
  definirNiveaux(verifie(await sbSite.from("niveaux").select("nom, cycle").order("ordre")));
  db.sections = verifie(await sbSite.from("sections").select("id, nom").eq("ecole_id", eid).order("nom"));
  db.payments = paiementsB.filter(p => !p.annule_le).map(p => ({ id: p.id, sid: p.eleve_id, annee: p.annee, montant: Number(p.montant),
    devise: p.devise, mode: p.mode, bordereau: p.bordereau, date: p.date_paiement, heure: p.heure, recu: p.recu }));
  db.archives = archives;
  // Le journal vient de la base (les règles d'accès filtrent selon le rôle)
  db.activites = verifie(await sbSite.from("activites").select("*").eq("ecole_id", eid).order("cree_le", { ascending: false }).limit(20)).map(a => {
    const d = new Date(a.cree_le);
    return { id: a.id, date: isoJour(d), heure: `${p2(d.getHours())}:${p2(d.getMinutes())}`, texte: a.texte, type: a.type, auteur: a.auteur };
  });
  if (role === "eleve") await ajouterCamarades();
  photographier();
  ecrireLocal();
  await chargerMaPhoto();
}

// Pour le rang d'un élève : ses camarades sont représentés par leurs moyennes, sans nom ni identité
async function ajouterCamarades() {
  const moi = byId(Auth.user().sid);
  const lignes = verifie(await sbSite.rpc("moyennes_classe", { fins: trimestres().map(t => isoJour(t.fin)) }));
  const autres = {};
  lignes.filter(l => !l.moi).forEach(l => {
    const a = autres[l.numero] = autres[l.numero] || { id: "anonyme-" + l.numero, anonyme: true, statut: "actif", niveau: moi.niveau, section: moi.section, moy: {} };
    if (l.periode) a.moy[l.periode] = Number(l.moyenne);
  });
  db.students.push(...Object.values(autres));
}

const ecrireLocal = save;
journal = () => {}; // les activités sont écrites par la base elle-même
let file = Promise.resolve(), enAttente = 0;
// save() garde la copie locale (photos, activités) et envoie les changements à Supabase
save = function () {
  ecrireLocal();
  if (!copie) return;
  const eid = db.etab.id, ops = [], ajouts = [], suppressions = [];
  Object.entries(TABLES).forEach(([k, table]) => {
    const vus = new Set();
    db[k].filter(x => !x.anonyme).forEach(x => {
      vus.add(x.id);
      const ligne = versBase[k](x), avant = copie[k].get(x.id);
      if (avant === undefined) { if (k !== "students") ajouts.push(() => sbSite.from(table).insert({ id: x.id, ecole_id: eid, ...ligne }).select("id")); }
      else if (avant !== JSON.stringify(ligne)) ajouts.push(() => sbSite.from(table).update(ligne).eq("id", x.id).select("id"));
    });
    if (k !== "students") [...copie[k].keys()].filter(id => !vus.has(id)).forEach(id => suppressions.unshift(() => sbSite.from(table).delete().eq("id", id).select("id")));
  });
  const reglages = versBase.ecole();
  if (copie.ecole !== JSON.stringify(reglages)) ajouts.push(() => sbSite.from("ecoles").update(reglages).eq("id", eid).select("id"));
  ops.push(...suppressions, ...ajouts);
  if (!ops.length) return;
  photographier();
  enAttente++;
  file = file.then(async () => {
    for (const op of ops) {
      const lignes = verifie(await op());
      if (!lignes.length) throw new Error("vous n’avez pas le droit de faire ce changement");
    }
  }).catch(async e => {
    alert("Non enregistré dans Supabase : " + e.message + ". La page va être rechargée.");
    location.reload();
  }).finally(() => enAttente--);
};
window.addEventListener("beforeunload", e => { if (enAttente) e.preventDefault(); });

// Appelle une fonction serveur et renvoie sa réponse, ou null après avoir affiché l'erreur
async function serveur(body) {
  const { data, error } = await sbSite.functions.invoke("gerer-comptes", { body });
  if (error) { toast(await erreurFonction(error), true); return null; }
  return data;
}

// Chaque page protégée lit d'abord Supabase, puis lance son propre script
async function demarrer(page) {
  const u = Auth.user(), lancer = () => { const s = document.createElement("script"); s.src = `../js/pages/${page}.js`; document.body.appendChild(s); };
  if (!u) return location.replace("login.html");
  const attente = document.getElementById("view");
  attente.innerHTML = '<p class="empty">Chargement…</p>';
  try {
    if (!sbSite) throw new Error("connexion Internet nécessaire");
    const p = await monProfil();
    if (!p || p.bloque || p.desactive || p.identifiant !== u.login) return Auth.logout();
    if (!db.etab.enLigne) return page === "ecoles" ? lancer() : location.replace(u.super ? "ecoles.html" : "login.html");
    await charger();
    attente.innerHTML = "";
    lancer();
  } catch (e) { attente.innerHTML = `<p class="empty">Impossible de lire les données : ${esc(e.message)}. Actualisez la page.</p>`; }
}

// Fonctions communes aux écrans Vue
const OUTILS = { ic: (n, t) => icon(n, t), fmt: (m, d) => fmt(m, d), jour: d => dateLong(d), nomClasse: s => classe(s), reste: s => due(s.id),
  nom: s => `${s.nom} ${s.prenom}`, couleur: s => avaColor(`${s.nom} ${s.prenom}`), sigle: s => initials(`${s.nom} ${s.prenom}`), nav: p => Auth.sousNav(p) };

const SousNav = {
  props: ["page"],
  computed: {
    liens() {
      const g = ["eleves", "classes"].includes(this.page) ? [["eleves", "Élèves"], ["classes", "Classes"]] : [["paiements", "Nouveau"], ["historique", "Historique"], ["rapports", "Rapports"]];
      return g.filter(x => Auth.can(x[0]));
    }
  },
  template: `<nav class="subnav" v-if="liens.length > 1"><a v-for="[p, t] in liens" :key="p" :href="p + '.html'" :class="{ on: p === page }">{{ t }}</a></nav>`
};
