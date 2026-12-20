/**
 * Réinitialise les mots de passe des 9 comptes d'administration EXISTANTS (aucune création).
 *   npx tsx --conditions=react-server scripts/reinitialiser-administration.ts -- [--base adresse@gmail.com] [--url https://site] [--sortie fichier]
 * Les nouveaux mots de passe temporaires ne sont JAMAIS affichés : ils sont écrits dans un fichier
 * local exclu de Git (.secrets/, droits restreints). Changement obligatoire à la connexion suivante.
 */
import "dotenv/config";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { parseArgs } from "node:util";
import { db } from "@/lib/db";
import { reinitialiserComptesAdministration } from "@/lib/comptes/installation";

async function principal() {
  const { values } = parseArgs({ options: { base: { type: "string" }, url: { type: "string" }, sortie: { type: "string" } } });
  const base = values.base ?? process.env.BREVO_SENDER_EMAIL ?? "";
  if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(base)) throw new Error("adresse de base invalide (--base ou BREVO_SENDER_EMAIL)");
  const url = (values.url ?? process.env.APP_URL ?? "").replace(/\/$/, "");
  const nomBase = (await db.$queryRawUnsafe<{ d: string }[]>("select current_database() as d"))[0].d;
  const comptes = await reinitialiserComptesAdministration(base);
  const sortie = resolve(values.sortie ?? `.secrets/comptes-administration-${nomBase}.json`);
  mkdirSync(dirname(sortie), { recursive: true });
  writeFileSync(sortie, JSON.stringify({ base: nomBase, le: new Date().toISOString(), url: `${url}/fr/connexion`, comptes }, null, 2), { encoding: "utf8", mode: 0o600 });
  console.log(`Base : ${nomBase} — ${comptes.length} comptes réinitialisés`);
  for (const c of comptes) console.log(`  ${c.espace}${c.section ? ` — ${c.section}` : ""}`);
  console.log(`Identifiants : ${sortie}`);
}

principal()
  .catch((e) => { console.error(e instanceof Error ? e.message : e); process.exitCode = 1; })
  .finally(() => db.$disconnect());
