const moi = Auth.guard("bulletin");
const sid = moi.role === "eleve" ? moi.sid : new URLSearchParams(location.search).get("sid");

const mention = n => n >= 16 ? "Très bien" : n >= 14 ? "Bien" : n >= 12 ? "Assez bien" : n >= 10 ? "Passable" : "Insuffisant";
const n2 = n => n.toFixed(2).replace(".", ",");

const ORD = ["1er", "2ème", "3ème"];
Vue.createApp({
  data: () => ({ periode: trimestreDe(today()), s: byId(sid), etab: db.etab, annee: db.annee, ORD, SEUIL }),
  computed: {
    d() {
      const s = this.s, p = this.periode, l = moyennesParMatiere(s.id, p);
      return { l, m: avg(s.id, p), rang: rangClasse(s, p), effectif: actifs().filter(x => classe(x) === classe(s)).length, classe: classe(s), b: bulletinOf(s.id),
        coefs: l.reduce((t, x) => t + x.coef, 0), points: l.reduce((t, x) => t + x.note * x.coef, 0),
        trims: [1, 2, 3].map(k => ({ v: avg(s.id, k), rang: rangClasse(s, k) })) };
    },
    titre() { return this.periode ? ORD[this.periode - 1] + " trimestre" : "Résultats annuels"; }
  },
  methods: { n2, mention, pc: v => pourcent(v), rt: r => rangTexte(r), imprimer: () => window.print() },
  template: `
    <p class="empty" v-if="!s">Élève introuvable.</p>
    <template v-else>
    <div class="toolbar no-print"><select id="per" v-model.number="periode" aria-label="Période"><option v-for="(o, i) in ORD" :key="o" :value="i + 1">{{ o }} trimestre</option><option :value="0">Annuel</option></select>
      <button class="btn" @click="imprimer">Imprimer ou enregistrer en PDF</button></div>
    <article class="bul">
      <header><p>République du Burundi</p><h2>{{ etab.nom }}</h2><p>{{ etab.ville }}</p></header>
      <h3>Bulletin scolaire {{ annee }} : {{ titre }}</h3>
      <div class="ident"><span>Nom et prénom : <b>{{ s.nom }} {{ s.prenom }}</b></span><span>Matricule : <b>{{ s.matricule }}</b></span><span>Classe : <b>{{ d.classe }}</b></span><span>Effectif : <b>{{ d.effectif }}</b></span></div>
      <div class="tw" v-if="periode"><table><thead><tr><th>Matière</th><th>Coef.</th><th>Note / 20</th><th>Points</th><th>Appréciation</th></tr></thead>
        <tbody><tr v-for="x in d.l" :key="x.nom"><td>{{ x.nom }}</td><td>{{ x.coef }}</td><td :class="{ echec: x.note < SEUIL }">{{ n2(x.note) }}</td><td>{{ n2(x.note * x.coef) }}</td><td>{{ mention(x.note) }}</td></tr>
          <tr v-if="!d.l.length"><td colspan="5">Aucune note validée pour cette période.</td></tr></tbody>
        <tfoot><tr><td>Total</td><td>{{ d.coefs }}</td><td></td><td>{{ n2(d.points) }}</td><td></td></tr></tfoot></table></div>
      <div class="tw" v-else><table><thead><tr><th>Trimestre</th><th>Moyenne / 20</th><th>Pourcentage</th><th>Place</th></tr></thead>
        <tbody><tr v-for="(t, i) in d.trims" :key="i"><td>{{ ORD[i] }} trimestre</td><td>{{ t.v == null ? '–' : n2(t.v) }}</td><td>{{ t.v == null ? '–' : pc(t.v) }}</td><td>{{ rt(t.rang) }}</td></tr></tbody></table></div>
      <div class="res"><div>Moyenne<b>{{ d.m == null ? '–' : n2(d.m) + ' / 20' }}</b></div><div>Rang<b>{{ d.rang ? rt(d.rang) + ' sur ' + d.effectif : '–' }}</b></div><div>Pourcentage<b>{{ d.m == null ? '–' : pc(d.m) }}</b></div><div>Mention<b>{{ d.m == null ? '–' : mention(d.m) }}</b></div></div>
      <p v-if="!periode && d.b"><b>Décision du conseil de classe : {{ d.b.decision === 'admis' ? 'Admis en classe supérieure' : 'Redouble la classe' }}</b></p>
      <div class="sign"><div>Le titulaire</div><div>La direction et cachet de l’école</div><div>Le parent</div></div>
    </article></template>`
}).mount("#view");
