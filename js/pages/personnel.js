// Comptes du personnel (administrateur) et demandes d'inscription (administrateur, secrétaire)
const moi = Auth.guard("personnel");
const direction = moi.role === "admin"; // le super admin a aussi le rôle « admin »
const ROLES_PERSONNEL = [["secretaire", "Secrétaire"], ["comptable", "Comptable"], ["enseignant", "Enseignant"], ...(moi.super ? [["admin", "Administrateur"]] : [])];
const STATUTS = { nouvelle: "Nouvelle", acceptee: "Acceptée", refusee: "Refusée" };
const champsContact = c => `${field("Nom complet", "nom", c.nom, "text", "required")}${field("Téléphone", "telephone", c.telephone, "tel")}${field("Email de contact", "email_contact", c.email_contact, "email")}`;

// Un élève de même nom et de même date de naissance a-t-il déjà son dossier ?
const simple = t => String(t || "").trim().toLowerCase();
const dejaInscrit = d => db.students.some(s => simple(s.nom) === simple(d.eleve_nom) && simple(s.prenom) === simple(d.eleve_prenom) && s.naissance === d.naissance);

const page = Vue.createApp({
  components: { TableauExcel },
  data: () => ({ comptes: [], demandes: [], vue: "demandes", erreur: "", occupe: false, direction, STATUTS }),
  computed: {
    aTraiter() { return this.demandes.filter(d => d.statut === "nouvelle"); },
    repondues() { return this.demandes.filter(d => d.statut !== "nouvelle"); },
    dossiers() { return (this.demandes, [...db.students]); }
  },
  mounted() { this.lire(); },
  methods: {
    role: r => LIBELLES_ROLES[r], date: d => dateFr(d), nomClasse: s => classe(s),
    async lire() {
      const [p, i] = await Promise.all([
        direction ? sbSite.from("profils").select("*").eq("ecole_id", db.etab.id).neq("role", "eleve").order("nom") : { data: [] },
        sbSite.from("inscriptions").select("*").eq("ecole_id", db.etab.id).order("cree_le", { ascending: false })]);
      this.erreur = (p.error || i.error)?.message || "";
      const { data: { session } } = await sbSite.auth.getSession();
      // On ne modifie ni son propre compte ni le super admin ; seul le super admin gère les administrateurs
      this.comptes = (p.data || []).filter(c => c.id !== session.user.id && c.role !== "super" && (moi.super || c.role !== "admin"));
      this.demandes = (i.data || []).map(d => ({ ...d, inscrit: dejaInscrit(d) }));
    },
    creer() {
      openModal("Créer un compte du personnel", selectField("Rôle", "role", ROLES_PERSONNEL) + champsContact({}), async d => {
        const r = await serveur({ action: "creer", ecole_id: db.etab.id, ...d });
        if (!r) return;
        await this.lire(); showAccount({ matricule: r.identifiant, mdp: r.motDePasse }, "Compte créé", "à la personne");
      }, "Créer le compte");
    },
    modifier(c) {
      openModal("Modifier le compte", champsContact(c), d => this.agir({ action: "modifier", id: c.id, ...d }));
    },
    reinitialiser(c) {
      openModal("Réinitialiser le mot de passe", `<p>Générer un mot de passe temporaire pour ${esc(c.nom)} ? L’ancien ne fonctionnera plus.</p>`, async () => {
        const r = await serveur({ action: "reinitialiser", id: c.id });
        if (r) showAccount({ matricule: r.identifiant, mdp: r.motDePasse }, "Nouveau mot de passe", "à la personne");
      }, "Réinitialiser");
    },
    desactiver(c) {
      const titre = c.desactive ? "Réactiver" : "Désactiver";
      openModal(`${titre} le compte`, `<p>${titre} le compte de ${esc(c.nom)} ?</p>`, () => this.agir({ action: "desactiver", id: c.id }), titre, !c.desactive);
    },
    async agir(body) {
      if (!await serveur(body)) return;
      await this.lire(); toast("Enregistré.");
    },
    inscrire(d) {
      if (!db.classes.length) return toast("Créez d’abord une classe.", true);
      openModal("Inscrire l’élève", `<p>${esc(d.eleve_nom)} ${esc(d.eleve_prenom)}. Classe souhaitée : <b>${esc(d.classe_souhaitee)}</b></p>
        ${selectField("Classe", "cid", [["", "Choisissez la classe"], ...classesTriees().map(c => [c.id, classe(c)])], classesTriees().find(c => c.niveau === d.classe_souhaitee)?.id || "")}`,
        async v => {
          const c = db.classes.find(x => x.id === v.cid);
          if (!c) return toast("Choisissez une classe.", true);
          this.occupe = true; toast("Création en cours…");
          try {
            const r = await serveur({ action: "creer_eleve", ecole_id: db.etab.id, classe_id: c.id, nom: d.eleve_nom.trim(), prenom: d.eleve_prenom.trim(),
              details: { naissance: d.naissance, sexe: d.sexe, ancienne: d.ancienne_ecole, parent: d.parent_nom, tel: d.telephone, docs: [] } });
            if (!r) return;
            await this.repondre(d, "acceptee");
            await charger(); await this.lire();
            showAccount({ matricule: r.identifiant, mdp: r.motDePasse }, "Compte de l’élève créé");
          } finally { this.occupe = false; }
        }, "Accepter et inscrire");
    },
    refuser(d) {
      openModal("Refuser la demande", `<p>Ce motif sera envoyé par email à ${esc(d.parent_nom)}.</p>${field("Motif du refus", "motif", "", "text", 'required minlength="5" maxlength="500"')}`,
        v => this.repondre(d, "refusee", v.motif), "Refuser et envoyer", true);
    },
    async repondre(d, statut, motif = "") {
      const { data, error } = await sbSite.functions.invoke("repondre-demande", { body: { id: d.id, statut, motif } });
      if (error) return toast(await erreurFonction(error), true);
      await this.lire();
      toast(data.avertissement || "Réponse enregistrée et envoyée par email.", !!data.avertissement);
    }
  },
  template: `
    <div class="msg" role="alert">{{ erreur }}</div>
    <template v-if="direction">
      <button class="btn block" @click="creer">Créer un compte du personnel</button>
      <div class="sec"><h2>Comptes du personnel</h2></div>
      <tableau-excel><table><thead><tr><th>Nom</th><th>Identifiant</th><th>Rôle</th><th>Téléphone</th><th>Email</th><th>État</th><th></th></tr></thead><tbody>
      <tr v-for="c in comptes" :key="c.id"><td>{{ c.nom }}</td><td>{{ c.identifiant }}</td><td>{{ role(c.role) }}</td><td>{{ c.telephone }}</td><td>{{ c.email_contact }}</td><td>{{ c.bloque ? 'Bloqué' : c.desactive ? 'Désactivé' : 'Actif' }}</td>
        <td class="act"><button @click="modifier(c)">Modifier</button><button @click="reinitialiser(c)">Réinitialiser</button><button @click="agir({ action: 'bloquer', id: c.id })">{{ c.bloque ? 'Débloquer' : 'Bloquer' }}</button><button v-if="c.role !== 'admin'" @click="agir({ action: 'permission', id: c.id })">{{ c.peut_modifier_notes ? 'Retirer' : 'Accorder' }} correction des notes</button><button @click="desactiver(c)">{{ c.desactive ? 'Réactiver' : 'Désactiver' }}</button></td></tr>
      <tr v-if="!comptes.length"><td colspan="7" class="empty">Aucun compte du personnel.</td></tr></tbody></table></tableau-excel>
    </template>
    <div class="sec"><h2>Inscriptions</h2></div>
    <div class="acts"><button class="btn" :class="{ ghost: vue !== 'demandes' }" @click="vue = 'demandes'">Demandes à consulter ({{ aTraiter.length }})</button>
      <button class="btn" :class="{ ghost: vue !== 'dossiers' }" @click="vue = 'dossiers'">Dossiers créés ({{ dossiers.length }})</button>
      <button class="btn" :class="{ ghost: vue !== 'reponses' }" @click="vue = 'reponses'">Réponses envoyées ({{ repondues.length }})</button></div>
    <template v-if="vue === 'demandes'"><tableau-excel><table><thead><tr><th>Nom</th><th>Prénom</th><th>Sexe</th><th>Naissance</th><th>Classe souhaitée</th><th>Parent</th><th>Téléphone</th><th>Email</th><th>École précédente</th><th></th></tr></thead><tbody>
      <tr v-for="d in aTraiter" :key="d.id"><td>{{ d.eleve_nom }}</td><td>{{ d.eleve_prenom }}</td><td>{{ d.sexe }}</td><td>{{ date(d.naissance) }}</td><td>{{ d.classe_souhaitee }}</td><td>{{ d.parent_nom }}</td><td>{{ d.telephone }}</td><td>{{ d.email }}</td><td>{{ d.ancienne_ecole }}</td>
        <td class="act"><button :disabled="occupe" @click="d.inscrit ? repondre(d, 'acceptee') : inscrire(d)">{{ d.inscrit ? 'Accepter (dossier existant)' : 'Accepter' }}</button><button :disabled="occupe" @click="refuser(d)">Refuser</button></td></tr>
      <tr v-if="!aTraiter.length"><td colspan="10" class="empty">Aucune demande à consulter.</td></tr></tbody></table></tableau-excel></template>
    <template v-if="vue === 'dossiers'"><tableau-excel><table><thead><tr><th>Matricule</th><th>Nom</th><th>Prénom</th><th>Sexe</th><th>Naissance</th><th>Classe</th><th>Parent</th><th>Téléphone</th><th>École précédente</th><th></th></tr></thead><tbody>
      <tr v-for="s in dossiers" :key="s.id"><td>{{ s.matricule }}</td><td>{{ s.nom }}</td><td>{{ s.prenom }}</td><td>{{ s.sexe }}</td><td>{{ date(s.naissance) }}</td><td>{{ nomClasse(s) }}</td><td>{{ s.parent }}</td><td>{{ s.tel }}</td><td>{{ s.ancienne }}</td><td></td></tr>
      <tr v-if="!dossiers.length"><td colspan="10" class="empty">Aucun dossier.</td></tr></tbody></table></tableau-excel></template>
    <template v-if="vue === 'reponses'"><tableau-excel><table><thead><tr><th>Nom</th><th>Prénom</th><th>Parent</th><th>Email</th><th>Décision</th><th>Motif du refus</th><th>Email envoyé</th><th></th></tr></thead><tbody>
      <tr v-for="d in repondues" :key="d.id"><td>{{ d.eleve_nom }}</td><td>{{ d.eleve_prenom }}</td><td>{{ d.parent_nom }}</td><td>{{ d.email }}</td><td>{{ STATUTS[d.statut] }}</td><td>{{ d.motif_refus }}</td><td>{{ d.email_envoye_le ? 'Oui' : 'Non' }}</td>
        <td class="act"><button v-if="d.email && !d.email_envoye_le" @click="repondre(d, d.statut)">Renvoyer l’email</button><button v-if="d.statut === 'acceptee' && !d.inscrit" :disabled="occupe" @click="inscrire(d)">Créer le dossier</button></td></tr>
      <tr v-if="!repondues.length"><td colspan="8" class="empty">Aucune réponse.</td></tr></tbody></table></tableau-excel></template>`
}).mount("#view");
