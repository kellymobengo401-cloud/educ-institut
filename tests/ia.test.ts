/**
 * Création assistée par l'IA (base de TEST) avec un client Anthropic SIMULÉ : aucune clé réelle,
 * aucun appel réseau. Vérifie la requête envoyée (modèle, PDF, consignes), l'enregistrement des
 * propositions comme questions NON validées, le blocage de la publication, et la traduction des erreurs.
 */
import { beforeAll, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";

const appels: Record<string, unknown>[] = [];
let reponse: unknown = null;
let erreur: Error | null = null;
vi.mock("@anthropic-ai/sdk", () => {
  class APIError extends Error { status = 500; }
  class AuthenticationError extends APIError { status = 401; }
  class RateLimitError extends APIError { status = 429; }
  class BadRequestError extends APIError { status = 400; }
  class Anthropic {
    static APIError = APIError; static AuthenticationError = AuthenticationError; static RateLimitError = RateLimitError; static BadRequestError = BadRequestError;
    beta = { messages: { parse: async (p: Record<string, unknown>) => { appels.push(p); if (erreur) throw erreur; return reponse; } } };
  }
  return { default: Anthropic };
});
vi.mock("@anthropic-ai/sdk/helpers/beta/zod", () => ({ betaZodOutputFormat: () => ({ type: "json_schema" }) }));
vi.mock("@/lib/env", async (orig) => {
  const m = await orig<typeof import("@/lib/env")>();
  return { ...m, env: () => ({ ...m.env(), ANTHROPIC_API_KEY: "cle-de-test-simulee" }) };
});

const { proposerQuestions } = await import("@/lib/pedagogie/ia");
const { creerMatiere, creerCours, attribuerCours } = await import("@/lib/pedagogie/organisation");
const { creerActivite, publierActivite } = await import("@/lib/pedagogie/activites");
const PDF = { nom: "cours.pdf", type: "application/pdf", octets: Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n") };
const T0 = new Date("2026-12-20T09:00:00Z");

describe("IA : propositions de questions (client simulé)", () => {
  let ens: { id: string; sections: string[] }, activiteId: string;
  beforeAll(async () => {
    if (!(await db.$queryRawUnsafe<{ d: string }[]>("select current_database() as d"))[0].d.endsWith("_test")) throw new Error("pas une base de test");
    await db.$executeRawUnsafe(`TRUNCATE "Utilisateur", "TentativeLimitee", "JournalAudit", "EnvoiEmail", "EvenementEmail", "Cours", "Matiere", "Fichier" CASCADE`);
    if (!(await db.anneeAcademique.findFirst({ where: { active: true } }))) await db.anneeAcademique.create({ data: { libelle: "2026-2027", active: true } });
    const s = await db.section.findFirstOrThrow({ include: { promotions: { orderBy: { ordre: "asc" } } }, orderBy: { code: "asc" } });
    const mk = async (role: "ENSEIGNANT" | "SECTION_RESPONSABLE", i: number) => {
      const u = await db.utilisateur.create({ data: { role, statut: "ACTIF", email: `ia${i}@exemple.cd`, nom: `IA${i}`, prenom: "Test", activeLe: T0 } });
      await db.rattachementSection.create({ data: { utilisateurId: u.id, sectionId: s.id, statut: "ACTIF", valideDepuis: new Date("2026-01-01T00:00:00Z"), valideJusquau: role === "ENSEIGNANT" ? new Date("2027-12-01T00:00:00Z") : null } });
      return u.id;
    };
    const resp = { id: await mk("SECTION_RESPONSABLE", 1), sections: [s.id] };
    ens = { id: await mk("ENSEIGNANT", 2), sections: [s.id] };
    const m = await creerMatiere(resp, s.id, { intitule: "Probabilités", code: null });
    const c = await creerCours(resp, s.id, { matiereId: m, promotionId: s.promotions[0].id, semestre: 1, volumeHoraire: 30 });
    await attribuerCours(resp, c, ens.id, T0);
    activiteId = await creerActivite(ens, { type: "INTERROGATION", coursId: c, titre: "Interro 1", description: null, ouvreLe: null, fermeLe: new Date("2027-01-10T00:00:00Z"), dureeMinutes: 30, nombreQuestions: null, baremeMax: 10 }) as string;
  });

  it("envoie le PDF au modèle, enregistre des propositions NON validées et bloque la publication", async () => {
    reponse = {
      model: "claude-opus-5-5", stop_reason: "end_turn",
      parsed_output: { questions: [
        { type: "CHOIX_UNIQUE", enonce: "Que vaut P(Ω) ?", points: 1, choix: [{ libelle: "0", correct: false }, { libelle: "1", correct: true }, { libelle: "0,5", correct: false }, { libelle: "Indéfini", correct: false }], reponses_acceptees: [], explication: "Axiome de normalisation." },
        { type: "COURTE", enonce: "Nom de la loi du nombre de succès sur n essais indépendants ?", points: 2, choix: [], reponses_acceptees: ["loi binomiale", "binomiale"], explication: "" },
        { type: "VRAI_FAUX", enonce: "Type non demandé : doit être ignoré.", points: 1, choix: [{ libelle: "Vrai", correct: true }, { libelle: "Faux", correct: false }], reponses_acceptees: [], explication: "" },
      ] },
    };
    const n = await proposerQuestions(ens, activiteId, PDF, { nombre: 2, types: ["CHOIX_UNIQUE", "COURTE"], consigne: "Niveau L1" });
    expect(n).toBe(2);
    const p = appels.at(-1) as { model: string; system: string; messages: { content: { type: string; source?: { media_type: string; data: string }; text?: string }[] }[] };
    expect(p.model).toBe("claude-opus-5-5");
    expect(p.system).toContain("n'invente aucun fait");
    expect(p.messages[0].content[0]).toMatchObject({ type: "document", source: { media_type: "application/pdf", data: PDF.octets.toString("base64") } });
    expect(p.messages[0].content[1].text).toContain("Niveau L1");
    const qs = await db.question.findMany({ where: { activiteId }, include: { choix: true } });
    expect(qs).toHaveLength(2);
    expect(qs.every((q) => q.origineIA && !q.valideeLe)).toBe(true);
    await expect(publierActivite(ens, activiteId)).rejects.toThrow();
    expect(await db.journalAudit.count({ where: { action: "IA_QUESTIONS_PROPOSEES", entiteId: activiteId } })).toBe(1);
  });

  it("traduit les erreurs (clé invalide, refus, document non PDF)", async () => {
    const Anthropic = (await import("@anthropic-ai/sdk")).default as unknown as { AuthenticationError: new (m: string) => Error };
    erreur = new Anthropic.AuthenticationError("bad key");
    await expect(proposerQuestions(ens, activiteId, PDF, { nombre: 1, types: ["QCM"], consigne: null })).rejects.toThrow("ia_cle_invalide");
    erreur = null;
    reponse = { model: "claude-opus-5-5", stop_reason: "refusal", parsed_output: null };
    await expect(proposerQuestions(ens, activiteId, PDF, { nombre: 1, types: ["QCM"], consigne: null })).rejects.toThrow("ia_sans_resultat");
    await expect(proposerQuestions(ens, activiteId, { ...PDF, octets: Buffer.from("pas un pdf") }, { nombre: 1, types: ["QCM"], consigne: null })).rejects.toThrow("ia_pdf_requis");
  });
});
