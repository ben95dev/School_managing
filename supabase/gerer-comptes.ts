import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const rep = (corps: unknown, status = 200) =>
  new Response(JSON.stringify(corps), { status, headers: { ...cors, "Content-Type": "application/json" } });
const temporaire = () => "Tmp-" + crypto.randomUUID().slice(0, 13);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")!)["default"]);
  const token = (req.headers.get("Authorization") ?? "").replace("Bearer ", "");
  const { data: { user } } = await admin.auth.getUser(token);
  if (!user) return rep({ erreur: "Connexion requise." }, 401);
  const { data: moi } = await admin.from("profils").select("*").eq("id", user.id).single();
  if (!moi || moi.bloque || moi.desactive) return rep({ erreur: "Accès refusé." }, 403);
  const b = await req.json().catch(() => ({}));
  if (b.action === "mon_mdp") {
    if (String(b.motDePasse ?? "").length < 8 || String(b.motDePasse).startsWith("Tmp-")) return rep({ erreur: "Choisissez un mot de passe personnel de 8 caractères au moins." }, 400);
    const { error } = await admin.auth.admin.updateUserById(user.id, { password: b.motDePasse });
    if (error) return rep({ erreur: error.message }, 400);
    const { error: e2 } = await admin.from("profils").update({ mdp_temporaire: false }).eq("id", user.id);
    return e2 ? rep({ erreur: e2.message }, 400) : rep({ ok: true });
  }
  const chef = moi.role === "super" || moi.role === "admin";
  if (!chef && moi.role !== "secretaire") return rep({ erreur: "Accès refusé." }, 403);

  if (moi.mdp_temporaire) return rep({ erreur: "Changez d’abord votre mot de passe temporaire." }, 403);
  const nom = String(b.nom ?? "").trim();
  const contacts = { telephone: String(b.telephone ?? "").trim(), email_contact: String(b.email_contact ?? "").trim() };

  if (b.action === "creer") {
    const roles = ["secretaire", "comptable", "enseignant", ...(moi.role === "super" ? ["admin"] : [])];
    const ecole_id = moi.role === "super" ? b.ecole_id : moi.ecole_id;
    if (!chef || !roles.includes(b.role) || !nom || !ecole_id) return rep({ erreur: "Création non autorisée ou incomplète." }, 400);
    const identifiant = "IB" + (100000 + crypto.getRandomValues(new Uint32Array(1))[0] % 900000);
    const motDePasse = temporaire();
    const { data, error } = await admin.auth.admin.createUser(
      { email: `${identifiant.toLowerCase()}@ecole.example.com`, password: motDePasse, email_confirm: true });
    if (error) return rep({ erreur: error.message }, 400);
    const { error: e2 } = await admin.from("profils").insert(
      { id: data.user.id, ecole_id, identifiant, nom, role: b.role, mdp_temporaire: true, ...contacts });
    if (e2) { await admin.auth.admin.deleteUser(data.user.id); return rep({ erreur: e2.message }, 400); }
    return rep({ identifiant, motDePasse });
  }

  // Élèves : la direction et le secrétariat créent le dossier et le compte ; seule la direction supprime
  if (b.action === "creer_eleve") {
    const ecole_id = moi.role === "super" ? b.ecole_id : moi.ecole_id;
    const prenom = String(b.prenom ?? "").trim();
    if (!nom || !prenom || !ecole_id || !b.classe_id) return rep({ erreur: "Nom, prénom et classe requis." }, 400);
    const { data: matricule, error: e0 } = await admin.rpc("prochain_matricule", { e: ecole_id });
    if (e0 || !matricule) return rep({ erreur: e0?.message ?? "École introuvable." }, 400);
    const motDePasse = temporaire();
    const { data, error } = await admin.auth.admin.createUser(
      { email: `${matricule.toLowerCase()}@ecole.example.com`, password: motDePasse, email_confirm: true });
    if (error) return rep({ erreur: error.message }, 400);
    let { error: e1 } = await admin.from("profils").insert(
      { id: data.user.id, ecole_id, identifiant: matricule, nom: `${prenom} ${nom}`, role: "eleve", mdp_temporaire: true });
    if (!e1) ({ error: e1 } = await admin.from("eleves").insert(
      { ecole_id, classe_id: b.classe_id, profil_id: data.user.id, matricule, nom, prenom, details: b.details ?? {} }));
    if (e1) { await admin.auth.admin.deleteUser(data.user.id); return rep({ erreur: e1.message }, 400); }
    return rep({ identifiant: matricule, motDePasse });
  }
  if (b.action === "supprimer_eleve") {
    const { data: el } = await admin.from("eleves").select("id, ecole_id, profil_id").eq("id", b.id).single();
    if (!chef || !el || (moi.role !== "super" && el.ecole_id !== moi.ecole_id)) return rep({ erreur: "Suppression réservée à l’administrateur." }, 403);
    const { error } = await admin.from("eleves").delete().eq("id", el.id);
    if (error) return rep({ erreur: error.message }, 400);
    if (el.profil_id) await admin.auth.admin.deleteUser(el.profil_id);
    return rep({ ok: true });
  }

  // Actions sur un compte existant : jamais le sien, et seulement dans son école
  const { data: c } = await admin.from("profils").select("*").eq("id", b.id).single();
  if (!c || c.id === moi.id || c.role === "super") return rep({ erreur: "Compte non modifiable." }, 403);
  if (moi.role !== "super" && (c.ecole_id !== moi.ecole_id || c.role === "admin")) return rep({ erreur: "Compte non autorisé." }, 403);
  if (!chef && !(c.role === "eleve" && b.action === "reinitialiser")) return rep({ erreur: "La secrétaire réinitialise seulement les élèves." }, 403);

  if (b.action === "reinitialiser") {
    const motDePasse = temporaire();
    const { error } = await admin.auth.admin.updateUserById(c.id, { password: motDePasse });
    if (error) return rep({ erreur: error.message }, 400);
    const { error: e2 } = await admin.from("profils").update({ mdp_temporaire: true }).eq("id", c.id);
    return e2 ? rep({ erreur: e2.message }, 400) : rep({ identifiant: c.identifiant, motDePasse });
  }
  const changements: Record<string, unknown> | null =
    b.action === "modifier" && nom ? { nom, ...contacts }
    : b.action === "bloquer" ? { bloque: !c.bloque }
    : b.action === "permission" && !["admin", "eleve"].includes(c.role) ? { peut_modifier_notes: !c.peut_modifier_notes }
    : b.action === "desactiver" ? { desactive: !c.desactive, peut_modifier_notes: false }
    : null;
  if (!changements) return rep({ erreur: "Action inconnue." }, 400);
  const { error } = await admin.from("profils").update(changements).eq("id", c.id);
  return error ? rep({ erreur: error.message }, 400) : rep({ ok: true });
});