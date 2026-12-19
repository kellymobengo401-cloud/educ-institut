/**
 * Création du PREMIER compte du Secrétariat académique (installation).
 *   npm run compte:secretariat -- --email adresse@domaine --nom NOM --prenom Prénom [--langue fr|en]
 * Le lien d'activation part par e-mail (ou, en mode « fichier », dans .secrets/emails-dev/) ;
 * il n'est jamais affiché ici. La personne crée ensuite elle-même son mot de passe sur /activer.
 */
import "dotenv/config";
import { parseArgs } from "node:util";
import { db } from "@/lib/db";
import { creerCompteGestion } from "@/lib/comptes/demandes";
import { compteGestion } from "@/lib/comptes/schemas";
import { envoyerMaintenant } from "@/lib/email/file-envoi";

async function principal() {
  const { values } = parseArgs({ options: { email: { type: "string" }, nom: { type: "string" }, prenom: { type: "string" }, langue: { type: "string", default: "fr" } } });
  const d = compteGestion.safeParse({ role: "SECRETARIAT_ACADEMIQUE", email: values.email, nom: values.nom, prenom: values.prenom, langue: values.langue });
  if (!d.success) {
    console.error("Arguments invalides :", d.error.issues.map((i) => `${String(i.path[0])} (${i.message})`).join(", "));
    process.exit(1);
  }
  const r = await creerCompteGestion({ ...d.data, role: "SECRETARIAT_ACADEMIQUE" }, null);
  await envoyerMaintenant(r.envois);
  const envoi = await db.envoiEmail.findFirst({ where: { id: { in: r.envois } }, select: { statut: true, derniereErreur: true } });
  console.log(`Compte du Secrétariat créé pour ${d.data.email}. E-mail d'activation : ${envoi?.statut ?? "?"}${envoi?.derniereErreur ? ` (${envoi.derniereErreur})` : ""}.`);
  if (envoi?.statut === "DEV_FICHIER") console.log("Mode développement : le message est dans .secrets/emails-dev/ (aucun envoi réel).");
}

principal()
  .catch((e) => { console.error(e instanceof Error ? e.message : e); process.exitCode = 1; })
  .finally(() => db.$disconnect());
