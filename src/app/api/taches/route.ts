import { executerEcheances } from "@/lib/comptes/renouvellement";
import { traiterFile } from "@/lib/email/file-envoi";
import { publierProgrammees } from "@/lib/publications/circuit";
import { rappelsCloture } from "@/lib/pedagogie/activites";
import { env } from "@/lib/env";
import { secretValide } from "@/lib/securite/secret-requete";

/** Déclenchement des tâches planifiées par un service externe (protégé par CRON_SECRET). */
export async function POST(req: Request) {
  if (!secretValide(req, env().CRON_SECRET)) return new Response(null, { status: 401 });
  const fileSeule = new URL(req.url).searchParams.get("file") === "1";
  const echeances = fileSeule ? null : await executerEcheances();
  const publications = await publierProgrammees();
  const clotures = fileSeule ? 0 : await rappelsCloture();
  const file = await traiterFile();
  return Response.json({ echeances: echeances && { rappels: echeances.rappels, expires: echeances.expires }, file, publications, clotures });
}

/** Vercel Cron appelle la route en GET, avec « Authorization: Bearer CRON_SECRET ». */
export const GET = POST;
