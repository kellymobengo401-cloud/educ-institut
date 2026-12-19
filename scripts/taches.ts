/**
 * Tâches planifiées (à lancer chaque jour, et toutes les 5 minutes pour la file d'e-mails) :
 *   npm run taches            → rappels J-30/J-7/J-0, expirations, file d'e-mails, publications programmées
 *   npm run taches -- --file  → file d'e-mails seulement
 */
import "dotenv/config";
import { db } from "@/lib/db";
import { executerEcheances } from "@/lib/comptes/renouvellement";
import { traiterFile } from "@/lib/email/file-envoi";
import { publierProgrammees } from "@/lib/publications/circuit";
import { rappelsCloture } from "@/lib/pedagogie/activites";

async function principal() {
  const fileSeule = process.argv.includes("--file");
  const echeances = fileSeule ? null : await executerEcheances();
  const publications = await publierProgrammees();
  const clotures = fileSeule ? 0 : await rappelsCloture();
  const file = await traiterFile();
  console.log(JSON.stringify({ echeances: echeances && { rappels: echeances.rappels, expires: echeances.expires }, file, publications, clotures }));
}

principal()
  .catch((e) => { console.error(e instanceof Error ? e.message : e); process.exitCode = 1; })
  .finally(() => db.$disconnect());
