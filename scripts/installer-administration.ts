/**
 * Installation des 9 comptes d'administration : Secrétariat académique + 1 responsable par section.
 *   npm run comptes:administration -- [--base adresse@gmail.com] [--url https://site] [--sortie fichier]
 *
 * --base : boîte de réception de base ; chaque compte reçoit une adresse dérivée
 *          (adresse+secretariat@…, adresse+section-iage@…). Par défaut : BREVO_SENDER_EMAIL.
 * La base visée est celle de DATABASE_URL. Les mots de passe temporaires ne sont JAMAIS affichés :
 * ils sont écrits dans un fichier local exclu de Git (.secrets/), à transmettre puis supprimer.
 * Réexécutable : un compte existant n'est ni modifié ni dupliqué.
 */
import "dotenv/config";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { parseArgs } from "node:util";
import { db } from "@/lib/db";
import { installerComptesAdministration } from "@/lib/comptes/installation";

async function principal() {
  const { values } = parseArgs({ options: { base: { type: "string" }, url: { type: "string" }, sortie: { type: "string" } } });
  const base = values.base ?? process.env.BREVO_SENDER_EMAIL ?? "";
  if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(base)) throw new Error("adresse de base invalide (--base ou BREVO_SENDER_EMAIL)");
  const url = (values.url ?? process.env.APP_URL ?? "").replace(/\/$/, "");
  const nomBase = (await db.$queryRawUnsafe<{ d: string }[]>("select current_database() as d"))[0].d;

  const comptes = await installerComptesAdministration(base);
  const sortie = resolve(values.sortie ?? `.secrets/comptes-administration-${nomBase}.md`);
  mkdirSync(dirname(sortie), { recursive: true });
  const lignes = comptes.map((c) => `| ${c.espace} | ${c.section ?? "Toutes (8 sections)"} | ${c.email} | ${c.motDePasse ? `\`${c.motDePasse}\`` : `(inchangé — ${c.detail})`} | ${url}/fr/connexion |`);
  writeFileSync(sortie, [
    `# EDUC_INSTITUT — comptes d'administration (${nomBase})`,
    "",
    `Créés le ${new Date().toISOString()}. FICHIER CONFIDENTIEL : ne pas versionner, ne pas partager ; le supprimer une fois les mots de passe remplacés.`,
    "Mots de passe TEMPORAIRES : à la première connexion, le site exige d'en choisir un nouveau avant d'ouvrir l'espace.",
    "",
    "| Espace | Section | E-mail de connexion | Mot de passe temporaire | Page de connexion |",
    "|---|---|---|---|---|",
    ...lignes,
    "",
  ].join("\n"), { encoding: "utf8", mode: 0o600 });

  console.log(`Base : ${nomBase}`);
  for (const c of comptes) console.log(`  ${c.etat === "cree" ? "créé    " : "existant"}  ${c.espace}${c.section ? ` — ${c.section}` : ""}`);
  console.log(`Identifiants (mots de passe temporaires) : ${sortie}`);
}

principal()
  .catch((e) => { console.error(e instanceof Error ? e.message : e); process.exitCode = 1; })
  .finally(() => db.$disconnect());
