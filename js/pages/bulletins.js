const direction = Auth.guard("bulletins").role === "admin";
function valider(s) {
  const m = avg(s.id), b = bulletinOf(s.id), dernier = NIVEAUX.indexOf(s.niveau) === NIVEAUX.length - 1;
  openModal("Valider le bulletin",
    `<p><b>${esc(nameOf(s.id))}</b> (${esc(classe(s))}) : moyenne <b>${m.toFixed(2)} / 20</b>.</p>
     ${selectField("Décision du conseil de classe", "decision", [["admis", "Admis en classe supérieure"], ["redouble", "Redouble la classe"]], b ? b.decision : (m >= SEUIL ? "admis" : "redouble"))}
     ${FINS_DE_CYCLE.includes(s.niveau) ? selectField("Classe l’an prochain (si admis)", "suivante", [["", "Choisissez"],
       ...classesTriees().filter(c => c.niveau === NIVEAUX[NIVEAUX.indexOf(s.niveau) + 1]).map(c => [c.id, classe(c)]), ["partir", "Quitte l’établissement (compte fermé)"]],
       b ? b.suivante || "partir" : "") : ""}
     ${dernier ? "<p>Dernier niveau : s’il est admis, l’élève termine ses études dans l’établissement et son compte sera fermé.</p>" : ""}`,
    d => {
      if (d.decision === "admis" && FINS_DE_CYCLE.includes(s.niveau) && !d.suivante) return toast("Choisissez la classe de l’an prochain. Créez-la d’abord si elle manque.", true);
      const suivante = d.decision === "admis" && d.suivante !== "partir" ? d.suivante || null : null;
      db.bulletins = db.bulletins.filter(x => !(x.sid === s.id && x.annee === db.annee));
      db.bulletins.push({ id: uid(), sid: s.id, annee: db.annee, classe: classe(s), moyenne: m, decision: d.decision, date: today(), suivante });
      journal(`Bulletin validé : ${nameOf(s.id)} (${d.decision === "admis" ? "admis" : "redouble"})`, "bulletin"); save(); render(); toast("Bulletin validé.");
    }, "Valider");
}
// Photographie de l’année avant le passage dans les classes suivantes
function archiver() {
  (db.archives = db.archives || []).unshift({ annee: db.annee, lignes: actifs().map(s => {
    const n = k => { const v = avg(s.id, k); return v == null ? "" : v.toFixed(2); };
    return [s.matricule, s.nom, s.prenom, classe(s), n(1), n(2), n(3), n(0), rangClasse(s) || "", bulletinOf(s.id)?.decision || "", devDe(s), fraisDe(s), paid(s.id), due(s.id)];
  }) });
}
const COLONNES = ["Matricule", "Nom", "Prénom", "Classe", "T1", "T2", "T3", "Moyenne", "Place", "Décision", "Monnaie", "Frais", "Payé", "Reste"];
function voirArchive(a) {
  openModal(`Archives ${esc(a.annee)}`, `<div class="scroll"><button type="button" class="btn ghost xl" onclick="exporterExcel(this.nextElementSibling)">Exporter vers Excel</button><table><thead><tr>${COLONNES.map(x => `<th>${x}</th>`).join("")}</tr></thead><tbody>${a.lignes.map(l => `<tr>${l.map(x => `<td>${esc(x)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
    <button type="button" class="btn block" id="csv">Télécharger (Excel)</button>`, null);
  $("#csv").onclick = () => telecharger(`archives-${a.annee}.csv`, [COLONNES, ...a.lignes].map(l => l.map(x => `"${String(x).replace(/"/g, '""')}"`).join(";")).join("\n"));
}
// La clôture est faite par la base en une seule opération
async function cloturer() {
  archiver();
  await file;
  const { error } = await sbSite.rpc("cloturer_annee", { e: db.etab.id, lignes: db.archives[0].lignes });
  if (error) { toast(error.message, true); await charger(); return render(); }
  journal(`Année ${db.annee} clôturée`, "bulletin"); ecrireLocal();
  await charger(); render();
  toast("Nouvelle année ouverte. Vérifiez les frais des classes créées.");
}
const donnees = () => ({ annee: db.annee, suivante: nextAnnee(db.annee), meilleurs: carteMeilleurs(), archives: (db.archives || []).map(a => a.annee),
  lignes: actifs().map(s => { const m = avg(s.id); return { id: s.id, nom: s.nom, prenom: s.prenom, matricule: s.matricule, classe: classe(s), m, moyenne: m == null ? "–" : `${m.toFixed(2)} (${pourcent(m)}), ${rangTexte(rangClasse(s))}`, decision: bulletinOf(s.id)?.decision }; }) });
const page = Vue.createApp({
  components: { TableauExcel },
  data: () => ({ ...donnees(), direction }),
  computed: { manque() { return this.lignes.filter(l => !l.decision).length; } },
  methods: {
    maj() { Object.assign(this, donnees()); },
    valider: id => valider(byId(id)), archive: i => voirArchive(db.archives[i]),
    cloturer: () => openModal("Clôturer l’année", `<p>Les élèves admis passent dans la classe suivante, les autres redoublent, et les admis du dernier niveau terminent leurs études (compte fermé). Les notes de l’année restent dans l’historique. Cette action est définitive.</p>`, cloturer, "Clôturer l’année", true)
  },
  template: `
    <p class="sub">Année scolaire {{ annee }}. Un élève admis passe dans la classe suivante à la clôture, avec le même compte.</p>
    <div class="toolbar" v-if="direction"><button class="btn" :disabled="manque > 0 || !lignes.length" @click="cloturer">Clôturer l’année et ouvrir {{ suivante }}</button></div>
    <p class="sub" v-if="manque">{{ manque }} bulletin(s) restent à valider avant la clôture.</p>
    <div v-html="meilleurs"></div>
    <tableau-excel><table><thead><tr><th>Élève</th><th>Classe</th><th>Moyenne annuelle</th><th>Décision</th><th></th></tr></thead><tbody>
      <tr v-for="l in lignes" :key="l.id"><td><b>{{ l.nom }}</b> {{ l.prenom }}<small>{{ l.matricule }}</small></td><td>{{ l.classe }}</td><td>{{ l.moyenne }}</td>
        <td><span v-if="l.decision" :class="l.decision === 'admis' ? 'ok' : 'bad'">{{ l.decision === 'admis' ? 'Admis' : 'Redouble' }}</span><template v-else>À valider</template></td>
        <td class="act"><a :href="'bulletin.html?sid=' + l.id">Voir le bulletin</a> <template v-if="direction"><button v-if="l.m != null" data-act="val" @click="valider(l.id)">{{ l.decision ? 'Modifier' : 'Valider le bulletin' }}</button><template v-else>Aucune note validée</template></template></td></tr>
      <tr v-if="!lignes.length"><td colspan="5" class="empty">Aucun élève actif.</td></tr></tbody></table></tableau-excel>
    <h3 class="section">Archives des années terminées</h3>
    <button class="btn ghost block" v-for="(a, i) in archives" :key="a" @click="archive(i)" style="margin-bottom:8px">Année {{ a }}</button>
    <p class="empty" v-if="!archives.length">Aucune archive. La première sera créée à la clôture de l’année.</p>`
}).mount("#view");
function render() { page.maj(); }
