// Corbeille : l'administrateur restaure les élèves, notes et classes supprimés
Auth.guard("corbeille");
const GENRES = { eleve: "Élève", note: "Note", classe: "Classe" };
const page = Vue.createApp({
  components: { TableauExcel },
  data: () => ({ liste: [], erreur: "", occupe: true, GENRES }),
  mounted() { this.lire(); },
  methods: {
    date: d => new Date(d).toLocaleString("fr-FR"),
    async lire() {
      const { data, error } = await sbSite.from("corbeille").select("id, genre, libelle, supprime_le, supprime_par").eq("ecole_id", db.etab.id).order("supprime_le", { ascending: false });
      this.occupe = false;
      if (error) return this.erreur = "Impossible de lire la corbeille : " + error.message;
      this.liste = data;
    },
    async restaurer(x) {
      this.occupe = true; this.erreur = "";
      const { error } = await sbSite.rpc("restaurer", { p_id: x.id });
      if (error) { this.occupe = false; return this.erreur = error.message; }
      toast("Restauré : " + x.libelle);
      await this.lire();
    }
  },
  template: `
    <p class="sub">Les élèves, notes et classes supprimés restent ici jusqu’à leur restauration.</p>
    <div class="msg" role="alert">{{ erreur }}</div>
    <tableau-excel><table><thead><tr><th>Type</th><th>Élément</th><th>Supprimé le</th><th>Par</th><th></th></tr></thead><tbody>
      <tr v-for="x in liste" :key="x.id"><td>{{ GENRES[x.genre] }}</td><td>{{ x.libelle }}</td><td>{{ date(x.supprime_le) }}</td><td>{{ x.supprime_par }}</td>
        <td class="act"><button :disabled="occupe" @click="restaurer(x)">Restaurer</button></td></tr>
      <tr v-if="!liste.length && !occupe"><td colspan="5" class="empty">La corbeille est vide.</td></tr></tbody></table></tableau-excel>`
}).mount("#view");
