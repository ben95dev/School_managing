Auth.guard("personnel");
const ROLES_P = [["enseignant", "Enseignant"], ["secretaire", "Secrétaire"], ["comptable", "Comptable"]], PREF = { enseignant: "ENS", secretaire: "SEC", comptable: "CMP" };
const COUL_ROLE = { enseignant: "", secretaire: "wait", comptable: "off" };

// Crée le compte du membre du personnel ; matricule automatique (ex. CMP-2026-001)
function creerPersonnel(d) {
  const login = `${PREF[d.role]}-${db.annee.slice(0, 4)}-${String(++db.seqPers).padStart(3, "0")}`;
  const compte = { login, mdp: randomPwd(), nom: d.nom.trim(), role: d.role, tel: (d.tel || "").trim(), email: (d.email || "").trim() };
  db.staff.push(compte);
  journal(`Compte ${LIBELLES_ROLES[d.role].toLowerCase()} créé : ${compte.nom}`, "personnel");
  save();
  return compte;
}
function render() {
  $("#view").innerHTML = `<form class="fcard" id="pf" style="margin-top:0"><h3>${icon("user", 20)} Créer un compte</h3>
    ${selectField("Rôle", "role", ROLES_P)}${field("Nom complet", "nom", "", "text", 'required placeholder="Amine Benali"')}
    ${field("Téléphone", "tel", "", "tel", 'placeholder="+257 79 00 00 00"')}${field("Email", "email", "", "email", 'placeholder="exemple@ecole.bi"')}
    <button class="btn block">${icon("plus", 20)} Créer le compte</button></form>
  <div class="sec"><h2>Liste du personnel</h2><span class="pill">${db.staff.length} personne${db.staff.length > 1 ? "s" : ""}</span></div>
  ${db.staff.length ? db.staff.map(s => `<div class="row-card"><span class="ava" style="background:${avaColor(s.nom)}">${esc(initials(s.nom))}</span>
    <div><b>${esc(s.nom)}</b><small><span class="badge ${COUL_ROLE[s.role] || ""}">${esc(LIBELLES_ROLES[s.role] || s.role)}</span> ${esc(s.login)}${s.tel ? " • " + esc(s.tel) : ""}</small></div>
    ${s.tel ? `<a class="call" href="tel:${esc(s.tel.replace(/\s+/g, ""))}" aria-label="Appeler">${icon("call", 20)}</a>` : ""}
    <button class="call" data-act="opt" data-id="${esc(s.login)}" aria-label="Options">${icon("chev", 18)}</button></div>`).join("")
    : '<p class="empty">Aucun membre du personnel. Créez le premier compte ci-dessus.</p>'}`;
}
function options(login) {
  const s = db.staff.find(x => x.login === login);
  openModal(esc(s.nom), `<p class="muted">${esc(LIBELLES_ROLES[s.role])} · ${esc(s.login)}</p>
    <button type="button" class="btn ghost block" id="o-pwd">Nouveau mot de passe</button>
    <button type="button" class="btn danger ghost block" id="o-del" style="margin-top:10px">Supprimer le compte</button>`, null);
  $("#o-pwd").onclick = () => { closeModal(); s.mdp = randomPwd(); save(); showAccount({ matricule: s.login, mdp: s.mdp }, "Nouveau mot de passe", `à ${s.nom}`); };
  $("#o-del").onclick = () => { closeModal(); confirmDelete(`Supprimer le compte de ${esc(s.nom)} ?`, () => { db.staff = db.staff.filter(x => x.login !== login); }); };
}
document.addEventListener("submit", e => {
  if (e.target.id !== "pf") return;
  e.preventDefault();
  const c = creerPersonnel(Object.fromEntries(new FormData(e.target)));
  render(); showAccount({ matricule: c.login, mdp: c.mdp }, "Compte créé", `à ${c.nom}`);
});
document.addEventListener("click", e => { const b = e.target.closest('[data-act="opt"]'); if (b) options(b.dataset.id); });
render();
