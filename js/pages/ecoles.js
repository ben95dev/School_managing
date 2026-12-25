// Page des écoles en Vue 3. Leur création et les comptes se gèrent dans l’application
Auth.guard("ecoles");
const lireEcoles = () => racine.ecoles.filter(d => d.etab.enLigne).map(d => ({ ...d.etab, effectif: d.students.filter(s => s.statut === "actif").length }));

Vue.createApp({
  components: { TableauExcel },
  data: () => ({ ecoles: lireEcoles(), ouverte: db.etab.id }),
  async mounted() { // recharge la liste, par exemple après la création d'une école
    if (!sbSite) return;
    const { data } = await sbSite.from("ecoles").select("id, code, nom, ville, actif, annee").order("nom");
    if (data) { rattacherEcoles(data); save(); this.ecoles = lireEcoles(); }
  },
  methods: {
    sigle: nom => initials(nom.replace(/\b(les|la|le|des|de|du)\b/gi, " ")),
    couleur: nom => avaColor(nom), fleche: () => icon("chev", 18), ouvrir: id => Auth.changerEcole(id),
    creer() {
      openModal("Créer une école", `${field("Nom de l’école", "nom", "", "text", "required")}${field("Ville ou quartier", "ville")}${field("Code (ex. : HOR)", "code", "", "text", 'minlength="2" maxlength="6" required')}`,
        async d => {
          const { data, error } = await sbSite.functions.invoke("creer-ecole", { body: d });
          if (error) return toast(await erreurFonction(error), true);
          const r = await sbSite.from("ecoles").select("id, code, nom, ville, actif, annee").order("nom");
          if (r.data) { rattacherEcoles(r.data); save(); this.ecoles = lireEcoles(); }
          showAccount({ matricule: data.identifiant, mdp: data.motDePasse }, "École créée", "à son administrateur");
        }, "Créer l’école");
    }
  },
  template: `
    <button class="btn block" @click="creer">Créer une école</button>
    <div class="sec"><h2>Liste des écoles</h2></div>
    <tableau-excel><table><thead><tr><th>Nom</th><th>Ville</th><th>Élèves</th><th>Ouverte</th><th></th></tr></thead><tbody>
      <tr v-for="e in ecoles" :key="e.id"><td>{{ e.nom }}</td><td>{{ e.ville }}</td><td>{{ e.effectif }}</td><td>{{ e.id === ouverte ? 'Oui' : '' }}</td><td class="act"><button @click="ouvrir(e.id)">Ouvrir</button></td></tr>
      <tr v-if="!ecoles.length"><td colspan="5" class="empty">Aucune école en ligne.</td></tr></tbody></table></tableau-excel>`
}).mount("#view");
