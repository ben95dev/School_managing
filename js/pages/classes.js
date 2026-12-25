// La secrétaire crée des classes ; dates, frais existants et suppression restent à l’administrateur
const admin = Auth.guard("classes").role === "admin";
const TUILES = ["#1A4BE0", "#7A3DFF", "#12A58A", "#F08A24"];
const effectif = c => db.students.filter(s => s.statut === "actif" && s.niveau === c.niveau && (s.section || "") === (c.section || "")).length;

// Au post-fondamental, on choisit une section de l'école ; le groupe (A, B) est facultatif partout
function champsClasse(c = {}) {
  const nom = db.sections.map(x => x.nom).find(n => c.section === n || c.section?.startsWith(n + " ")) || "";
  return `${selectField("Niveau", "niveau", NIVEAUX.map(n => [n, n]), c.niveau)}
    ${selectField("Section (post-fondamental seulement)", "filiere", [["", "Aucune"], ...db.sections.map(x => [x.nom, x.nom])], nom)}
    ${field("Groupe (ex. : A)", "groupe", (c.section || "").slice(nom.length).trim())}`;
}
function sectionChoisie(d) {
  const post = cycleDe(d.niveau) === "Post-fondamental";
  if (post && !d.filiere) { toast(db.sections.length ? "Choisissez une section." : "L’administrateur doit d’abord créer les sections.", true); return null; }
  return [post ? d.filiere : "", d.groupe.trim()].filter(Boolean).join(" ");
}
function ajouterSection() {
  openModal("Ajouter une section", field("Nom de la section", "nom", "", "text", 'minlength="2" maxlength="60" required'), async d => {
    const { error } = await sbSite.from("sections").insert({ ecole_id: db.etab.id, nom: d.nom.trim() });
    if (error) return toast(error.code === "23505" ? "Cette section existe déjà." : error.message, true);
    await charger(); render(); toast("Section ajoutée.");
  }, "Ajouter");
}
function retirerSection(x) {
  if (db.classes.some(c => cycleDe(c.niveau) === "Post-fondamental" && (c.section === x.nom || c.section.startsWith(x.nom + " "))))
    return toast("Impossible : des classes utilisent cette section.", true);
  openModal("Supprimer la section", `<p>Supprimer la section ${esc(x.nom)} ?</p>`, async () => {
    const { error } = await sbSite.from("sections").delete().eq("id", x.id);
    if (error) return toast(error.message, true);
    await charger(); render(); toast("Section supprimée.");
  }, "Supprimer", true);
}

function modifier(c) {
  openModal(`Classe ${esc(classe(c))}`,
    `${champsClasse(c)}${selectField("Monnaie", "devise", DEVISES, c.devise || "BIF")}${field("Frais de scolarité par année", "frais", c.frais, "number", 'min="0" step="any" required')}
     <p class="muted"><small>Le nouveau montant s’applique à tous les élèves de la classe. Les paiements déjà reçus sont conservés.</small></p>
     <button type="button" class="btn danger ghost block" id="c-del" style="margin-bottom:8px">Supprimer la classe</button>`,
    d => {
      const payes = db.payments.some(p => p.annee === db.annee && byId(p.sid) && classe(byId(p.sid)) === classe(c));
      if (d.devise !== (c.devise || "BIF") && payes) return toast("Monnaie inchangée : des paiements existent déjà cette année.", true);
      const section = sectionChoisie(d);
      if (section === null) return;
      const autre = classeDef(d.niveau, section);
      if (autre && autre.id !== c.id) return toast("Cette classe existe déjà.", true);
      db.students.filter(s => s.niveau === c.niveau && (s.section || "") === (c.section || "")).forEach(s => { s.niveau = d.niveau; s.section = section; });
      c.niveau = d.niveau; c.section = section;
      c.devise = d.devise; c.frais = Number(d.frais) || 0; journal(`Frais de la classe ${classe(c)} : ${fmt(c.frais, c.devise)}`, "classe"); save(); render(); toast("Frais de la classe mis à jour."); });
  $("#c-del").onclick = () => {
    closeModal();
    if (effectif(c)) return toast(`Impossible : ${effectif(c)} élève(s) sont inscrits dans cette classe.`, true);
    confirmDelete(`Supprimer la classe ${esc(classe(c))} ?`, () => { db.classes = db.classes.filter(x => x.id !== c.id); });
  };
}
function creer() {
  openModal("Créer une classe", `${champsClasse()}
    ${selectField("Monnaie", "devise", DEVISES)}${field("Frais de scolarité par année", "frais", "", "number", 'min="0" step="any" required')}`,
    d => {
      const section = sectionChoisie(d);
      if (section === null) return;
      if (classeDef(d.niveau, section)) return toast("Cette classe existe déjà.", true);
      db.classes.push({ id: uid(), niveau: d.niveau, section, devise: d.devise, frais: Number(d.frais) || 0 });
      journal(`Classe créée : ${classe({ niveau: d.niveau, section })}`, "classe"); save(); render(); toast("Classe créée.");
    }, "Créer la classe");
}
function modifierTrimestre(n) {
  const iso = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
  const T = trimestres().map(t => ({ nom: t.nom, debut: iso(t.debut), fin: iso(t.fin) }));
  openModal(T[n].nom, `${field("Date de début", "debut", T[n].debut, "date", "required")}${field("Date de fin", "fin", T[n].fin, "date", "required")}${n < 2 ? coche("Décaler automatiquement les trimestres suivants (décochez pour les régler vous-même)", "auto", true) : ""}`,
    d => {
      if (d.fin <= d.debut) return toast("La date de fin doit suivre la date de début.", true);
      if ((n > 0 && d.debut <= T[n - 1].fin) || (!d.auto && n < 2 && d.fin >= T[n + 1].debut)) return toast("Ces dates chevauchent un autre trimestre. Modifiez d’abord celui-ci.", true);
      if (d.auto) { // les suivants gardent leur durée et les mêmes vacances
        const ecart = Math.round((new Date(d.fin) - new Date(T[n].fin)) / 864e5);
        const decaler = x => { const j = new Date(x + "T00:00:00"); j.setDate(j.getDate() + ecart); return iso(j); };
        for (let i = n + 1; i < 3; i++) T[i] = { nom: T[i].nom, debut: decaler(T[i].debut), fin: decaler(T[i].fin) };
      }
      T[n] = { nom: T[n].nom, debut: d.debut, fin: d.fin };
      db.trims = T.map(t => ({ debut: t.debut, fin: t.fin }));
      journal(`${T[n].nom} : du ${dateLong(d.debut)} au ${dateLong(d.fin)}`, "classe"); save(); render(); toast("Dates enregistrées.");
    });
}
function modifierLimite() {
  openModal("Date limite de paiement", `${field("Date limite", "limite", limitePaiement(), "date", "required")}
    <p class="muted"><small>Après cette date, un élève dont les frais ne sont pas soldés passe de « En attente » à « En retard ».</small></p>`,
    d => { db.limite = d.limite; journal(`Date limite de paiement : ${dateLong(db.limite)}`, "classe"); save(); render(); toast("Date limite enregistrée."); });
}

function creerTrimestres() {
  const champs = [1, 2, 3].map(k => `<div class="row">${field(`Début T${k}`, `d${k}`, "", "date", "required")}${field(`Fin T${k}`, `f${k}`, "", "date", "required")}</div>`).join("");
  openModal("Créer les dates des trimestres", `${selectField("Année scolaire", "an", [["suivante", `${nextAnnee(db.annee)} (suivante)`], ["cours", `${db.annee} (en cours)`]])}${champs}`,
    d => {
      const l = [d.d1, d.f1, d.d2, d.f2, d.d3, d.f3];
      if (l.some((x, i) => i && x <= l[i - 1])) return toast("Les dates doivent se suivre, sans chevauchement.", true);
      const t = [1, 2, 3].map(k => ({ debut: d["d" + k], fin: d["f" + k] }));
      const an = d.an === "cours" ? db.annee : nextAnnee(db.annee);
      if (d.an === "cours") db.trims = t; else db.trimsSuivants = t;
      journal(`Dates des trimestres ${an} enregistrées`, "classe"); save(); render(); toast("Dates enregistrées.");
    });
}

const lire = () => {
  const info = trimestreInfo(), jour = d => d.toLocaleDateString("fr-FR");
  return { annee: db.annee, limite: dateLong(limitePaiement()),
    trims: trimestres().map(t => ({ nom: t.nom, debut: jour(t.debut), fin: jour(t.fin), courant: info.nom === t.nom && info.statut === "En cours" })),
    suivants: db.trimsSuivants ? `Dates de ${nextAnnee(db.annee)} enregistrées : du ${dateLong(db.trimsSuivants[0].debut)} au ${dateLong(db.trimsSuivants[2].fin)}.` : "",
    sections: [...db.sections], liste: classesTriees().map(c => ({ id: c.id, niveau: c.niveau, court: c.niveau.split(" ")[0], cycle: cycleDe(c.niveau), nom: classe(c), frais: c.frais > 0 ? fmt(c.frais, c.devise) + " par an" : "non définis", effectif: effectif(c) })) };
};
const page = Vue.createApp({
  components: { SousNav, TableauExcel },
  data: () => ({ ...lire(), montre: false, admin, TUILES }),
  computed: { cycles() { return [...CYCLES.map(c => c[0]), "Ancien niveau"].map(nom => ({ nom, classes: this.liste.filter(c => c.cycle === nom) })).filter(g => g.classes.length); } },
  methods: {
    ajouterSection: () => ajouterSection(), retirerSection: x => retirerSection(x),
    maj() { Object.assign(this, lire()); },
    creer: () => creer(), dates: () => creerTrimestres(), limiter: () => modifierLimite(), trimestre: n => modifierTrimestre(n),
    ouvrir(id) { if (admin) modifier(db.classes.find(c => c.id === id)); },
    nav: () => Auth.sousNav("classes"), ic: (n, t) => icon(n, t)
  },
  template: `
    <SousNav page="classes"></SousNav>
    <p class="sub">Les frais de scolarité sont définis par classe : tous les élèves d’une même classe paient le même montant.</p>
    <div class="fcard" style="margin-top:0"><h3><span v-html="ic('cal', 20)"></span> Année scolaire {{ annee }}</h3>
      <p>Du <b>{{ trims[0].debut }}</b> au <b>{{ trims[2].fin }}</b></p>
      <ul class="plist"><li v-for="(t, i) in trims" :key="t.nom"><div style="flex:1"><b>{{ t.nom }}{{ t.courant ? ' (en cours)' : '' }}</b><small>Du {{ t.debut }} au {{ t.fin }}</small></div>
        <button type="button" class="btn ghost" v-if="admin" data-act="trim" :data-n="i" @click="trimestre(i)">Modifier</button></li></ul></div>
    <button type="button" class="btn block" v-if="admin" style="margin:12px 0" @click="dates">Créer les dates des trimestres</button>
    <p class="muted" v-if="suivants">{{ suivants }}</p>
    <div class="fcard"><h3><span v-html="ic('cal', 20)"></span> Date limite de paiement</h3><p><b>{{ limite }}</b></p>
      <button type="button" class="btn block" v-if="admin" @click="limiter">Enregistrer la date limite de paiement</button></div>
    <div class="fcard"><h3>Sections du post-fondamental</h3>
      <ul class="plist"><li v-for="x in sections" :key="x.id"><b style="flex:1">{{ x.nom }}</b><button type="button" class="btn danger ghost" v-if="admin" @click="retirerSection(x)">Supprimer</button></li>
        <li class="muted" v-if="!sections.length">Aucune section.</li></ul>
      <button type="button" class="btn block" v-if="admin" @click="ajouterSection">Ajouter une section</button></div>
    <button type="button" class="btn block" data-act="creer" style="margin-top:16px" @click="creer"><span v-html="ic('plus', 20)"></span> Créer une classe</button>
    <div class="sec"><h2>Liste des classes</h2><span class="pill">{{ liste.length }} classe{{ liste.length > 1 ? 's' : '' }}</span></div>
    <button type="button" class="btn ghost block" data-act="liste" :aria-expanded="montre" @click="montre = !montre">{{ montre ? 'Masquer la liste' : 'Liste des classes' }}</button>
    <template v-if="montre">
      <template v-for="g in cycles" :key="g.nom"><h3 class="section">{{ g.nom }}</h3>
      <tableau-excel><table><thead><tr><th>Classe</th><th>Frais</th><th>Effectif</th><th></th></tr></thead><tbody>
      <tr v-for="c in g.classes" :key="c.id"><td>{{ c.nom }}</td><td>{{ c.frais }}</td><td>{{ c.effectif }}</td><td class="act"><button @click="ouvrir(c.id)">Ouvrir</button></td></tr>
      <tr v-if="!g.classes.length"><td colspan="4" class="empty">Aucune classe.</td></tr></tbody></table></tableau-excel></template>
      <p class="empty" v-if="!liste.length">Aucune classe. Créez la première ci-dessus.</p>
    </template>`
}).mount("#view");
function render() { page.maj(); }
