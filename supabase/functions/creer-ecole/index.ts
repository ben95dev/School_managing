import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const rep = (corps: unknown, status = 200) =>
  new Response(JSON.stringify(corps), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  // La clé secrète reste sur le serveur, jamais dans le site
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")!)["default"]);

  // Seul un super admin connecté et actif peut créer une école
  const token = (req.headers.get("Authorization") ?? "").replace("Bearer ", "");
  const { data: { user } } = await admin.auth.getUser(token);
  if (!user) return rep({ erreur: "Connexion requise." }, 401);
  const { data: moi } = await admin.from("profils").select("role, bloque, desactive").eq("id", user.id).single();
  if (moi?.role !== "super" || moi.bloque || moi.desactive) return rep({ erreur: "Réservé au super admin." }, 403);

  const b = await req.json().catch(() => ({}));
  const code = String(b.code ?? "").trim().toUpperCase(), nom = String(b.nom ?? "").trim(), ville = String(b.ville ?? "").trim();
  if (!/^[A-Z0-9]{2,6}$/.test(code) || !nom) return rep({ erreur: "Nom requis, et code de 2 à 6 lettres ou chiffres." }, 400);

  const { data: ecole, error: e1 } = await admin.from("ecoles").insert({ code, nom, ville }).select("id").single();
  if (e1) return rep({ erreur: e1.code === "23505" ? "Ce code est déjà utilisé." : e1.message }, 400);

  const identifiant = `ADM-${code}-001`, email = `${identifiant.toLowerCase()}@ecole.example.com`;
  const motDePasse = "Tmp-" + crypto.randomUUID().slice(0, 13);
  const { data: cree, error: e2 } = await admin.auth.admin.createUser({ email, password: motDePasse, email_confirm: true });
  const { error: e3 } = e2 ? { error: e2 } : await admin.from("profils").insert(
    { id: cree.user!.id, ecole_id: ecole.id, identifiant, nom: "Administrateur", role: "admin", mdp_temporaire: true, modifie_par: user.id });
  if (e3) { // tout ou rien : on annule ce qui vient d'être créé
    if (cree?.user) await admin.auth.admin.deleteUser(cree.user.id);
    await admin.from("ecoles").delete().eq("id", ecole.id);
    return rep({ erreur: "Le compte administrateur n'a pas pu être créé : " + e3.message }, 500);
  }
  return rep({ identifiant, motDePasse });
});
