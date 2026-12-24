Auth.guard("paiements");
const MODES = [["Banque", "bank"], ["Mobile Money", "phone"], ["Espèces", "money"]], RAPIDES = [25000, 50000, 150000];
let envoi = false;
const idPaiement = uid(); // le même à chaque nouvel essai : pas de doublon
function collecteMois() {
  const m = today().slice(0, 7), [y, mo] = m.split("-").map(Number), prev = mo === 1 ? `${y - 1}-12` : `${y}-${p2(mo - 1)}`;
  const somme = k => db.payments.filter(p => devP(p) === "BIF" && p.date.slice(0, 7) === k).reduce((a, p) => a + p.montant, 0);
  const cur = somme(m), av = somme(prev);
  const texte = total(db.payments.filter(p => p.date.slice(0, 7) === m), x => x.montant, devP);
  return { texte, cur, pct: av > 0 ? Math.round((cur - av) / av * 100) : null };
}
const eleves = actifs(), voulu = new URLSearchParams(location.search).get("sid");
Vue.createApp({
  components: { SousNav },
  data: () => ({ eleves, sid: eleves.some(s => s.id === voulu) ? voulu : eleves[0]?.id, montant: "", mode: "Banque", bord: "", date: today(), heure: maintenant(), erreur: "", occupe: false, MODES, max: today(), c: collecteMois() }),
  computed: {
    s() { return byId(this.sid); }, du() { return due(this.sid); }, dev() { return devDe(this.s); }, symb() { return symbole(this.dev); }, frais() { return fraisDe(this.s); },
    rapides() { return this.dev === "BIF" ? RAPIDES : this.dev === "USD" ? [50, 100, 200] : []; }
  },
  methods: { ...OUTILS,
    async enregistrer() {
      if (envoi) return;
      const s = this.s, montant = Number(this.montant), bord = this.bord.trim();
      if (!(montant > 0)) return this.erreur = "Saisissez un montant supérieur à zéro.";
      if (this.frais > 0 && montant > this.du) return this.erreur = `Le montant dépasse le reste à payer (${fmt(this.du, this.dev)}).`;
      if (this.mode === "Banque" && !bord) return this.erreur = "Le numéro de bordereau est obligatoire pour un paiement par banque.";
      envoi = this.occupe = true; this.erreur = "";
      const { data: p, error } = await sbSite.rpc("enregistrer_paiement", { p_id: idPaiement, p_eleve: s.id, p_montant: montant, p_mode: this.mode,
        p_bordereau: bord, p_date: this.date || today(), p_heure: this.heure || maintenant() });
      if (error) { envoi = this.occupe = false; return this.erreur = "Paiement non confirmé : " + error.message; }
      journal(`Paiement de ${fmt(Number(p.montant), p.devise)} : ${nameOf(s.id)} (${p.recu})`, "paiement");
      save();
      location.href = `recu.html?id=${p.id}&n=1`;
    }
  },
  template: `
    <SousNav page="paiements"></SousNav>
    <p class="empty" v-if="!eleves.length">Ajoutez d’abord un élève pour enregistrer un paiement.</p>
    <template v-else>
    <div class="balance"><div><span class="lb">Solde collecté ce mois</span><b>{{ c.texte }}</b><span class="trend" :class="{ neg: c.pct < 0 }" v-if="c.pct != null">{{ c.pct >= 0 ? '↑' : '↓' }} {{ Math.abs(c.pct) }}% en BIF vs mois précédent</span></div><span class="coins" v-html="ic('money', 38)"></span></div>
    <label class="lbl" for="sid"><span v-html="ic('user', 20)"></span> Élève</label>
    <div class="fld sel"><select id="sid" v-model="sid" @change="montant = ''"><option v-for="e in eleves" :key="e.id" :value="e.id">{{ nom(e) }} — {{ nomClasse(e) }}</option></select></div>
    <div class="row-card" style="cursor:default;margin-top:10px"><span class="ava" :style="{ background: couleur(s) }">{{ sigle(s) }}</span><div><b>{{ nom(s) }}</b><small>{{ nomClasse(s) }} • Matricule : {{ s.matricule }}</small></div>
      <span :class="du > 0 ? 'bad' : 'ok'">{{ frais <= 0 ? 'Frais non définis' : du > 0 ? 'Reste ' + fmt(du, dev) : 'Soldé' }}</span></div>
    <label class="lbl" for="montant"><span v-html="ic('money', 20)"></span> Montant ({{ symb }})</label>
    <div class="fld amount"><input id="montant" v-model="montant" type="number" min="0" step="any" inputmode="numeric" placeholder="0"><span class="dv">{{ symb }}</span></div>
    <div class="quick"><button type="button" class="qb" v-for="v in rapides" :key="v" @click="montant = v">{{ v.toLocaleString('fr-FR') }}</button>
      <button type="button" class="qb" v-if="du > 0 && !rapides.includes(du)" @click="montant = du">Solde : {{ du.toLocaleString('fr-FR') }}</button></div>
    <p class="lbl2">Mode de paiement</p>
    <div class="modes"><button type="button" class="mode" v-for="[m, i] in MODES" :key="m" :class="{ on: m === mode }" @click="mode = m"><span v-html="ic(i, 30)"></span><span>{{ m }}</span></button></div>
    <label class="lbl" for="bord"><span v-html="ic('doc', 20)"></span> Numéro de bordereau <small>{{ mode === 'Banque' ? '(obligatoire)' : '(facultatif)' }}</small></label>
    <div class="fld"><input id="bord" v-model="bord" placeholder="Ex : BORD-2026-0847" autocomplete="off"><span v-html="ic('barcode', 22)"></span></div>
    <div class="datebar"><span v-html="ic('cal', 20)"></span><input v-model="date" type="date" :max="max" aria-label="Date du paiement"><span v-html="ic('clock', 20)"></span><input v-model="heure" type="time" aria-label="Heure du paiement"></div>
    <div class="msg" role="alert">{{ erreur }}</div>
    <button class="btn block" data-act="save" :disabled="occupe" @click="enregistrer"><span v-html="ic('check', 22)"></span> Enregistrer le paiement</button>
    <p class="center"><a href="historique.html">Voir l’historique des paiements ›</a></p></template>`
}).mount("#view");
