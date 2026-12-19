import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod/v4";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { ErreurMetier, journal } from "@/lib/comptes/commun";
import { exigerCoursEnseignant, type ActeurEnseignant } from "./acces";
import { ajouterQuestion, type DonneesQuestion } from "./activites";
import type { FichierRecu } from "./fichiers";

/**
 * Création assistée : l'IA PROPOSE des questions à partir d'un PDF du cours.
 * Les propositions sont enregistrées comme questions NON VALIDÉES (origineIA) dans une activité en
 * brouillon : l'enseignant les examine, les modifie, les supprime ou les valide une à une ; la
 * publication est refusée tant qu'une proposition n'est pas validée. Rien n'est publié automatiquement.
 * La clé ANTHROPIC_API_KEY reste côté serveur (variables d'environnement), jamais dans le code.
 */
export function iaConfiguree() {
  return !!env().ANTHROPIC_API_KEY;
}

const Proposition = z.object({
  questions: z.array(z.object({
    type: z.enum(["CHOIX_UNIQUE", "QCM", "VRAI_FAUX", "COURTE", "DEVELOPPEE"]),
    enonce: z.string(),
    points: z.number(),
    choix: z.array(z.object({ libelle: z.string(), correct: z.boolean() })),
    reponses_acceptees: z.array(z.string()),
    explication: z.string(),
  })),
});

export const TYPES_IA = ["CHOIX_UNIQUE", "QCM", "VRAI_FAUX", "COURTE", "DEVELOPPEE"] as const;
const MAX_PDF = 20 * 1024 * 1024;

const CONSIGNES = `Tu aides un enseignant de l'Institut Supérieur de Statistique de Kinshasa (ISS/KIN) à préparer une évaluation à partir de son support de cours (PDF joint).
Propose des questions fidèles au contenu du document uniquement : n'invente aucun fait absent du document. Rédige en français clair, adapté à des étudiants de l'enseignement supérieur.
Types : CHOIX_UNIQUE (une seule bonne réponse, 4 choix), QCM (plusieurs bonnes réponses possibles, 4 à 5 choix), VRAI_FAUX (choix exactement « Vrai » et « Faux », un seul correct), COURTE (réponse en quelques mots : donne 1 à 3 formulations acceptées dans reponses_acceptees), DEVELOPPEE (question de compréhension ou de développement : pas de choix ; mets dans explication les éléments attendus pour aider la correction).
Pour CHOIX_UNIQUE, QCM et VRAI_FAUX, reponses_acceptees est vide. Pour COURTE et DEVELOPPEE, choix est vide. Points : 1 à 2 pour les questions objectives, 3 à 5 pour les questions de développement.
L'enseignant relira, corrigera et validera chaque question avant toute publication.`;

export async function proposerQuestions(a: ActeurEnseignant, activiteId: string, pdf: FichierRecu, demande: { nombre: number; types: string[]; consigne: string | null }) {
  if (!iaConfiguree()) throw new ErreurMetier("ia_non_configuree");
  const act = await db.activite.findUnique({ where: { id: activiteId } });
  if (!act) throw new ErreurMetier("introuvable");
  const cours = await exigerCoursEnseignant(a, act.coursId);
  if (act.statut !== "BROUILLON") throw new ErreurMetier("questions_verrouillees");
  if (!pdf.octets.subarray(0, 4).equals(Buffer.from("%PDF"))) throw new ErreurMetier("ia_pdf_requis");
  if (pdf.octets.length > MAX_PDF) throw new ErreurMetier("fichier_trop_lourd");
  const types = demande.types.filter((t): t is (typeof TYPES_IA)[number] => (TYPES_IA as readonly string[]).includes(t));
  if (!types.length) throw new ErreurMetier("ia_types_requis");
  const nombre = Math.min(Math.max(Math.round(demande.nombre) || 5, 1), 20);

  const e = env();
  const client = new Anthropic({ apiKey: e.ANTHROPIC_API_KEY });
  let reponse;
  try {
    reponse = await client.beta.messages.parse({
      model: e.IA_MODELE,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: CONSIGNES,
      messages: [{
        role: "user",
        content: [
          { type: "document", source: { type: "base64", media_type: "application/pdf", data: pdf.octets.toString("base64") } },
          { type: "text", text: `Cours : ${cours.matiere.intitule} (${cours.promotion.libelle}). Évaluation : ${act.titre}.\nPropose exactement ${nombre} questions, en répartissant les types suivants : ${types.join(", ")}.${demande.consigne ? `\nIndication de l'enseignant : ${demande.consigne}` : ""}` },
        ],
      }],
      output_config: { format: betaZodOutputFormat(Proposition) },
    });
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError) throw new ErreurMetier("ia_cle_invalide");
    if (err instanceof Anthropic.RateLimitError) throw new ErreurMetier("ia_indisponible");
    if (err instanceof Anthropic.BadRequestError) throw new ErreurMetier("ia_document_refuse");
    if (err instanceof Anthropic.APIError) { console.error("[ia]", err.status, err.message); throw new ErreurMetier("ia_indisponible"); }
    throw err;
  }
  if (reponse.stop_reason === "refusal" || !reponse.parsed_output) throw new ErreurMetier("ia_sans_resultat");

  let n = 0;
  for (const q of reponse.parsed_output.questions.slice(0, nombre)) {
    if (!types.includes(q.type)) continue;
    const d: DonneesQuestion = {
      type: q.type, enonce: q.enonce.slice(0, 3000), points: Math.min(Math.max(q.points, 0.5), 20), explication: q.explication?.slice(0, 2000) || null,
      choix: q.choix.slice(0, 10).map((c) => ({ libelle: c.libelle.slice(0, 500), correct: c.correct })),
      acceptees: q.reponses_acceptees.slice(0, 20).map((x) => x.slice(0, 300)),
    };
    if (!d.enonce.trim()) continue;
    await ajouterQuestion(a, activiteId, d, { origineIA: true });
    n++;
  }
  await db.$transaction((tx) => journal(tx, { acteurId: a.id, sectionId: cours.sectionId, action: "IA_QUESTIONS_PROPOSEES", entite: "Activite", entiteId: activiteId, apres: { proposees: n, modele: reponse.model, document: pdf.nom } }));
  return n;
}
