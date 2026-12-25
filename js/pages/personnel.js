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
  data: () => ({ comptes: [], demandes: [], erreur: "", occupe: false, direction, STATUTS }),
  mounted() { this.lire(); },
  methods: {
    role: r => LIBELLES_ROLES[r], date: d => dateFr(d),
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
            if (d.statut !== "acceptee") await this.repondre(d, "acceptee");
            await charger(); await this.lire();
            showAccount({ matricule: r.identifiant, mdp: r.motDePasse }, "Compte de l’élève créé");
          } finally { this.occupe = false; }
        }, "Accepter et inscrire");
    },
    async repondre(d, statut) {
      const { data, error } = await sbSite.from("inscriptions").update({ statut }).eq("id", d.id).select("id");
      if (error || !data.length) return toast(error?.message || "Vous n’avez pas le droit de faire ce changement.", true);
      await this.lire(); toast("Enregistré.");
    }
  },
  template: `
    <div class="msg" role="alert">{{ erreur }}</div>
    <template v-if="direction">
      <button class="btn block" @click="creer">Créer un compte du personnel</button>
      <div class="sec"><h2>Comptes du personnel</h2></div>
      <div class="fcard" v-for="c in comptes" :key="c.id"><b>{{ c.nom }}</b>
        <p class="muted">{{ c.identifiant }}, {{ role(c.role) }}{{ c.bloque ? ', bloqué' : '' }}{{ c.desactive ? ', désactivé' : '' }}</p>
        <div class="acts"><button class="btn ghost" @click="modifier(c)">Modifier</button>
          <button class="btn ghost" @click="reinitialiser(c)">Réinitialiser</button>
          <button class="btn ghost" @click="agir({ action: 'bloquer', id: c.id })">{{ c.bloque ? 'Débloquer' : 'Bloquer' }}</button>
          <button class="btn ghost" v-if="c.role !== 'admin'" @click="agir({ action: 'permission', id: c.id })">{{ c.peut_modifier_notes ? 'Retirer' : 'Accorder' }} la correction des notes</button>
          <button class="btn danger ghost" @click="desactiver(c)">{{ c.desactive ? 'Réactiver' : 'Désactiver' }}</button></div></div>
      <p class="empty" v-if="!comptes.length">Aucun compte du personnel.</p>
    </template>
    <div class="sec"><h2>Demandes d’inscription</h2></div>
    <div class="fcard" v-for="d in demandes" :key="d.id"><b>{{ d.eleve_nom }} {{ d.eleve_prenom }}</b>
      <p>{{ d.sexe === 'F' ? 'Fille' : 'Garçon' }}, naissance : {{ date(d.naissance) }}. Classe souhaitée : {{ d.classe_souhaitee }}<br>
        Parent : {{ d.parent_nom }}, {{ d.telephone }} {{ d.email }}<br>École précédente : {{ d.ancienne_ecole || '–' }}<br>Statut : <b>{{ STATUTS[d.statut] }}</b></p>
      <p class="ok" v-if="d.inscrit">Dossier de l’élève créé.</p>
      <div class="acts" v-else-if="d.statut !== 'refusee'"><button class="btn" :disabled="occupe" @click="inscrire(d)">{{ d.statut === 'nouvelle' ? 'Accepter' : 'Créer le dossier' }}</button>
        <button class="btn danger ghost" v-if="d.statut === 'nouvelle'" :disabled="occupe" @click="repondre(d, 'refusee')">Refuser</button></div></div>
    <p class="empty" v-if="!demandes.length">Aucune demande.</p>`
}).mount("#view");
