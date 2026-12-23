Auth.guard("ecoles");
const effectif = d => d.students.filter(s => s.statut === "actif").length;
const sigle = nom => initials(nom.replace(/\b(les|la|le|des|de|du)\b/gi, " "));

// Crée l’école et son compte administrateur ; retourne ce compte (ou null si le code est déjà pris)
function creerEcole(d) {
  const code = d.code.trim().toUpperCase();
  if (racine.ecoles.some(x => x.etab.code === code)) return null;
  const admin = { login: `ADM-${code}-001`, mdp: randomPwd(), nom: "Administrateur", role: "admin", mdpTemp: true, tel: "", email: "" };
  racine.ecoles.push({ etab: { id: uid(), nom: d.nom.trim(), ville: d.ville.trim(), code, actif: true }, annee: db.annee, seq: 0, seqRecu: 0, seqPers: 0, limite: null,
    staff: [admin], classes: [], students: [], grades: [], payments: [], bulletins: [], activites: [] });
  save();
  return admin;
}
function render() {
  const E = racine.ecoles, actives = E.filter(d => d.etab.actif).length, total = E.reduce((a, d) => a + effectif(d), 0);
  $("#view").innerHTML = `<div class="big">${icon("cap", 30)}<small>Établissements actifs</small><b>${actives} / ${E.length} école${E.length > 1 ? "s" : ""}</b><small>${total} élève${total > 1 ? "s" : ""} au total</small></div>
  <button class="cta" data-act="new"><span class="ci">${icon("plus", 26)}</span><div><b>Créer un établissement</b><span>Nouvelle école • ${esc(db.annee)}</span></div><span class="go">${icon("chev", 18)}</span></button>
  <div class="sec"><h2>Liste des écoles</h2></div>
  ${E.map(d => `<button class="row-card" data-act="ecole" data-id="${d.etab.id}"><span class="ava" style="background:${avaColor(d.etab.nom)}">${esc(sigle(d.etab.nom))}</span>
    <div><b>${esc(d.etab.nom)}</b><small>${esc(d.etab.ville)}${d.etab.id === db.etab.id ? " • école ouverte" : ""}</small></div>
    <div class="rc-r"><b>${effectif(d)} élève${effectif(d) > 1 ? "s" : ""}</b><span class="badge ${d.etab.actif ? "" : "wait"}">${d.etab.actif ? "Actif" : "En pause"}</span></div>${icon("chev", 18)}</button>`).join("")}`;
}
function formEcole(d) {
  const edit = !!d;
  openModal(edit ? "Modifier l’établissement" : "Créer un établissement",
    `${field("Nom de l’établissement", "nom", edit ? d.etab.nom : "", "text", 'required placeholder="École Les Hirondelles Rohero"')}
     ${field("Quartier, ville", "ville", edit ? d.etab.ville : "", "text", 'required placeholder="Ngagara, Bujumbura"')}
     ${edit ? "" : `${field("Code (2 à 4 lettres)", "code", "", "text", 'required maxlength="4" pattern="[A-Za-z]{2,4}" placeholder="NGA"')}<p class="muted"><small>Un compte administrateur est créé automatiquement pour cette école.</small></p>`}`,
    f => {
      if (edit) { d.etab.nom = f.nom.trim(); d.etab.ville = f.ville.trim(); save(); render(); return toast("Établissement modifié."); }
      const admin = creerEcole(f);
      if (!admin) return toast("Ce code est déjà utilisé par une autre école.", true);
      render(); showAccount({ matricule: admin.login, mdp: admin.mdp }, "Établissement créé", "à l’administrateur de l’école");
    });
}
// Garde l’identifiant existant, ou crée le compte si l’école n’a pas d’administrateur
function reinitialiser(d) {
  openModal("Réinitialiser les identifiants", `<p>Un mot de passe temporaire sera créé pour l’administrateur de ${esc(d.etab.nom)}. L’ancien ne fonctionnera plus, et le compte sera débloqué et réactivé.</p>`, () => {
    let a = d.staff.find(x => x.role === "admin");
    if (!a) { a = { login: `ADM-${d.etab.code}-001`, nom: "Administrateur", role: "admin", tel: "", email: "" }; d.staff.push(a); }
    Object.assign(a, { mdp: randomPwd(), mdpTemp: true, bloque: false, desactive: false });
    d.activites.unshift({ id: uid(), date: today(), heure: maintenant(), texte: `Identifiants administrateur réinitialisés : ${a.login}`, type: "personnel", auteur: Auth.user().nom });
    save(); showAccount({ matricule: a.login, mdp: a.mdp }, "Nouveaux identifiants", "à l’administrateur de l’école");
  }, "Réinitialiser");
}
function fiche(id) {
  const d = racine.ecoles.find(x => x.etab.id === id), e = d.etab;
  openModal(esc(e.nom), `<dl class="fiche"><dt>Quartier, ville</dt><dd>${esc(e.ville)}</dd><dt>Code</dt><dd>${esc(e.code)}</dd><dt>Élèves</dt><dd>${effectif(d)}</dd><dt>Personnel</dt><dd>${d.staff.length}</dd><dt>Statut</dt><dd>${e.actif ? "Actif" : "En pause"}</dd></dl>
    <div class="acts"><button type="button" class="btn" id="e-open">Ouvrir</button><button type="button" class="btn ghost" id="e-edit">Modifier</button><button type="button" class="btn ghost" id="e-pause">${e.actif ? "Mettre en pause" : "Réactiver"}</button></div>
    <button type="button" class="btn ghost block" id="e-reset" style="margin-top:10px">Réinitialiser les identifiants de l’administrateur</button>`, null);
  $("#e-reset").onclick = () => { closeModal(); reinitialiser(d); };
  $("#e-open").onclick = () => Auth.changerEcole(id);
  $("#e-edit").onclick = () => { closeModal(); formEcole(d); };
  $("#e-pause").onclick = () => {
    closeModal();
    if (e.actif && racine.ecoles.filter(x => x.etab.actif).length === 1) return toast("Impossible : c’est la seule école active.", true);
    e.actif = !e.actif; save(); render(); toast(e.actif ? "Établissement réactivé." : "Établissement mis en pause.");
  };
}
document.addEventListener("click", e => {
  const b = e.target.closest("[data-act]"); if (!b) return;
  if (b.dataset.act === "new") formEcole();
  if (b.dataset.act === "ecole") fiche(b.dataset.id);
});
render();
