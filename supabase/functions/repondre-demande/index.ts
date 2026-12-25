// Accepte ou refuse une demande d'inscription et prévient le demandeur par Gmail
import { createClient } from "npm:@supabase/supabase-js@2";
import nodemailer from "npm:nodemailer@6.9.16";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const rep = (corps: unknown, status = 200) =>
  new Response(JSON.stringify(corps), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const url = Deno.env.get("SUPABASE_URL")!;
  const admin = createClient(url, JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")!)["default"]);
  const jeton = req.headers.get("Authorization") ?? "";
  const { data: { user } } = await admin.auth.getUser(jeton.replace("Bearer ", ""));
  if (!user) return rep({ erreur: "Connexion requise." }, 401);
  const { data: moi } = await admin.from("profils").select("bloque, desactive").eq("id", user.id).single();
  if (!moi || moi.bloque || moi.desactive) return rep({ erreur: "Accès refusé." }, 403);

  // Client avec les droits de l'utilisateur : seules la direction et la secrétaire de l'école voient la demande
  const sb = createClient(url, req.headers.get("apikey")!, { global: { headers: { Authorization: jeton } } });
  const b = await req.json().catch(() => ({}));
  const motif = String(b.motif ?? "").trim().slice(0, 500);
  if (!["acceptee", "refusee"].includes(b.statut)) return rep({ erreur: "Décision invalide." }, 400);
  const { data: d } = await sb.from("inscriptions").select("*, ecoles(nom)").eq("id", b.id).maybeSingle();
  if (!d) return rep({ erreur: "Demande introuvable ou accès refusé." }, 404);
  if (d.statut !== "nouvelle" && d.statut !== b.statut) return rep({ erreur: "Cette demande a déjà reçu une autre réponse." }, 409);

  if (d.statut === "nouvelle") {
    if (b.statut === "refusee" && motif.length < 5) return rep({ erreur: "Écrivez le motif du refus." }, 400);
    const { data, error } = await sb.from("inscriptions")
      .update({ statut: b.statut, motif_refus: b.statut === "refusee" ? motif : "", repondu_le: new Date().toISOString() })
      .eq("id", d.id).eq("statut", "nouvelle").select("motif_refus");
    if (error || !data.length) return rep({ erreur: error?.message ?? "La demande n’a pas été modifiée." }, 403);
    d.motif_refus = data[0].motif_refus;
  }
  if (d.email_envoye_le) return rep({ ok: true });
  if (!d.email) return rep({ ok: true, avertissement: "Aucun email : prévenez le parent par téléphone au " + d.telephone + "." });

  const compte = Deno.env.get("GMAIL_USER"), mdp = Deno.env.get("GMAIL_APP_PASSWORD");
  const eleve = `${d.eleve_prenom} ${d.eleve_nom}`, ecole = d.ecoles?.nom ?? "L’école";
  const corps = b.statut === "acceptee"
    ? `Nous avons le plaisir de vous informer que la demande d’inscription de ${eleve} en ${d.classe_souhaitee} est ACCEPTÉE.\n\nVeuillez vous présenter à l’école avec les documents demandés.`
    : `Nous vous informons que la demande d’inscription de ${eleve} en ${d.classe_souhaitee} est REFUSÉE.\n\nMotif du refus : ${d.motif_refus}\n\nVeuillez corriger ce point avant de faire une nouvelle demande.`;
  try {
    if (!compte || !mdp) throw new Error("secrets GMAIL_USER et GMAIL_APP_PASSWORD absents");
    await nodemailer.createTransport({ host: "smtp.gmail.com", port: 465, secure: true, auth: { user: compte, pass: mdp } })
      .sendMail({
        from: { name: ecole, address: compte }, to: d.email,
        subject: `${ecole} : demande ${b.statut === "acceptee" ? "acceptée" : "refusée"}`,
        text: `Bonjour ${d.parent_nom},\n\n${corps}\n\nCordialement,\n${ecole}`,
      });
  } catch (e) {
    console.error(e);
    return rep({ ok: true, avertissement: "Réponse enregistrée, mais l’email n’est pas parti. Utilisez « Renvoyer l’email »." });
  }
  await admin.from("inscriptions").update({ email_envoye_le: new Date().toISOString() }).eq("id", d.id);
  return rep({ ok: true });
});
