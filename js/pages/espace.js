// Espace de l'élève en Vue 3
const u = Auth.guard("espace");
const s = byId(u.sid);
const m = avg(s.id), b = bulletinOf(s.id), d = due(s.id);

Vue.createApp({
  components: { TableauExcel },
  data: () => ({ s, b, d, ecole: db.etab.nom, annee: db.annee, classeEleve: classe(s),
    moyenne: m == null ? "–" : m.toFixed(2) + " / 20", reste: d ? fmt(d, devDe(s)) : "Soldé",
    notes: gradesOf(s.id).filter(g => g.valide), historique: db.bulletins.filter(x => x.sid === s.id).sort((x, y) => y.annee.localeCompare(x.annee)) }),
  methods: { date: x => dateFr(x) },
  template: `
    <h2>Bonjour {{ s.prenom }}</h2><p class="sub">Votre espace personnel, valable pendant toutes vos études à {{ ecole }}.</p>
    <div class="id-card">
      <div><small>Matricule</small><b>{{ s.matricule }}</b></div><div><small>Classe</small><b>{{ classeEleve }}</b></div>
      <div><small>Année scolaire</small><b>{{ annee }}</b></div><div><small>Moyenne actuelle</small><b>{{ moyenne }}</b></div>
      <div><small>Frais restants</small><b :class="d ? 'bad' : 'ok'">{{ reste }}</b></div>
    </div>
    <p v-if="b" :class="b.decision === 'admis' ? 'ok' : 'bad'">Bulletin {{ annee }} validé : {{ b.decision === 'admis' ? 'admis en classe supérieure' : 'redoublement' }}.</p>
    <p><a class="btn" href="bulletin.html">Voir mon bulletin</a></p>
    <h3 class="section">Mes notes</h3>
    <tableau-excel><table><thead><tr><th>Matière</th><th>Note</th><th>Coef.</th><th>Date</th></tr></thead><tbody>
      <tr v-for="g in notes" :key="g.id"><td>{{ g.matiere }}</td><td :class="{ bad: g.note < 10 }">{{ g.note }} / 20</td><td>{{ g.coef }}</td><td>{{ date(g.date) }}</td></tr>
      <tr v-if="!notes.length"><td colspan="4" class="empty">Aucune note pour le moment.</td></tr></tbody></table></tableau-excel>
    <h3 class="section">Mes bulletins</h3>
    <tableau-excel><table><thead><tr><th>Année</th><th>Classe</th><th>Moyenne</th><th>Décision</th></tr></thead><tbody>
      <tr v-for="x in historique" :key="x.id"><td>{{ x.annee }}</td><td>{{ x.classe }}</td><td>{{ x.moyenne.toFixed(2) }} / 20</td><td :class="x.decision === 'admis' ? 'ok' : 'bad'">{{ x.decision === 'admis' ? 'Admis' : 'Redouble' }}</td></tr>
      <tr v-if="!historique.length"><td colspan="4" class="empty">Aucun bulletin validé pour le moment.</td></tr></tbody></table></tableau-excel>`
}).mount("#view");
