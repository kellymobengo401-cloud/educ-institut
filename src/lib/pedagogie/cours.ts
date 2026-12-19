import "server-only";
import { z } from "zod";
import { db } from "@/lib/db";
import { ErreurMetier, journal } from "@/lib/comptes/commun";
import { exigerCoursEnseignant, filtreEtudiantsDuCours, type ActeurEnseignant } from "./acces";
import { enregistrerFichier, type FichierRecu } from "./fichiers";
import { notifier } from "./notifications";

/**
 * Travail de l'enseignant sur SES cours attribués : informations pédagogiques, chapitres,
 * informations publiées aux étudiants, supports (dépôt, modification, remplacement, archivage).
 * Chaque fonction revérifie l'attribution du cours (exigerCoursEnseignant).
 */
const txt = (max: number) => z.string().trim().min(1, "requis").max(max, "trop_long");
const opt = (max: number) => z.string().trim().max(max, "trop_long").optional().transform((v) => v || null);

export const schemaInfosCours = z.object({ description: opt(4000), objectifs: opt(4000) });
export const schemaChapitre = z.object({ titre: txt(200), description: opt(2000) });
export const schemaInformation = z.object({ titre: txt(200), contenu: txt(5000) });
export const schemaSupport = z.object({ titre: txt(200), description: opt(2000), chapitreId: z.string().uuid().optional().or(z.literal("")).transform((v) => v || null) });

async function idsEtudiants(c: { sectionId: string; promotionId: string }) {
  return (await db.profilEtudiant.findMany({ where: filtreEtudiantsDuCours(c), select: { utilisateurId: true } })).map((p) => p.utilisateurId);
}

export async function modifierInfosCours(a: ActeurEnseignant, coursId: string, d: z.infer<typeof schemaInfosCours>, maintenant = new Date()) {
  const c = await exigerCoursEnseignant(a, coursId);
  await db.$transaction(async (tx) => {
    await tx.cours.update({ where: { id: coursId }, data: { description: d.description, objectifs: d.objectifs, majLe: maintenant } });
    await journal(tx, { acteurId: a.id, sectionId: c.sectionId, action: "COURS_INFOS_MODIFIEES", entite: "Cours", entiteId: coursId, avant: { description: c.description, objectifs: c.objectifs }, apres: d });
  });
}

export async function ajouterChapitre(a: ActeurEnseignant, coursId: string, d: z.infer<typeof schemaChapitre>) {
  const c = await exigerCoursEnseignant(a, coursId);
  return db.$transaction(async (tx) => {
    const n = await tx.chapitreCours.count({ where: { coursId } });
    const ch = await tx.chapitreCours.create({ data: { coursId, titre: d.titre, description: d.description, ordre: n + 1 } });
    await journal(tx, { acteurId: a.id, sectionId: c.sectionId, action: "CHAPITRE_AJOUTE", entite: "ChapitreCours", entiteId: ch.id, apres: d });
    return ch.id;
  });
}

async function chapitreDe(a: ActeurEnseignant, chapitreId: string) {
  const ch = await db.chapitreCours.findUnique({ where: { id: chapitreId } });
  if (!ch) throw new ErreurMetier("introuvable");
  const c = await exigerCoursEnseignant(a, ch.coursId);
  return { ch, c };
}

export async function modifierChapitre(a: ActeurEnseignant, chapitreId: string, d: z.infer<typeof schemaChapitre>) {
  const { ch, c } = await chapitreDe(a, chapitreId);
  await db.$transaction(async (tx) => {
    await tx.chapitreCours.update({ where: { id: chapitreId }, data: { titre: d.titre, description: d.description } });
    await journal(tx, { acteurId: a.id, sectionId: c.sectionId, action: "CHAPITRE_MODIFIE", entite: "ChapitreCours", entiteId: chapitreId, avant: { titre: ch.titre, description: ch.description }, apres: d });
  });
}

/** Déplace un chapitre d'un rang (haut/bas) ; l'ordre des autres est conservé. */
export async function deplacerChapitre(a: ActeurEnseignant, chapitreId: string, sens: "haut" | "bas") {
  const { ch } = await chapitreDe(a, chapitreId);
  const tous = await db.chapitreCours.findMany({ where: { coursId: ch.coursId, archiveLe: null }, orderBy: { ordre: "asc" } });
  const i = tous.findIndex((x) => x.id === chapitreId);
  const j = sens === "haut" ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= tous.length) return;
  [tous[i], tous[j]] = [tous[j], tous[i]];
  await db.$transaction(tous.map((x, k) => db.chapitreCours.update({ where: { id: x.id }, data: { ordre: k + 1 } })));
}

export async function archiverChapitre(a: ActeurEnseignant, chapitreId: string, maintenant = new Date()) {
  const { c } = await chapitreDe(a, chapitreId);
  await db.$transaction(async (tx) => {
    await tx.chapitreCours.update({ where: { id: chapitreId }, data: { archiveLe: maintenant } });
    await tx.support.updateMany({ where: { chapitreId }, data: { chapitreId: null } });
    await journal(tx, { acteurId: a.id, sectionId: c.sectionId, action: "CHAPITRE_ARCHIVE", entite: "ChapitreCours", entiteId: chapitreId });
  });
}

export async function publierInformation(a: ActeurEnseignant, coursId: string, d: z.infer<typeof schemaInformation>, maintenant = new Date()) {
  const c = await exigerCoursEnseignant(a, coursId);
  const etudiants = await idsEtudiants(c);
  return db.$transaction(async (tx) => {
    const i = await tx.informationCours.create({ data: { coursId, auteurId: a.id, titre: d.titre, contenu: d.contenu, publieLe: maintenant } });
    await journal(tx, { acteurId: a.id, sectionId: c.sectionId, action: "INFORMATION_COURS_PUBLIEE", entite: "InformationCours", entiteId: i.id, apres: { titre: d.titre } });
    await notifier(tx, etudiants, "information_cours", { cours: c.matiere.intitule, titre: d.titre }, `/etudiant/cours/${coursId}`, maintenant);
    return i.id;
  });
}

export async function retirerInformation(a: ActeurEnseignant, informationId: string, maintenant = new Date()) {
  const i = await db.informationCours.findUnique({ where: { id: informationId } });
  if (!i || i.archiveLe) throw new ErreurMetier("introuvable");
  const c = await exigerCoursEnseignant(a, i.coursId);
  await db.$transaction(async (tx) => {
    await tx.informationCours.update({ where: { id: informationId }, data: { archiveLe: maintenant } });
    await journal(tx, { acteurId: a.id, sectionId: c.sectionId, action: "INFORMATION_COURS_RETIREE", entite: "InformationCours", entiteId: informationId });
  });
}

/**
 * Dépôt d'un support pour un ou plusieurs cours attribués (même fichier, une fiche par cours :
 * chaque promotion destinataire est un cours précis). Publié immédiatement pour les étudiants concernés.
 */
export async function deposerSupport(a: ActeurEnseignant, coursIds: string[], d: z.infer<typeof schemaSupport>, f: FichierRecu, maintenant = new Date()) {
  const ids = [...new Set(coursIds)];
  if (!ids.length) throw new ErreurMetier("cours_requis");
  const cours = await Promise.all(ids.map((id) => exigerCoursEnseignant(a, id)));
  if (d.chapitreId) {
    const ch = await db.chapitreCours.findFirst({ where: { id: d.chapitreId, coursId: { in: ids }, archiveLe: null } });
    if (!ch) throw new ErreurMetier("hors_perimetre");
  }
  const destinataires = await Promise.all(cours.map((c) => idsEtudiants(c)));
  return db.$transaction(async (tx) => {
    const fichierId = await enregistrerFichier(tx, f, { sectionId: cours[0].sectionId, auteurId: a.id });
    const crees: string[] = [];
    for (const [k, c] of cours.entries()) {
      const s = await tx.support.create({
        data: { sectionId: c.sectionId, coursId: c.id, chapitreId: d.chapitreId && (await tx.chapitreCours.count({ where: { id: d.chapitreId, coursId: c.id } })) ? d.chapitreId : null, titre: d.titre, description: d.description, fichierId, auteurId: a.id, publieLe: maintenant },
      });
      await tx.supportVersion.create({ data: { supportId: s.id, version: 1, fichierId, auteurId: a.id, creeLe: maintenant } });
      await journal(tx, { acteurId: a.id, sectionId: c.sectionId, action: "SUPPORT_PUBLIE", entite: "Support", entiteId: s.id, apres: { titre: d.titre, cours: c.matiere.intitule, promotion: c.promotion.libelle, fichier: f.nom } });
      await notifier(tx, destinataires[k], "support_publie", { cours: c.matiere.intitule, titre: d.titre }, `/etudiant/supports`, maintenant);
      crees.push(s.id);
    }
    return crees;
  }, { timeout: 30_000 });
}

async function supportDe(a: ActeurEnseignant, supportId: string) {
  const s = await db.support.findUnique({ where: { id: supportId } });
  if (!s) throw new ErreurMetier("introuvable");
  const c = await exigerCoursEnseignant(a, s.coursId);
  return { s, c };
}

export async function modifierSupport(a: ActeurEnseignant, supportId: string, d: z.infer<typeof schemaSupport>, maintenant = new Date()) {
  const { s, c } = await supportDe(a, supportId);
  if (d.chapitreId && !(await db.chapitreCours.count({ where: { id: d.chapitreId, coursId: s.coursId, archiveLe: null } }))) throw new ErreurMetier("hors_perimetre");
  await db.$transaction(async (tx) => {
    await tx.support.update({ where: { id: supportId }, data: { titre: d.titre, description: d.description, chapitreId: d.chapitreId, majLe: maintenant } });
    await journal(tx, { acteurId: a.id, sectionId: c.sectionId, action: "SUPPORT_MODIFIE", entite: "Support", entiteId: supportId, avant: { titre: s.titre, description: s.description, chapitreId: s.chapitreId }, apres: d });
  });
}

/** Remplacement du fichier : l'ancien est CONSERVÉ dans l'historique des versions. */
export async function remplacerSupport(a: ActeurEnseignant, supportId: string, f: FichierRecu, maintenant = new Date()) {
  const { s, c } = await supportDe(a, supportId);
  await db.$transaction(async (tx) => {
    const fichierId = await enregistrerFichier(tx, f, { sectionId: c.sectionId, auteurId: a.id });
    const version = s.version + 1;
    await tx.supportVersion.create({ data: { supportId, version, fichierId, auteurId: a.id, creeLe: maintenant } });
    await tx.support.update({ where: { id: supportId }, data: { fichierId, version, majLe: maintenant } });
    await journal(tx, { acteurId: a.id, sectionId: c.sectionId, action: "SUPPORT_REMPLACE", entite: "Support", entiteId: supportId, avant: { version: s.version, fichierId: s.fichierId }, apres: { version, fichierId, fichier: f.nom } });
  }, { timeout: 30_000 });
}

/** Archiver = retirer de l'espace Étudiant (rien n'est effacé) ; restaurer = republier. */
export async function archiverSupport(a: ActeurEnseignant, supportId: string, archiver: boolean, maintenant = new Date()) {
  const { s, c } = await supportDe(a, supportId);
  await db.$transaction(async (tx) => {
    await tx.support.update({ where: { id: supportId }, data: { archiveLe: archiver ? maintenant : null, majLe: maintenant } });
    await journal(tx, { acteurId: a.id, sectionId: c.sectionId, action: archiver ? "SUPPORT_ARCHIVE" : "SUPPORT_RESTAURE", entite: "Support", entiteId: supportId, avant: { archiveLe: s.archiveLe } });
  });
}
