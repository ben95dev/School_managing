Auth.guard("eleves");
const qc = new URLSearchParams(location.search).get("c");
function fiche(s) {
  const on = s.statut === "actif", a = avg(s.id), d = due(s.id);
  openModal(esc(`${s.nom} ${s.prenom}`), `<dl class="fiche">
    <dt>Matricule</dt><dd>${esc(s.matricule)}</dd><dt>Classe</dt><dd>${on ? esc(classe(s)) : `Diplômé (${esc(s.sortie)})`}</dd>
    <dt>Né(e) le</dt><dd>${dateFr(s.naissance) || "–"} ${esc(s.lieu)}</dd><dt>Adresse</dt><dd>${esc(s.adresse) || "–"}</dd><dt>École précédente</dt><dd>${esc(s.ancienne) || "–"}</dd><dt>Documents manquants</dt><dd>${esc(DOCUMENTS.filter(x => !(s.docs || []).includes(x)).join(", ")) || "Aucun"}</dd><dt>Parent</dt><dd>${esc(s.parent) || "–"}</dd><dt>Téléphone</dt><dd>${esc(s.tel) || "–"}</dd>
    <dt>Moyenne</dt><dd>${on && a != null ? a.toFixed(2) + " / 20" : "–"}</dd><dt>Frais de l’année</dt><dd>${on ? (fraisDe(s) > 0 ? fmt(fraisDe(s), devDe(s)) : "Non définis") : "–"}</dd><dt>Solde</dt><dd>${!on ? "–" : d ? fmt(d, devDe(s)) : "Soldé"}</dd></dl>
    <div class="acts"><button type="button" class="btn ghost" id="f-edit">Modifier</button>${on ? '<button type="button" class="btn ghost" id="f-pwd">Réinitialiser les identifiants</button>' : ""}${Auth.user().role === "admin" ? `<button type="button" class="btn ghost" id="f-bloc">${s.bloque ? "Débloquer" : "Bloquer"}</button>` : ""}<button type="button" class="btn danger ghost" id="f-del">Supprimer</button></div>`, null);
  $("#f-edit").onclick = () => { closeModal(); form(s); };
  if (on) $("#f-pwd").onclick = () => { closeModal(); nouveauMdp(s.id); };
  if ($("#f-bloc")) $("#f-bloc").onclick = async () => {
    closeModal();
    if (!await serveur({ action: "bloquer", id: s.profilId })) return;
    s.bloque = !s.bloque; journal(`Compte ${s.bloque ? "bloqué" : "débloqué"} : ${nameOf(s.id)}`, "eleve"); ecrireLocal(); render(); toast(s.bloque ? "Compte bloqué." : "Compte débloqué.");
  };
  $("#f-del").onclick = () => { closeModal(); supprimer(s.id); };
}
// Liste à adapter selon les exigences de l’école
const DOCUMENTS = ["Extrait d’acte de naissance", "Bulletins de l’année précédente", "Certificat de scolarité ou de transfert", "Deux photos passeport", "Carnet de vaccination", "Copie de la carte d’identité du parent"];
function form(s = {}) {
  const edit = !!s.id;
  if (!db.classes.length) return toast("Aucune classe n’est définie : la direction doit d’abord créer les classes.", true);
  const cur = edit ? classeDef(s.niveau, s.section) : null;
  openModal(edit ? "Modifier l’élève" : "Ajouter un élève",
    `<div class="row">${field("Nom", "nom", s.nom, "text", "required")}${field("Prénom", "prenom", s.prenom, "text", "required")}</div>
     ${selectField("Classe", "cid", classesTriees().map(c => [c.id, `${classe(c)} — ${c.frais > 0 ? fmt(c.frais, c.devise) : "frais non définis"}`]), cur ? cur.id : "")}
     <div class="row">${field("Date de naissance", "naissance", s.naissance, "date", "required")}${selectField("Sexe", "sexe", [["F", "Fille"], ["M", "Garçon"]], s.sexe)}</div>
     ${field("Lieu de naissance", "lieu", s.lieu)}${field("Adresse", "adresse", s.adresse)}${field("École précédente", "ancienne", s.ancienne)}
     <p><b>Documents reçus</b></p>${DOCUMENTS.map((x, i) => coche(x, "doc" + i, (s.docs || []).includes(x))).join("")}
     ${field("Nom du parent", "parent", s.parent)}${field("Téléphone", "tel", s.tel, "tel")}
     <p class="muted"><small>Les frais de scolarité sont ceux de la classe choisie.</small></p>`,
    d => {
      const c = db.classes.find(x => x.id === d.cid); d.niveau = c.niveau; d.section = c.section; delete d.cid;
      d.docs = DOCUMENTS.filter((x, i) => d["doc" + i]); DOCUMENTS.forEach((x, i) => delete d["doc" + i]);
      if (edit && (c.devise || "BIF") !== devDe(s) && db.payments.some(p => p.sid === s.id && p.annee === db.annee)) return toast("Impossible : cet élève a déjà payé dans une autre monnaie.", true);
      if (edit) { Object.assign(s, d); save(); render(); toast("Élève modifié."); }
      else creerEleve(d, c);
    });
}
async function creerEleve(d, c) {
  toast("Création en cours…");
  const { nom, prenom, niveau, section, ...details } = d;
  const r = await serveur({ action: "creer_eleve", ecole_id: db.etab.id, classe_id: c.id, nom: nom.trim(), prenom: prenom.trim(), details });
  if (!r) return;
  journal(`Nouvel élève inscrit : ${prenom} ${nom} (${classe(c)})`, "eleve"); ecrireLocal();
  await charger(); render(); showAccount({ matricule: r.identifiant, mdp: r.motDePasse }, "Compte de l’élève créé");
}
function nouveauMdp(id) {
  openModal("Nouveau mot de passe", `<p>Générer un nouveau mot de passe pour ${esc(nameOf(id))} ? L’ancien ne fonctionnera plus.</p>`,
    async () => {
      const r = await serveur({ action: "reinitialiser", id: byId(id).profilId });
      if (!r) return;
      journal(`Identifiants réinitialisés : ${nameOf(id)}`, "eleve"); ecrireLocal(); showAccount({ matricule: r.identifiant, mdp: r.motDePasse }, "Nouveau mot de passe");
    }, "Générer");
}
function supprimer(id) {
  openModal("Confirmer la suppression", `<p>Supprimer ${esc(nameOf(id))}, son compte, ses notes et ses bulletins ? Ils iront dans la corbeille, d’où l’administrateur peut les restaurer. Un élève qui a des paiements ne peut pas être supprimé.</p>`, async () => {
    const nom = nameOf(id);
    const { error } = await sbSite.rpc("supprimer_eleve", { p_id: id });
    if (error) return toast(error.message, true);
    db.payments = db.payments.filter(x => x.sid !== id);
    journal(`Élève supprimé : ${nom}`, "eleve"); ecrireLocal();
    await charger(); render(); toast("Placé dans la corbeille.");
  }, "Supprimer", true);
}
const lire = () => ({ eleves: db.students.filter(x => !x.anonyme).map(x => ({ ...x, photo: images.get(x.profilId) || x.photo })), liste: classes(), nbActifs: actifs().length });
const page = Vue.createApp({
  components: { SousNav },
  data: () => ({ ...lire(), fClasse: qc && classes().includes(qc) ? qc : "", fCycle: "", CYCLES, q: "", montre: false }),
  computed: {
    filtres() {
      const q = this.q.toLowerCase(), c = this.fClasse;
      return this.eleves.filter(s => (!this.fCycle || cycleDe(s.niveau) === this.fCycle) && (c === "__dip" ? s.statut !== "actif" : s.statut === "actif" && (!c || classe(s) === c)) &&
        `${s.nom} ${s.prenom} ${s.matricule}`.toLowerCase().includes(q));
    }
  },
  methods: {
    maj() { Object.assign(this, lire()); },
    async basculer() {
      this.montre = !this.montre;
      if (!this.montre) { this.fClasse = ""; this.fCycle = ""; this.q = ""; return; }
      await chargerPhotosEleves(); this.maj();
    },
    badge(s) {
      if (s.statut !== "actif") return ["off", "Diplômé"];
      const st = Auth.can("paiements") ? statutPaiement(s) : "sans";
      return { paye: ["", "Payé"], attente: ["wait", "En attente"], retard: ["nb", "En retard"], sans: ["", "Inscrit"] }[st];
    },
    ouvrir: id => fiche(byId(id)), ajouter: () => form(), nav: () => Auth.sousNav("eleves"),
    ic: (n, t) => icon(n, t), couleur: s => avaColor(`${s.nom} ${s.prenom}`), sigle: s => initials(`${s.nom} ${s.prenom}`), nomClasse: s => classe(s)
  },
  template: `
    <SousNav page="eleves"></SousNav>
    <div class="search"><span v-html="ic('search', 20)"></span><input id="q" type="search" v-model="q" placeholder="Rechercher par nom ou matricule…" aria-label="Rechercher un élève"></div>
    <div class="fld"><select v-model="fCycle" aria-label="Cycle" @change="montre || basculer()"><option value="">Tous les cycles</option><option v-for="c in CYCLES" :key="c[0]">{{ c[0] }}</option></select></div>
    <div class="chips"><button class="chip" :class="{ on: fClasse === '' }" @click="fClasse = ''"><span v-html="ic('users', 18)"></span>Tous</button>
      <button class="chip" v-for="c in liste" :key="c" :class="{ on: fClasse === c }" @click="fClasse = c">{{ c }}</button>
      <button class="chip" :class="{ on: fClasse === '__dip' }" @click="fClasse = '__dip'">Diplômés</button></div>
    <div class="counters"><div><b>{{ nbActifs }}</b><small>Élèves</small></div><div><b>{{ liste.length }}</b><small>Classes</small></div>
      <div><b>{{ fClasse === '__dip' ? 'Diplômés' : fClasse || 'Toutes' }}</b><small>Classe sélectionnée</small></div></div>
    <button class="btn ghost block" data-act="liste" :aria-expanded="montre" @click="basculer">{{ montre ? 'Masquer la liste' : 'Liste des élèves' }}</button>
    <div id="list" v-if="montre">
      <button class="row-card stu" v-for="s in filtres" :key="s.id" @click="ouvrir(s.id)">
        <span class="ava" :style="{ background: couleur(s) }"><img v-if="s.photo" :src="s.photo" alt=""><template v-else>{{ sigle(s) }}</template></span>
        <div><b>{{ s.nom }} {{ s.prenom }}</b><small><span v-html="ic('cap', 15)"></span> {{ s.statut === 'actif' ? nomClasse(s) : 'Diplômé' }} • Matricule : {{ s.matricule }}</small></div>
        <span class="badge" :class="badge(s)[0]">{{ badge(s)[1] }}</span><span v-html="ic('chev', 18)"></span></button>
      <p class="empty" v-if="!filtres.length">Aucun élève trouvé. Ajoutez le premier avec « Ajouter un élève ».</p>
    </div>
    <button class="btn block" data-act="add" @click="ajouter"><span v-html="ic('plus', 20)"></span> Ajouter un élève</button>`
}).mount("#view");
function render() { page.maj(); }
