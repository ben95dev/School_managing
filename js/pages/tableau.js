const u = Auth.guard("tableau");
const TUILES = ["#1A4BE0", "#7A3DFF", "#12A58A", "#F08A24"];
const ACT = { eleve: ["users", "#1A4BE0"], paiement: ["money", "#12805C"], classe: ["book", "#7A3DFF"], bulletin: ["doc", "#F08A24"], personnel: ["user", "#E8457A"], info: ["bell", "#5E6B94"] };
$("main").insertAdjacentHTML("afterbegin", `<section class="hero">
  <div class="hero-top"><img class="logo" src="../assets/images/logo.svg" alt="">${Auth.avatar(u)}</div>
  <h1>Bonjour, ${esc(u.nom)}</h1><p class="ecole-nom">${esc(db.etab.nom)}</p>
  <p class="loc">${icon("pin", 16)} ${esc(db.etab.ville)}</p>
  <img class="bld" src="../assets/images/ecole.svg" alt="">
</section>`);

function donnees() {
  const act = actifs(), finances = Auth.can("paiements"), an = `Année ${db.annee}`, t = trimestreInfo(), fd = d => d.toLocaleDateString("fr-FR", { day: "2-digit", month: "short" });
  const cl = classes().map(c => ({ nom: c, n: act.filter(s => classe(s) === c).length }));
  const stats = [["users", "#E3EAFF", "#1A4BE0", act.length, "Élèves", an]];
  if (finances) {
    const att = act.filter(s => statutPaiement(s) === "attente"), ret = act.filter(s => statutPaiement(s) === "retard"), som = l => total(l, s => due(s.id), devDe);
    stats.push(["money", "#DDF7EA", "#12805C", total(db.payments.filter(p => p.annee === db.annee), p => p.montant, devP), "Paiements reçus", an],
      ["clock", "#FFF1D6", "#9A5B00", som(att), "Paiements en attente", `${att.length} élève(s)`], ["bell", "#FDE6E2", "#C23A2B", som(ret), "Paiements en retard", `${ret.length} élève(s)`]);
  } else stats.push(["book", "#EFE3FF", "#7A3DFF", cl.length, "Classes", an]);
  return { stats, cl, t, debut: fd(t.debut), fin: `${fd(t.fin)} ${t.fin.getFullYear()}`,
    reste: t.statut === "En cours" ? `${t.reste} jour(s) restant(s)` : t.statut === "À venir" ? `Débute dans ${t.jusqua} jour(s)` : "Année terminée",
    meilleurs: carteMeilleurs(), voirComptes: Auth.can("personnel"), voirEleves: Auth.can("eleves"), voirActivites: Auth.can("eleves") || finances,
    activites: db.activites.slice(0, 6).map(a => ({ ...a, quand: a.date === today() ? "Aujourd’hui" : dateLong(a.date), style: ACT[a.type] || ACT.info })) };
}
const page = Vue.createApp({
  data: () => ({ ...donnees(), superAdmin: !!u.super, TUILES }),
  methods: { maj() { Object.assign(this, donnees()); }, ic: (n, t) => icon(n, t), lien: c => `eleves.html?c=${encodeURIComponent(c)}` },
  template: `
    <div class="stats"><div class="stat" v-for="[i, bg, col, val, lab, sous] in stats" :key="lab"><span class="ic" :style="{ background: bg, color: col }" v-html="ic(i, 26)"></span><b>{{ val }}</b><small>{{ lab }}</small><em :style="{ color: col }">{{ sous }}</em></div></div>
    <div v-html="meilleurs"></div>
    <a class="cta" href="eleves.html" v-if="voirEleves"><span class="ci" v-html="ic('users', 26)"></span><div><b>Élèves</b><span>Gérer les élèves</span></div><span class="go" v-html="ic('chev', 18)"></span></a>
    <a class="cta" href="personnel.html" v-if="voirComptes"><span class="ci" v-html="ic('user', 26)"></span><div><b>Comptes et inscriptions</b><span>Personnel et demandes reçues</span></div><span class="go" v-html="ic('chev', 18)"></span></a>
    <a class="cta" href="ecoles.html" v-if="superAdmin" style="background:linear-gradient(90deg,#5B21B6,#7A3DFF)"><span class="ci" v-html="ic('cap', 26)"></span><div><b>Écoles du réseau</b><span>Gérer les établissements</span></div><span class="go" v-html="ic('chev', 18)"></span></a>
    <div class="sec"><h2>Mes classes</h2><a href="eleves.html" v-if="voirEleves">Tout voir ›</a></div>
    <component :is="voirEleves ? 'a' : 'div'" class="row-card" v-for="(c, i) in cl" :key="c.nom" :href="voirEleves ? lien(c.nom) : null">
      <span class="tile" :style="{ background: TUILES[i % 4] }" v-html="ic('book', 24)"></span><div><b>{{ c.nom }}</b><small>{{ c.n }} élève(s)</small></div><span class="pill">{{ c.n }}</span><span v-html="ic('chev', 18)"></span></component>
    <p class="empty" v-if="!cl.length">Aucune classe pour l’instant.</p>
    <template v-if="voirActivites"><div class="sec"><h2>Dernières activités</h2></div><div class="fcard" style="margin-top:0"><ul class="plist">
      <li v-for="(a, i) in activites" :key="i"><span class="tile sm" :style="{ background: a.style[1] }" v-html="ic(a.style[0], 18)"></span><div><b>{{ a.texte }}</b><small>{{ a.quand }} • {{ a.heure }}{{ a.auteur ? ' • ' + a.auteur : '' }}</small></div></li>
      <li class="muted" v-if="!activites.length">Aucune activité pour le moment.</li></ul></div></template>
    <div class="sec"><h2>Trimestre</h2></div>
    <div class="term"><div class="term-h"><span class="tile" style="background:#1A4BE0" v-html="ic('cal', 24)"></span><div><b>{{ t.nom }}</b><small>{{ debut }} – {{ fin }}</small></div><span class="status" :class="{ live: t.statut === 'En cours' }">{{ t.statut }}</span></div>
      <div class="prog"><i :style="{ width: t.pct + '%' }"></i></div><div class="term-f"><b>{{ t.pct }}% écoulé</b><span>{{ reste }}</span></div></div>`
}).mount("#view");
function render() { page.maj(); }
