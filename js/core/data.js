const KEY = "gestion-scolaire-v5";
const NIVEAUX = ["6e", "5e", "4e", "3e", "2nde", "1re", "Tle"]; // ordre des classes de l’établissement
const SEUIL = 10; // moyenne minimale conseillée pour passer
const $ = s => document.querySelector(s);
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
// Ces monnaies s’écrivent sans centimes
const SANS_CENTIMES = ["BIF", "RWF", "UGX", "DJF"];
const symbole = dv => dv === "USD" ? "$" : dv;
const fmt = (n, dv = "BIF") => n.toLocaleString("fr-FR", { maximumFractionDigits: SANS_CENTIMES.includes(dv) ? 0 : 2 }) + " " + symbole(dv);
const DEVISES = [["BIF", "Franc burundais (BIF)"], ["RWF", "Franc rwandais (RWF)"], ["CDF", "Franc congolais (CDF)"], ["KES", "Shilling kényan (KES)"],
  ["TZS", "Shilling tanzanien (TZS)"], ["UGX", "Shilling ougandais (UGX)"], ["SOS", "Shilling somalien (SOS)"], ["SSP", "Livre sud-soudanaise (SSP)"],
  ["ETB", "Birr éthiopien (ETB)"], ["DJF", "Franc djiboutien (DJF)"], ["ERN", "Nakfa érythréen (ERN)"], ["USD", "Dollar américain ($)"]];
const devDe = s => (s && classeDef(s.niveau, s.section)?.devise) || "BIF";
const devP = p => p.devise || "BIF";
// Total séparé par monnaie : on n’additionne jamais des BIF et des dollars
function total(liste, montant, devise) {
  const t = {};
  liste.forEach(x => t[devise(x)] = (t[devise(x)] || 0) + montant(x));
  return Object.entries(t).filter(x => x[1]).map(([dv, n]) => fmt(n, dv)).join(" + ") || fmt(0);
}
const uid = () => Math.random().toString(36).slice(2, 9);
const p2 = n => String(n).padStart(2, "0");
const today = () => { const d = new Date(); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; };
const maintenant = () => { const d = new Date(); return `${p2(d.getHours())}:${p2(d.getMinutes())}`; };
const dateFr = d => d ? new Date(d + "T00:00:00").toLocaleDateString("fr-FR") : "";
const dateLong = d => d ? new Date(d + "T00:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }) : "";
const nextAnnee = a => { const [x, y] = a.split("-").map(Number); return `${x + 1}-${y + 1}`; };
function randomPwd() {
  const c = "abcdefghjkmnpqrstuvwxyz23456789", a = new Uint32Array(8);
  crypto.getRandomValues(a);
  return [...a].map(n => c[n % c.length]).join("");
}

function seed() {
  // Comptes par défaut. Les mots de passe peuvent ensuite être modifiés par chaque utilisateur.
  const eleve = { id: uid(), nom: "Test", prenom: "Élève", niveau: "6e", section: "A", parent: "", tel: "",
    matricule: "EB766345", mdp: "123456", statut: "actif" };
  return {
    etab: { id: "e1", nom: "École Les Hirondelles Rohero", ville: "Rohero, Bujumbura", code: "HOR", actif: true }, annee: "2026-2027", seq: 0, seqRecu: 0,
    staff: [], activites: [], seqPers: 0, limite: null,
    classes: [{ id: uid(), niveau: "6e", section: "A", frais: 0 }], students: [eleve], grades: [], payments: [], bulletins: []
  };
}
const MODES_ANCIENS = { "Virement bancaire": "Banque", "Mobile money": "Mobile Money" };
function numRecu(d, date) { return `RP-${(date || today()).slice(0, 4)}-${String(++d.seqRecu).padStart(4, "0")}`; }
function migrer(d) {
  d.classes = d.classes || [];
  const cle = s => `${s.niveau}|${s.section || ""}`, anciens = {};
  d.students.forEach(s => {
    if (!d.classes.some(c => cle(c) === cle(s))) d.classes.push({ id: uid(), niveau: s.niveau, section: s.section || "", frais: 0 });
    if (s.frais > 0) (anciens[cle(s)] = anciens[cle(s)] || []).push(s.frais);
  });
  d.classes.forEach(c => { // frais le plus fréquent parmi les élèves de la classe
    const a = anciens[cle(c)];
    if (!c.frais && a) c.frais = a.sort((x, y) => a.filter(v => v === y).length - a.filter(v => v === x).length)[0];
  });
  d.students.forEach(s => { delete s.frais; }); // anciens paiements : reçu numéroté, modes harmonisés
  d.seqRecu = d.seqRecu || 0;
  d.payments.forEach(p => { p.mode = MODES_ANCIENS[p.mode] || p.mode; p.heure = p.heure || "00:00"; p.bordereau = p.bordereau || ""; if (!p.recu) p.recu = numRecu(d, p.date); });
}
const ANCIENNE_CLE = "gestion-scolaire-v4";
function completer(d) { // champs ajoutés au fil des versions
  migrer(d);
  d.etab.id = d.etab.id || uid();
  if (d.etab.actif === undefined) d.etab.actif = true;
  if (!d.etab.ville) { d.etab.nom = "École Les Hirondelles Rohero"; d.etab.ville = "Rohero, Bujumbura"; }
  d.staff = d.staff || []; d.activites = d.activites || []; d.seqPers = d.seqPers || 0;
  if (d.limite === undefined) d.limite = null;
  return d;
}
const SUPER_DEFAUT = { login: "IB686057", mdp: "Ir68605786#", nom: "Administrateur" };
// racine = { supers : comptes du réseau, ecoles : données de chaque établissement }
function chargerRacine() {
  const garder = x => { try { localStorage.setItem(KEY, JSON.stringify(x)); } catch (e) {} return x; };
  try {
    const r = localStorage.getItem(KEY);
    if (r) { const x = JSON.parse(r); x.ecoles.forEach(completer); return x; }
    const a = localStorage.getItem(ANCIENNE_CLE);
    if (a) { // une seule école : l’ancien administrateur devient super admin du réseau
      const d = JSON.parse(a), admins = (d.staff || []).filter(x => x.role === "admin");
      d.etab.id = "e1"; d.staff = (d.staff || []).filter(x => x.role !== "admin");
      return garder({ supers: admins.length ? admins.map(x => ({ login: x.login, mdp: x.mdp, nom: x.nom })) : [{ ...SUPER_DEFAUT }], ecoles: [completer(d)] });
    }
  } catch (e) {}
  return garder({ supers: [{ ...SUPER_DEFAUT }], ecoles: [completer(seed())] });
}
let racine = chargerRacine(), db = null;
// db = données de l’établissement courant (celui de la session, sinon le dernier choisi à la connexion)
function selectionnerEcole() {
  let eid = null;
  try { eid = (JSON.parse(sessionStorage.getItem("gestion-scolaire-session")) || {}).eid || localStorage.getItem("gestion-scolaire-ecole"); } catch (e) {}
  db = racine.ecoles.find(d => d.etab.id === eid) || racine.ecoles[0];
}
function choisirEcole(eid) {
  db = racine.ecoles.find(d => d.etab.id === eid) || racine.ecoles[0];
  try { localStorage.setItem("gestion-scolaire-ecole", db.etab.id); } catch (e) {}
}
selectionnerEcole();
function save() { try { localStorage.setItem(KEY, JSON.stringify(racine)); } catch (e) {} }

/* ----- Élèves et comptes ----- */
const byId = id => db.students.find(s => s.id === id);
const nameOf = id => { const s = byId(id); return s ? `${s.nom} ${s.prenom}` : "Élève supprimé"; };
const classe = s => `${s.niveau} ${s.section || ""}`.trim();
const actifs = () => db.students.filter(s => s.statut === "actif");
const classeDef = (niveau, section) => db.classes.find(c => c.niveau === niveau && (c.section || "") === (section || ""));
const fraisDe = s => (classeDef(s.niveau, s.section) || { frais: 0 }).frais;
const classesTriees = () => [...db.classes].sort((a, b) => NIVEAUX.indexOf(a.niveau) - NIVEAUX.indexOf(b.niveau) || (a.section || "").localeCompare(b.section || ""));
function assurerClasse(niveau, section) { if (classeDef(niveau, section)) return false; db.classes.push({ id: uid(), niveau, section: section || "", frais: 0 }); return true; }
const classes = () => [...new Set(actifs().map(classe))].sort();
// Crée l’élève et son compte : l’identifiant (matricule) ne change plus jusqu’à la fin des études
function newStudent(d) {
  const s = { id: uid(), ...d, statut: "actif",
    matricule: `${db.etab.code}${db.annee.slice(2, 4)}-${String(++db.seq).padStart(4, "0")}`, mdp: randomPwd(), mdpTemp: true };
  db.students.push(s);
  journal(`Nouvel élève inscrit : ${s.prenom} ${s.nom} (${classe(s)})`, "eleve");
  return s;
}

/* ----- Notes, paiements, bulletins (par année scolaire) ----- */
const gradesOf = (sid, a = db.annee) => db.grades.filter(g => g.sid === sid && g.annee === a);
// periode : 1, 2 ou 3 pour un trimestre ; 0 pour l’année. Seules les notes validées comptent.
function moyennesParMatiere(sid, periode, a = db.annee) {
  const m = {};
  gradesOf(sid, a).filter(g => g.valide && (!periode || trimestreDe(g.date) === periode)).forEach(g => {
    const x = m[g.matiere] = m[g.matiere] || { somme: 0, poids: 0, coef: 0 };
    x.somme += g.note * g.coef; x.poids += g.coef; x.coef = Math.max(x.coef, g.coef);
  });
  return Object.entries(m).map(([nom, x]) => ({ nom, coef: x.coef, note: x.somme / x.poids }));
}
// Moyenne annuelle : moyenne des trimestres qui ont des notes, chacun comptant autant
function avg(sid, periode = 0, a = db.annee) {
  if (!periode) {
    const t = [1, 2, 3].map(k => avg(sid, k, a)).filter(v => v != null);
    return t.length ? t.reduce((x, y) => x + y, 0) / t.length : null;
  }
  const l = moyennesParMatiere(sid, periode, a), c = l.reduce((t, x) => t + x.coef, 0);
  return c ? l.reduce((t, x) => t + x.note * x.coef, 0) / c : null;
}
const pourcent = m => (m * 5).toFixed(1).replace(".", ",") + " %";
function rangClasse(s, periode = 0) {
  const m = avg(s.id, periode);
  return m == null ? null : 1 + actifs().filter(x => classe(x) === classe(s) && (avg(x.id, periode) ?? -1) > m + 1e-9).length;
}
const rangTexte = r => r ? r + (r === 1 ? "er" : "e") : "–";
// Meilleur(s) élève(s) de tout l’établissement sur l’année (ex æquo compris)
function meilleurs() {
  const l = actifs().map(s => ({ s, m: avg(s.id) })).filter(x => x.m != null), max = Math.max(...l.map(x => x.m));
  return l.filter(x => x.m > max - 1e-9);
}
const carteMeilleurs = () => meilleurs().map(x => `<div class="fcard"><h3>${icon("cap", 20)} Meilleur élève de l’établissement</h3><p><b>${esc(x.s.nom)} ${esc(x.s.prenom)}</b> (${esc(classe(x.s))}) : <b>${pourcent(x.m)}</b></p></div>`).join("");
const paid = (sid, a = db.annee) => db.payments.filter(p => p.sid === sid && p.annee === a && devP(p) === devDe(byId(sid))).reduce((t, p) => t + p.montant, 0);
const due = sid => { const s = byId(sid); return s && s.statut === "actif" ? Math.max(0, Math.round((fraisDe(s) - paid(sid)) * 100) / 100) : 0; };
const bulletinOf = (sid, a = db.annee) => db.bulletins.find(b => b.sid === sid && b.annee === a);
const studentOptions = () => actifs().map(s => [s.id, `${s.nom} ${s.prenom} (${classe(s)})`]);
const datalist = (id, items) => `<datalist id="${id}">${items.map(i => `<option value="${esc(i)}">`).join("")}</datalist>`;

/* ----- Icônes, avatars, trimestres ----- */
const ICONS = {
  home: '<path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6"/><circle cx="17.5" cy="9" r="2.5"/><path d="M17 14c2.8 0 4.5 1.8 4.5 4.5"/>',
  notes: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1M9 11h6M9 15h6"/>',
  card: '<rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M2.5 10h19M6.5 15h4"/>',
  doc: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h6"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/>',
  cap: '<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11.5V16c0 1.5 3 3 6 3s6-1.5 6-3v-4.5"/>',
  id: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><circle cx="9" cy="11" r="2"/><path d="M6 16c.5-1.7 1.7-2.5 3-2.5s2.5.8 3 2.5M14 10h4M14 14h4"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  finger: '<path d="M12 11v3a6 6 0 0 1-1 3M8 17a10 10 0 0 0 1-4v-1a3 3 0 0 1 6 0M5 14a9 9 0 0 0 .5-3 6.5 6.5 0 0 1 13 0c0 1.4-.1 2.6-.4 3.6M16.5 18c.8-1.6 1.2-3.3 1.4-5"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.6 2.2c-.7.4-1.1 1-1.1 1.8M12 17h.01"/>',
  chev: '<path d="M9 5l7 7-7 7"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
  pin: '<path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  cal: '<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  book: '<path d="M3 5.5C5.5 4 9 4 12 6c3-2 6.5-2 9-.5V19c-2.5-1.5-6-1.5-9 .5-3-2-6.5-2-9-.5z"/><path d="M12 6v13.5"/>',
  money: '<rect x="2.5" y="6" width="19" height="12" rx="2.5"/><circle cx="12" cy="12" r="2.8"/>',
  bank: '<path d="M3 10l9-6 9 6M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18"/>',
  phone: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
  barcode: '<path d="M4 6v12M7 6v12M11 6v12M14 6v12M17 6v12M20 6v12"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  print: '<path d="M7 9V3h10v6M7 17H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2"/><rect x="7" y="14" width="10" height="7" rx="1"/>',
  share: '<circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="M8.2 10.8l7.6-4.4M8.2 13.2l7.6 4.4"/>',
  download: '<path d="M12 3v12M7 11l5 5 5-5M4 20h16"/>',
  call: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/>',
  bell: '<path d="M6 17v-6a6 6 0 0 1 12 0v6l2 2H4zM10 21h4"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  chart: '<path d="M5 20V10M12 20V4M19 20v-7"/>'
};
const icon = (n, s = 22) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n]}</svg>`;
const initials = n => n.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join("");
const AVA = ["#1A4BE0", "#C04DE8", "#12A58A", "#F08A24", "#7A3DFF", "#E8457A"];
const avaColor = s => AVA[[...s].reduce((a, c) => a + c.charCodeAt(0), 0) % AVA.length];
// Dates provisoires des trimestres (à rendre modifiables dans « Gestion des trimestres »)
function trimestres() {
  const y = Number(db.annee.slice(0, 4)), D = s => new Date(s + "T00:00:00");
  if (db.trims) return db.trims.map((t, i) => ({ nom: ["1er Trimestre", "2ème Trimestre", "3ème Trimestre"][i], debut: D(t.debut), fin: D(t.fin) }));
  if (db.debut && db.fin) { // dates choisies par l’école : trois périodes de même durée
    const a = D(db.debut), jours = Math.round((D(db.fin) - a) / 864e5) + 1;
    const jour = n => new Date(a.getFullYear(), a.getMonth(), a.getDate() + n);
    return ["1er Trimestre", "2ème Trimestre", "3ème Trimestre"].map((nom, i) => ({ nom, debut: jour(Math.round(i * jours / 3)), fin: jour(Math.round((i + 1) * jours / 3) - 1) }));
  }
  return [["1er Trimestre", `${y}-09-07`, `${y}-12-18`], ["2ème Trimestre", `${y + 1}-01-04`, `${y + 1}-03-26`], ["3ème Trimestre", `${y + 1}-04-19`, `${y + 1}-06-18`]]
    .map(([nom, a, b]) => ({ nom, debut: D(a), fin: D(b) }));
}
// Numéro (1 à 3) du trimestre d’une date : entre deux trimestres, on prend le suivant
function trimestreDe(iso) { const d = new Date(iso + "T00:00:00"), i = trimestres().findIndex(x => d <= x.fin); return i < 0 ? 3 : i + 1; }
function trimestreInfo(now = new Date()) {
  const day = 864e5, T = trimestres();
  const t = T.find(x => now >= x.debut && now < new Date(x.fin.getTime() + day));
  if (t) return { ...t, statut: "En cours", pct: Math.min(100, Math.round((now - t.debut) / (t.fin - t.debut + day) * 100)), reste: Math.max(0, Math.ceil((t.fin - now) / day)) };
  const next = T.find(x => now < x.debut);
  if (next) return { ...next, statut: "À venir", pct: 0, jusqua: Math.ceil((next.debut - now) / day) };
  return { ...T[2], statut: "Terminé", pct: 100, reste: 0 };
}

/* ----- Journal des activités ----- */
function utilisateur() { try { return JSON.parse(sessionStorage.getItem("gestion-scolaire-session")); } catch (e) { return null; } }
function journal(texte, type = "info") {
  const u = utilisateur();
  db.activites.unshift({ id: uid(), date: today(), heure: maintenant(), texte, type, auteur: u ? u.nom : "" });
  db.activites.length = Math.min(db.activites.length, 100);
}

/* ----- Paiements ----- */
function newPayment(d) { const p = { id: uid(), annee: db.annee, devise: devDe(byId(d.sid)), ...d }; p.recu = numRecu(db, p.date); db.payments.push(p); journal(`Paiement de ${fmt(p.montant, p.devise)} : ${nameOf(p.sid)} (${p.recu})`, "paiement"); return p; }
// Date limite de paiement : réglable par l’admin, par défaut la fin du 1er trimestre
const limitePaiement = () => { if (db.limite) return db.limite; const f = trimestres()[0].fin; return `${f.getFullYear()}-${p2(f.getMonth() + 1)}-${p2(f.getDate())}`; };
// "paye" : frais soldés, "attente" : reste à payer dans les délais, "retard" : reste à payer après la date limite, "sans" : frais non définis
const statutPaiement = s => fraisDe(s) <= 0 ? "sans" : due(s.id) > 0 ? (today() > limitePaiement() ? "retard" : "attente") : "paye";
const fmtC = n => n >= 1e6 ? (n / 1e6).toFixed(1).replace(".", ",") + " M" : n >= 1e3 ? Math.round(n / 1e3) + " k" : String(Math.round(n));
function telecharger(nom, texte) {
  const url = URL.createObjectURL(new Blob(["\ufeff" + texte], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a"); a.href = url; a.download = nom; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ----- Interface commune ----- */
let toastTimer;
function toast(msg, bad = false) {
  const t = $("#toast"); if (!t) return;
  t.textContent = msg; t.className = bad ? "bad" : "";
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.textContent = "", 3200);
}
function field(label, name, val = "", type = "text", extra = "") {
  return `<label>${label}<input name="${name}" type="${type}" value="${esc(val)}" ${extra}></label>`;
}
function selectField(label, name, options, val = "") {
  return `<label>${label}<select name="${name}">${options.map(o => {
    const [v, t] = Array.isArray(o) ? o : [o, o];
    return `<option value="${esc(v)}" ${v === val ? "selected" : ""}>${esc(t)}</option>`;
  }).join("")}</select></label>`;
}
function closeModal() { const m = $("#modal"); if (m) { m.hidden = true; m.innerHTML = ""; } }
function openModal(title, body, onSubmit, label = "Enregistrer", danger = false) {
  const m = $("#modal");
  const btns = onSubmit
    ? `<button type="button" class="btn ghost" id="cancel">Annuler</button><button class="btn ${danger ? "danger" : ""}">${label}</button>`
    : `<button type="button" class="btn ghost" id="cancel">Fermer</button>`;
  m.innerHTML = `<form><h3>${title}</h3>${body}<div class="btns">${btns}</div></form>`;
  m.hidden = false;
  const f = m.querySelector("form");
  f.onsubmit = e => { e.preventDefault(); if (!onSubmit) return; const d = Object.fromEntries(new FormData(f)); closeModal(); onSubmit(d); };
  $("#cancel").onclick = closeModal;
  (f.querySelector("input,select") || f.querySelector("button")).focus();
}
function confirmDelete(text, fn) {
  openModal("Confirmer la suppression", `<p>${text}</p>`, () => { fn(); save(); render(); toast("Supprimé."); }, "Supprimer", true);
}
function showAccount(s, titre, qui = "à l’élève ou à son parent") {
  openModal(titre, `<p>Remettez ces identifiants ${qui}. Le mot de passe ne sera plus affiché ensuite.</p>
    <p>Identifiant : <b>${esc(s.matricule)}</b><br>Mot de passe : <b>${esc(s.mdp)}</b></p>`, () => {}, "J’ai noté les identifiants");
}
function needStudents() { if (actifs().length) return false; toast("Ajoutez d’abord un élève.", true); return true; }
document.addEventListener("keydown", e => { if (e.key === "Escape") closeModal(); });
document.addEventListener("mousedown", e => { if (e.target.id === "modal") closeModal(); });
