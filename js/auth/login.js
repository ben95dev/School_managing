document.querySelectorAll("[data-i]").forEach(e => e.innerHTML = icon(e.dataset.i, 20));
if (Auth.user()) location.replace(Auth.home());

const REM = "gestion-scolaire-memoire";
const EXEMPLE = { personnel: "Ex : IB123456", eleve: "Ex : EB123456" };
let type = "personnel";

// Chaque école a son écran de connexion : le bandeau reprend l’école choisie
function majEcole() { choisirEcole($("#etab").value); $("#hnom").textContent = `${db.etab.nom} • ${db.etab.ville}`; }
const actives = racine.ecoles.filter(d => d.etab.actif), courante = db.etab.id;
$("#etab").innerHTML = actives.map(d => `<option value="${d.etab.id}" ${d.etab.id === courante ? "selected" : ""}>${esc(d.etab.nom)} · ${esc(d.etab.ville)}</option>`).join("");
majEcole();
$("#etab").addEventListener("change", majEcole);
function setType(t) {
  type = t;
  document.querySelectorAll(".seg button").forEach(b => b.classList.toggle("on", b.dataset.type === t));
  $("#login").placeholder = EXEMPLE[t];
  $("#err").textContent = "";
}
document.querySelectorAll(".seg button").forEach(b => b.onclick = () => setType(b.dataset.type));
setType("personnel");
try { // « Se souvenir de moi » : on retient l’identifiant, jamais le mot de passe
  const m = JSON.parse(localStorage.getItem(REM));
  if (m) { setType(m.type); $("#login").value = m.login; $("#rem").checked = true; }
} catch (e) {}

const info = t => { $("#err").className = "msg info"; $("#err").textContent = t; };
$("#eye").onclick = () => { const i = $("#mdp"); i.type = i.type === "password" ? "text" : "password"; };
$("#forgot").onclick = e => { e.preventDefault(); info("Contactez la direction de l’établissement : elle peut générer un nouveau mot de passe pour vous."); };
$("#help").onclick = () => info("Besoin d’aide ? Adressez-vous au secrétariat de l’établissement.");
$("#bio").onclick = () => info("La connexion biométrique n’est pas encore disponible dans cette version.");

$("#f").addEventListener("submit", e => {
  e.preventDefault();
  const d = Object.fromEntries(new FormData(e.target)), login = d.login.trim();
  const err = Auth.login(login, d.mdp, type);
  if (err) { $("#err").className = "msg"; $("#err").textContent = err; return; }
  try {
    if ($("#rem").checked) localStorage.setItem(REM, JSON.stringify({ login, type }));
    else localStorage.removeItem(REM);
  } catch (e) {}
  location.href = Auth.home();
});
