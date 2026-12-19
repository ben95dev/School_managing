if (Auth.user()) location.replace(Auth.home());
document.getElementById("f").addEventListener("submit", e => {
  e.preventDefault();
  const d = Object.fromEntries(new FormData(e.target));
  const err = Auth.login(d.login.trim(), d.mdp);
  if (!err) location.href = Auth.home();
  else document.getElementById("err").textContent = err;
});
