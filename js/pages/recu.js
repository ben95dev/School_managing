Auth.guard("recu");
const q = new URLSearchParams(location.search), p = db.payments.find(x => x.id === q.get("id")), neuf = q.get("n") === "1";

// Code décoratif dérivé du numéro de reçu (non scannable)
function codeBarres(txt) {
  let x = 0, noir = true, r = "";
  for (const c of [...txt].map(ch => ch.charCodeAt(0))) for (const w of [(c % 3) + 1, ((c >> 2) % 3) + 1, ((c >> 4) % 2) + 1]) { if (noir) r += `<rect x="${x}" width="${w}" height="46"/>`; x += w; noir = !noir; }
  return `<svg viewBox="0 0 ${x} 46" width="240" height="46" preserveAspectRatio="none" fill="#0F1B4D" aria-hidden="true">${r}</svg>`;
}
function render() {
  const s = byId(p.sid), nm = s ? `${s.nom} ${s.prenom}` : "Élève supprimé", ic = { Banque: "bank", "Mobile Money": "phone", Espèces: "money" }[p.mode] || "card";
  const l = (i, a, v) => `<div class="rl">${icon(i, 20)}<span>${a}</span><b>${v}</b></div>`;
  $("#view").innerHTML = `<p class="no-print"><a href="historique.html">‹ Historique des paiements</a></p>
  <div class="okb no-print"><span class="okc">${icon("check", 34)}</span><div><b>${neuf ? "Paiement réussi" : "Paiement enregistré"}</b><span>${neuf ? "Merci ! Votre reçu est prêt." : `Reçu du ${dateLong(p.date)}`}</span></div></div>
  <article class="recu">
    <header class="recu-h"><img class="logo" src="../assets/images/logo.svg" alt=""><div><b>${esc(db.etab.nom)}</b><small>${esc(db.etab.ville)}</small></div><div class="num"><small>N° REÇU</small><b>${esc(p.recu)}</b></div></header>
    <div class="recu-s"><span class="ava" style="background:${avaColor(nm)}">${esc(initials(nm))}</span><div><b>${esc(nm)}</b><small>${s ? `${esc(classe(s))} • Matricule : ${esc(s.matricule)}` : ""}</small></div><span class="badge">✓ Réussi</span></div>
    ${l("cal", "Date", `${dateLong(p.date)} • ${esc(p.heure)}`)}${l(ic, "Mode de paiement", esc(p.mode))}${l("doc", "Numéro de bordereau", esc(p.bordereau) || "–")}
    ${l("user", "Élève", esc(nm))}${l("cap", "Établissement", esc(db.etab.nom))}${s && fraisDe(s) > 0 ? l("money", "Reste à payer (à ce jour)", fmt(due(s.id), devDe(s))) : ""}
    <div class="recu-m"><span>Montant payé</span><b>${fmt(p.montant, p.devise)}</b></div>
    <div class="code">${codeBarres(p.recu)}<small>${esc(p.recu)} • ${esc(db.etab.nom)}</small></div>
  </article>
  <div class="acts no-print" style="margin-top:16px"><button class="btn" data-act="print">${icon("print", 22)} Imprimer reçu</button><button class="btn ghost" data-act="share">${icon("share", 22)} Partager</button></div>
  <p class="center no-print"><a href="paiements.html${s ? `?sid=${s.id}` : ""}">⊕ Nouvelle transaction</a></p>
  ${Auth.user().role === "admin" ? `<p class="center no-print bad"><button class="lnk" data-act="cancel">Annuler ce paiement</button></p>` : ""}`;
}
async function partager() {
  const s = byId(p.sid), txt = `Reçu ${p.recu} — ${db.etab.nom} — ${s ? s.prenom + " " + s.nom : ""} — ${fmt(p.montant, p.devise)} — ${dateLong(p.date)}`;
  try {
    if (navigator.share) await navigator.share({ title: "Reçu de paiement", text: txt });
    else { await navigator.clipboard.writeText(txt); toast("Résumé du reçu copié."); }
  } catch (e) { if (e.name !== "AbortError") toast("Partage impossible sur cet appareil.", true); }
}
document.addEventListener("click", e => {
  const b = e.target.closest("[data-act]"); if (!b) return;
  if (b.dataset.act === "print") window.print();
  if (b.dataset.act === "share") partager();
  if (b.dataset.act === "cancel") openModal("Annuler le paiement", `<p>Supprimer le paiement ${esc(p.recu)} de ${fmt(p.montant, p.devise)} ? Le reste à payer de l’élève sera recalculé.</p>`,
    () => { journal(`Paiement ${p.recu} annulé (${fmt(p.montant, p.devise)})`, "paiement"); db.payments = db.payments.filter(x => x.id !== p.id); save(); location.href = "historique.html"; }, "Annuler le paiement", true);
});
if (p) render(); else $("#view").innerHTML = `<p class="empty">Reçu introuvable. <a href="historique.html">Retour à l’historique</a></p>`;
