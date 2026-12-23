const u = Auth.guard("espace");
const s = byId(u.sid);
function render() {
  const m = avg(s.id), b = bulletinOf(s.id), d = due(s.id);
  const notes = gradesOf(s.id).filter(g => g.valide).map(g => `<tr><td>${esc(g.matiere)}</td><td class="${g.note < 10 ? "bad" : ""}">${g.note} / 20</td><td>${g.coef}</td><td>${dateFr(g.date)}</td></tr>`).join("")
    || `<tr><td colspan="4" class="empty">Aucune note pour le moment.</td></tr>`;
  const hist = db.bulletins.filter(x => x.sid === s.id).sort((x, y) => y.annee.localeCompare(x.annee)).map(x =>
    `<tr><td>${esc(x.annee)}</td><td>${esc(x.classe)}</td><td>${x.moyenne.toFixed(2)} / 20</td><td class="${x.decision === "admis" ? "ok" : "bad"}">${x.decision === "admis" ? "Admis" : "Redouble"}</td></tr>`).join("")
    || `<tr><td colspan="4" class="empty">Aucun bulletin validé pour le moment.</td></tr>`;
  $("#view").innerHTML = `<h2>Bonjour ${esc(s.prenom)}</h2><p class="sub">Votre espace personnel, valable pendant toutes vos études à ${esc(db.etab.nom)}.</p>
  <div class="id-card">
    <div><small>Matricule</small><b>${esc(s.matricule)}</b></div>
    <div><small>Classe</small><b>${esc(classe(s))}</b></div>
    <div><small>Année scolaire</small><b>${esc(db.annee)}</b></div>
    <div><small>Moyenne actuelle</small><b>${m == null ? "–" : m.toFixed(2) + " / 20"}</b></div>
    <div><small>Frais restants</small><b class="${d ? "bad" : "ok"}">${d ? fmt(d, devDe(s)) : "Soldé"}</b></div>
  </div>
  ${b ? `<p class="${b.decision === "admis" ? "ok" : "bad"}">Bulletin ${esc(db.annee)} validé : ${b.decision === "admis" ? "admis en classe supérieure" : "redoublement"}.</p>` : ""}
  <p><a class="btn" href="bulletin.html">Voir mon bulletin</a></p>
  <h3 class="section">Mes notes</h3>
  <div class="scroll"><table><thead><tr><th>Matière</th><th>Note</th><th>Coef.</th><th>Date</th></tr></thead><tbody>${notes}</tbody></table></div>
  <h3 class="section">Mes bulletins</h3>
  <div class="scroll"><table><thead><tr><th>Année</th><th>Classe</th><th>Moyenne</th><th>Décision</th></tr></thead><tbody>${hist}</tbody></table></div>`;
}
render();
