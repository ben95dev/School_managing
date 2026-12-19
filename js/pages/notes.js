Auth.guard("notes");
let fEleve = "";
function render() {
  const list = db.grades.filter(g => g.annee === db.annee && (!fEleve || g.sid === fEleve));
  const rows = list.length ? list.map(g => `<tr><td>${esc(nameOf(g.sid))}</td><td>${esc(g.matiere)}</td><td class="${g.note < 10 ? "bad" : ""}">${g.note} / 20</td><td>${g.coef}</td><td>${dateFr(g.date)}</td><td class="act"><button data-act="del" data-id="${g.id}">Supprimer</button></td></tr>`).join("")
    : `<tr><td colspan="6" class="empty">Aucune note enregistrée. Utilisez « Ajouter une note ».</td></tr>`;
  const a = fEleve ? avg(fEleve) : null;
  $("#view").innerHTML = `<h2>Notes</h2><p class="sub">${a != null ? `Moyenne pondérée de ${esc(nameOf(fEleve))} : <b>${a.toFixed(2)} / 20</b>` : `Année scolaire ${esc(db.annee)}. Les moyennes sont pondérées par les coefficients.`}</p>
  <div class="toolbar"><select id="fe" aria-label="Filtrer par élève"><option value="">Tous les élèves</option>${actifs().map(s => `<option value="${s.id}" ${s.id === fEleve ? "selected" : ""}>${esc(s.nom)} ${esc(s.prenom)}</option>`).join("")}</select>
  <button class="btn" data-act="add">Ajouter une note</button></div>
  <div class="scroll"><table><thead><tr><th>Élève</th><th>Matière</th><th>Note</th><th>Coef.</th><th>Date</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>`;
}
document.addEventListener("click", e => {
  const b = e.target.closest("[data-act]"); if (!b) return;
  if (b.dataset.act === "del") confirmDelete("Supprimer cette note ?", () => { db.grades = db.grades.filter(g => g.id !== b.dataset.id); });
  if (b.dataset.act === "add" && !needStudents()) openModal("Ajouter une note",
    `${selectField("Élève", "sid", studentOptions(), fEleve)}${field("Matière", "matiere", "", "text", 'required list="mat"')}${datalist("mat", ["Français", "Kirundi", "Mathématiques", "Anglais", "Sciences", "Histoire-Géographie"])}
     <div class="row">${field("Note sur 20", "note", "", "number", 'min="0" max="20" step="0.25" required')}${field("Coefficient", "coef", 1, "number", 'min="1" max="10" step="1" required')}</div>${field("Date", "date", today(), "date", "required")}`,
    d => { db.grades.push({ id: uid(), sid: d.sid, annee: db.annee, matiere: d.matiere, note: Number(d.note), coef: Number(d.coef), date: d.date }); save(); render(); toast("Note ajoutée."); });
});
document.addEventListener("change", e => { if (e.target.id === "fe") { fEleve = e.target.value; render(); } });
render();
