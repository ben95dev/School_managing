document.querySelectorAll("[data-i]").forEach(e => e.innerHTML = icon(e.dataset.i, 20));
if (Auth.user()) location.replace(Auth.home());

let type = "";

// Chaque école a son écran de connexion : le bandeau reprend l’école choisie
function majEcole() {
  const id = $("#etab").value;
  if (id) choisirEcole(id);
  const nom = id ? `${db.etab.nom} • ${db.etab.ville}` : "";
  $("#hnom").textContent = nom; $("#nom-ecole").textContent = nom;
}
const actives = racine.ecoles.filter(d => d.etab.actif);
$("#etab").innerHTML = `<option value="">Choisissez votre école</option>` + actives.map(d => `<option value="${d.etab.id}">${esc(d.etab.nom)} · ${esc(d.etab.ville)}</option>`).join("");
majEcole();
$("#etab").addEventListener("change", majEcole);
const TITRES = { super: "Super admin", admin: "Administrateur", personnel: "Personnel", eleve: "Élève" };
function setType(t) {
  type = t;
  $("#choix").hidden = !!t; $("#f").hidden = !t;
  $("#f").reset(); $("#err").textContent = "";
  if (!t) return;
  $("#titre").textContent = "Connexion " + TITRES[t];
  $("#zone-etab").hidden = t === "super";
  $("#etab").required = t !== "super"; $("#etab").value = ""; majEcole();
  if (t === "super") $("#hnom").textContent = "Réseau des écoles";
}
document.querySelectorAll(".profils button").forEach(b => b.onclick = () => setType(b.dataset.type));
$("#retour").onclick = () => setType("");

$("#eye").onclick = () => { const i = $("#mdp"); i.type = i.type === "password" ? "text" : "password"; };

$("#f").addEventListener("submit", e => {
  e.preventDefault();
  const d = Object.fromEntries(new FormData(e.target)), login = d.login.trim();
  const err = Auth.login(login, d.mdp, type);
  if (err) { $("#err").className = "msg"; $("#err").textContent = err; return; }
  location.href = type === "super" ? "ecoles.html" : Auth.home();
});
