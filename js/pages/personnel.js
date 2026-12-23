Auth.guard("personnel");
const ROLES_P = [["enseignant", "Enseignant"], ["secretaire", "Secrétaire"], ["comptable", "Comptable"]], PREF = { enseignant: "ENS", secretaire: "SEC", comptable: "CMP" };
const COUL_ROLE = { enseignant: "", secretaire: "wait", comptable: "off" };

// Crée le compte du membre du personnel ; matricule automatique (ex. CMP-2026-001)
function creerPersonnel(d) {
  const login = `${PREF[d.role]}-${db.annee.slice(0, 4)}-${String(++db.seqPers).padStart(3, "0")}`;
  const compte = { login, mdp: randomPwd(), nom: d.nom.trim(), role: d.role, mdpTemp: true, tel: (d.tel || "").trim(), email: (d.email || "").trim() };
  db.staff.push(compte);
  journal(`Compte ${LIBELLES_ROLES[d.role].toLowerCase()} créé : ${compte.nom}`, "personnel");
  save();
  return compte;
}
let montre = false;
function render() {
  // Son propre compte est déjà visible en haut de la page : on ne le répète pas
  const autres = db.staff.filter(s => s.login !== Auth.user().login);
  $("#view").innerHTML = `<form class="fcard" id="pf" style="margin-top:0"><h3>${icon("user", 20)} Créer un compte</h3>
    ${selectField("Rôle", "role", ROLES_P)}${field("Nom complet", "nom", "", "text", 'required placeholder="Amine Benali"')}
    ${field("Téléphone", "tel", "", "tel", 'placeholder="+257 79 00 00 00"')}${field("Email", "email", "", "email", 'placeholder="exemple@ecole.bi"')}
    <button class="btn block">${icon("plus", 20)} Créer le compte</button></form>
  <div class="sec"><h2>Liste du personnel</h2><span class="pill">${autres.length} personne${autres.length > 1 ? "s" : ""}</span></div>
  <button type="button" class="btn ghost block" id="voir" aria-expanded="${montre}">${montre ? "Masquer la liste" : "Liste du personnel"}</button>
  ${!montre ? "" : autres.length ? autres.map(s => `<div class="row-card"><span class="ava" style="background:${avaColor(s.nom)}">${s.photo ? `<img src="${esc(s.photo)}" alt="">` : esc(initials(s.nom))}</span>
    <div><b>${esc(s.nom)}</b><small><span class="badge ${COUL_ROLE[s.role] || ""}">${esc(LIBELLES_ROLES[s.role] || s.role)}</span>${s.desactive ? " Désactivé" : s.bloque ? " Bloqué" : ""} ${esc(s.login)}${s.tel ? " • " + esc(s.tel) : ""}</small></div>
    ${s.tel ? `<a class="call" href="tel:${esc(s.tel.replace(/\s+/g, ""))}" aria-label="Appeler">${icon("call", 20)}</a>` : ""}
    <button class="call" data-act="opt" data-id="${esc(s.login)}" aria-label="Options">${icon("chev", 18)}</button></div>`).join("")
    : '<p class="empty">Aucun membre du personnel. Créez le premier compte ci-dessus.</p>'}`;
  $("#voir").onclick = () => { montre = !montre; render(); };
}
function options(login) {
  const s = db.staff.find(x => x.login === login), moi = Auth.user();
  if (s.login === moi.login) return toast("Gérez votre propre compte depuis le menu « Mon compte ».", true);
  if (s.role === "admin" && !moi.super) return toast("Seul le super admin peut gérer un administrateur.", true);
  const bouton = (id, texte) => `<button type="button" class="btn ghost block" id="${id}" style="margin-top:10px">${texte}</button>`;
  openModal(esc(s.nom), `<p class="muted">${esc(LIBELLES_ROLES[s.role])} · ${esc(s.login)}</p>
    ${s.desactive ? bouton("o-actif", "Réactiver le compte") : `${bouton("o-edit", "Modifier les informations")}${bouton("o-pwd", "Réinitialiser les identifiants")}${bouton("o-bloc", s.bloque ? "Débloquer le compte" : "Bloquer le compte")}
    ${s.role === "enseignant" ? bouton("o-notes", s.peutModifier ? "Retirer le droit de modifier les notes" : "Autoriser à modifier les notes validées") : ""}${bouton("o-off", "Désactiver (départ de l’employé)")}`}`, null);
  const fini = texte => { journal(`${texte} : ${s.nom}`, "personnel"); save(); render(); toast(`${texte}.`); };
  const action = (id, fn) => { const b = $("#" + id); if (b) b.onclick = () => { closeModal(); fn(); }; };
  action("o-edit", () => openModal("Modifier le compte", `${field("Nom complet", "nom", s.nom, "text", "required")}${field("Téléphone", "tel", s.tel, "tel")}${field("Email", "email", s.email, "email")}`,
    d => { Object.assign(s, { nom: d.nom.trim(), tel: d.tel.trim(), email: d.email.trim() }); fini("Compte modifié"); }));
  action("o-pwd", () => { s.mdp = randomPwd(); s.mdpTemp = true; fini("Mot de passe réinitialisé"); showAccount({ matricule: s.login, mdp: s.mdp }, "Mot de passe temporaire", `à ${s.nom}`); });
  action("o-bloc", () => { s.bloque = !s.bloque; fini(s.bloque ? "Compte bloqué" : "Compte débloqué"); });
  action("o-notes", () => { s.peutModifier = !s.peutModifier; fini(s.peutModifier ? "Droit de modification accordé" : "Droit de modification retiré"); });
  action("o-off", () => { s.desactive = true; s.peutModifier = false; fini("Compte désactivé"); });
  action("o-actif", () => { s.desactive = false; fini("Compte réactivé"); });
}
document.addEventListener("submit", e => {
  if (e.target.id !== "pf") return;
  e.preventDefault();
  const c = creerPersonnel(Object.fromEntries(new FormData(e.target)));
  render(); showAccount({ matricule: c.login, mdp: c.mdp }, "Compte créé", `à ${c.nom}`);
});
document.addEventListener("click", e => { const b = e.target.closest('[data-act="opt"]'); if (b) options(b.dataset.id); });
render();
