import "server-only";
import { z } from "zod";
import type { PublicCible, StatutPublication } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { ErreurMetier, journal, type Tx } from "@/lib/comptes/commun";

/**
 * Circuit des publications (docs/07 §7–8, décisions P1–P4) :
 *  - Secrétariat académique : publie ou programme ses annonces SANS validation ; une annonce générale
 *    est stockée UNE fois et visible dans toutes les sections ciblées.
 *  - Section : brouillon → soumise → (en examen) → approuvée / corrections demandées / rejetée.
 *    L'approbation NE PUBLIE PAS : la section publie ensuite elle-même, ou programme (P4).
 *  - Toute modification après approbation repasse en brouillon et impose une nouvelle soumission ;
 *    la version approuvée reste dans l'historique (P2).
 *  - Annonce urgente : affichée en priorité dans l'application ; l'e-mail urgent viendra plus tard (P3).
 */

export const contenuPublication = z.object({
  titre: z.string().trim().min(3, "titre_court").max(200, "trop_long"),
  contenu: z.string().trim().min(10, "contenu_court").max(20_000, "trop_long"),
  type: z.enum(["COMMUNIQUE", "ANNONCE", "AFFICHE", "AVIS"]),
  categorie: z.enum(["CALENDRIER_ACADEMIQUE", "INSCRIPTIONS", "DIRECTIVE", "PROGRAMME_OFFICIEL", "EXAMENS", "RESULTATS", "ADMINISTRATIF", "AUTRE"]),
  urgente: z.boolean(),
});
export type ContenuPublication = z.infer<typeof contenuPublication>;

export const ciblage = z.object({
  /** Vide = toutes les sections (Secrétariat uniquement). */
  sectionIds: z.array(z.uuid()).max(20),
  /** Vide = toutes les promotions des sections ciblées. */
  promotionIds: z.array(z.uuid()).max(60),
  publics: z.array(z.enum(["TOUS", "ETUDIANTS", "ENSEIGNANTS", "RESPONSABLES"])).min(1, "public_requis"),
});
export type Ciblage = z.infer<typeof ciblage>;

export interface ActeurPublication {
  id: string;
  espace: "secretariat" | "section";
  /** Sections administrées (Section) ; ignoré pour le Secrétariat. */
  sectionsGerees: string[];
}

const MODIFIABLES: StatutPublication[] = ["BROUILLON", "CORRECTIONS_DEMANDEES", "APPROUVEE_A_PUBLIER", "PROGRAMMEE"];

async function charger(tx: Tx, acteur: ActeurPublication, id: string) {
  const p = await tx.publication.findUnique({ where: { id }, include: { cibles: true } });
  if (!p) throw new ErreurMetier("introuvable");
  if (acteur.espace === "section" && (p.origine !== "SECTION" || !p.sectionId || !acteur.sectionsGerees.includes(p.sectionId))) throw new ErreurMetier("hors_perimetre");
  if (acteur.espace === "secretariat" && p.origine !== "SECRETARIAT") throw new ErreurMetier("hors_perimetre");
  return p;
}

/** Normalise le ciblage : une section ne cible que SA section et ses promotions. */
async function cibles(tx: Tx, acteur: ActeurPublication, sectionAuteur: string | null, c: Ciblage) {
  const publics = c.publics.includes("TOUS") ? (["TOUS"] as PublicCible[]) : ([...new Set(c.publics)] as PublicCible[]);
  let sections: (string | null)[];
  if (acteur.espace === "section") {
    sections = [sectionAuteur];
  } else {
    if (c.sectionIds.length) {
      const n = await tx.section.count({ where: { id: { in: c.sectionIds }, actif: true } });
      if (n !== new Set(c.sectionIds).size) throw new ErreurMetier("section_invalide");
    }
    sections = c.sectionIds.length ? [...new Set(c.sectionIds)] : [null];
  }
  let promotions: { id: string; sectionId: string }[] = [];
  if (c.promotionIds.length) {
    promotions = await tx.promotion.findMany({ where: { id: { in: c.promotionIds }, actif: true }, select: { id: true, sectionId: true } });
    if (promotions.length !== new Set(c.promotionIds).size) throw new ErreurMetier("promotion_invalide");
    if (promotions.some((p) => sections[0] !== null && !sections.includes(p.sectionId))) throw new ErreurMetier("promotion_invalide");
  }
  const lignes: { sectionId: string | null; promotionId: string | null; public: PublicCible }[] = [];
  for (const pub of publics) {
    if (promotions.length) for (const p of promotions) lignes.push({ sectionId: p.sectionId, promotionId: p.id, public: pub });
    else for (const s of sections) lignes.push({ sectionId: s, promotionId: null, public: pub });
  }
  return lignes;
}

/** Destinataires (comptes actifs) des notifications de circuit. */
async function comptesSecretariat(tx: Tx) {
  return (await tx.utilisateur.findMany({ where: { role: "SECRETARIAT_ACADEMIQUE", statut: "ACTIF" }, select: { id: true } })).map((u) => u.id);
}
async function comptesSection(tx: Tx, sectionId: string) {
  return (await tx.rattachementSection.findMany({ where: { sectionId, statut: "ACTIF", utilisateur: { role: { in: ["SECTION_RESPONSABLE", "SECTION_DELEGUE"] }, statut: "ACTIF" } }, select: { utilisateurId: true } })).map((r) => r.utilisateurId);
}

async function notifier(tx: Tx, ids: string[], type: string, parametres: Record<string, string>, lien: string, maintenant: Date) {
  const uniques = [...new Set(ids)];
  for (let i = 0; i < uniques.length; i += 1000) {
    await tx.notification.createMany({ data: uniques.slice(i, i + 1000).map((utilisateurId) => ({ utilisateurId, type, cleMessage: `notifications.${type}`, parametres, lien, creeLe: maintenant })) });
  }
}

/** Personnes concernées par une publication (pour la notification de mise en ligne). */
async function destinataires(tx: Tx, publicationId: string, maintenant: Date): Promise<string[]> {
  const c = await tx.publicationCible.findMany({ where: { publicationId } });
  const ids = new Set<string>();
  for (const x of c) {
    const roles = x.public === "TOUS" ? ["ETUDIANT", "ENSEIGNANT", "SECTION_RESPONSABLE", "SECTION_DELEGUE"] as const
      : x.public === "ETUDIANTS" ? ["ETUDIANT"] as const : x.public === "ENSEIGNANTS" ? ["ENSEIGNANT"] as const : ["SECTION_RESPONSABLE", "SECTION_DELEGUE"] as const;
    const r = await tx.rattachementSection.findMany({
      where: {
        statut: "ACTIF", ...(x.sectionId ? { sectionId: x.sectionId } : {}),
        OR: [{ valideJusquau: null }, { valideJusquau: { gt: maintenant } }],
        utilisateur: { statut: "ACTIF", role: { in: [...roles] }, ...(x.promotionId ? { profilEtudiant: { promotionId: x.promotionId } } : {}) },
      },
      select: { utilisateurId: true },
    });
    r.forEach((y) => ids.add(y.utilisateurId));
  }
  return [...ids];
}

async function mettreEnLigne(tx: Tx, p: { id: string; titre: string; urgente: boolean; sectionId: string | null }, acteurId: string, maintenant: Date) {
  await tx.publication.update({ where: { id: p.id }, data: { statut: "PUBLIEE", publieeLe: maintenant } });
  await tx.decisionPublication.create({ data: { publicationId: p.id, decision: "PUBLIEE", acteurId, creeLe: maintenant } });
  await journal(tx, { acteurId, sectionId: p.sectionId, action: "PUBLICATION_PUBLIEE", entite: "Publication", entiteId: p.id });
  await notifier(tx, await destinataires(tx, p.id, maintenant), p.urgente ? "publication_urgente" : "publication_nouvelle", { titre: p.titre }, "/annonces", maintenant);
}

/** Création : brouillon (Section) ; publication directe ou programmée (Secrétariat). */
export async function creerPublication(acteur: ActeurPublication, d: ContenuPublication, c: Ciblage, opts: { sectionId?: string; programmeeLe?: Date | null }, maintenant = new Date()) {
  return db.$transaction(async (tx) => {
    let sectionId: string | null = null;
    if (acteur.espace === "section") {
      sectionId = opts.sectionId ?? acteur.sectionsGerees[0] ?? null;
      if (!sectionId || !acteur.sectionsGerees.includes(sectionId)) throw new ErreurMetier("hors_perimetre");
    }
    if (opts.programmeeLe && opts.programmeeLe <= maintenant) throw new ErreurMetier("date_passee");
    const lignes = await cibles(tx, acteur, sectionId, c);
    const p = await tx.publication.create({
      data: {
        origine: acteur.espace === "section" ? "SECTION" : "SECRETARIAT", sectionId, ...d, auteurId: acteur.id, statut: "BROUILLON", creeLe: maintenant,
        cibles: { create: lignes },
        versions: { create: { version: 1, titre: d.titre, contenu: d.contenu, soumiseParId: acteur.id, soumiseLe: maintenant } },
      },
    });
    await journal(tx, { acteurId: acteur.id, sectionId, action: "PUBLICATION_CREEE", entite: "Publication", entiteId: p.id, apres: { titre: d.titre, origine: p.origine } });
    if (acteur.espace === "secretariat") {
      if (opts.programmeeLe) {
        await tx.publication.update({ where: { id: p.id }, data: { statut: "PROGRAMMEE", programmeeLe: opts.programmeeLe } });
        await tx.decisionPublication.create({ data: { publicationId: p.id, version: 1, decision: "PROGRAMMEE", acteurId: acteur.id, creeLe: maintenant } });
      } else {
        await mettreEnLigne(tx, p, acteur.id, maintenant);
      }
    }
    return p.id;
  });
}

/** Modification du contenu. Après approbation : nouvelle version, retour en brouillon (P2). */
export async function modifierPublication(acteur: ActeurPublication, id: string, d: ContenuPublication, c: Ciblage, maintenant = new Date()) {
  return db.$transaction(async (tx) => {
    const p = await charger(tx, acteur, id);
    if (!MODIFIABLES.includes(p.statut) || (acteur.espace === "secretariat" && p.statut !== "PROGRAMMEE" && p.statut !== "BROUILLON")) throw new ErreurMetier("non_modifiable");
    const apresApprobation = p.statut === "APPROUVEE_A_PUBLIER" || (p.statut === "PROGRAMMEE" && p.origine === "SECTION");
    const version = p.versionCourante + 1;
    const lignes = await cibles(tx, acteur, p.sectionId, c);
    await tx.publicationCible.deleteMany({ where: { publicationId: p.id } }); // ciblage courant uniquement ; l'historique est dans le journal
    await tx.publication.update({
      where: { id: p.id },
      data: { ...d, versionCourante: version, ...(apresApprobation ? { statut: "BROUILLON", programmeeLe: null } : {}), cibles: { create: lignes } },
    });
    await tx.publicationVersion.create({ data: { publicationId: p.id, version, titre: d.titre, contenu: d.contenu, soumiseParId: acteur.id, soumiseLe: maintenant } });
    if (apresApprobation && p.statut === "PROGRAMMEE") await tx.decisionPublication.create({ data: { publicationId: p.id, version: p.versionCourante, decision: "PROGRAMMATION_ANNULEE", motif: "Modification après approbation", acteurId: acteur.id, creeLe: maintenant } });
    await journal(tx, { acteurId: acteur.id, sectionId: p.sectionId, action: apresApprobation ? "PUBLICATION_MODIFIEE_APRES_APPROBATION" : "PUBLICATION_MODIFIEE", entite: "Publication", entiteId: p.id, avant: { version: p.versionCourante, titre: p.titre, cibles: p.cibles.map((x) => ({ s: x.sectionId, p: x.promotionId, pub: x.public })) }, apres: { version } });
    return { resoumissionRequise: apresApprobation };
  });
}

/** Soumission au Secrétariat (Section). */
export async function soumettre(acteur: ActeurPublication, id: string, maintenant = new Date()) {
  return db.$transaction(async (tx) => {
    const p = await charger(tx, acteur, id);
    if (acteur.espace !== "section" || (p.statut !== "BROUILLON" && p.statut !== "CORRECTIONS_DEMANDEES")) throw new ErreurMetier("decision_impossible");
    await tx.publication.update({ where: { id: p.id }, data: { statut: "SOUMISE", soumiseLe: maintenant } });
    await tx.decisionPublication.create({ data: { publicationId: p.id, version: p.versionCourante, decision: "SOUMISE", acteurId: acteur.id, creeLe: maintenant } });
    await journal(tx, { acteurId: acteur.id, sectionId: p.sectionId, action: "PUBLICATION_SOUMISE", entite: "Publication", entiteId: p.id, apres: { version: p.versionCourante } });
    const section = await tx.section.findUnique({ where: { id: p.sectionId! }, select: { nom: true } });
    await notifier(tx, await comptesSecretariat(tx), "publication_soumise", { titre: p.titre, section: section?.nom ?? "" }, `/secretariat/validations/${p.id}`, maintenant);
  });
}

export type DecisionSecretariat = "examiner" | "approuver" | "corriger" | "rejeter";

/** Décision du Secrétariat sur une publication de section. Motif obligatoire pour corriger / rejeter. */
export async function deciderPublication(acteurId: string, id: string, decision: DecisionSecretariat, motif: string | null, maintenant = new Date()) {
  return db.$transaction(async (tx) => {
    const p = await tx.publication.findUnique({ where: { id }, include: { section: { select: { nom: true } } } });
    if (!p || p.origine !== "SECTION" || !p.sectionId) throw new ErreurMetier("introuvable");
    if (p.statut !== "SOUMISE" && p.statut !== "EN_EXAMEN") throw new ErreurMetier("decision_impossible");
    if ((decision === "corriger" || decision === "rejeter") && (!motif || motif.trim().length < 3)) throw new ErreurMetier("motif_requis");
    if (decision === "examiner" && p.statut === "EN_EXAMEN") return;
    const statut: Record<DecisionSecretariat, StatutPublication> = { examiner: "EN_EXAMEN", approuver: "APPROUVEE_A_PUBLIER", corriger: "CORRECTIONS_DEMANDEES", rejeter: "REJETEE" };
    const type = { examiner: "PRISE_EN_EXAMEN", approuver: "APPROUVEE", corriger: "CORRECTIONS_DEMANDEES", rejeter: "REJETEE" } as const;
    await tx.publication.update({ where: { id }, data: { statut: statut[decision], ...(decision === "approuver" ? { versionApprouvee: p.versionCourante, approuveeLe: maintenant } : {}) } });
    await tx.decisionPublication.create({ data: { publicationId: id, version: p.versionCourante, decision: type[decision], motif: motif?.trim() || null, acteurId, creeLe: maintenant } });
    await journal(tx, { acteurId, sectionId: p.sectionId, action: `PUBLICATION_${type[decision]}`, entite: "Publication", entiteId: id, apres: { version: p.versionCourante, motif } });
    await notifier(tx, [p.auteurId, ...(await comptesSection(tx, p.sectionId))], `publication_${decision}`, { titre: p.titre, motif: motif ?? "" }, `/section/publications/${id}`, maintenant);
  });
}

/** Mise en ligne par la Section d'une version APPROUVÉE (jamais d'une version modifiée depuis). */
export async function publier(acteur: ActeurPublication, id: string, maintenant = new Date()) {
  return db.$transaction(async (tx) => {
    const p = await charger(tx, acteur, id);
    const pret = p.origine === "SECTION" ? (p.statut === "APPROUVEE_A_PUBLIER" || p.statut === "PROGRAMMEE") && p.versionApprouvee === p.versionCourante : p.statut === "PROGRAMMEE" || p.statut === "BROUILLON";
    if (!pret) throw new ErreurMetier("decision_impossible");
    await mettreEnLigne(tx, p, acteur.id, maintenant);
  });
}

/** Programmation d'une version approuvée (P4), ou annulation de la programmation. */
export async function programmer(acteur: ActeurPublication, id: string, quand: Date | null, maintenant = new Date()) {
  return db.$transaction(async (tx) => {
    const p = await charger(tx, acteur, id);
    const approuvee = p.origine === "SECRETARIAT" || p.versionApprouvee === p.versionCourante;
    if (!approuvee || !["APPROUVEE_A_PUBLIER", "PROGRAMMEE", "BROUILLON"].includes(p.statut) || (p.origine === "SECTION" && p.statut === "BROUILLON")) throw new ErreurMetier("decision_impossible");
    if (quand && quand <= maintenant) throw new ErreurMetier("date_passee");
    const statut: StatutPublication = quand ? "PROGRAMMEE" : p.origine === "SECTION" ? "APPROUVEE_A_PUBLIER" : "BROUILLON";
    await tx.publication.update({ where: { id }, data: { statut, programmeeLe: quand } });
    await tx.decisionPublication.create({ data: { publicationId: id, version: p.versionCourante, decision: quand ? "PROGRAMMEE" : "PROGRAMMATION_ANNULEE", acteurId: acteur.id, creeLe: maintenant } });
    await journal(tx, { acteurId: acteur.id, sectionId: p.sectionId, action: quand ? "PUBLICATION_PROGRAMMEE" : "PUBLICATION_PROGRAMMATION_ANNULEE", entite: "Publication", entiteId: id, apres: { programmeeLe: quand } });
  });
}

/** Retrait d'une publication en ligne par son organisme auteur (elle reste dans l'historique). */
export async function retirer(acteur: ActeurPublication, id: string, motif: string | null, maintenant = new Date()) {
  return db.$transaction(async (tx) => {
    const p = await charger(tx, acteur, id);
    if (p.statut !== "PUBLIEE") throw new ErreurMetier("decision_impossible");
    await tx.publication.update({ where: { id }, data: { statut: "RETIREE" } });
    await tx.decisionPublication.create({ data: { publicationId: id, version: p.versionCourante, decision: "RETIREE", motif, acteurId: acteur.id, creeLe: maintenant } });
    await journal(tx, { acteurId: acteur.id, sectionId: p.sectionId, action: "PUBLICATION_RETIREE", entite: "Publication", entiteId: id, apres: { motif } });
  });
}

/** Tâche planifiée : met en ligne les publications programmées arrivées à échéance. */
export async function publierProgrammees(maintenant = new Date()) {
  const dues = await db.publication.findMany({ where: { statut: "PROGRAMMEE", programmeeLe: { lte: maintenant } }, include: { decisions: { where: { decision: "PROGRAMMEE" }, orderBy: { creeLe: "desc" }, take: 1 } } });
  let n = 0;
  for (const p of dues) {
    if (p.origine === "SECTION" && p.versionApprouvee !== p.versionCourante) continue; // garde-fou P2
    await db.$transaction(async (tx) => {
      const pris = await tx.publication.updateMany({ where: { id: p.id, statut: "PROGRAMMEE" }, data: { statut: "PUBLIEE" } });
      if (pris.count !== 1) return;
      await mettreEnLigne(tx, p, p.decisions[0]?.acteurId ?? p.auteurId, maintenant);
      n++;
    });
  }
  return n;
}
