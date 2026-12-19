import "server-only";
import type { GroupePermission } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { ErreurMetier } from "@/lib/comptes/commun";
import type { SessionLue } from "@/lib/auth/session";

/**
 * Droits pédagogiques, toujours recalculés CÔTÉ SERVEUR à partir de la session :
 * - enseignant : uniquement les cours qui lui sont ATTRIBUÉS par la Section (attribution non retirée)
 *   ET dont la section fait partie de ses rattachements ACTIFS (un rattachement expiré ferme
 *   seulement cette section, pas les autres) ;
 * - étudiant : les cours de SA promotion, dans sa section, pour l'année académique active ;
 * - section : les sections administrées (responsable : tout ; délégué : groupe accordé).
 */
export interface ActeurEnseignant { id: string; sections: string[] }
export interface ActeurEtudiant { id: string; sectionId: string; promotionId: string }

export function acteurEnseignant(s: SessionLue): ActeurEnseignant {
  if (s.acces.espace !== "enseignant") throw new ErreurMetier("non_autorise");
  return { id: s.utilisateur.id, sections: s.acces.sections };
}

export async function acteurEtudiant(s: SessionLue): Promise<ActeurEtudiant> {
  if (s.acces.espace !== "etudiant") throw new ErreurMetier("non_autorise");
  const p = await db.profilEtudiant.findUnique({ where: { utilisateurId: s.utilisateur.id }, select: { sectionId: true, promotionId: true } });
  if (!p || !s.acces.sections.includes(p.sectionId)) throw new ErreurMetier("non_autorise");
  return { id: s.utilisateur.id, sectionId: p.sectionId, promotionId: p.promotionId };
}

/** Sections où un compte de Section peut agir pour un groupe de droits (responsable : tous les groupes). */
export async function sectionsPour(s: SessionLue, groupe: GroupePermission): Promise<string[]> {
  if (s.acces.espace !== "section") throw new ErreurMetier("non_autorise");
  const u = s.utilisateur;
  if (u.role === "SECTION_RESPONSABLE") return s.acces.sections;
  const p = await db.permissionDelegue.findMany({ where: { utilisateurId: u.id, groupe, sectionId: { in: s.acces.sections } }, select: { sectionId: true } });
  return p.map((x) => x.sectionId);
}

/** Filtre Prisma : cours attribués à l'enseignant dans ses sections actives. */
export function filtreCoursEnseignant(a: ActeurEnseignant) {
  return { sectionId: { in: a.sections }, affectations: { some: { enseignantId: a.id, retireLe: null } } };
}

/** Filtre Prisma : cours de la promotion de l'étudiant (année académique active). */
export function filtreCoursEtudiant(a: ActeurEtudiant) {
  return { sectionId: a.sectionId, promotionId: a.promotionId, annee: { active: true } };
}

/** Cours attribué à l'enseignant, sinon refus (jamais d'auto-attribution). */
export async function exigerCoursEnseignant(a: ActeurEnseignant, coursId: string) {
  const c = await db.cours.findFirst({ where: { id: coursId, ...filtreCoursEnseignant(a) }, include: { matiere: true, promotion: true, section: { select: { id: true, nom: true } }, annee: true } });
  if (!c) throw new ErreurMetier("cours_non_attribue");
  return c;
}

export async function exigerCoursEtudiant(a: ActeurEtudiant, coursId: string) {
  const c = await db.cours.findFirst({ where: { id: coursId, ...filtreCoursEtudiant(a) }, include: { matiere: true, promotion: true, section: { select: { id: true, nom: true } } } });
  if (!c) throw new ErreurMetier("non_autorise");
  return c;
}

/** Étudiants d'un cours : profil dans la section et la promotion du cours, rattachement principal actif. */
export function filtreEtudiantsDuCours(c: { sectionId: string; promotionId: string }, maintenant = new Date()) {
  return {
    sectionId: c.sectionId,
    promotionId: c.promotionId,
    utilisateur: {
      statut: "ACTIF" as const,
      rattachements: { some: { sectionId: c.sectionId, principal: true, statut: "ACTIF" as const, valideDepuis: { not: null }, OR: [{ valideJusquau: null }, { valideJusquau: { gt: maintenant } }] } },
    },
  };
}
