const u = Auth.guard("tableau");
const TUILES = ["#1A4BE0", "#7A3DFF", "#12A58A", "#F08A24"];
const ACT = { eleve: ["users", "#1A4BE0"], paiement: ["money", "#12805C"], classe: ["book", "#7A3DFF"], bulletin: ["doc", "#F08A24"], personnel: ["user", "#E8457A"], info: ["bell", "#5E6B94"] };
$("main").insertAdjacentHTML("afterbegin", `<section class="hero">
  <div class="hero-top"><img class="logo" src="../assets/images/logo.svg" alt="">${Auth.avatar(u)}</div>
  <h1>Bonjour, ${esc(u.nom)}</h1><p class="ecole-nom">${esc(db.etab.nom)}</p>
  <p class="loc">${icon("pin", 16)} ${esc(db.etab.ville)}</p>
  <img class="bld" src="../assets/images/ecole.svg" alt="">
</section>`);

const lien = (href, cls, inner) => Auth.can("eleves") ? `<a class="${cls}" href="${href}">${inner}</a>` : `<div class="${cls}">${inner}</div>`;
const carte = (ic, bg, col, val, lab, sub, subCol = "#12805C") =>
  `<div class="stat"><span class="ic" style="background:${bg};color:${col}">${icon(ic, 26)}</span><b>${val}</b><small>${lab}</small><em style="color:${subCol}">${sub}</em></div>`;

function render() {
  const act = actifs(), finances = Auth.can("paiements"), annee = `Année ${esc(db.annee)}`;
  const cl = classes().map(c => [c, act.filter(s => classe(s) === c).length]);
  const t = trimestreInfo(), fd = d => d.toLocaleDateString("fr-FR", { day: "2-digit", month: "short" });
  const reste = t.statut === "En cours" ? `${t.reste} jour${t.reste > 1 ? "s" : ""} restant${t.reste > 1 ? "s" : ""}` : t.statut === "À venir" ? `Débute dans ${t.jusqua} jour${t.jusqua > 1 ? "s" : ""}` : "Année terminée";
  let stats = carte("users", "#E3EAFF", "#1A4BE0", act.length, "Élèves", annee);
  if (finances) {
    const encaisse = total(db.payments.filter(p => p.annee === db.annee), p => p.montant, devP);
    const att = act.filter(s => statutPaiement(s) === "attente"), ret = act.filter(s => statutPaiement(s) === "retard"), som = l => total(l, s => due(s.id), devDe);
    stats += carte("money", "#DDF7EA", "#12805C", encaisse, "Paiements reçus", annee)
      + carte("clock", "#FFF1D6", "#9A5B00", som(att), "Paiements en attente", `${att.length} élève${att.length > 1 ? "s" : ""}`, "#9A5B00")
      + carte("bell", "#FDE6E2", "#C23A2B", som(ret), "Paiements en retard", `${ret.length} élève${ret.length > 1 ? "s" : ""}`, "#C23A2B");
  } else stats += carte("book", "#EFE3FF", "#7A3DFF", cl.length, "Classes", annee);
  const activites = (Auth.can("eleves") || finances) ? `<div class="sec"><h2>Dernières activités</h2></div><div class="fcard" style="margin-top:0"><ul class="plist">${
    db.activites.slice(0, 6).map(a => { const [ic, col] = ACT[a.type] || ACT.info;
      return `<li><span class="tile sm" style="background:${col}">${icon(ic, 18)}</span><div><b>${esc(a.texte)}</b><small>${a.date === today() ? "Aujourd’hui" : dateLong(a.date)} • ${esc(a.heure)}${a.auteur ? " • " + esc(a.auteur) : ""}</small></div></li>`; }).join("")
    || '<li class="muted">Aucune activité pour le moment.</li>'}</ul></div>` : "";
  $("#view").innerHTML = `<div class="stats">${stats}</div>
  ${carteMeilleurs()}
  ${Auth.can("eleves") ? `<a class="cta" href="eleves.html"><span class="ci">${icon("users", 26)}</span><div><b>Élèves</b><span>Gérer les élèves</span></div><span class="go">${icon("chev", 18)}</span></a>` : ""}
  ${u.super ? `<a class="cta" href="ecoles.html" style="background:linear-gradient(90deg,#5B21B6,#7A3DFF)"><span class="ci">${icon("cap", 26)}</span><div><b>Écoles du réseau</b><span>Gérer les établissements</span></div><span class="go">${icon("chev", 18)}</span></a>` : ""}
  <div class="sec"><h2>Mes classes</h2>${Auth.can("eleves") ? `<a href="eleves.html">Tout voir ›</a>` : ""}</div>
  ${cl.length ? cl.map(([c, k], i) => lien(`eleves.html?c=${encodeURIComponent(c)}`, "row-card",
      `<span class="tile" style="background:${TUILES[i % 4]}">${icon("book", 24)}</span><div><b>${esc(c)}</b><small>${k} élève${k > 1 ? "s" : ""}</small></div><span class="pill">${k}</span>${icon("chev", 18)}`)).join("")
    : '<p class="empty">Aucune classe pour l’instant.</p>'}
  ${activites}
  <div class="sec"><h2>Trimestre</h2></div>
  <div class="term"><div class="term-h"><span class="tile" style="background:#1A4BE0">${icon("cal", 24)}</span>
    <div><b>${t.nom}</b><small>${fd(t.debut)} – ${fd(t.fin)} ${t.fin.getFullYear()}</small></div>
    <span class="status ${t.statut === "En cours" ? "live" : ""}">${t.statut}</span></div>
    <div class="prog"><i style="width:${t.pct}%"></i></div>
    <div class="term-f"><b>${t.pct}% écoulé</b><span>${reste}</span></div></div>`;
}
render();
