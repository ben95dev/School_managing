// Sauvegarde de la base (offre gratuite). Il faut Node.js et Docker Desktop ouvert.
// Lancer : node outils/sauvegarder.mjs
import { execSync } from "node:child_process";
import { mkdirSync, statSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { join, resolve } from "node:path";

const rl = createInterface({ input: process.stdin, output: process.stdout });
const url = (process.env.SUPABASE_DB_URL || await rl.question("Chaîne de connexion (Supabase > Connect > Session pooler), mot de passe inclus : ")).trim();
const cle = (process.env.SUPABASE_SECRET_KEY || await rl.question("Clé secrète (Supabase > Settings > API Keys, commence par sb_secret_) : ")).trim();
rl.close();
if (!/^postgres(ql)?:\/\/[^"\s]+$/.test(url)) { console.error("Chaîne de connexion invalide."); process.exit(1); }

// Hors du projet : ces fichiers contiennent les données des élèves et ne doivent jamais aller sur GitHub
const dossier = resolve("..", "sauvegardes-ecole", new Date().toISOString().slice(0, 16).replace(/[T:]/g, "-"));
mkdirSync(dossier, { recursive: true });
try {
  for (const [nom, options] of [["roles.sql", "--role-only"], ["schema.sql", ""], ["data.sql", "--use-copy --data-only"]]) {
    const fichier = join(dossier, nom);
    execSync(`npx --yes supabase db dump --db-url "${url}" -f "${fichier}" ${options}`, { stdio: ["ignore", "inherit", "inherit"] });
    if (!statSync(fichier).size) throw new Error(nom + " est vide");
  }
  await copierPhotos("");
  console.log("Sauvegarde terminée : " + dossier);
} catch (e) {
  console.error("La sauvegarde a ÉCHOUÉ (" + String(e.message).replace(url, "…") + "). Vérifiez Docker, le mot de passe et la clé secrète.");
  process.exit(1);
}

// Les fichiers de Storage ne sont pas dans la base : on les télécharge à part
async function copierPhotos(prefixe) {
  const base = "https://enzenritxxlresbbmxuq.supabase.co/storage/v1/object";
  const entetes = { apikey: cle, Authorization: "Bearer " + cle, "Content-Type": "application/json" };
  const lire = async (chemin, options) => {
    const r = await fetch(base + chemin, { headers: entetes, ...options });
    if (!r.ok) throw new Error("photos : erreur " + r.status);
    return r;
  };
  for (let offset = 0; ; offset += 100) {
    const liste = await (await lire("/list/photos", { method: "POST", body: JSON.stringify({ prefix: prefixe, limit: 100, offset }) })).json();
    for (const x of liste) {
      const chemin = prefixe ? `${prefixe}/${x.name}` : x.name;
      if (!x.id) { await copierPhotos(chemin); continue; } // un dossier
      const cible = join(dossier, "photos", chemin);
      mkdirSync(resolve(cible, ".."), { recursive: true });
      writeFileSync(cible, Buffer.from(await (await lire("/photos/" + chemin)).arrayBuffer()));
    }
    if (liste.length < 100) break;
  }
}
