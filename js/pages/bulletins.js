const direction = Auth.guard("bulletins").role === "admin";
function render() {
  const list = actifs(), manque = list.filter(s => !bulletinOf(s.id)).length;
  const rows = list.length ? list.map(s => {
    const m = avg(s.id), b = bulletinOf(s.id);
    return `<tr><td><b>${esc(s.nom)}</b> ${esc(s.prenom)}<small>${esc(s.matricule)}</small></td><td>${esc(classe(s))}</td><td>${m == null ? "–" : `${m.toFixed(2)} (${pourcent(m)}), ${rangTexte(rangClasse(s))}`}</td>
      <td>${b ? `<span class="${b.decision === "admis" ? "ok" : "bad"}">${b.decision === "admis" ? "Admis" : "Redouble"}</span>` : "À valider"}</td>
      <td class="act"><a href="bulletin.html?sid=${s.id}">Voir le bulletin</a> ${!direction ? "" : m == null ? "Aucune note validée" : `<button data-act="val" data-id="${s.id}">${b ? "Modifier" : "Valider le bulletin"}</button>`}</td></tr>`;
  }).join("") : `<tr><td colspan="5" class="empty">Aucun élève actif.</td></tr>`;
  $("#view").innerHTML = `<p class="sub">Année scolaire ${esc(db.annee)}. Un élève admis passe dans la classe suivante à la clôture, avec le même compte.</p>
  <div class="toolbar" ${direction ? "" : 'style="display:none"'}><button class="btn" data-act="close" ${manque || !list.length ? "disabled" : ""}>Clôturer l’année et ouvrir ${esc(nextAnnee(db.annee))}</button></div>
  ${manque ? `<p class="sub">${manque} bulletin(s) restent à valider avant la clôture.</p>` : ""}
  ${carteMeilleurs()}
  <div class="scroll"><table><thead><tr><th>Élève</th><th>Classe</th><th>Moyenne annuelle</th><th>Décision</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
  <h3 class="section">Archives des années terminées</h3>
  ${(db.archives || []).map((a, i) => `<button class="btn ghost block" data-act="archive" data-n="${i}" style="margin-bottom:8px">Année ${esc(a.annee)}</button>`).join("") || '<p class="empty">Aucune archive. La première sera créée à la clôture de l’année.</p>'}`;
}
function valider(s) {
  const m = avg(s.id), b = bulletinOf(s.id), dernier = NIVEAUX.indexOf(s.niveau) === NIVEAUX.length - 1;
  openModal("Valider le bulletin",
    `<p><b>${esc(nameOf(s.id))}</b> (${esc(classe(s))}) : moyenne <b>${m.toFixed(2)} / 20</b>.</p>
     ${selectField("Décision du conseil de classe", "decision", [["admis", "Admis en classe supérieure"], ["redouble", "Redouble la classe"]], b ? b.decision : (m >= SEUIL ? "admis" : "redouble"))}
     ${dernier ? "<p>Dernier niveau : s’il est admis, l’élève termine ses études dans l’établissement et son compte sera fermé.</p>" : ""}`,
    d => {
      db.bulletins = db.bulletins.filter(x => !(x.sid === s.id && x.annee === db.annee));
      db.bulletins.push({ id: uid(), sid: s.id, annee: db.annee, classe: classe(s), moyenne: m, decision: d.decision, date: today() });
      journal(`Bulletin validé : ${nameOf(s.id)} (${d.decision === "admis" ? "admis" : "redouble"})`, "bulletin"); save(); render(); toast("Bulletin validé.");
    }, "Valider");
}
// Photographie de l’année avant le passage dans les classes suivantes
function archiver() {
  (db.archives = db.archives || []).unshift({ annee: db.annee, lignes: actifs().map(s => {
    const n = k => { const v = avg(s.id, k); return v == null ? "" : v.toFixed(2); };
    return [s.matricule, s.nom, s.prenom, classe(s), n(1), n(2), n(3), n(0), rangClasse(s) || "", bulletinOf(s.id)?.decision || "", devDe(s), fraisDe(s), paid(s.id), due(s.id)];
  }) });
}
const COLONNES = ["Matricule", "Nom", "Prénom", "Classe", "T1", "T2", "T3", "Moyenne", "Place", "Décision", "Monnaie", "Frais", "Payé", "Reste"];
function voirArchive(a) {
  openModal(`Archives ${esc(a.annee)}`, `<div class="scroll"><table><thead><tr>${COLONNES.map(x => `<th>${x}</th>`).join("")}</tr></thead><tbody>${a.lignes.map(l => `<tr>${l.map(x => `<td>${esc(x)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
    <button type="button" class="btn block" id="csv">Télécharger (Excel)</button>`, null);
  $("#csv").onclick = () => telecharger(`archives-${a.annee}.csv`, [COLONNES, ...a.lignes].map(l => l.map(x => `"${String(x).replace(/"/g, '""')}"`).join(";")).join("\n"));
}
function cloturer() {
  archiver();
  let p = 0, r = 0, f = 0; const crees = new Set();
  actifs().forEach(s => {
    const b = bulletinOf(s.id), i = NIVEAUX.indexOf(s.niveau);
    if (!b || b.decision === "redouble" || i < 0) { r++; return; }
    if (i + 1 < NIVEAUX.length) { s.niveau = NIVEAUX[i + 1]; p++; if (assurerClasse(s.niveau, s.section)) crees.add(classe(s)); }
    else { s.statut = "diplome"; s.sortie = db.annee; f++; }
  });
  journal(`Année ${db.annee} clôturée`, "bulletin"); db.annee = nextAnnee(db.annee); db.debut = db.fin = db.limite = null; db.trims = db.trimsSuivants || null; db.trimsSuivants = null;
  save(); render();
  toast(`Année ouverte : ${p} passage(s), ${r} redoublement(s), ${f} fin(s) d’études.${crees.size ? ` Classes créées sans frais : ${[...crees].join(", ")} (à renseigner).` : ""}`);
}
document.addEventListener("click", e => {
  const b = e.target.closest("[data-act]"); if (!b || b.disabled) return;
  if (b.dataset.act === "archive") voirArchive(db.archives[Number(b.dataset.n)]);
  if (b.dataset.act === "val") valider(byId(b.dataset.id));
  if (b.dataset.act === "close") openModal("Clôturer l’année", `<p>Les élèves admis passent dans la classe suivante, les autres redoublent, et les admis du dernier niveau terminent leurs études (compte fermé). Les notes de l’année restent dans l’historique. Cette action est définitive.</p>`, cloturer, "Clôturer l’année", true);
});
render();
