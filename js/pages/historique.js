Auth.guard("historique");
let fClasse = "", fQuery = "", onglet = "tous";
const ETIQ = { paye: "Payé", attente: "En attente", retard: "En retard", sans: "Sans frais" };
const CLS = { paye: "", attente: "wait", retard: "nb", sans: "off" };

const base = () => { const q = fQuery.toLowerCase(); return actifs().filter(s => (!fClasse || classe(s) === fClasse) && `${s.nom} ${s.prenom} ${s.matricule}`.toLowerCase().includes(q)); };
const visibles = () => base().filter(s => onglet === "tous" || statutPaiement(s) === onglet);
const paiementsDe = id => db.payments.filter(p => p.sid === id && p.annee === db.annee).sort((a, b) => (b.date + b.heure).localeCompare(a.date + a.heure));
const somme = l => total(l, s => due(s.id), devDe);

function liste() {
  const l = visibles();
  if (!l.length) return `<p class="empty">Aucun élève dans cette liste.</p>`;
  return l.map(s => {
    const nm = `${s.nom} ${s.prenom}`, st = statutPaiement(s), ps = paiementsDe(s.id), nonSolde = st === "attente" || st === "retard";
    const info = ps.length ? `Dernier paiement : ${dateLong(ps[0].date)}` : "Aucun paiement";
    const droite = `<span class="badge ${CLS[st]}">${ETIQ[st]}</span><b>${fmt(nonSolde ? due(s.id) : paid(s.id), devDe(s))}</b>${nonSolde ? `<button class="remind" data-act="remind" data-id="${s.id}">${icon("bell", 15)} Rappeler</button>` : ""}`;
    return `<div class="row-card" role="button" tabindex="0" data-act="ps" data-id="${s.id}"><span class="ava" style="background:${avaColor(nm)}">${esc(initials(nm))}</span>
      <div><b>${esc(nm)}</b><small>${esc(classe(s))} • ${info}</small></div><div class="rc-r">${droite}</div></div>`;
  }).join("");
}
function render() {
  const b = base(), P = b.filter(s => statutPaiement(s) === "paye"), A = b.filter(s => statutPaiement(s) === "attente"), R = b.filter(s => statutPaiement(s) === "retard");
  const tab = (k, t, n) => `<button class="st ${onglet === k ? "on" : ""}" data-act="tab" data-k="${k}">${t} <i>${n}</i></button>`;
  $("#view").innerHTML = `${Auth.sousNav("historique")}
  <div class="search">${icon("search", 20)}<input id="q" type="search" placeholder="Rechercher par nom ou matricule…" value="${esc(fQuery)}" aria-label="Rechercher un élève"></div>
  <div class="filters"><div class="fld">${icon("users", 18)}<select id="fc" aria-label="Classe"><option value="">Toutes les classes</option>${classes().map(c => `<option ${c === fClasse ? "selected" : ""}>${esc(c)}</option>`).join("")}</select></div></div>
  <div class="c3"><div class="kpi g"><small>${icon("check", 16)} Payé</small><b>${P.length}</b>élèves</div>
    <div class="kpi y"><small>${icon("clock", 16)} En attente</small><b>${A.length}</b>${somme(A)}</div>
    <div class="kpi r"><small>${icon("bell", 16)} En retard</small><b>${R.length}</b>${somme(R)}</div></div>
  <p class="muted"><small>Date limite de paiement : ${dateLong(limitePaiement())}. Reste à recouvrer : ${somme(A.concat(R))}.</small></p>
  <div class="sts">${tab("tous", "Tous", b.length)}${tab("paye", "Payé", P.length)}${tab("attente", "Attente", A.length)}${tab("retard", "Retard", R.length)}</div>
  <div id="list">${liste()}</div>
  <button class="btn block" data-act="export">${icon("download", 22)} Exporter la liste</button>`;
}
function detail(id) {
  const s = byId(id), ps = paiementsDe(id), nm = `${s.nom} ${s.prenom}`;
  openModal(esc(nm), `<dl class="fiche"><dt>Frais de l’année</dt><dd>${fraisDe(s) > 0 ? fmt(fraisDe(s), devDe(s)) : "Non définis"}</dd><dt>Déjà payé</dt><dd>${fmt(paid(id), devDe(s))}</dd><dt>Reste à payer</dt><dd class="${due(id) ? "bad" : "ok"}">${fraisDe(s) > 0 ? (due(id) ? fmt(due(id), devDe(s)) : "Soldé") : "–"}</dd></dl>
    <ul class="plist">${ps.length ? ps.map(p => `<li><div><b>${fmt(p.montant, p.devise)}</b><small>${dateLong(p.date)} • ${esc(p.mode)}</small></div><a class="btn ghost" href="recu.html?id=${p.id}">Reçu</a></li>`).join("") : '<li class="muted">Aucun paiement cette année.</li>'}</ul>
    <a class="btn block" href="paiements.html?sid=${id}">${icon("plus", 20)} Nouveau paiement</a>`, null);
}
function rappeler(id) {
  const s = byId(id);
  if (!s.tel) return toast("Aucun numéro de téléphone pour ce parent.", true);
  const msg = `Bonjour, il reste ${fmt(due(id), devDe(s))} à régler pour les frais de scolarité de ${s.prenom} ${s.nom} (${db.etab.nom}). Merci.`;
  location.href = `sms:${s.tel.replace(/\s+/g, "")}?body=${encodeURIComponent(msg)}`;
}
function exporter() {
  const c = v => `"${String(v).replace(/"/g, '""')}"`;
  const lignes = visibles().map(s => [s.matricule, s.nom, s.prenom, classe(s), devDe(s), fraisDe(s), paid(s.id), due(s.id), ETIQ[statutPaiement(s)]].map(c).join(";"));
  telecharger(`paiements-${db.annee}.csv`, [["Matricule", "Nom", "Prénom", "Classe", "Monnaie", "Frais", "Payé", "Reste", "Statut"].map(c).join(";"), ...lignes].join("\n"));
}
document.addEventListener("click", e => {
  const b = e.target.closest("[data-act]"); if (!b) return;
  const a = b.dataset.act;
  if (a === "tab") { onglet = b.dataset.k; render(); }
  if (a === "remind") rappeler(b.dataset.id);
  else if (a === "ps") detail(b.dataset.id);
  if (a === "export") exporter();
});
document.addEventListener("keydown", e => { if ((e.key === "Enter" || e.key === " ") && e.target.matches?.('[role="button"][data-act]')) { e.preventDefault(); e.target.click(); } });
document.addEventListener("input", e => { if (e.target.id === "q") { fQuery = e.target.value; render(); $("#q").focus(); } });
document.addEventListener("change", e => { if (e.target.id === "fc") { fClasse = e.target.value; render(); } });
render();
