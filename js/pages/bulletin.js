const moi = Auth.guard("bulletin");
const sid = moi.role === "eleve" ? moi.sid : new URLSearchParams(location.search).get("sid");
let periode = trimestreDe(today()); // 0 = annuel

const mention = n => n >= 16 ? "Très bien" : n >= 14 ? "Bien" : n >= 12 ? "Assez bien" : n >= 10 ? "Passable" : "Insuffisant";
const n2 = n => n.toFixed(2).replace(".", ",");

function render() {
  const s = byId(sid);
  if (!s) { $("#view").innerHTML = '<p class="empty">Élève introuvable.</p>'; return; }
  const l = moyennesParMatiere(s.id, periode), m = avg(s.id, periode);
  const groupe = actifs().filter(x => classe(x) === classe(s));
  const rang = rangClasse(s, periode);
  const coefs = l.reduce((t, x) => t + x.coef, 0), points = l.reduce((t, x) => t + x.note * x.coef, 0);
  const b = bulletinOf(s.id), titre = periode ? ["1er", "2ème", "3ème"][periode - 1] + " trimestre" : "Résultats annuels";
  $("#view").innerHTML = `<div class="toolbar no-print">
    <select id="per" aria-label="Période">${[[1, "1er trimestre"], [2, "2ème trimestre"], [3, "3ème trimestre"], [0, "Annuel"]].map(([v, t]) => `<option value="${v}" ${v === periode ? "selected" : ""}>${t}</option>`).join("")}</select>
    <button class="btn" id="imp">Imprimer ou enregistrer en PDF</button></div>
  <article class="bul">
    <header><p>République du Burundi</p><h2>${esc(db.etab.nom)}</h2><p>${esc(db.etab.ville)}</p></header>
    <h3>Bulletin scolaire ${esc(db.annee)} : ${titre}</h3>
    <div class="ident"><span>Nom et prénom : <b>${esc(s.nom)} ${esc(s.prenom)}</b></span><span>Matricule : <b>${esc(s.matricule)}</b></span>
      <span>Classe : <b>${esc(classe(s))}</b></span><span>Effectif : <b>${groupe.length}</b></span></div>
    ${periode ? `<div class="tw"><table><thead><tr><th>Matière</th><th>Coef.</th><th>Note / 20</th><th>Points</th><th>Appréciation</th></tr></thead>
      <tbody>${l.length ? l.map(x => `<tr><td>${esc(x.nom)}</td><td>${x.coef}</td><td class="${x.note < SEUIL ? "echec" : ""}">${n2(x.note)}</td><td>${n2(x.note * x.coef)}</td><td>${mention(x.note)}</td></tr>`).join("") : '<tr><td colspan="5">Aucune note validée pour cette période.</td></tr>'}</tbody>
      <tfoot><tr><td>Total</td><td>${coefs}</td><td></td><td>${n2(points)}</td><td></td></tr></tfoot></table></div>` : `<div class="tw"><table><thead><tr><th>Trimestre</th><th>Moyenne / 20</th><th>Pourcentage</th><th>Place</th></tr></thead><tbody>${[1, 2, 3].map(k => { const v = avg(s.id, k); return `<tr><td>${["1er", "2ème", "3ème"][k - 1]} trimestre</td><td>${v == null ? "–" : n2(v)}</td><td>${v == null ? "–" : pourcent(v)}</td><td>${rangTexte(rangClasse(s, k))}</td></tr>`; }).join("")}</tbody></table></div>`}
    <div class="res"><div>Moyenne<b>${m == null ? "–" : n2(m) + " / 20"}</b></div><div>Rang<b>${rang ? rangTexte(rang) + " sur " + groupe.length : "–"}</b></div><div>Pourcentage<b>${m == null ? "–" : pourcent(m)}</b></div><div>Mention<b>${m == null ? "–" : mention(m)}</b></div></div>
    ${!periode && b ? `<p><b>Décision du conseil de classe : ${b.decision === "admis" ? "Admis en classe supérieure" : "Redouble la classe"}</b></p>` : ""}
    <div class="sign"><div>Le titulaire</div><div>La direction et cachet de l’école</div><div>Le parent</div></div>
  </article>`;
  $("#per").onchange = e => { periode = Number(e.target.value); render(); };
  $("#imp").onclick = () => window.print();
}
render();
