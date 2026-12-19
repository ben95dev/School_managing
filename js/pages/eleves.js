Auth.guard("eleves");
let fClasse = "", fQuery = "";
function rows() {
  const q = fQuery.toLowerCase();
  const list = db.students.filter(s =>
    (fClasse === "__dip" ? s.statut !== "actif" : s.statut === "actif" && (!fClasse || classe(s) === fClasse)) &&
    `${s.nom} ${s.prenom} ${s.matricule}`.toLowerCase().includes(q));
  if (!list.length) return `<tr><td colspan="6" class="empty">Aucun élève trouvé. Ajoutez le premier avec « Ajouter un élève ».</td></tr>`;
  return list.map(s => {
    const on = s.statut === "actif", a = avg(s.id), d = due(s.id);
    return `<tr><td><b>${esc(s.nom)}</b> ${esc(s.prenom)}<small>${esc(s.matricule)}</small></td>
      <td>${on ? esc(classe(s)) : `Diplômé (${esc(s.sortie)})`}</td>
      <td>${esc(s.parent)}<small>${esc(s.tel)}</small></td>
      <td>${on && a != null ? a.toFixed(1) : "–"}</td>
      <td class="${on ? (d ? "bad" : "ok") : ""}">${!on ? "–" : d ? fmt(d) : "Soldé"}</td>
      <td class="act"><button data-act="edit" data-id="${s.id}">Modifier</button>${on ? `<button data-act="pwd" data-id="${s.id}">Mot de passe</button>` : ""}<button data-act="del" data-id="${s.id}">Supprimer</button></td></tr>`;
  }).join("");
}
function render() {
  $("#view").innerHTML = `<h2>Élèves</h2><p class="sub">Chaque élève reçoit un compte à l’inscription et le garde jusqu’à la fin de ses études.</p>
  <div class="toolbar"><input id="q" type="search" placeholder="Rechercher un nom ou un matricule" value="${esc(fQuery)}" aria-label="Rechercher un élève">
  <select id="fc" aria-label="Filtrer par classe"><option value="">Tous les élèves actifs</option>${classes().map(c => `<option ${c === fClasse ? "selected" : ""}>${esc(c)}</option>`).join("")}<option value="__dip" ${fClasse === "__dip" ? "selected" : ""}>Diplômés</option></select>
  <button class="btn" data-act="add">Ajouter un élève</button></div>
  <div class="scroll"><table><thead><tr><th>Élève</th><th>Classe</th><th>Parent</th><th>Moyenne</th><th>Solde</th><th></th></tr></thead><tbody id="tb">${rows()}</tbody></table></div>`;
}
function form(s = {}) {
  const edit = !!s.id;
  openModal(edit ? "Modifier l’élève" : "Ajouter un élève",
    `<div class="row">${field("Nom", "nom", s.nom, "text", "required")}${field("Prénom", "prenom", s.prenom, "text", "required")}</div>
     <div class="row">${selectField("Niveau", "niveau", NIVEAUX, s.niveau || NIVEAUX[0])}${field("Section", "section", s.section, "text", 'placeholder="A"')}</div>
     ${field("Nom du parent", "parent", s.parent)}${field("Téléphone", "tel", s.tel, "tel")}
     ${field("Frais de scolarité par année (FBu)", "frais", s.frais ?? 0, "number", 'min="0" step="1000" required')}`,
    d => {
      d.frais = Number(d.frais) || 0; d.section = d.section.trim();
      if (edit) { Object.assign(s, d); save(); render(); toast("Élève modifié."); }
      else { const n = newStudent(d); save(); render(); showAccount(n, "Compte de l’élève créé"); }
    });
}
document.addEventListener("click", e => {
  const b = e.target.closest("[data-act]"); if (!b) return;
  const id = b.dataset.id;
  if (b.dataset.act === "add") form();
  if (b.dataset.act === "edit") form(byId(id));
  if (b.dataset.act === "pwd") openModal("Nouveau mot de passe", `<p>Générer un nouveau mot de passe pour ${esc(nameOf(id))} ? L’ancien ne fonctionnera plus.</p>`,
    () => { const s = byId(id); s.mdp = randomPwd(); save(); showAccount(s, "Nouveau mot de passe"); }, "Générer");
  if (b.dataset.act === "del") confirmDelete(`Supprimer ${esc(nameOf(id))}, son compte, ses notes, ses bulletins et ses paiements ?`, () => {
    db.students = db.students.filter(s => s.id !== id);
    ["grades", "payments", "bulletins"].forEach(k => db[k] = db[k].filter(x => x.sid !== id));
  });
});
document.addEventListener("input", e => { if (e.target.id === "q") { fQuery = e.target.value; $("#tb").innerHTML = rows(); } });
document.addEventListener("change", e => { if (e.target.id === "fc") { fClasse = e.target.value; $("#tb").innerHTML = rows(); } });
render();
