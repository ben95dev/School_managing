Auth.guard("tableau");
function render() {
  const finances = Auth.can("paiements"), act = actifs();
  const avgs = act.map(s => avg(s.id)).filter(a => a != null);
  const moy = avgs.length ? (avgs.reduce((a, b) => a + b, 0) / avgs.length).toFixed(1) + " / 20" : "–";
  const encaisse = db.payments.filter(p => p.annee === db.annee).reduce((a, p) => a + p.montant, 0);
  const reste = act.reduce((a, s) => a + due(s.id), 0);
  const cl = classes().map(c => [c, act.filter(s => classe(s) === c).length]);
  const max = Math.max(1, ...cl.map(x => x[1]));
  const late = act.filter(s => due(s.id) > 0).sort((a, b) => due(b.id) - due(a.id)).slice(0, 5);
  $("#view").innerHTML = `<h2>Tableau de bord</h2><p class="sub">Année scolaire ${esc(db.annee)}.</p>
  <div class="stats">
    <div class="stat"><b>${act.length}</b><span>Élèves inscrits</span></div>
    <div class="stat"><b>${moy}</b><span>Moyenne générale</span></div>
    ${finances ? `<div class="stat"><b>${fmt(encaisse)}</b><span>Frais encaissés</span></div><div class="stat"><b>${fmt(reste)}</b><span>Reste à payer</span></div>` : ""}
  </div>
  <div class="two">
    <div class="card"><h3>Élèves par classe</h3>${cl.length ? cl.map(([c, k]) => `<div class="bar"><span>${esc(c)}</span><i style="width:${k / max * 100}%"></i><b>${k}</b></div>`).join("") : '<p class="empty">Aucune classe pour l’instant.</p>'}</div>
    ${finances ? `<div class="card"><h3>Paiements à relancer</h3>${late.length ? late.map(s => `<div class="late"><span>${esc(nameOf(s.id))}</span><span class="bad">${fmt(due(s.id))}</span></div>`).join("") : '<p class="empty">Tous les frais sont soldés.</p>'}</div>` : ""}
  </div>`;
}
render();
