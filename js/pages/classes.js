// La secrétaire crée des classes ; dates, frais existants et suppression restent à l’administrateur
const admin = Auth.guard("classes").role === "admin";
const TUILES = ["#1A4BE0", "#7A3DFF", "#12A58A", "#F08A24"];
const effectif = c => db.students.filter(s => s.statut === "actif" && s.niveau === c.niveau && (s.section || "") === (c.section || "")).length;

let montre = false;
function render() {
  const l = classesTriees();
  $("#view").innerHTML = `${Auth.sousNav("classes")}
  <p class="sub">Les frais de scolarité sont définis par classe : tous les élèves d’une même classe paient le même montant.</p>
  <div class="fcard" style="margin-top:0"><h3>${icon("cal", 20)} Année scolaire ${esc(db.annee)}</h3>
    <p>Du <b>${trimestres()[0].debut.toLocaleDateString("fr-FR")}</b> au <b>${trimestres()[2].fin.toLocaleDateString("fr-FR")}</b></p>
    <ul class="plist">${trimestres().map((t, i) => `<li><div style="flex:1"><b>${t.nom}${trimestreInfo().nom === t.nom && trimestreInfo().statut === "En cours" ? " (en cours)" : ""}</b><small>Du ${t.debut.toLocaleDateString("fr-FR")} au ${t.fin.toLocaleDateString("fr-FR")}</small></div><button type="button" class="btn ghost" data-act="trim" data-n="${i}">Modifier</button></li>`).join("")}</ul></div>
  <button type="button" class="btn block" data-act="nouvelles" style="margin:12px 0">Créer les dates des trimestres</button>
  ${db.trimsSuivants ? `<p class="muted">Dates de ${nextAnnee(db.annee)} enregistrées : du ${dateLong(db.trimsSuivants[0].debut)} au ${dateLong(db.trimsSuivants[2].fin)}.</p>` : ""}
  <div class="fcard"><h3>${icon("cal", 20)} Date limite de paiement</h3>
    <p><b>${dateLong(limitePaiement())}</b></p>
    <button type="button" class="btn block" data-act="limite">Enregistrer la date limite de paiement</button></div>
  <button type="button" class="btn block" data-act="creer" style="margin-top:16px">${icon("plus", 20)} Créer une classe</button>
  <div class="sec"><h2>Liste des classes</h2><span class="pill">${l.length} classe${l.length > 1 ? "s" : ""}</span></div>
  <button type="button" class="btn ghost block" data-act="liste" aria-expanded="${montre}">${montre ? "Masquer la liste" : "Liste des classes"}</button>
  ${!montre ? "" : l.length ? l.map((c, i) => `<button class="row-card" data-act="edit" data-id="${c.id}"><span class="tile" style="background:${TUILES[i % 4]};font-weight:800">${esc(c.niveau)}</span>
    <div><b>${esc(classe(c))}</b><small>Frais : ${c.frais > 0 ? fmt(c.frais, c.devise) + " par an" : "non définis"} • ${effectif(c)} élève${effectif(c) > 1 ? "s" : ""}</small></div>${icon("chev", 18)}</button>`).join("")
    : '<p class="empty">Aucune classe. Créez la première ci-dessus.</p>'}`;
  if (!admin) document.querySelectorAll('#view [data-act="trim"], #view [data-act="nouvelles"], #view [data-act="limite"]').forEach(x => x.remove());
}
function modifier(c) {
  openModal(`Classe ${esc(classe(c))}`,
    `${selectField("Monnaie", "devise", DEVISES, c.devise || "BIF")}${field("Frais de scolarité par année", "frais", c.frais, "number", 'min="0" step="any" required')}
     <p class="muted"><small>Le nouveau montant s’applique à tous les élèves de la classe. Les paiements déjà reçus sont conservés.</small></p>
     <button type="button" class="btn danger ghost block" id="c-del" style="margin-bottom:8px">Supprimer la classe</button>`,
    d => {
      const payes = db.payments.some(p => p.annee === db.annee && byId(p.sid) && classe(byId(p.sid)) === classe(c));
      if (d.devise !== (c.devise || "BIF") && payes) return toast("Monnaie inchangée : des paiements existent déjà cette année.", true);
      c.devise = d.devise; c.frais = Number(d.frais) || 0; journal(`Frais de la classe ${classe(c)} : ${fmt(c.frais, c.devise)}`, "classe"); save(); render(); toast("Frais de la classe mis à jour."); });
  $("#c-del").onclick = () => {
    closeModal();
    if (effectif(c)) return toast(`Impossible : ${effectif(c)} élève(s) sont inscrits dans cette classe.`, true);
    confirmDelete(`Supprimer la classe ${esc(classe(c))} ?`, () => { db.classes = db.classes.filter(x => x.id !== c.id); });
  };
}
function creer() {
  openModal("Créer une classe", `<div class="row">${selectField("Niveau", "niveau", NIVEAUX)}${field("Section", "section", "", "text", 'placeholder="A"')}</div>
    ${selectField("Monnaie", "devise", DEVISES)}${field("Frais de scolarité par année", "frais", "", "number", 'min="0" step="any" required')}`,
    d => {
      const section = d.section.trim();
      if (classeDef(d.niveau, section)) return toast("Cette classe existe déjà.", true);
      db.classes.push({ id: uid(), niveau: d.niveau, section, devise: d.devise, frais: Number(d.frais) || 0 });
      journal(`Classe créée : ${classe({ niveau: d.niveau, section })}`, "classe"); save(); render(); toast("Classe créée.");
    }, "Créer la classe");
}
function modifierTrimestre(n) {
  const iso = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
  const T = trimestres().map(t => ({ nom: t.nom, debut: iso(t.debut), fin: iso(t.fin) }));
  openModal(T[n].nom, `${field("Date de début", "debut", T[n].debut, "date", "required")}${field("Date de fin", "fin", T[n].fin, "date", "required")}${n < 2 ? '<label><input type="checkbox" name="auto" checked> Décaler automatiquement les trimestres suivants (décochez pour les régler vous-même)</label>' : ""}`,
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
document.addEventListener("click", e => {
  if (e.target.closest('[data-act="creer"]')) creer();
  const t = e.target.closest('[data-act="trim"]'); if (t) modifierTrimestre(Number(t.dataset.n));
});
function modifierLimite() {
  openModal("Date limite de paiement", `${field("Date limite", "limite", limitePaiement(), "date", "required")}
    <p class="muted"><small>Après cette date, un élève dont les frais ne sont pas soldés passe de « En attente » à « En retard ».</small></p>`,
    d => { db.limite = d.limite; journal(`Date limite de paiement : ${dateLong(db.limite)}`, "classe"); save(); render(); toast("Date limite enregistrée."); });
}
document.addEventListener("click", e => { if (e.target.closest('[data-act="limite"]')) modifierLimite(); });
document.addEventListener("click", e => { if (e.target.closest('[data-act="liste"]')) { montre = !montre; render(); } });
document.addEventListener("click", e => { const b = e.target.closest('[data-act="edit"]'); if (b && admin) modifier(db.classes.find(c => c.id === b.dataset.id)); });
render();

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
document.addEventListener("click", e => { if (e.target.closest('[data-act="nouvelles"]')) creerTrimestres(); });
