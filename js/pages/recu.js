Auth.guard("recu");
const q = new URLSearchParams(location.search), p = db.payments.find(x => x.id === q.get("id")), neuf = q.get("n") === "1";

// Code décoratif dérivé du numéro de reçu (non scannable)
function codeBarres(txt) {
  let x = 0, noir = true, r = "";
  for (const c of [...txt].map(ch => ch.charCodeAt(0))) for (const w of [(c % 3) + 1, ((c >> 2) % 3) + 1, ((c >> 4) % 2) + 1]) { if (noir) r += `<rect x="${x}" width="${w}" height="46"/>`; x += w; noir = !noir; }
  return `<svg viewBox="0 0 ${x} 46" width="240" height="46" preserveAspectRatio="none" fill="#0F1B4D" aria-hidden="true">${r}</svg>`;
}
async function partager() {
  const s = byId(p.sid), txt = `Reçu ${p.recu} — ${db.etab.nom} — ${s ? s.prenom + " " + s.nom : ""} — ${fmt(p.montant, p.devise)} — ${dateLong(p.date)}`;
  try {
    if (navigator.share) await navigator.share({ title: "Reçu de paiement", text: txt });
    else { await navigator.clipboard.writeText(txt); toast("Résumé du reçu copié."); }
  } catch (e) { if (e.name !== "AbortError") toast("Partage impossible sur cet appareil.", true); }
}
function annuler() {
  openModal("Annuler le paiement", `<p>Annuler le paiement ${esc(p.recu)} de ${fmt(p.montant, p.devise)} ? Le reste à payer de l’élève sera recalculé.</p>${field("Motif de l’annulation", "motif", "", "text", "required")}`,
    async d => {
      const { error } = await sbSite.rpc("annuler_paiement", { p_id: p.id, p_motif: d.motif });
      if (error) return toast(error.message, true);
      journal(`Paiement ${p.recu} annulé (${fmt(p.montant, p.devise)})`, "paiement"); save(); location.href = "historique.html";
    }, "Annuler le paiement", true);
}
const s = p && byId(p.sid);
Vue.createApp({
  data: () => ({ p, s, neuf, etab: db.etab, admin: Auth.user().role === "admin" }),
  methods: { ...OUTILS, codeBarres, partager, annuler, imprimer: () => window.print() },
  computed: {
    eleve() { return this.s ? this.nom(this.s) : "Élève supprimé"; },
    lignes() { const p = this.p, s = this.s; return [["cal", "Date", `${dateLong(p.date)} • ${p.heure}`], [{ Banque: "bank", "Mobile Money": "phone", Espèces: "money" }[p.mode] || "card", "Mode de paiement", p.mode],
      ["doc", "Numéro de bordereau", p.bordereau || "–"], ["user", "Élève", this.eleve], ["cap", "Établissement", this.etab.nom],
      ...(s && fraisDe(s) > 0 ? [["money", "Reste à payer (à ce jour)", fmt(due(s.id), devDe(s))]] : [])]; }
  },
  template: `
    <p class="empty" v-if="!p">Reçu introuvable. <a href="historique.html">Retour à l’historique</a></p>
    <template v-else>
    <p class="no-print"><a href="historique.html">‹ Historique des paiements</a></p>
    <div class="okb no-print"><span class="okc" v-html="ic('check', 34)"></span><div><b>{{ neuf ? 'Paiement réussi' : 'Paiement enregistré' }}</b><span>{{ neuf ? 'Merci ! Votre reçu est prêt.' : 'Reçu du ' + jour(p.date) }}</span></div></div>
    <article class="recu">
      <header class="recu-h"><img class="logo" src="../assets/images/logo.svg" alt=""><div><b>{{ etab.nom }}</b><small>{{ etab.ville }}</small></div><div class="num"><small>N° REÇU</small><b>{{ p.recu }}</b></div></header>
      <div class="recu-s"><span class="ava">{{ s ? sigle(s) : '?' }}</span><div><b>{{ eleve }}</b><small v-if="s">{{ nomClasse(s) }} • Matricule : {{ s.matricule }}</small></div><span class="badge">✓ Réussi</span></div>
      <div class="rl" v-for="[i, a, v] in lignes" :key="a"><span v-html="ic(i, 20)"></span><span>{{ a }}</span><b>{{ v }}</b></div>
      <div class="recu-m"><span>Montant payé</span><b>{{ fmt(p.montant, p.devise) }}</b></div>
      <div class="code"><span v-html="codeBarres(p.recu)"></span><small>{{ p.recu }} • {{ etab.nom }}</small></div>
    </article>
    <div class="acts no-print" style="margin-top:16px"><button class="btn" @click="imprimer"><span v-html="ic('print', 22)"></span> Imprimer reçu</button><button class="btn ghost" @click="partager"><span v-html="ic('share', 22)"></span> Partager</button></div>
    <p class="center no-print"><a :href="'paiements.html' + (s ? '?sid=' + s.id : '')">⊕ Nouvelle transaction</a></p>
    <p class="center no-print bad" v-if="admin"><button class="lnk" @click="annuler">Annuler ce paiement</button></p></template>`
}).mount("#view");
