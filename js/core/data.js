const KEY = "gestion-scolaire-v4";
const NIVEAUX = ["6e", "5e", "4e", "3e", "2nde", "1re", "Tle"]; // ordre des classes de l’établissement
const SEUIL = 10; // moyenne minimale conseillée pour passer
const $ = s => document.querySelector(s);
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmt = n => Math.round(n).toLocaleString("fr-FR") + " FBu";
const uid = () => Math.random().toString(36).slice(2, 9);
const today = () => new Date().toISOString().slice(0, 10);
const dateFr = d => d ? new Date(d + "T00:00:00").toLocaleDateString("fr-FR") : "";
const nextAnnee = a => { const [x, y] = a.split("-").map(Number); return `${x + 1}-${y + 1}`; };
function randomPwd() {
  const c = "abcdefghjkmnpqrstuvwxyz23456789", a = new Uint32Array(8);
  crypto.getRandomValues(a);
  return [...a].map(n => c[n % c.length]).join("");
}

function seed() {
  // Comptes par défaut. Les mots de passe peuvent ensuite être modifiés par chaque utilisateur.
  const eleve = { id: uid(), nom: "Test", prenom: "Élève", niveau: "6e", section: "A", parent: "", tel: "", frais: 0,
    matricule: "EB766345", mdp: "123456", statut: "actif" };
  return {
    etab: { nom: "École Horizon", code: "HOR" }, annee: "2026-2027", seq: 0,
    staff: [{ login: "IB686057", mdp: "Ir68605786#", nom: "Administrateur", role: "admin" }],
    students: [eleve], grades: [], payments: [], bulletins: []
  };
}
function load() { try { const r = localStorage.getItem(KEY); if (r) return JSON.parse(r); } catch (e) {} return seed(); }
let db = load();
function save() { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) {} }

/* ----- Élèves et comptes ----- */
const byId = id => db.students.find(s => s.id === id);
const nameOf = id => { const s = byId(id); return s ? `${s.nom} ${s.prenom}` : "Élève supprimé"; };
const classe = s => `${s.niveau} ${s.section || ""}`.trim();
const actifs = () => db.students.filter(s => s.statut === "actif");
const classes = () => [...new Set(actifs().map(classe))].sort();
// Crée l’élève et son compte : l’identifiant (matricule) ne change plus jusqu’à la fin des études
function newStudent(d) {
  const s = { id: uid(), ...d, statut: "actif",
    matricule: `${db.etab.code}${db.annee.slice(2, 4)}-${String(++db.seq).padStart(4, "0")}`, mdp: randomPwd() };
  db.students.push(s);
  return s;
}

/* ----- Notes, paiements, bulletins (par année scolaire) ----- */
const gradesOf = (sid, a = db.annee) => db.grades.filter(g => g.sid === sid && g.annee === a);
function avg(sid, a = db.annee) {
  const g = gradesOf(sid, a), c = g.reduce((t, x) => t + x.coef, 0);
  return c ? g.reduce((t, x) => t + x.note * x.coef, 0) / c : null;
}
const paid = (sid, a = db.annee) => db.payments.filter(p => p.sid === sid && p.annee === a).reduce((t, p) => t + p.montant, 0);
const due = sid => { const s = byId(sid); return s && s.statut === "actif" ? Math.max(0, s.frais - paid(sid)) : 0; };
const bulletinOf = (sid, a = db.annee) => db.bulletins.find(b => b.sid === sid && b.annee === a);
const studentOptions = () => actifs().map(s => [s.id, `${s.nom} ${s.prenom} (${classe(s)})`]);
const datalist = (id, items) => `<datalist id="${id}">${items.map(i => `<option value="${esc(i)}">`).join("")}</datalist>`;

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
  m.innerHTML = `<form><h3>${title}</h3>${body}<div class="btns"><button type="button" class="btn ghost" id="cancel">Annuler</button><button class="btn ${danger ? "danger" : ""}">${label}</button></div></form>`;
  m.hidden = false;
  const f = m.querySelector("form");
  f.onsubmit = e => { e.preventDefault(); const d = Object.fromEntries(new FormData(f)); closeModal(); onSubmit(d); };
  $("#cancel").onclick = closeModal;
  (f.querySelector("input,select") || f.querySelector(".btn:not(.ghost)")).focus();
}
function confirmDelete(text, fn) {
  openModal("Confirmer la suppression", `<p>${text}</p>`, () => { fn(); save(); render(); toast("Supprimé."); }, "Supprimer", true);
}
function showAccount(s, titre) {
  openModal(titre, `<p>Remettez ces identifiants à l’élève ou à son parent. Le mot de passe ne sera plus affiché ensuite.</p>
    <p>Identifiant : <b>${esc(s.matricule)}</b><br>Mot de passe : <b>${esc(s.mdp)}</b></p>`, () => {}, "J’ai noté les identifiants");
}
function needStudents() { if (actifs().length) return false; toast("Ajoutez d’abord un élève.", true); return true; }
document.addEventListener("keydown", e => { if (e.key === "Escape") closeModal(); });
document.addEventListener("mousedown", e => { if (e.target.id === "modal") closeModal(); });
