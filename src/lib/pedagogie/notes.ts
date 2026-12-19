import "server-only";
import { z } from "zod";
import type { StatutFeuille } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { ErreurMetier, journal, type Tx } from "@/lib/comptes/commun";
import { exigerCoursEnseignant, filtreEtudiantsDuCours, type ActeurEnseignant, type ActeurEtudiant } from "./acces";
import { noteSurBareme } from "./activites";
import { notifier } from "./notifications";

/**
 * Notes officielles (circuit rigoureux) :
 *   BROUILLON (saisie) → EN_ATTENTE_VALIDATION (soumise à la Section) → VALIDEE | A_CORRIGER
 *   A_CORRIGER → (corrections) → EN_ATTENTE_VALIDATION
 *   VALIDEE → RECTIFICATION_DEMANDEE (motif) → EN_RECTIFICATION (accord de la Section) → EN_ATTENTE_VALIDATION → VALIDEE
 * Une note VALIDÉE n'est jamais modifiable directement. Chaque valeur est conservée (NoteVersion,
 * ancienne et nouvelle valeur) ; seules les valeurs validées (valeurValidee) sont visibles des étudiants.
 */
const EDITABLES: StatutFeuille[] = ["BROUILLON", "A_CORRIGER", "EN_RECTIFICATION"];

export const schemaFeuille = z.object({
  coursId: z.string().uuid("requis"),
  libelleEvaluation: z.string().trim().min(1, "requis").max(150, "trop_long"),
  baremeMax: z.coerce.number().positive("nombre_invalide").max(1000, "nombre_invalide"),
  activiteId: z.string().uuid().optional().or(z.literal("")).transform((v) => v || null),
});

/** Valeur saisie : vide = non saisie ; « ABS » = absence ; sinon nombre (virgule acceptée). */
export function lireValeur(brut: string, bareme: number): { valeur: number | null; absent: boolean } | "vide" | "invalide" {
  const s = brut.trim().replace(",", ".");
  if (!s) return "vide";
  if (/^abs(ent)?$/i.test(s)) return { valeur: null, absent: true };
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return "invalide";
  const v = Number(s);
  if (v < 0 || v > bareme) return "invalide";
  return { valeur: v, absent: false };
}

/** Import « matricule;note » (ou tabulation / virgule entre colonnes), une ligne par étudiant. */
export function analyserImport(texte: string): { matricule: string; note: string }[] {
  return texte.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((l) => {
    const [matricule, ...reste] = l.split(/[;\t]|,(?=\s*(?:\d|abs))/i);
    return { matricule: (matricule ?? "").trim(), note: reste.join("").trim() };
  }).filter((x) => x.matricule && !/^matricule$/i.test(x.matricule));
}

async function feuilleEnseignant(a: ActeurEnseignant, feuilleId: string) {
  const f = await db.feuilleNotes.findUnique({ where: { id: feuilleId } });
  if (!f) throw new ErreurMetier("introuvable");
  const cours = await exigerCoursEnseignant(a, f.coursId);
  return { f, cours };
}

async function historique(tx: Tx, feuilleId: string, de: StatutFeuille | null, vers: StatutFeuille, acteurId: string, commentaire: string | null, maintenant: Date) {
  await tx.historiqueFeuilleNotes.create({ data: { feuilleId, deStatut: de, versStatut: vers, acteurId, commentaire, creeLe: maintenant } });
}

/** Création d'une feuille ; si une évaluation est choisie, les notes sont préremplies d'après les copies corrigées. */
export async function creerFeuille(a: ActeurEnseignant, d: z.infer<typeof schemaFeuille>, maintenant = new Date()) {
  const c = await exigerCoursEnseignant(a, d.coursId);
  let prerempli = new Map<string, number>();
  if (d.activiteId) {
    const act = await db.activite.findFirst({ where: { id: d.activiteId, coursId: c.id }, include: { questions: { select: { points: true } }, tentatives: { where: { soumiseLe: { not: null }, scoreFinal: { not: null } } } } });
    if (!act) throw new ErreurMetier("hors_perimetre");
    const bareme = act.baremeMax ? Number(act.baremeMax) : act.questions.reduce((n, q) => n + Number(q.points), 0);
    prerempli = new Map(act.tentatives.map((t) => [t.etudiantId, Math.round((noteSurBareme(Number(t.scoreFinal), act.questions, act.baremeMax) / (bareme || 1)) * d.baremeMax * 100) / 100]));
  }
  return db.$transaction(async (tx) => {
    const f = await tx.feuilleNotes.create({ data: { sectionId: c.sectionId, coursId: c.id, libelleEvaluation: d.libelleEvaluation, baremeMax: d.baremeMax, enseignantId: a.id, activiteId: d.activiteId, creeLe: maintenant } });
    await historique(tx, f.id, null, "BROUILLON", a.id, null, maintenant);
    for (const [etudiantId, valeur] of prerempli) {
      const n = await tx.note.create({ data: { feuilleId: f.id, etudiantId, valeur } });
      await tx.noteVersion.create({ data: { noteId: n.id, version: 1, valeur, auteurId: a.id, motif: "Prérempli depuis l'évaluation", creeLe: maintenant } });
    }
    await journal(tx, { acteurId: a.id, sectionId: c.sectionId, action: "FEUILLE_NOTES_CREEE", entite: "FeuilleNotes", entiteId: f.id, apres: { libelle: d.libelleEvaluation, bareme: d.baremeMax, prerempli: prerempli.size } });
    return f.id;
  });
}

/**
 * Saisie (individuelle ou importée) : uniquement pour les étudiants du cours et tant que la feuille est
 * modifiable. Chaque changement de valeur crée une version (ancienne valeur conservée).
 */
export async function saisirNotes(a: ActeurEnseignant, feuilleId: string, saisies: { etudiantId: string; brut: string; observation?: string }[], motif: string | null, maintenant = new Date()) {
  const { f, cours } = await feuilleEnseignant(a, feuilleId);
  if (!EDITABLES.includes(f.statut)) throw new ErreurMetier("feuille_verrouillee");
  if (f.statut === "EN_RECTIFICATION" && !motif?.trim()) throw new ErreurMetier("motif_requis");
  const bareme = Number(f.baremeMax);
  const autorises = new Set((await db.profilEtudiant.findMany({ where: filtreEtudiantsDuCours(cours, maintenant), select: { utilisateurId: true } })).map((p) => p.utilisateurId));
  const erreurs: string[] = [];
  const valides: { etudiantId: string; valeur: number | null; observation: string | null }[] = [];
  for (const s of saisies) {
    if (!autorises.has(s.etudiantId)) { erreurs.push(s.etudiantId); continue; }
    const v = lireValeur(s.brut, bareme);
    if (v === "invalide") { erreurs.push(s.etudiantId); continue; }
    if (v === "vide") continue;
    valides.push({ etudiantId: s.etudiantId, valeur: v.valeur, observation: v.absent ? (s.observation?.trim() || "Absent") : (s.observation?.trim() || null) });
  }
  if (erreurs.length) return { enregistrees: 0, erreurs };
  let n = 0;
  await db.$transaction(async (tx) => {
    for (const v of valides) {
      const ex = await tx.note.findUnique({ where: { feuilleId_etudiantId: { feuilleId, etudiantId: v.etudiantId } }, include: { versions: { orderBy: { version: "desc" }, take: 1 } } });
      const avant = ex?.valeur === null || ex?.valeur === undefined ? null : Number(ex.valeur);
      if (ex && avant === v.valeur && (ex.observation ?? null) === v.observation) continue;
      const note = ex
        ? await tx.note.update({ where: { id: ex.id }, data: { valeur: v.valeur, observation: v.observation } })
        : await tx.note.create({ data: { feuilleId, etudiantId: v.etudiantId, valeur: v.valeur, observation: v.observation } });
      await tx.noteVersion.create({ data: { noteId: note.id, version: (ex?.versions[0]?.version ?? 0) + 1, valeur: v.valeur, auteurId: a.id, motif: motif?.trim() || null, creeLe: maintenant } });
      n++;
    }
    if (n) await journal(tx, { acteurId: a.id, sectionId: f.sectionId, action: f.statut === "EN_RECTIFICATION" ? "NOTES_RECTIFIEES" : "NOTES_SAISIES", entite: "FeuilleNotes", entiteId: feuilleId, apres: { notes: n, motif } });
  }, { timeout: 30_000 });
  return { enregistrees: n, erreurs: [] };
}

async function responsablesSection(tx: Tx, sectionId: string) {
  return (await tx.rattachementSection.findMany({ where: { sectionId, statut: "ACTIF", utilisateur: { role: { in: ["SECTION_RESPONSABLE", "SECTION_DELEGUE"] }, statut: "ACTIF" } }, select: { utilisateurId: true } })).map((r) => r.utilisateurId);
}

/** Soumission à la Section : chaque étudiant du cours doit avoir une note (ou une absence). */
export async function soumettreFeuille(a: ActeurEnseignant, feuilleId: string, maintenant = new Date()) {
  const { f, cours } = await feuilleEnseignant(a, feuilleId);
  if (!EDITABLES.includes(f.statut)) throw new ErreurMetier("transition_invalide");
  const etudiants = (await db.profilEtudiant.findMany({ where: filtreEtudiantsDuCours(cours, maintenant), select: { utilisateurId: true } })).map((p) => p.utilisateurId);
  if (!etudiants.length) throw new ErreurMetier("aucun_etudiant");
  const notes = await db.note.findMany({ where: { feuilleId, etudiantId: { in: etudiants } } });
  if (notes.length < etudiants.length) throw new ErreurMetier("notes_incompletes");
  await db.$transaction(async (tx) => {
    const r = await tx.feuilleNotes.updateMany({ where: { id: feuilleId, statut: f.statut }, data: { statut: "EN_ATTENTE_VALIDATION", soumiseLe: maintenant, motifRetour: null } });
    if (!r.count) throw new ErreurMetier("transition_invalide");
    await historique(tx, feuilleId, f.statut, "EN_ATTENTE_VALIDATION", a.id, null, maintenant);
    await journal(tx, { acteurId: a.id, sectionId: f.sectionId, action: "NOTES_SOUMISES", entite: "FeuilleNotes", entiteId: feuilleId, apres: { notes: notes.length } });
    await notifier(tx, await responsablesSection(tx, f.sectionId), "notes_soumises", { cours: cours.matiere.intitule, evaluation: f.libelleEvaluation }, `/section/notes/${feuilleId}`, maintenant);
  });
}

/** Demande de rectification d'une feuille VALIDÉE (motif obligatoire) : décision de la Section. */
export async function demanderRectification(a: ActeurEnseignant, feuilleId: string, motif: string, maintenant = new Date()) {
  const { f, cours } = await feuilleEnseignant(a, feuilleId);
  if (f.statut !== "VALIDEE") throw new ErreurMetier("transition_invalide");
  if (motif.trim().length < 5) throw new ErreurMetier("motif_requis");
  await db.$transaction(async (tx) => {
    await tx.demandeRectification.create({ data: { feuilleId, demandeurId: a.id, motif: motif.trim(), creeLe: maintenant } });
    await tx.feuilleNotes.update({ where: { id: feuilleId }, data: { statut: "RECTIFICATION_DEMANDEE" } });
    await historique(tx, feuilleId, "VALIDEE", "RECTIFICATION_DEMANDEE", a.id, motif.trim(), maintenant);
    await journal(tx, { acteurId: a.id, sectionId: f.sectionId, action: "RECTIFICATION_DEMANDEE", entite: "FeuilleNotes", entiteId: feuilleId, apres: { motif } });
    await notifier(tx, await responsablesSection(tx, f.sectionId), "rectification_demandee", { cours: cours.matiere.intitule, evaluation: f.libelleEvaluation }, `/section/notes/${feuilleId}`, maintenant);
  });
}

// ---------------------------------------------------------------------------
// Décisions de la Section (groupe NOTES)
// ---------------------------------------------------------------------------

export interface ActeurNotes { id: string; sections: string[] }

async function feuilleSection(a: ActeurNotes, feuilleId: string) {
  const f = await db.feuilleNotes.findUnique({ where: { id: feuilleId }, include: { cours: { include: { matiere: true } } } });
  if (!f || !a.sections.includes(f.sectionId)) throw new ErreurMetier("introuvable");
  return f;
}

/** Validation : les valeurs deviennent OFFICIELLES (visibles des étudiants). */
export async function validerFeuille(a: ActeurNotes, feuilleId: string, maintenant = new Date()) {
  const f = await feuilleSection(a, feuilleId);
  if (f.statut !== "EN_ATTENTE_VALIDATION") throw new ErreurMetier("transition_invalide");
  const notes = await db.note.findMany({ where: { feuilleId } });
  await db.$transaction(async (tx) => {
    const r = await tx.feuilleNotes.updateMany({ where: { id: feuilleId, statut: "EN_ATTENTE_VALIDATION" }, data: { statut: "VALIDEE", valideeLe: maintenant, valideeParId: a.id } });
    if (!r.count) throw new ErreurMetier("transition_invalide");
    for (const n of notes) await tx.note.update({ where: { id: n.id }, data: { valeurValidee: n.valeur, observationValidee: n.observation, valideeLe: maintenant } });
    await historique(tx, feuilleId, "EN_ATTENTE_VALIDATION", "VALIDEE", a.id, null, maintenant);
    await journal(tx, { acteurId: a.id, sectionId: f.sectionId, action: "NOTES_VALIDEES", entite: "FeuilleNotes", entiteId: feuilleId, apres: { notes: notes.length } });
    await notifier(tx, [f.enseignantId], "notes_validees", { cours: f.cours.matiere.intitule, evaluation: f.libelleEvaluation }, `/enseignant/notes/${feuilleId}`, maintenant);
    await notifier(tx, notes.map((n) => n.etudiantId), "notes_validees", { cours: f.cours.matiere.intitule, evaluation: f.libelleEvaluation }, `/etudiant/notes`, maintenant);
  }, { timeout: 30_000 });
}

export async function retournerFeuille(a: ActeurNotes, feuilleId: string, motif: string, maintenant = new Date()) {
  const f = await feuilleSection(a, feuilleId);
  if (f.statut !== "EN_ATTENTE_VALIDATION") throw new ErreurMetier("transition_invalide");
  if (motif.trim().length < 5) throw new ErreurMetier("motif_requis");
  // Une feuille déjà validée une fois revient en rectification (les valeurs officielles restent en place).
  const dejaValidee = !!f.valideeLe;
  const vers: StatutFeuille = dejaValidee ? "EN_RECTIFICATION" : "A_CORRIGER";
  await db.$transaction(async (tx) => {
    await tx.feuilleNotes.update({ where: { id: feuilleId }, data: { statut: vers, motifRetour: motif.trim() } });
    await historique(tx, feuilleId, "EN_ATTENTE_VALIDATION", vers, a.id, motif.trim(), maintenant);
    await journal(tx, { acteurId: a.id, sectionId: f.sectionId, action: "NOTES_RETOURNEES", entite: "FeuilleNotes", entiteId: feuilleId, apres: { motif } });
    await notifier(tx, [f.enseignantId], "notes_retournees", { cours: f.cours.matiere.intitule, evaluation: f.libelleEvaluation }, `/enseignant/notes/${feuilleId}`, maintenant);
  });
}

export async function deciderRectification(a: ActeurNotes, feuilleId: string, accepter: boolean, motif: string | null, maintenant = new Date()) {
  const f = await feuilleSection(a, feuilleId);
  if (f.statut !== "RECTIFICATION_DEMANDEE") throw new ErreurMetier("transition_invalide");
  const dem = await db.demandeRectification.findFirst({ where: { feuilleId, statut: "EN_ATTENTE" }, orderBy: { creeLe: "desc" } });
  if (!dem) throw new ErreurMetier("introuvable");
  if (!accepter && !motif?.trim()) throw new ErreurMetier("motif_requis");
  const vers: StatutFeuille = accepter ? "EN_RECTIFICATION" : "VALIDEE";
  await db.$transaction(async (tx) => {
    await tx.demandeRectification.update({ where: { id: dem.id }, data: { statut: accepter ? "ACCEPTE" : "REFUSE", decideurId: a.id, decideLe: maintenant } });
    await tx.feuilleNotes.update({ where: { id: feuilleId }, data: { statut: vers, motifRetour: accepter ? null : motif!.trim() } });
    await historique(tx, feuilleId, "RECTIFICATION_DEMANDEE", vers, a.id, motif?.trim() || null, maintenant);
    await journal(tx, { acteurId: a.id, sectionId: f.sectionId, action: accepter ? "RECTIFICATION_ACCEPTEE" : "RECTIFICATION_REFUSEE", entite: "FeuilleNotes", entiteId: feuilleId, apres: { motif } });
    await notifier(tx, [f.enseignantId], "rectification_decidee", { cours: f.cours.matiere.intitule, evaluation: f.libelleEvaluation }, `/enseignant/notes/${feuilleId}`, maintenant);
  });
}

// ---------------------------------------------------------------------------
// Lecture
// ---------------------------------------------------------------------------

/** Notes OFFICIELLES de l'étudiant (valeurs validées uniquement, jamais les saisies en cours). */
export async function notesOfficielles(e: ActeurEtudiant) {
  return db.note.findMany({
    where: { etudiantId: e.id, valideeLe: { not: null }, feuille: { sectionId: e.sectionId } },
    include: { feuille: { include: { cours: { include: { matiere: true, annee: true } } } } },
    orderBy: [{ feuille: { cours: { semestre: "asc" } } }, { valideeLe: "desc" }],
  });
}

/** Import d'une liste « matricule;note » : les matricules sont résolus CÔTÉ SERVEUR parmi les étudiants du cours. */
export async function importerNotes(a: ActeurEnseignant, feuilleId: string, texte: string, motif: string | null, maintenant = new Date()) {
  const { cours } = await feuilleEnseignant(a, feuilleId);
  const etudiants = await db.profilEtudiant.findMany({ where: filtreEtudiantsDuCours(cours, maintenant), select: { utilisateurId: true, matricule: true } });
  const parMatricule = new Map(etudiants.filter((e) => e.matricule).map((e) => [e.matricule!.toLowerCase(), e.utilisateurId]));
  const lignes = analyserImport(texte);
  if (!lignes.length) throw new ErreurMetier("import_vide");
  const inconnus = lignes.filter((l) => !parMatricule.has(l.matricule.toLowerCase())).map((l) => l.matricule);
  if (inconnus.length) throw new ErreurMetier("import_matricules_inconnus");
  const r = await saisirNotes(a, feuilleId, lignes.map((l) => ({ etudiantId: parMatricule.get(l.matricule.toLowerCase())!, brut: l.note })), motif, maintenant);
  if (r.erreurs.length) throw new ErreurMetier("import_valeurs_invalides");
  return { enregistrees: r.enregistrees, lignes: lignes.length };
}
