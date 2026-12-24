Auth.guard("rapports");
const OBJECTIF = 90, COULEURS = ["#1A4BE0", "#7A3DFF", "#12A58A", "#F08A24"];
const NOMS = ["Année scolaire", "1er Trimestre", "2ème Trimestre", "3ème Trimestre"];

function calculer(periode, fClasse, dv) {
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
  return { encaisse, reste, taux, parClasse, parT, maxT, retard };
}
Vue.createApp({
  components: { SousNav },
  data: () => ({ periode: "0", fClasse: "", dv: "BIF", NOMS, OBJECTIF, liste: classes(), monnaies: DEVISES.map(o => Array.isArray(o) ? o : [o, o]) }),
  computed: { r() { return calculer(this.periode, this.fClasse, this.dv); } },
  methods: { ...OUTILS, court: n => fmtC(n), tel: s => "tel:" + s.tel.replace(/\s+/g, ""), imprimer: () => window.print() },
  template: `
    <SousNav page="rapports"></SousNav>
    <div class="fld"><label>Monnaie du rapport<select name="dv" v-model="dv"><option v-for="[v, t] in monnaies" :key="v" :value="v">{{ t }}</option></select></label></div>
    <div class="filters two"><div class="fld"><span v-html="ic('cal', 18)"></span><select v-model="periode" aria-label="Période"><option v-for="(n, i) in NOMS" :key="n" :value="String(i)">{{ n }}</option></select></div>
      <div class="fld"><span v-html="ic('users', 18)"></span><select v-model="fClasse" aria-label="Classe"><option value="">Toutes classes</option><option v-for="c in liste" :key="c">{{ c }}</option></select></div></div>
    <div class="big"><span v-html="ic('money', 30)"></span><small>Total encaissé • {{ NOMS[periode] }}</small><b>{{ fmt(r.encaisse, dv) }}</b></div>
    <div class="rg"><div class="fcard"><small>Reste à payer (année)</small><b :class="r.reste ? 'bad' : 'ok'">{{ fmt(r.reste, dv) }}</b></div>
      <div class="fcard"><small>Taux de recouvrement (année)</small><b>{{ r.taux == null ? '–' : r.taux + '%' }}</b><template v-if="r.taux != null"><div class="prog"><i :style="{ width: Math.min(100, r.taux) + '%' }"></i></div><small>Objectif : {{ OBJECTIF }}%</small></template></div></div>
    <div class="fcard"><h3>Par classe</h3><div class="cl" v-for="x in r.parClasse" :key="x.c"><div class="cl-h"><span><i class="dot" :style="{ background: x.col }"></i>{{ x.c }}</span><span>{{ x.pct == null ? '–' : x.pct + '%' }}</span><span class="amt">{{ fmt(x.enc, dv) }}</span></div><div class="prog"><i :style="{ width: (x.pct || 0) + '%', background: x.col }"></i></div></div>
      <p class="empty" v-if="!r.parClasse.length">Aucune classe.</p><small>Barre : part des frais de l’année déjà réglée. Montant : encaissé sur la période choisie.</small></div>
    <div class="fcard"><h3>Par trimestre</h3><div class="chart"><div class="col" v-for="x in r.parT" :key="x.k" :class="{ vide: !x.debute, on: Number(periode) === x.k }"><b>{{ x.debute ? court(x.total) : '–' }}</b><div class="bar2" :style="{ height: (x.debute ? Math.max(4, x.total / r.maxT * 130) : 40) + 'px' }"></div><span>T{{ x.k }}</span></div></div></div>
    <div class="fcard"><h3>Élèves en retard <span class="badge nb">{{ r.retard.length }}</span></h3>
      <div class="late" v-for="s in r.retard.slice(0, 5)" :key="s.id"><span class="ava" style="width:42px;height:42px" :style="{ background: couleur(s) }">{{ sigle(s) }}</span><div style="flex:1"><b>{{ nom(s) }}</b><small>{{ nomClasse(s) }} • {{ fmt(reste(s), dv) }}</small></div><a class="call" v-if="s.tel" :href="tel(s)" aria-label="Appeler le parent" v-html="ic('call', 20)"></a></div>
      <p class="center" v-if="r.retard.length > 5"><a href="historique.html">Voir tous les élèves en retard ›</a></p><p class="empty" v-if="!r.retard.length">Aucun élève en retard.</p></div>
    <button class="btn block no-print" style="margin-top:16px" @click="imprimer"><span v-html="ic('download', 22)"></span> Exporter en PDF</button>
    <p class="center muted no-print"><small>Dans la fenêtre d’impression, choisissez « Enregistrer au format PDF ».</small></p>`
}).mount("#view");
