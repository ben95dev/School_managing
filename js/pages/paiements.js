Auth.guard("paiements");
function render() {
  const list = db.payments.filter(p => p.annee === db.annee).sort((a, b) => b.date.localeCompare(a.date));
  const rows = list.length ? list.map(p => `<tr><td>${dateFr(p.date)}</td><td>${esc(nameOf(p.sid))}</td><td>${fmt(p.montant)}</td><td>${esc(p.mode)}</td><td class="act"><button data-act="del" data-id="${p.id}">Supprimer</button></td></tr>`).join("")
    : `<tr><td colspan="5" class="empty">Aucun paiement enregistré. Utilisez « Enregistrer un paiement ».</td></tr>`;
  $("#view").innerHTML = `<h2>Paiements</h2><p class="sub">Frais de scolarité de l’année ${esc(db.annee)}.</p>
  <div class="toolbar"><button class="btn" data-act="add">Enregistrer un paiement</button></div>
  <div class="scroll"><table><thead><tr><th>Date</th><th>Élève</th><th>Montant</th><th>Mode</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>`;
}
document.addEventListener("click", e => {
  const b = e.target.closest("[data-act]"); if (!b) return;
  if (b.dataset.act === "del") confirmDelete("Supprimer ce paiement ?", () => { db.payments = db.payments.filter(p => p.id !== b.dataset.id); });
  if (b.dataset.act === "add" && !needStudents()) openModal("Enregistrer un paiement",
    `${selectField("Élève", "sid", studentOptions())}${field("Montant (FBu)", "montant", "", "number", 'min="1" step="500" required')}
     ${selectField("Mode de paiement", "mode", ["Espèces", "Virement bancaire", "Mobile money"])}${field("Date", "date", today(), "date", "required")}`,
    d => { db.payments.push({ id: uid(), sid: d.sid, annee: db.annee, montant: Number(d.montant), mode: d.mode, date: d.date }); save(); render(); toast("Paiement enregistré."); });
});
render();
