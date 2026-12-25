// Page des notes en Vue 3
const moi = Auth.guard("notes");
// Saisie : enseignants, personnel autorisé et super admin. Correction après validation : super admin ou personnel autorisé
const autorise = () => moi.super || !!db.staff.find(x => x.login === moi.login)?.peutModifier;
const lireNotes = () => ({ annee: db.annee, notes: db.grades.filter(g => g.annee === db.annee).map(g => ({ ...g })), eleves: actifs().map(s => ({ ...s })) });

const page = Vue.createApp({
  components: { TableauExcel },
  data: () => ({ ...lireNotes(), fEleve: "", corrige: autorise(), saisit: moi.role === "enseignant" || autorise() }),
  computed: {
    liste() { return this.notes.filter(g => !this.fEleve || g.sid === this.fEleve); },
    moyenne() { return this.liste && this.fEleve ? avg(this.fEleve) : null; }
  },
  methods: {
    nom: id => nameOf(id), date: d => dateFr(d),
    maj() { Object.assign(this, lireNotes()); },
    ajouter() {
      if (needStudents()) return;
      openModal("Ajouter une note",
        `${selectField("Élève", "sid", studentOptions(), this.fEleve)}${field("Matière", "matiere", "", "text", 'required list="mat"')}${datalist("mat", ["Français", "Kirundi", "Mathématiques", "Anglais", "Sciences", "Histoire-Géographie"])}
         <div class="row">${field("Note sur 20", "note", "", "number", 'min="0" max="20" step="0.25" required')}${field("Coefficient", "coef", 1, "number", 'min="1" max="10" step="1" required')}</div>${field("Date", "date", today(), "date", "required")}`,
        d => { db.grades.push({ id: uid(), sid: d.sid, annee: db.annee, matiere: d.matiere, note: Number(d.note), coef: Number(d.coef), date: d.date }); save(); this.maj(); toast("Note ajoutée."); });
    },
    valider() {
      const ids = new Set(this.liste.filter(g => !g.valide).map(g => g.id));
      openModal("Valider les notes", `<p>${ids.size} note(s) seront inscrites sur les bulletins. Vérifiez-les : après validation, il faut l’autorisation de la direction pour les modifier.</p>`,
        () => { db.grades.filter(g => ids.has(g.id)).forEach(g => g.valide = true); journal(`${ids.size} note(s) validée(s)`, "bulletin"); save(); this.maj(); toast("Notes validées."); }, "Valider");
    },
    modifier(id) {
      const g = db.grades.find(x => x.id === id);
      openModal("Modifier la note", `<p>${esc(nameOf(g.sid))} : ${esc(g.matiere)}</p><div class="row">${field("Note sur 20", "note", g.note, "number", 'min="0" max="20" step="0.25" required')}${field("Coefficient", "coef", g.coef, "number", 'min="1" max="10" step="1" required')}</div>`,
        d => {
          journal(`Note modifiée : ${nameOf(g.sid)}, ${g.matiere}, ${g.note} → ${Number(d.note)} (coef. ${g.coef} → ${Number(d.coef)})`, "bulletin");
          g.note = Number(d.note); g.coef = Number(d.coef); save(); this.maj(); toast("Note modifiée.");
        });
    },
    supprimer(id) { confirmDelete("Supprimer cette note ?", () => { db.grades = db.grades.filter(g => g.id !== id); }); }
  },
  template: `
    <p class="sub" v-if="moyenne != null">Moyenne pondérée de {{ nom(fEleve) }} : <b>{{ moyenne.toFixed(2) }} / 20</b></p>
    <p class="sub" v-else>Année scolaire {{ annee }}. Les moyennes sont pondérées par les coefficients.</p>
    <div class="toolbar">
      <select id="fe" v-model="fEleve" aria-label="Filtrer par élève"><option value="">Tous les élèves</option><option v-for="s in eleves" :key="s.id" :value="s.id">{{ s.nom }} {{ s.prenom }}</option></select>
      <template v-if="saisit"><button class="btn" data-act="add" @click="ajouter">Ajouter une note</button>
      <button class="btn" data-act="valider" :disabled="!liste.some(g => !g.valide)" @click="valider">Valider les notes affichées</button></template>
    </div>
    <tableau-excel><table><thead><tr><th>Élève</th><th>Matière</th><th>Note</th><th>Coef.</th><th>Date</th><th></th></tr></thead><tbody>
      <tr v-for="g in liste" :key="g.id"><td>{{ nom(g.sid) }}</td><td>{{ g.matiere }}</td><td :class="{ bad: g.note < 10 }">{{ g.note }} / 20</td><td>{{ g.coef }}</td><td>{{ date(g.date) }}</td>
        <td class="act">{{ g.valide ? 'Validée ' : 'À valider ' }}<template v-if="saisit && (!g.valide || corrige)"><button @click="modifier(g.id)">Modifier</button> <button @click="supprimer(g.id)">Supprimer</button></template></td></tr>
      <tr v-if="!liste.length"><td colspan="6" class="empty">Aucune note enregistrée. Utilisez « Ajouter une note ».</td></tr>
    </tbody></table></tableau-excel>`
}).mount("#view");
function render() { page.maj(); } // appelé par la fenêtre de confirmation
