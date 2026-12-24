Auth.guard("historique");
const ETIQ = { paye: "Payé", attente: "En attente", retard: "En retard", sans: "Sans frais" };
const CLS = { paye: "", attente: "wait", retard: "nb", sans: "off" };

const paiementsDe = id => db.payments.filter(p => p.sid === id && p.annee === db.annee).sort((a, b) => (b.date + b.heure).localeCompare(a.date + a.heure));
const somme = l => total(l, s => due(s.id), devDe);
function detail(id) {
  const s = byId(id), ps = paiementsDe(id), nm = `${s.nom} ${s.prenom}`;
  openModal(esc(nm), `<dl class="fiche"><dt>Frais de l’année</dt><dd>${fraisDe(s) > 0 ? fmt(fraisDe(s), devDe(s)) : "Non définis"}</dd><dt>Déjà payé</dt><dd>${fmt(paid(id), devDe(s))}</dd><dt>Reste à payer</dt><dd class="${due(id) ? "bad" : "ok"}">${fraisDe(s) > 0 ? (due(id) ? fmt(due(id), devDe(s)) : "Soldé") : "–"}</dd></dl>
    <ul class="plist">${ps.length ? ps.map(p => `<li><div><b>${fmt(p.montant, p.devise)}</b><small>${dateLong(p.date)} • ${esc(p.mode)}</small></div><a class="btn ghost" href="recu.html?id=${p.id}">Reçu</a></li>`).join("") : '<li class="muted">Aucun paiement cette année.</li>'}</ul>
    <a class="btn block" href="paiements.html?sid=${id}">${icon("plus", 20)} Nouveau paiement</a>`, null);
}
function rappeler(id) {
  const s = byId(id);
  if (!s.tel) return toast("Aucun numéro de téléphone pour ce parent.", true);
  const msg = `Bonjour, il reste ${fmt(due(id), devDe(s))} à régler pour les frais de scolarité de ${s.prenom} ${s.nom} (${db.etab.nom}). Merci.`;
  location.href = `sms:${s.tel.replace(/\s+/g, "")}?body=${encodeURIComponent(msg)}`;
}
Vue.createApp({
  components: { SousNav },
  data: () => ({ fClasse: "", q: "", onglet: "tous", eleves: actifs(), liste: classes(), limite: dateLong(limitePaiement()), ETIQ, CLS }),
  computed: {
    base() { const q = this.q.toLowerCase(); return this.eleves.filter(s => (!this.fClasse || classe(s) === this.fClasse) && `${s.nom} ${s.prenom} ${s.matricule}`.toLowerCase().includes(q)); },
    groupes() { const g = { tous: this.base, paye: [], attente: [], retard: [], sans: [] }; this.base.forEach(s => g[statutPaiement(s)].push(s)); return g; },
    visibles() { return this.groupes[this.onglet]; }
  },
  methods: { ...OUTILS, detail, rappeler, somme,
    statut: s => statutPaiement(s),
    info: s => { const p = paiementsDe(s.id)[0]; return p ? `Dernier paiement : ${dateLong(p.date)}` : "Aucun paiement"; },
    montant(s) { return fmt(["attente", "retard"].includes(statutPaiement(s)) ? due(s.id) : paid(s.id), devDe(s)); },
    exporter() {
      const c = v => `"${String(v).replace(/"/g, '""')}"`;
      const lignes = this.visibles.map(s => [s.matricule, s.nom, s.prenom, classe(s), devDe(s), fraisDe(s), paid(s.id), due(s.id), ETIQ[statutPaiement(s)]].map(c).join(";"));
      telecharger(`paiements-${db.annee}.csv`, [["Matricule", "Nom", "Prénom", "Classe", "Monnaie", "Frais", "Payé", "Reste", "Statut"].map(c).join(";"), ...lignes].join("\n"));
    }
  },
  template: `
    <SousNav page="historique"></SousNav>
    <div class="search"><span v-html="ic('search', 20)"></span><input type="search" v-model="q" placeholder="Rechercher par nom ou matricule…" aria-label="Rechercher un élève"></div>
    <div class="filters"><div class="fld"><span v-html="ic('users', 18)"></span><select v-model="fClasse" aria-label="Classe"><option value="">Toutes les classes</option><option v-for="c in liste" :key="c">{{ c }}</option></select></div></div>
    <div class="c3"><div class="kpi g"><small>Payé</small><b>{{ groupes.paye.length }}</b>élèves</div><div class="kpi y"><small>En attente</small><b>{{ groupes.attente.length }}</b>{{ somme(groupes.attente) }}</div><div class="kpi r"><small>En retard</small><b>{{ groupes.retard.length }}</b>{{ somme(groupes.retard) }}</div></div>
    <p class="muted"><small>Date limite de paiement : {{ limite }}. Reste à recouvrer : {{ somme([...groupes.attente, ...groupes.retard]) }}.</small></p>
    <div class="sts"><button class="st" v-for="(t, k) in { tous: 'Tous', paye: 'Payé', attente: 'Attente', retard: 'Retard' }" :key="k" :class="{ on: onglet === k }" @click="onglet = k">{{ t }} <i>{{ groupes[k].length }}</i></button></div>
    <div class="row-card" role="button" tabindex="0" v-for="s in visibles" :key="s.id" @click="detail(s.id)" @keydown.enter="detail(s.id)"><span class="ava" :style="{ background: couleur(s) }">{{ sigle(s) }}</span><div><b>{{ nom(s) }}</b><small>{{ nomClasse(s) }} • {{ info(s) }}</small></div>
      <div class="rc-r"><span class="badge" :class="CLS[statut(s)]">{{ ETIQ[statut(s)] }}</span><b>{{ montant(s) }}</b><button class="remind" v-if="['attente', 'retard'].includes(statut(s))" @click.stop="rappeler(s.id)">Rappeler</button></div></div>
    <p class="empty" v-if="!visibles.length">Aucun élève dans cette liste.</p>
    <button class="btn block" @click="exporter"><span v-html="ic('download', 22)"></span> Exporter la liste</button>`
}).mount("#view");
