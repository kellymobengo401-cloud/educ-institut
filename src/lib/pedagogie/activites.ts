import "server-only";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { ErreurMetier, journal, type Tx } from "@/lib/comptes/commun";
import { exigerCoursEnseignant, exigerCoursEtudiant, filtreEtudiantsDuCours, type ActeurEnseignant, type ActeurEtudiant } from "./acces";
import { choixDe, corrigerQuestion, estObjective, questionIncomplete, surBareme, type TypeQ } from "./correction";
import { notifier } from "./notifications";

/**
 * Exercices et interrogations.
 * Circuit : BROUILLON → PUBLIEE (visible des étudiants entre ouverture et clôture) → CLOTUREE.
 * Les résultats ne sont JAMAIS visibles des étudiants avant que l'enseignant les publie
 * (resultatsPubliesLe), et seulement quand toutes les copies sont corrigées.
 * Une question proposée par l'IA n'est jamais publiée sans validation de l'enseignant.
 */
const txt = (max: number) => z.string().trim().min(1, "requis").max(max, "trop_long");
const opt = (max: number) => z.string().trim().max(max, "trop_long").optional().transform((v) => v || null);
const dateOpt = z.string().optional().transform((v, ctx) => {
  if (!v) return null;
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) { ctx.addIssue({ code: "custom", message: "date_invalide" }); return z.NEVER; }
  return d;
});
const nombreOpt = (max: number) => z.union([z.literal(""), z.coerce.number().positive("nombre_invalide").max(max, "nombre_invalide")]).optional().transform((v) => (v === "" || v === undefined ? null : v));

export const schemaActivite = z.object({
  type: z.enum(["EXERCICE", "INTERROGATION"]),
  coursId: z.string().uuid("requis"),
  titre: txt(200),
  description: opt(5000),
  ouvreLe: dateOpt,
  fermeLe: dateOpt,
  dureeMinutes: nombreOpt(600),
  nombreQuestions: nombreOpt(200),
  baremeMax: nombreOpt(1000),
}).superRefine((a, ctx) => {
  if (a.ouvreLe && a.fermeLe && a.fermeLe <= a.ouvreLe) ctx.addIssue({ code: "custom", message: "dates_incoherentes", path: ["fermeLe"] });
  if (a.type === "INTERROGATION" && !a.dureeMinutes) ctx.addIssue({ code: "custom", message: "duree_requise", path: ["dureeMinutes"] });
});
export type DonneesActivite = z.infer<typeof schemaActivite>;

export const TYPES_QUESTION = ["CHOIX_UNIQUE", "QCM", "VRAI_FAUX", "COURTE", "DEVELOPPEE"] as const;
export const schemaQuestion = z.object({
  type: z.enum(TYPES_QUESTION),
  enonce: txt(3000),
  points: z.coerce.number().positive("question_points").max(1000, "question_points"),
  explication: opt(2000),
  choix: z.array(z.object({ libelle: z.string().trim().max(500), correct: z.boolean() })).max(10).default([]),
  acceptees: z.array(z.string().trim().max(300)).max(20).default([]),
});
export type DonneesQuestion = z.infer<typeof schemaQuestion>;

/** Normalise les choix selon le type (Vrai/Faux imposés, lignes vides retirées). */
function choixNormalises(q: DonneesQuestion) {
  if (q.type === "VRAI_FAUX") {
    const vrai = q.choix[0]?.correct ?? true;
    return [{ libelle: "Vrai", correct: vrai }, { libelle: "Faux", correct: !vrai }];
  }
  if (q.type === "COURTE" || q.type === "DEVELOPPEE") return [];
  return q.choix.filter((c) => c.libelle);
}

/** État réel d'une activité publiée à un instant donné. */
export function etatActivite(a: { statut: string; ouvreLe: Date | null; fermeLe: Date | null }, maintenant = new Date()): "brouillon" | "a_venir" | "ouverte" | "cloturee" {
  if (a.statut === "BROUILLON") return "brouillon";
  if (a.statut === "CLOTUREE" || (a.fermeLe && a.fermeLe <= maintenant)) return "cloturee";
  if (a.ouvreLe && a.ouvreLe > maintenant) return "a_venir";
  return "ouverte";
}

async function activiteEnseignant(a: ActeurEnseignant, activiteId: string) {
  const act = await db.activite.findUnique({ where: { id: activiteId }, include: { _count: { select: { tentatives: true } } } });
  if (!act) throw new ErreurMetier("introuvable");
  const cours = await exigerCoursEnseignant(a, act.coursId);
  return { act, cours };
}

export async function creerActivite(a: ActeurEnseignant, d: DonneesActivite) {
  const c = await exigerCoursEnseignant(a, d.coursId);
  return db.$transaction(async (tx) => {
    const act = await tx.activite.create({
      data: { sectionId: c.sectionId, coursId: c.id, type: d.type, titre: d.titre, description: d.description, ouvreLe: d.ouvreLe, fermeLe: d.fermeLe, dureeMinutes: d.dureeMinutes, nombreQuestions: d.nombreQuestions, baremeMax: d.baremeMax, regleResultats: "MASQUE", auteurId: a.id },
    });
    await journal(tx, { acteurId: a.id, sectionId: c.sectionId, action: "ACTIVITE_CREEE", entite: "Activite", entiteId: act.id, apres: { type: d.type, titre: d.titre } });
    return act.id;
  });
}

/** Brouillon : tout est modifiable. Publiée : consignes et dates seulement (le cours ne change jamais). */
export async function modifierActivite(a: ActeurEnseignant, activiteId: string, d: DonneesActivite) {
  const { act, cours } = await activiteEnseignant(a, activiteId);
  if (act.statut === "CLOTUREE") throw new ErreurMetier("activite_cloturee");
  if (d.coursId !== act.coursId) throw new ErreurMetier("hors_perimetre");
  const data: Prisma.ActiviteUpdateInput = act.statut === "BROUILLON"
    ? { type: d.type, titre: d.titre, description: d.description, ouvreLe: d.ouvreLe, fermeLe: d.fermeLe, dureeMinutes: d.dureeMinutes, nombreQuestions: d.nombreQuestions, baremeMax: d.baremeMax }
    : { titre: d.titre, description: d.description, fermeLe: d.fermeLe, ...(act._count.tentatives ? {} : { ouvreLe: d.ouvreLe, dureeMinutes: d.dureeMinutes }) };
  await db.$transaction(async (tx) => {
    await tx.activite.update({ where: { id: activiteId }, data });
    await journal(tx, { acteurId: a.id, sectionId: cours.sectionId, action: "ACTIVITE_MODIFIEE", entite: "Activite", entiteId: activiteId, avant: { titre: act.titre, ouvreLe: act.ouvreLe, fermeLe: act.fermeLe }, apres: { titre: d.titre, ouvreLe: d.ouvreLe, fermeLe: d.fermeLe } });
  });
}

function questionsModifiables(act: { statut: string; _count: { tentatives: number } }) {
  if (act.statut === "CLOTUREE" || act._count.tentatives > 0) throw new ErreurMetier("questions_verrouillees");
}

async function ecrireQuestion(tx: Tx, questionId: string, q: DonneesQuestion) {
  await tx.choixReponse.deleteMany({ where: { questionId } });
  await tx.reponseAcceptee.deleteMany({ where: { questionId } });
  const choix = choixNormalises(q);
  if (choix.length) await tx.choixReponse.createMany({ data: choix.map((c) => ({ questionId, libelle: c.libelle, correct: c.correct })) });
  const acc = q.type === "COURTE" ? q.acceptees.filter(Boolean) : [];
  if (acc.length) await tx.reponseAcceptee.createMany({ data: acc.map((valeur) => ({ questionId, valeur })) });
}

export async function ajouterQuestion(a: ActeurEnseignant, activiteId: string, q: DonneesQuestion, opts: { origineIA?: boolean } = {}, maintenant = new Date()) {
  const { act, cours } = await activiteEnseignant(a, activiteId);
  questionsModifiables(act);
  return db.$transaction(async (tx) => {
    const ordre = (await tx.question.count({ where: { activiteId } })) + 1;
    const qu = await tx.question.create({ data: { activiteId, type: q.type, enonce: q.enonce, points: q.points, explication: q.explication, ordre, origineIA: !!opts.origineIA, valideeLe: opts.origineIA ? null : maintenant } });
    await ecrireQuestion(tx, qu.id, q);
    await journal(tx, { acteurId: a.id, sectionId: cours.sectionId, action: opts.origineIA ? "QUESTION_PROPOSEE_IA" : "QUESTION_AJOUTEE", entite: "Question", entiteId: qu.id, apres: { activiteId, type: q.type } });
    return qu.id;
  });
}

async function questionEnseignant(a: ActeurEnseignant, questionId: string) {
  const q = await db.question.findUnique({ where: { id: questionId } });
  if (!q) throw new ErreurMetier("introuvable");
  const r = await activiteEnseignant(a, q.activiteId);
  questionsModifiables(r.act);
  return { q, ...r };
}

/** Enregistrer une question (y compris une proposition de l'IA) vaut validation par l'enseignant. */
export async function modifierQuestion(a: ActeurEnseignant, questionId: string, d: DonneesQuestion, maintenant = new Date()) {
  const { q, cours } = await questionEnseignant(a, questionId);
  await db.$transaction(async (tx) => {
    await tx.question.update({ where: { id: questionId }, data: { type: d.type, enonce: d.enonce, points: d.points, explication: d.explication, valideeLe: maintenant } });
    await ecrireQuestion(tx, questionId, d);
    await journal(tx, { acteurId: a.id, sectionId: cours.sectionId, action: q.origineIA && !q.valideeLe ? "QUESTION_IA_VALIDEE" : "QUESTION_MODIFIEE", entite: "Question", entiteId: questionId, avant: { enonce: q.enonce, points: q.points.toString() }, apres: { enonce: d.enonce, points: d.points } });
  });
}

export async function validerQuestion(a: ActeurEnseignant, questionId: string, maintenant = new Date()) {
  const { q, cours } = await questionEnseignant(a, questionId);
  const complete = await db.question.findUnique({ where: { id: questionId }, include: { choix: true, reponsesAcceptees: true } });
  const err = questionIncomplete({ type: q.type as TypeQ, enonce: q.enonce, points: Number(q.points), choix: complete!.choix, reponsesAcceptees: complete!.reponsesAcceptees });
  if (err) throw new ErreurMetier(err);
  await db.$transaction(async (tx) => {
    await tx.question.update({ where: { id: questionId }, data: { valideeLe: maintenant } });
    await journal(tx, { acteurId: a.id, sectionId: cours.sectionId, action: "QUESTION_IA_VALIDEE", entite: "Question", entiteId: questionId });
  });
}

export async function supprimerQuestion(a: ActeurEnseignant, questionId: string) {
  const { q, cours } = await questionEnseignant(a, questionId);
  await db.$transaction(async (tx) => {
    await tx.question.delete({ where: { id: questionId } });
    const reste = await tx.question.findMany({ where: { activiteId: q.activiteId }, orderBy: { ordre: "asc" } });
    for (const [k, x] of reste.entries()) if (x.ordre !== k + 1) await tx.question.update({ where: { id: x.id }, data: { ordre: k + 1 } });
    await journal(tx, { acteurId: a.id, sectionId: cours.sectionId, action: "QUESTION_SUPPRIMEE", entite: "Question", entiteId: questionId, avant: { enonce: q.enonce, origineIA: q.origineIA } });
  });
}

export async function publierActivite(a: ActeurEnseignant, activiteId: string, maintenant = new Date()) {
  const { act, cours } = await activiteEnseignant(a, activiteId);
  if (act.statut !== "BROUILLON") throw new ErreurMetier("transition_invalide");
  const qs = await db.question.findMany({ where: { activiteId }, include: { choix: true, reponsesAcceptees: true } });
  if (!qs.length) throw new ErreurMetier("activite_sans_question");
  if (qs.some((q) => !q.valideeLe)) throw new ErreurMetier("questions_ia_non_validees");
  for (const q of qs) {
    const err = questionIncomplete({ type: q.type as TypeQ, enonce: q.enonce, points: Number(q.points), choix: q.choix, reponsesAcceptees: q.reponsesAcceptees });
    if (err) throw new ErreurMetier(err);
  }
  if (act.fermeLe && act.fermeLe <= maintenant) throw new ErreurMetier("dates_incoherentes");
  const etudiants = (await db.profilEtudiant.findMany({ where: filtreEtudiantsDuCours(cours, maintenant), select: { utilisateurId: true } })).map((p) => p.utilisateurId);
  await db.$transaction(async (tx) => {
    await tx.activite.update({ where: { id: activiteId }, data: { statut: "PUBLIEE", publieeLe: maintenant, ouvreLe: act.ouvreLe ?? maintenant } });
    await journal(tx, { acteurId: a.id, sectionId: cours.sectionId, action: "ACTIVITE_PUBLIEE", entite: "Activite", entiteId: activiteId, apres: { questions: qs.length } });
    await notifier(tx, etudiants, "activite_publiee", { cours: cours.matiere.intitule, titre: act.titre }, `/etudiant/activites/${activiteId}`, maintenant);
  });
}

export async function cloturerActivite(a: ActeurEnseignant, activiteId: string, maintenant = new Date()) {
  const { act, cours } = await activiteEnseignant(a, activiteId);
  if (act.statut !== "PUBLIEE") throw new ErreurMetier("transition_invalide");
  await db.$transaction(async (tx) => {
    await tx.activite.update({ where: { id: activiteId }, data: { statut: "CLOTUREE", clotureeLe: maintenant, fermeLe: act.fermeLe && act.fermeLe < maintenant ? act.fermeLe : maintenant } });
    await journal(tx, { acteurId: a.id, sectionId: cours.sectionId, action: "ACTIVITE_CLOTUREE", entite: "Activite", entiteId: activiteId });
  });
}

/** Publication des résultats : seulement quand chaque copie remise est corrigée. */
export async function publierResultats(a: ActeurEnseignant, activiteId: string, maintenant = new Date()) {
  const { act, cours } = await activiteEnseignant(a, activiteId);
  if (act.statut === "BROUILLON") throw new ErreurMetier("transition_invalide");
  if (act.resultatsPubliesLe) throw new ErreurMetier("deja_publie");
  const aCorriger = await db.tentative.count({ where: { activiteId, soumiseLe: { not: null }, statutCorrection: "A_CORRIGER" } });
  if (aCorriger) throw new ErreurMetier("copies_a_corriger");
  const tentatives = await db.tentative.findMany({ where: { activiteId, soumiseLe: { not: null } }, select: { etudiantId: true } });
  await db.$transaction(async (tx) => {
    await tx.activite.update({ where: { id: activiteId }, data: { resultatsPubliesLe: maintenant } });
    await journal(tx, { acteurId: a.id, sectionId: cours.sectionId, action: "RESULTATS_PUBLIES", entite: "Activite", entiteId: activiteId, apres: { copies: tentatives.length } });
    await notifier(tx, tentatives.map((t) => t.etudiantId), "resultats_publies", { cours: cours.matiere.intitule, titre: act.titre }, `/etudiant/activites/${activiteId}`, maintenant);
  });
}

// ---------------------------------------------------------------------------
// Côté étudiant
// ---------------------------------------------------------------------------

/** Heure limite de remise d'une tentative (durée chronométrée et clôture). */
export function limiteTentative(act: { dureeMinutes: number | null; fermeLe: Date | null }, debutLe: Date): Date | null {
  const parDuree = act.dureeMinutes ? new Date(debutLe.getTime() + act.dureeMinutes * 60_000) : null;
  if (parDuree && act.fermeLe) return parDuree < act.fermeLe ? parDuree : act.fermeLe;
  return parDuree ?? act.fermeLe;
}
const TOLERANCE_MS = 2 * 60_000; // délai de transmission accepté après l'heure limite

async function activiteEtudiant(e: ActeurEtudiant, activiteId: string) {
  const act = await db.activite.findUnique({ where: { id: activiteId } });
  if (!act || act.statut === "BROUILLON") throw new ErreurMetier("introuvable");
  const cours = await exigerCoursEtudiant(e, act.coursId);
  return { act, cours };
}

export async function demarrerTentative(e: ActeurEtudiant, activiteId: string, maintenant = new Date()) {
  const { act } = await activiteEtudiant(e, activiteId);
  if (etatActivite(act, maintenant) !== "ouverte") throw new ErreurMetier("activite_fermee");
  const existe = await db.tentative.findUnique({ where: { activiteId_etudiantId: { activiteId, etudiantId: e.id } } });
  if (existe) return existe.id;
  const t = await db.tentative.create({ data: { activiteId, etudiantId: e.id, debutLe: maintenant } });
  return t.id;
}

/** Remise de la copie : correction automatique immédiate des questions objectives. */
export async function soumettreTentative(e: ActeurEtudiant, activiteId: string, reponses: Record<string, string>, maintenant = new Date()) {
  const { act, cours } = await activiteEtudiant(e, activiteId);
  const t = await db.tentative.findUnique({ where: { activiteId_etudiantId: { activiteId, etudiantId: e.id } } });
  if (!t) throw new ErreurMetier("tentative_absente");
  if (t.soumiseLe) throw new ErreurMetier("deja_soumise");
  const limite = limiteTentative(act, t.debutLe);
  const horsDelai = !!limite && maintenant.getTime() > limite.getTime() + TOLERANCE_MS;
  const qs = await db.question.findMany({ where: { activiteId }, include: { choix: true, reponsesAcceptees: true }, orderBy: { ordre: "asc" } });
  let auto = 0;
  let manuel = false;
  const lignes = qs.map((q) => {
    const brut = horsDelai ? "" : String(reponses[q.id] ?? "").slice(0, 20_000);
    const valides = new Set(q.choix.map((c) => c.id));
    const contenu = estObjective(q.type as TypeQ) && q.type !== "COURTE" ? choixDe(brut).filter((x) => valides.has(x)).join(",") : brut;
    const pts = corrigerQuestion({ type: q.type as TypeQ, points: Number(q.points), choix: q.choix, reponsesAcceptees: q.reponsesAcceptees }, contenu);
    if (pts === null) manuel = manuel || !!contenu.trim(); else auto += pts;
    return { questionId: q.id, contenu, pointsAuto: pts === null ? (contenu.trim() ? null : 0) : pts };
  });
  const enseignants = (await db.affectationEnseignant.findMany({ where: { coursId: act.coursId, retireLe: null }, select: { enseignantId: true } })).map((x) => x.enseignantId);
  const etu = await db.utilisateur.findUnique({ where: { id: e.id }, select: { prenom: true, nom: true } });
  await db.$transaction(async (tx) => {
    const r = await tx.tentative.updateMany({ where: { id: t.id, soumiseLe: null }, data: { soumiseLe: maintenant, scoreAuto: auto, scoreFinal: manuel ? null : auto, statutCorrection: manuel ? "A_CORRIGER" : "AUTOMATIQUE" } });
    if (!r.count) throw new ErreurMetier("deja_soumise");
    for (const l of lignes) await tx.reponseEtudiant.create({ data: { tentativeId: t.id, ...l } });
    await journal(tx, { acteurId: e.id, sectionId: cours.sectionId, action: horsDelai ? "COPIE_HORS_DELAI" : "COPIE_REMISE", entite: "Tentative", entiteId: t.id });
    await notifier(tx, enseignants, "soumission_recue", { titre: act.titre, etudiant: `${etu?.prenom ?? ""} ${etu?.nom ?? ""}`.trim() }, `/enseignant/corrections/${t.id}`, maintenant);
  }, { timeout: 30_000 });
  return { horsDelai };
}

// ---------------------------------------------------------------------------
// Correction par l'enseignant
// ---------------------------------------------------------------------------

export const schemaCorrection = z.object({
  points: z.record(z.string(), z.union([z.literal(""), z.coerce.number().min(0, "points_invalides")])),
  observations: z.record(z.string(), z.string().max(2000, "trop_long")),
  observation: z.string().max(4000, "trop_long").optional(),
});

/** Enregistre les points des questions (ouvertes ou ajustées) et les observations ; la copie est corrigée quand chaque question a des points. */
export async function corrigerTentative(a: ActeurEnseignant, tentativeId: string, d: z.infer<typeof schemaCorrection>, maintenant = new Date()) {
  const t = await db.tentative.findUnique({ where: { id: tentativeId }, include: { reponses: { include: { question: true } }, activite: true } });
  if (!t || !t.soumiseLe) throw new ErreurMetier("introuvable");
  const cours = await exigerCoursEnseignant(a, t.activite.coursId);
  if (t.activite.resultatsPubliesLe) throw new ErreurMetier("resultats_deja_publies");
  let total = 0;
  let complet = true;
  const maj: { id: string; pointsManuels: number | null; observation: string | null }[] = [];
  for (const r of t.reponses) {
    const saisi = d.points[r.questionId];
    const max = Number(r.question.points);
    let manuels: number | null = r.pointsManuels === null ? null : Number(r.pointsManuels);
    if (saisi !== undefined && saisi !== "") {
      if (saisi > max) throw new ErreurMetier("points_superieurs_bareme");
      manuels = saisi;
    } else if (saisi === "") manuels = null;
    const retenu = manuels ?? (r.pointsAuto === null ? null : Number(r.pointsAuto));
    if (retenu === null) complet = false; else total += retenu;
    maj.push({ id: r.id, pointsManuels: manuels, observation: d.observations[r.questionId]?.trim() || null });
  }
  await db.$transaction(async (tx) => {
    for (const m of maj) await tx.reponseEtudiant.update({ where: { id: m.id }, data: { pointsManuels: m.pointsManuels, observation: m.observation, corrigeParId: a.id } });
    await tx.tentative.update({ where: { id: tentativeId }, data: { scoreFinal: complet ? total : null, statutCorrection: complet ? "CORRIGEE" : "A_CORRIGER", observation: d.observation?.trim() || null, corrigeeLe: complet ? maintenant : null, corrigeeParId: a.id } });
    await journal(tx, { acteurId: a.id, sectionId: cours.sectionId, action: "COPIE_CORRIGEE", entite: "Tentative", entiteId: tentativeId, avant: { scoreFinal: t.scoreFinal?.toString() ?? null }, apres: { scoreFinal: complet ? total : null } });
  });
  return { complet };
}

/** Note d'une copie ramenée au barème de l'activité. */
export function noteSurBareme(score: number, questions: { points: unknown }[], baremeMax: unknown) {
  const total = questions.reduce((n, q) => n + Number(q.points), 0);
  return surBareme(score, total, baremeMax === null || baremeMax === undefined ? null : Number(baremeMax));
}

/** Rappel « clôture proche » (tâche planifiée) : 24 h avant la clôture, aux étudiants sans copie remise. */
export async function rappelsCloture(maintenant = new Date()) {
  const dans24h = new Date(maintenant.getTime() + 24 * 3_600_000);
  const acts = await db.activite.findMany({ where: { statut: "PUBLIEE", fermeLe: { gt: maintenant, lte: dans24h } }, include: { cours: { include: { matiere: true } }, tentatives: { where: { soumiseLe: { not: null } }, select: { etudiantId: true } } } });
  let n = 0;
  for (const act of acts) {
    const lien = `/etudiant/activites/${act.id}`;
    const deja = new Set((await db.notification.findMany({ where: { type: "cloture_proche", lien }, select: { utilisateurId: true } })).map((x) => x.utilisateurId));
    const remis = new Set(act.tentatives.map((t) => t.etudiantId));
    const etudiants = (await db.profilEtudiant.findMany({ where: filtreEtudiantsDuCours(act.cours, maintenant), select: { utilisateurId: true } })).map((p) => p.utilisateurId).filter((id) => !remis.has(id) && !deja.has(id));
    if (etudiants.length) n += await db.$transaction((tx) => notifier(tx, etudiants, "cloture_proche", { titre: act.titre, cours: act.cours.matiere.intitule }, lien, maintenant));
    // L'enseignant est prévenu une fois, lui aussi.
    const lienEns = `/enseignant/${act.type === "EXERCICE" ? "exercices" : "interrogations"}/${act.id}`;
    if (!(await db.notification.count({ where: { type: "cloture_proche", lien: lienEns } }))) {
      const ens = (await db.affectationEnseignant.findMany({ where: { coursId: act.coursId, retireLe: null }, select: { enseignantId: true } })).map((x) => x.enseignantId);
      if (ens.length) n += await db.$transaction((tx) => notifier(tx, ens, "cloture_proche", { titre: act.titre, cours: act.cours.matiere.intitule }, lienEns, maintenant));
    }
  }
  return n;
}
