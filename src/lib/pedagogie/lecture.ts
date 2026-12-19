import "server-only";
import { db } from "@/lib/db";
import { filtreCoursEnseignant, filtreCoursEtudiant, filtreEtudiantsDuCours, type ActeurEnseignant, type ActeurEtudiant } from "./acces";
import { etatActivite } from "./activites";

/** Lectures des écrans pédagogiques : toujours bornées par le périmètre recalculé (acces.ts). */

const inclureCours = { matiere: true, promotion: true, section: { select: { id: true, nom: true, code: true } }, annee: true } as const;

export async function coursEnseignant(a: ActeurEnseignant) {
  const cours = await db.cours.findMany({ where: filtreCoursEnseignant(a), include: { ...inclureCours, _count: { select: { supports: { where: { archiveLe: null } }, activites: true } } }, orderBy: [{ section: { nom: "asc" } }, { promotion: { ordre: "asc" } }, { semestre: "asc" }] });
  const effectifs = await Promise.all(cours.map((c) => db.profilEtudiant.count({ where: filtreEtudiantsDuCours(c) })));
  return cours.map((c, i) => ({ ...c, effectif: effectifs[i] }));
}

export async function etudiantsDuCours(c: { sectionId: string; promotionId: string }) {
  return db.profilEtudiant.findMany({
    where: filtreEtudiantsDuCours(c),
    // Seules les informations utiles au travail pédagogique (ni e-mail, ni téléphone, ni données administratives).
    select: { utilisateurId: true, matricule: true, utilisateur: { select: { nom: true, postnom: true, prenom: true } } },
    orderBy: [{ utilisateur: { nom: "asc" } }, { utilisateur: { prenom: "asc" } }],
  });
}

/** Sections de l'enseignant : TOUS ses rattachements (actifs, en attente, expirés) et, pour les actifs, ses cours. */
export async function sectionsEnseignant(utilisateurId: string, a: ActeurEnseignant) {
  const [rattachements, cours] = await Promise.all([
    db.rattachementSection.findMany({ where: { utilisateurId }, include: { section: { select: { id: true, nom: true, code: true } } }, orderBy: { section: { nom: "asc" } } }),
    coursEnseignant(a),
  ]);
  return rattachements.map((r) => {
    const cs = cours.filter((c) => c.sectionId === r.sectionId);
    const promotions = [...new Map(cs.map((c) => [c.promotionId, { id: c.promotionId, libelle: c.promotion.libelle, ordre: c.promotion.ordre, effectif: c.effectif, cours: cs.filter((x) => x.promotionId === c.promotionId).map((x) => x.matiere.intitule) }])).values()].sort((x, y) => x.ordre - y.ordre);
    return { ...r, actif: a.sections.includes(r.sectionId), cours: cs, promotions };
  });
}

export async function activitesEnseignant(a: ActeurEnseignant, type?: "EXERCICE" | "INTERROGATION") {
  return db.activite.findMany({
    where: { cours: filtreCoursEnseignant(a), ...(type ? { type } : {}) },
    include: { cours: { include: inclureCours }, _count: { select: { questions: true } }, tentatives: { where: { soumiseLe: { not: null } }, select: { statutCorrection: true } } },
    orderBy: [{ creeLe: "desc" }],
  });
}

export async function copiesACorriger(a: ActeurEnseignant) {
  return db.tentative.findMany({
    where: { soumiseLe: { not: null }, activite: { cours: filtreCoursEnseignant(a) } },
    include: { activite: { include: { cours: { include: inclureCours } } } },
    orderBy: [{ statutCorrection: "asc" }, { soumiseLe: "desc" }],
    take: 500,
  });
}

export async function feuillesEnseignant(a: ActeurEnseignant) {
  return db.feuilleNotes.findMany({ where: { cours: filtreCoursEnseignant(a) }, include: { cours: { include: inclureCours }, _count: { select: { notes: true } } }, orderBy: { creeLe: "desc" } });
}

export async function tableauEnseignant(a: ActeurEnseignant, maintenant = new Date()) {
  const [cours, activites, aCorriger, feuilles] = await Promise.all([coursEnseignant(a), activitesEnseignant(a), db.tentative.count({ where: { soumiseLe: { not: null }, statutCorrection: "A_CORRIGER", activite: { cours: filtreCoursEnseignant(a) } } }), feuillesEnseignant(a)]);
  const enCours = activites.filter((x) => ["ouverte", "a_venir"].includes(etatActivite(x, maintenant)));
  const echeances = activites.filter((x) => x.statut === "PUBLIEE" && x.fermeLe && x.fermeLe > maintenant).sort((x, y) => x.fermeLe!.getTime() - y.fermeLe!.getTime()).slice(0, 6);
  const promotions = new Set(cours.map((c) => c.promotionId));
  return {
    cours, enCours, echeances, aCorriger,
    etudiants: cours.reduce((n, c) => n + c.effectif, 0),
    promotions: promotions.size,
    notesEnAttente: feuilles.filter((f) => f.statut === "EN_ATTENTE_VALIDATION" || f.statut === "RECTIFICATION_DEMANDEE").length,
    notesARetravailler: feuilles.filter((f) => f.statut === "BROUILLON" || f.statut === "A_CORRIGER" || f.statut === "EN_RECTIFICATION").length,
  };
}

// --------------------------------------------------------------------------- étudiant

export async function coursEtudiant(e: ActeurEtudiant) {
  return db.cours.findMany({
    where: filtreCoursEtudiant(e),
    include: { ...inclureCours, affectations: { where: { retireLe: null }, select: { enseignantId: true } }, _count: { select: { supports: { where: { archiveLe: null } } } } },
    orderBy: [{ semestre: "asc" }, { matiere: { intitule: "asc" } }],
  });
}

export async function supportsEtudiant(e: ActeurEtudiant) {
  return db.support.findMany({ where: { archiveLe: null, cours: filtreCoursEtudiant(e) }, include: { fichier: { select: { nomOriginal: true, taille: true, typeMime: true } }, cours: { include: { matiere: true } }, chapitre: true }, orderBy: { publieLe: "desc" } });
}

export async function activitesEtudiant(e: ActeurEtudiant) {
  return db.activite.findMany({
    where: { statut: { not: "BROUILLON" }, cours: filtreCoursEtudiant(e) },
    include: { cours: { include: { matiere: true } }, tentatives: { where: { etudiantId: e.id } }, questions: { select: { points: true } } },
    orderBy: [{ fermeLe: "asc" }],
  });
}

/** Noms des personnes (pour afficher l'enseignant d'un cours). */
export async function noms(ids: string[]) {
  const u = await db.utilisateur.findMany({ where: { id: { in: [...new Set(ids)] } }, select: { id: true, prenom: true, nom: true, postnom: true } });
  return new Map(u.map((x) => [x.id, [x.prenom, x.nom, x.postnom].filter(Boolean).join(" ")]));
}

/** Calendrier : créneaux hebdomadaires et échéances des évaluations, plus les annonces « examens / calendrier ». */
export async function calendrier(coursIds: string[], maintenant = new Date()) {
  const [creneaux, activites] = await Promise.all([
    db.creneauCours.findMany({ where: { coursId: { in: coursIds }, archiveLe: null }, include: { cours: { include: { matiere: true, promotion: true, section: { select: { nom: true } } } } }, orderBy: [{ jour: "asc" }, { heureDebut: "asc" }] }),
    db.activite.findMany({ where: { coursId: { in: coursIds }, statut: { not: "BROUILLON" }, OR: [{ fermeLe: { gte: new Date(maintenant.getTime() - 7 * 86_400_000) } }, { ouvreLe: { gte: maintenant } }] }, include: { cours: { include: { matiere: true, promotion: true } } }, orderBy: { ouvreLe: "asc" } }),
  ]);
  return { creneaux, activites };
}
