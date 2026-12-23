Auth.guard("rapports");
const OBJECTIF = 90, COULEURS = ["#1A4BE0", "#7A3DFF", "#12A58A", "#F08A24"];
let periode = "0", fClasse = "", dv = "BIF";
const NOMS = ["Année scolaire", "1er Trimestre", "2ème Trimestre", "3ème Trimestre"];

function render() {
  const eleves = actifs().filter(s => devDe(s) === dv && (!fClasse || classe(s) === fClasse)), ids = new Set(eleves.map(s => s.id));
  const pays = db.payments.filter(p => p.annee === db.annee && devP(p) === dv && ids.has(p.sid));
  const dansPeriode = p => periode === "0" || trimestreDe(p.date) === Number(periode);
  const somme = l => l.reduce((a, p) => a + p.montant, 0);
  const encaisse = somme(pays.filter(dansPeriode));
  const attendu = eleves.reduce((a, s) => a + fraisDe(s), 0), regle = eleves.reduce((a, s) => a + Math.min(paid(s.id), fraisDe(s)), 0);
  const reste = eleves.reduce((a, s) => a + due(s.id), 0), taux = attendu > 0 ? Math.round(regle / attendu * 100) : null;
  const T = trimestres(), maintenantD = new Date();
  const parT = [1, 2, 3].map(k => ({ k, total: somme(pays.filter(p => trimestreDe(p.date) === k)), debute: T[k - 1].debut <= maintenantD }));
  const maxT = Math.max(1, ...parT.map(x => x.total));
  const parClasse = classes().filter(c => !fClasse || c === fClasse).map((c, i) => {
    const el = actifs().filter(s => devDe(s) === dv && classe(s) === c), att = el.reduce((a, s) => a + fraisDe(s), 0), ok = el.reduce((a, s) => a + Math.min(paid(s.id), fraisDe(s)), 0);
    const enc = somme(db.payments.filter(p => p.annee === db.annee && devP(p) === dv && dansPeriode(p) && el.some(s => s.id === p.sid)));
    return { c, pct: att > 0 ? Math.round(ok / att * 100) : null, enc, col: COULEURS[i % 4] };
  });
  const retard = eleves.filter(s => statutPaiement(s) === "retard").sort((a, b) => due(b.id) - due(a.id));
  $("#view").innerHTML = `${Auth.sousNav("rapports")}
  <div class="fld">${selectField("Monnaie du rapport", "dv", DEVISES, dv)}</div>
  <div class="filters two"><div class="fld">${icon("cal", 18)}<select id="fp" aria-label="Période">${NOMS.map((n, i) => `<option value="${i}" ${String(i) === periode ? "selected" : ""}>${n}</option>`).join("")}</select></div>
    <div class="fld">${icon("users", 18)}<select id="fc" aria-label="Classe"><option value="">Toutes classes</option>${classes().map(c => `<option ${c === fClasse ? "selected" : ""}>${esc(c)}</option>`).join("")}</select></div></div>
  <div class="big">${icon("money", 30)}<small>Total encaissé • ${NOMS[Number(periode)]}</small><b>${fmt(encaisse, dv)}</b></div>
  <div class="rg"><div class="fcard"><small>Reste à payer (année)</small><b class="${reste ? "bad" : "ok"}">${fmt(reste, dv)}</b></div>
    <div class="fcard"><small>Taux de recouvrement (année)</small><b>${taux == null ? "–" : taux + "%"}</b>${taux == null ? "" : `<div class="prog"><i style="width:${Math.min(100, taux)}%"></i></div><small>Objectif : ${OBJECTIF}%</small>`}</div></div>
  <div class="fcard"><h3>${icon("chart", 20)} Par classe</h3>${parClasse.length ? parClasse.map(x => `<div class="cl"><div class="cl-h"><span><i class="dot" style="background:${x.col}"></i>${esc(x.c)}</span><span>${x.pct == null ? "–" : x.pct + "%"}</span><span class="amt">${fmt(x.enc, dv)}</span></div>
    <div class="prog"><i style="width:${x.pct || 0}%;background:${x.col}"></i></div></div>`).join("") : '<p class="empty">Aucune classe.</p>'}
    <small>Barre : part des frais de l’année déjà réglée. Montant : encaissé sur la période choisie.</small></div>
  <div class="fcard"><h3>${icon("cal", 20)} Par trimestre</h3><div class="chart">${parT.map(x => `<div class="col ${x.debute ? "" : "vide"} ${Number(periode) === x.k ? "on" : ""}"><b>${x.debute ? fmtC(x.total) : "–"}</b><div class="bar2" style="height:${x.debute ? Math.max(4, x.total / maxT * 130) : 40}px"></div><span>T${x.k}</span></div>`).join("")}</div></div>
  <div class="fcard"><h3>${icon("users", 20)} Élèves en retard <span class="badge nb">${retard.length}</span></h3>${retard.length ? retard.slice(0, 5).map(s => {
    const nm = `${s.nom} ${s.prenom}`;
    return `<div class="late"><span class="ava" style="background:${avaColor(nm)};width:42px;height:42px">${esc(initials(nm))}</span><div style="flex:1"><b>${esc(nm)}</b><small>${esc(classe(s))} • ${fmt(due(s.id), dv)}</small></div>${s.tel ? `<a class="call" href="tel:${esc(s.tel.replace(/\s+/g, ""))}" aria-label="Appeler le parent">${icon("call", 20)}</a>` : ""}</div>`;
  }).join("") + (retard.length > 5 ? '<p class="center"><a href="historique.html">Voir tous les élèves en retard ›</a></p>' : "") : '<p class="empty">Aucun élève en retard.</p>'}</div>
  <button class="btn block no-print" style="margin-top:16px" data-act="pdf">${icon("download", 22)} Exporter en PDF</button>
  <p class="center muted no-print"><small>Dans la fenêtre d’impression, choisissez « Enregistrer au format PDF ».</small></p>`;
}
document.addEventListener("click", e => { if (e.target.closest('[data-act="pdf"]')) window.print(); });
document.addEventListener("change", e => {
  if (e.target.name === "dv") { dv = e.target.value; render(); }
  if (e.target.id === "fp") { periode = e.target.value; render(); }
  if (e.target.id === "fc") { fClasse = e.target.value; render(); }
});
render();
