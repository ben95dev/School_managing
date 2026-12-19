Auth.guard("classes");
const TUILES = ["#1A4BE0", "#7A3DFF", "#12A58A", "#F08A24"];
const effectif = c => db.students.filter(s => s.statut === "actif" && s.niveau === c.niveau && (s.section || "") === (c.section || "")).length;

function render() {
  const l = classesTriees();
  $("#view").innerHTML = `${Auth.sousNav("classes")}
  <p class="sub">Les frais de scolarité sont définis par classe : tous les élèves d’une même classe paient le même montant.</p>
  <form class="fcard" id="lf" style="margin-top:0"><h3>${icon("cal", 20)} Date limite de paiement</h3>
    <p class="muted"><small>Après cette date, un élève dont les frais ne sont pas soldés passe de « En attente » à « En retard ».</small></p>
    <div class="fld"><input type="date" name="limite" value="${limitePaiement()}" required aria-label="Date limite de paiement"></div>
    <button class="btn block" style="margin-top:10px">Enregistrer la date</button></form>
  <form class="fcard" id="nf"><h3>${icon("book", 20)} Créer une classe</h3>
    <div class="row">${selectField("Niveau", "niveau", NIVEAUX)}${field("Section", "section", "", "text", 'placeholder="A"')}</div>
    ${field("Frais de scolarité par année (BIF)", "frais", "", "number", 'min="0" step="1000" required')}
    <button class="btn block">${icon("plus", 20)} Créer la classe</button></form>
  <div class="sec"><h2>Liste des classes</h2><span class="pill">${l.length} classe${l.length > 1 ? "s" : ""}</span></div>
  ${l.length ? l.map((c, i) => `<button class="row-card" data-act="edit" data-id="${c.id}"><span class="tile" style="background:${TUILES[i % 4]};font-weight:800">${esc(c.niveau)}</span>
    <div><b>${esc(classe(c))}</b><small>Frais : ${c.frais > 0 ? fmt(c.frais) + " par an" : "non définis"} • ${effectif(c)} élève${effectif(c) > 1 ? "s" : ""}</small></div>${icon("chev", 18)}</button>`).join("")
    : '<p class="empty">Aucune classe. Créez la première ci-dessus.</p>'}`;
}
function modifier(c) {
  openModal(`Classe ${esc(classe(c))}`,
    `${field("Frais de scolarité par année (BIF)", "frais", c.frais, "number", 'min="0" step="1000" required')}
     <p class="muted"><small>Le nouveau montant s’applique à tous les élèves de la classe. Les paiements déjà reçus sont conservés.</small></p>
     <button type="button" class="btn danger ghost block" id="c-del" style="margin-bottom:8px">Supprimer la classe</button>`,
    d => { c.frais = Number(d.frais) || 0; journal(`Frais de la classe ${classe(c)} : ${fmt(c.frais)}`, "classe"); save(); render(); toast("Frais de la classe mis à jour."); });
  $("#c-del").onclick = () => {
    closeModal();
    if (effectif(c)) return toast(`Impossible : ${effectif(c)} élève(s) sont inscrits dans cette classe.`, true);
    confirmDelete(`Supprimer la classe ${esc(classe(c))} ?`, () => { db.classes = db.classes.filter(x => x.id !== c.id); });
  };
}
document.addEventListener("submit", e => {
  if (e.target.id !== "nf") return;
  e.preventDefault();
  const d = Object.fromEntries(new FormData(e.target)), section = d.section.trim();
  if (classeDef(d.niveau, section)) return toast("Cette classe existe déjà.", true);
  db.classes.push({ id: uid(), niveau: d.niveau, section, frais: Number(d.frais) || 0 });
  journal(`Classe créée : ${classe({ niveau: d.niveau, section })}`, "classe"); save(); render(); toast("Classe créée.");
});
document.addEventListener("submit", e => {
  if (e.target.id !== "lf") return;
  e.preventDefault();
  db.limite = new FormData(e.target).get("limite");
  journal(`Date limite de paiement : ${dateLong(db.limite)}`, "classe"); save(); render(); toast("Date limite enregistrée.");
});
document.addEventListener("click", e => { const b = e.target.closest('[data-act="edit"]'); if (b) modifier(db.classes.find(c => c.id === b.dataset.id)); });
render();
