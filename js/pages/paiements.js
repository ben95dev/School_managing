Auth.guard("paiements");
const MODES = [["Banque", "bank"], ["Mobile Money", "phone"], ["Espèces", "money"]], RAPIDES = [25000, 50000, 150000];
let mode = "Banque";

function collecteMois() {
  const m = today().slice(0, 7), [y, mo] = m.split("-").map(Number), prev = mo === 1 ? `${y - 1}-12` : `${y}-${p2(mo - 1)}`;
  const somme = k => db.payments.filter(p => devP(p) === "BIF" && p.date.slice(0, 7) === k).reduce((a, p) => a + p.montant, 0);
  const cur = somme(m), av = somme(prev);
  const texte = total(db.payments.filter(p => p.date.slice(0, 7) === m), x => x.montant, devP);
  return { texte, cur, pct: av > 0 ? Math.round((cur - av) / av * 100) : null };
}
function render() {
  const a = actifs();
  if (!a.length) { $("#view").innerHTML = `${Auth.sousNav("paiements")}<p class="empty">Ajoutez d’abord un élève pour enregistrer un paiement.</p>`; return; }
  const c = collecteMois(), sid = new URLSearchParams(location.search).get("sid");
  $("#view").innerHTML = `${Auth.sousNav("paiements")}
  <div class="balance"><div><span class="lb">Solde collecté ce mois</span><b>${c.texte}</b>${c.pct != null ? `<span class="trend ${c.pct < 0 ? "neg" : ""}">${c.pct >= 0 ? "↑" : "↓"} ${Math.abs(c.pct)}% en BIF vs mois précédent</span>` : ""}</div><span class="coins">${icon("money", 38)}</span></div>
  <label class="lbl" for="sid">${icon("user", 20)} Élève</label>
  <div class="fld sel"><select id="sid">${a.map(s => `<option value="${s.id}" ${s.id === sid ? "selected" : ""}>${esc(s.nom)} ${esc(s.prenom)} — ${esc(classe(s))}</option>`).join("")}</select></div>
  <div id="apercu" style="margin-top:10px"></div>
  <label class="lbl" for="montant">${icon("money", 20)} Montant (<span class="dv">BIF</span>)</label>
  <div class="fld amount"><input id="montant" type="number" min="0" step="any" inputmode="numeric" placeholder="0"><span class="dv">BIF</span></div>
  <div class="quick" id="quick"></div>
  <p class="lbl2">Mode de paiement</p>
  <div class="modes">${MODES.map(([m, ic]) => `<button type="button" class="mode ${m === mode ? "on" : ""}" data-mode="${m}">${icon(ic, 30)}<span>${m}</span></button>`).join("")}</div>
  <label class="lbl" for="bord">${icon("doc", 20)} Numéro de bordereau <small id="bordNote"></small></label>
  <div class="fld"><input id="bord" placeholder="Ex : BORD-2026-0847" autocomplete="off">${icon("barcode", 22)}</div>
  <div class="datebar">${icon("cal", 20)}<input id="date" type="date" value="${today()}" max="${today()}" aria-label="Date du paiement">${icon("clock", 20)}<input id="heure" type="time" value="${maintenant()}" aria-label="Heure du paiement"></div>
  <div class="msg" id="msg" role="alert"></div>
  <button class="btn block" data-act="save">${icon("check", 22)} Enregistrer le paiement</button>
  <p class="center"><a href="historique.html">Voir l’historique des paiements ›</a></p>`;
  majApercu(); majMode();
}
function majApercu() {
  const s = byId($("#sid").value), d = due(s.id), nm = `${s.nom} ${s.prenom}`;
  $("#apercu").innerHTML = `<div class="row-card" style="cursor:default"><span class="ava" style="background:${avaColor(nm)}">${esc(initials(nm))}</span>
    <div><b>${esc(nm)}</b><small>${esc(classe(s))} • Matricule : ${esc(s.matricule)}</small></div>
    <span class="${d > 0 ? "bad" : "ok"}">${fraisDe(s) <= 0 ? "Frais non définis" : d > 0 ? `Reste ${fmt(d, devDe(s))}` : "Soldé"}</span></div>`;
  document.querySelectorAll(".dv").forEach(x => x.textContent = symbole(devDe(s)));
  const rapides = devDe(s) === "BIF" ? RAPIDES : devDe(s) === "USD" ? [50, 100, 200] : [];
  $("#quick").innerHTML = rapides.map(v => `<button type="button" class="qb" data-v="${v}">${v.toLocaleString("fr-FR")}</button>`).join("")
    + (d > 0 && !rapides.includes(d) ? `<button type="button" class="qb" data-v="${d}">Solde : ${d.toLocaleString("fr-FR")}</button>` : "");
}
function majMode() {
  document.querySelectorAll(".mode").forEach(b => b.classList.toggle("on", b.dataset.mode === mode));
  $("#bordNote").textContent = mode === "Banque" ? "(obligatoire)" : "(facultatif)";
}
function enregistrer() {
  const s = byId($("#sid").value), montant = Number($("#montant").value), bord = $("#bord").value.trim();
  const err = t => { $("#msg").textContent = t; };
  if (!(montant > 0)) return err("Saisissez un montant supérieur à zéro.");
  if (fraisDe(s) > 0 && montant > due(s.id)) return err(`Le montant dépasse le reste à payer (${fmt(due(s.id), devDe(s))}).`);
  if (mode === "Banque" && !bord) return err("Le numéro de bordereau est obligatoire pour un paiement par banque.");
  const p = newPayment({ sid: s.id, montant, mode, bordereau: bord, date: $("#date").value || today(), heure: $("#heure").value || maintenant() });
  save();
  location.href = `recu.html?id=${p.id}&n=1`;
}
document.addEventListener("click", e => {
  const b = e.target.closest("[data-mode],[data-v],[data-act='save']"); if (!b) return;
  if (b.dataset.mode) { mode = b.dataset.mode; majMode(); }
  else if (b.dataset.v) $("#montant").value = b.dataset.v;
  else enregistrer();
});
document.addEventListener("change", e => { if (e.target.id === "sid") { $("#montant").value = ""; majApercu(); } });
render();
