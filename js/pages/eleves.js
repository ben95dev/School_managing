Auth.guard("eleves");
const qc = new URLSearchParams(location.search).get("c");
let fClasse = qc && classes().includes(qc) ? qc : "", fQuery = "", montre = false;
const zone = () => montre ? liste() : "";

function filtres() {
  const q = fQuery.toLowerCase();
  return db.students.filter(s =>
    (fClasse === "__dip" ? s.statut !== "actif" : s.statut === "actif" && (!fClasse || classe(s) === fClasse)) &&
    `${s.nom} ${s.prenom} ${s.matricule}`.toLowerCase().includes(q));
}
function badgeEleve(s) {
  if (s.statut !== "actif") return `<span class="badge off">Diplômé</span>`;
  const st = Auth.can("paiements") ? statutPaiement(s) : "sans";
  return `<span class="badge ${{ paye: "", attente: "wait", retard: "nb", sans: "" }[st]}">${{ paye: "Payé", attente: "En attente", retard: "En retard", sans: "Inscrit" }[st]}</span>`;
}
function liste() {
  const l = filtres();
  if (!l.length) return `<p class="empty">Aucun élève trouvé. Ajoutez le premier avec « Ajouter un élève ».</p>`;
  return l.map(s => {
    const on = s.statut === "actif", nm = `${s.nom} ${s.prenom}`;
    return `<button class="row-card stu" data-act="fiche" data-id="${s.id}"><span class="ava" style="background:${avaColor(nm)}">${s.photo ? `<img src="${esc(s.photo)}" alt="">` : esc(initials(nm))}</span>
      <div><b>${esc(nm)}</b><small>${icon("cap", 15)} ${on ? esc(classe(s)) : "Diplômé"} • Matricule : ${esc(s.matricule)}</small></div>
      ${badgeEleve(s)}${icon("chev", 18)}</button>`;
  }).join("");
}
function render() {
  const chip = (c, label, ic = "") => `<button class="chip ${fClasse === c ? "on" : ""}" data-act="chip" data-c="${esc(c)}">${ic}${label}</button>`;
  $("#view").innerHTML = `${Auth.sousNav("eleves")}<div class="search">${icon("search", 20)}<input id="q" type="search" placeholder="Rechercher par nom ou matricule…" value="${esc(fQuery)}" aria-label="Rechercher un élève"></div>
  <div class="chips">${chip("", "Tous", icon("users", 18))}${classes().map(c => chip(c, esc(c))).join("")}${chip("__dip", "Diplômés")}</div>
  <div class="counters"><div><b>${actifs().length}</b><small>Élèves</small></div><div><b>${classes().length}</b><small>Classes</small></div>
    <div><b>${fClasse === "__dip" ? "Diplômés" : esc(fClasse) || "Toutes"}</b><small>Classe sélectionnée</small></div></div>
  <button class="btn ghost block" data-act="liste" aria-expanded="${montre}">${montre ? "Masquer la liste" : "Liste des élèves"}</button>
  <div id="list">${zone()}</div>
  <button class="btn block" data-act="add">${icon("plus", 20)} Ajouter un élève</button>`;
}
function fiche(s) {
  const on = s.statut === "actif", a = avg(s.id), d = due(s.id);
  openModal(esc(`${s.nom} ${s.prenom}`), `<dl class="fiche">
    <dt>Matricule</dt><dd>${esc(s.matricule)}</dd><dt>Classe</dt><dd>${on ? esc(classe(s)) : `Diplômé (${esc(s.sortie)})`}</dd>
    <dt>Né(e) le</dt><dd>${dateFr(s.naissance) || "–"} ${esc(s.lieu)}</dd><dt>Adresse</dt><dd>${esc(s.adresse) || "–"}</dd><dt>École précédente</dt><dd>${esc(s.ancienne) || "–"}</dd><dt>Documents manquants</dt><dd>${esc(DOCUMENTS.filter(x => !(s.docs || []).includes(x)).join(", ")) || "Aucun"}</dd><dt>Parent</dt><dd>${esc(s.parent) || "–"}</dd><dt>Téléphone</dt><dd>${esc(s.tel) || "–"}</dd>
    <dt>Moyenne</dt><dd>${on && a != null ? a.toFixed(2) + " / 20" : "–"}</dd><dt>Frais de l’année</dt><dd>${on ? (fraisDe(s) > 0 ? fmt(fraisDe(s), devDe(s)) : "Non définis") : "–"}</dd><dt>Solde</dt><dd>${!on ? "–" : d ? fmt(d, devDe(s)) : "Soldé"}</dd></dl>
    <div class="acts"><button type="button" class="btn ghost" id="f-edit">Modifier</button>${on ? '<button type="button" class="btn ghost" id="f-pwd">Réinitialiser les identifiants</button>' : ""}${Auth.user().role === "admin" ? `<button type="button" class="btn ghost" id="f-bloc">${s.bloque ? "Débloquer" : "Bloquer"}</button>` : ""}<button type="button" class="btn danger ghost" id="f-del">Supprimer</button></div>`, null);
  $("#f-edit").onclick = () => { closeModal(); form(s); };
  if (on) $("#f-pwd").onclick = () => { closeModal(); nouveauMdp(s.id); };
  if ($("#f-bloc")) $("#f-bloc").onclick = () => { closeModal(); s.bloque = !s.bloque; journal(`Compte ${s.bloque ? "bloqué" : "débloqué"} : ${nameOf(s.id)}`, "eleve"); save(); render(); toast(s.bloque ? "Compte bloqué." : "Compte débloqué."); };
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
     <p><b>Documents reçus</b></p>${DOCUMENTS.map((x, i) => `<label><input type="checkbox" name="doc${i}" ${(s.docs || []).includes(x) ? "checked" : ""}> ${x}</label>`).join("")}
     ${field("Nom du parent", "parent", s.parent)}${field("Téléphone", "tel", s.tel, "tel")}
     <p class="muted"><small>Les frais de scolarité sont ceux de la classe choisie.</small></p>`,
    d => {
      const c = db.classes.find(x => x.id === d.cid); d.niveau = c.niveau; d.section = c.section; delete d.cid;
      d.docs = DOCUMENTS.filter((x, i) => d["doc" + i]); DOCUMENTS.forEach((x, i) => delete d["doc" + i]);
      if (edit && (c.devise || "BIF") !== devDe(s) && db.payments.some(p => p.sid === s.id && p.annee === db.annee)) return toast("Impossible : cet élève a déjà payé dans une autre monnaie.", true);
      if (edit) { Object.assign(s, d); save(); render(); toast("Élève modifié."); }
      else { const n = newStudent(d); save(); render(); showAccount(n, "Compte de l’élève créé"); }
    });
}
function nouveauMdp(id) {
  openModal("Nouveau mot de passe", `<p>Générer un nouveau mot de passe pour ${esc(nameOf(id))} ? L’ancien ne fonctionnera plus.</p>`,
    () => { const s = byId(id); s.mdp = randomPwd(); s.mdpTemp = true; journal(`Identifiants réinitialisés : ${nameOf(s.id)}`, "eleve"); save(); showAccount(s, "Nouveau mot de passe"); }, "Générer");
}
function supprimer(id) {
  confirmDelete(`Supprimer ${esc(nameOf(id))}, son compte, ses notes, ses bulletins et ses paiements ?`, () => {
    journal(`Élève supprimé : ${nameOf(id)}`, "eleve");
    db.students = db.students.filter(s => s.id !== id);
    ["grades", "payments", "bulletins"].forEach(k => db[k] = db[k].filter(x => x.sid !== id));
  });
}
document.addEventListener("click", e => {
  const b = e.target.closest("[data-act]"); if (!b) return;
  const a = b.dataset.act;
  if (a === "add") form();
  if (a === "fiche") fiche(byId(b.dataset.id));
  if (a === "chip") { fClasse = b.dataset.c; render(); }
  if (a === "liste") { montre = !montre; if (!montre) { fClasse = ""; fQuery = ""; } render(); }
  if (a === "all") { e.preventDefault(); fClasse = ""; fQuery = ""; render(); }
});
document.addEventListener("input", e => { if (e.target.id === "q") { fQuery = e.target.value; $("#list").innerHTML = zone(); } });
render();
