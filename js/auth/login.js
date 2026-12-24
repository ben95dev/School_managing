// Page de connexion en Vue 3
if (Auth.user()) location.replace(Auth.home());

const TITRES = { super: "Super admin", admin: "Administrateur", personnel: "Personnel", eleve: "Élève" };
let profil = null; // profil Supabase en cours de connexion

Vue.createApp({
  data: () => ({ etape: "choix", type: "", ecoles: [], etab: "", login: "", mdp: "", voir: false, erreur: "", a: "", b: "", erreur2: "", occupe: false, TITRES,
    profils: [["super", "lock"], ["admin", "id"], ["personnel", "users"], ["eleve", "cap"]] }),
  computed: {
    nomEcole() { const e = this.ecoles.find(x => x.id === this.etab); return e ? `${e.nom} • ${e.ville}` : ""; },
    bandeau() { return this.type === "super" ? "Réseau des écoles" : this.nomEcole; }
  },
  watch: { bandeau(t) { document.getElementById("hnom").textContent = t; } },
  async mounted() {
    if (!sbSite) return;
    const { data } = await sbSite.from("ecoles").select("id, nom, ville").eq("actif", true).order("nom");
    this.ecoles = data || [];
  },
  methods: {
    icone: (nom, taille = 20) => icon(nom, taille),
    choisir(t) { profil = null; Object.assign(this, { type: t, etape: t ? "connexion" : "choix", etab: "", login: "", mdp: "", erreur: "", voir: false }); },
    async entrer() {
      await ouvrirSession(profil);
      location.href = this.type === "super" ? "ecoles.html" : Auth.home();
    },
    async refuser(message) { await sbSite.auth.signOut({ scope: "local" }); profil = null; this.erreur = message; },
    async connecter() {
      this.erreur = "";
      if (!sbSite) return this.erreur = "Connexion Internet nécessaire. Actualisez la page.";
      this.occupe = true;
      try {
        const { error } = await sbSite.auth.signInWithPassword({ email: emailDe(this.login.trim()), password: this.mdp });
        if (error) return this.erreur = error.message === "Invalid login credentials" ? "Identifiant ou mot de passe incorrect." : "Connexion impossible : " + error.message;
        profil = await monProfil();
        if (!profil) return await this.refuser("Aucun profil pour ce compte.");
        if (profil.bloque || profil.desactive) return await this.refuser("Ce compte est bloqué ou désactivé. Contactez l’administrateur.");
        const attendu = ["super", "admin", "eleve"].includes(profil.role) ? profil.role : "personnel";
        if (attendu !== this.type) return await this.refuser("Ce compte ne correspond pas à ce profil. Revenez choisir le bon bouton.");
        if (this.type !== "super" && profil.ecole_id !== this.etab) return await this.refuser("Ce compte n’appartient pas à cette école.");
        if (profil.mdp_temporaire) { this.etape = "nouveau"; return; }
        await this.entrer();
      } catch (e) { this.erreur = "Connexion impossible : " + e.message; }
      finally { this.occupe = false; }
    },
    // Mot de passe temporaire : la personne choisit le sien avant d'entrer
    async changer() {
      if (this.a !== this.b) return this.erreur2 = "Les deux mots de passe sont différents.";
      const { data: { session } } = await sbSite.auth.getSession();
      const { error } = await sbSite.functions.invoke("gerer-comptes", { body: { action: "mon_mdp", motDePasse: this.a } });
      if (error) return this.erreur2 = await erreurFonction(error);
      const r = await sbSite.auth.signInWithPassword({ email: session.user.email, password: this.a });
      if (r.error) return this.erreur2 = r.error.message;
      profil.mdp_temporaire = false;
      await this.entrer();
    }
  },
  template: `
    <div id="choix" v-if="etape === 'choix'">
      <a class="btn block" href="inscription.html" style="margin-bottom:16px">Inscription d’un élève</a>
      <h2>Qui êtes-vous ?</h2><p class="muted">Choisissez votre espace.</p>
      <div class="profils"><button type="button" v-for="[t, ic] in profils" :key="t" :data-type="t" @click="choisir(t)"><i v-html="icone(ic)"></i><b>{{ t === 'admin' ? 'Admin' : TITRES[t] }}</b></button></div>
    </div>
    <form id="f" v-else-if="etape === 'connexion'" @submit.prevent="connecter">
      <button type="button" class="retour" id="retour" @click="choisir('')">Changer de profil</button>
      <h2>Connexion {{ TITRES[type] }}</h2>
      <div v-if="type !== 'super'"><label for="etab">Choisir l’établissement</label>
        <div class="fld"><i v-html="icone('cap')"></i><select id="etab" v-model="etab" required><option value="">Choisissez votre école</option><option v-for="e in ecoles" :key="e.id" :value="e.id">{{ e.nom }} · {{ e.ville }}</option></select></div></div>
      <p id="nom-ecole" role="status">{{ type === 'super' ? '' : nomEcole }}</p>
      <label for="login">Identifiant</label>
      <div class="fld"><i v-html="icone('id')"></i><input id="login" v-model="login" autocomplete="username" required></div>
      <label for="mdp">Mot de passe</label>
      <div class="fld"><i v-html="icone('lock')"></i><input id="mdp" v-model="mdp" :type="voir ? 'text' : 'password'" autocomplete="current-password" required><button type="button" id="eye" aria-label="Afficher ou masquer le mot de passe" @click="voir = !voir"><i v-html="icone('eye')"></i></button></div>
      <p class="muted">Mot de passe oublié ? Contactez votre administrateur.</p>
      <div class="msg" role="alert" id="err">{{ erreur }}</div>
      <button class="btn block" :disabled="occupe">Se connecter</button>
    </form>
    <form id="nouveau" v-else @submit.prevent="changer">
      <h2>Choisissez votre mot de passe</h2>
      <label for="a">Nouveau mot de passe (8 caractères minimum)</label>
      <div class="fld"><input id="a" v-model="a" type="password" minlength="8" autocomplete="new-password" required></div>
      <label for="b">Confirmez le mot de passe</label>
      <div class="fld"><input id="b" v-model="b" type="password" minlength="8" autocomplete="new-password" required></div>
      <div class="msg" role="alert">{{ erreur2 }}</div>
      <button class="btn block">Enregistrer</button>
    </form>
    <p class="center"><a href="en-ligne.html">Administration en ligne (nouvelle version)</a></p>
    <p class="foot">© 2026 School Management</p>`
}).mount("#app");
