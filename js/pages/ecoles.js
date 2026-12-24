// Page des écoles en Vue 3. Leur création et les comptes se font dans « Administration en ligne »
Auth.guard("ecoles");
const lireEcoles = () => racine.ecoles.filter(d => d.etab.enLigne).map(d => ({ ...d.etab, effectif: d.students.filter(s => s.statut === "actif").length }));

Vue.createApp({
  data: () => ({ ecoles: lireEcoles(), ouverte: db.etab.id }),
  async mounted() { // recharge la liste, par exemple après la création d'une école
    if (!sbSite) return;
    const { data } = await sbSite.from("ecoles").select("id, code, nom, ville, actif, annee").order("nom");
    if (data) { rattacherEcoles(data); save(); this.ecoles = lireEcoles(); }
  },
  methods: {
    sigle: nom => initials(nom.replace(/\b(les|la|le|des|de|du)\b/gi, " ")),
    couleur: nom => avaColor(nom), fleche: () => icon("chev", 18), ouvrir: id => Auth.changerEcole(id)
  },
  template: `
    <a class="btn block" href="en-ligne.html">Créer une école ou gérer les comptes</a>
    <div class="sec"><h2>Liste des écoles</h2></div>
    <button class="row-card" v-for="e in ecoles" :key="e.id" @click="ouvrir(e.id)"><span class="ava" :style="{ background: couleur(e.nom) }">{{ sigle(e.nom) }}</span>
      <div><b>{{ e.nom }}</b><small>{{ e.ville }}{{ e.id === ouverte ? ' • école ouverte' : '' }}</small></div>
      <div class="rc-r"><b>{{ e.effectif }} élève{{ e.effectif > 1 ? 's' : '' }}</b></div><span v-html="fleche()"></span></button>
    <p class="empty" v-if="!ecoles.length">Aucune école en ligne.</p>`
}).mount("#view");
