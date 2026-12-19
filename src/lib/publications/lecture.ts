import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type { PublicCible } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import type { SessionLue } from "@/lib/auth/session";

/**
 * Publications EN LIGNE visibles par la personne connectée, d'après ses rattachements VALIDES :
 * section ciblée (ou toutes), promotion ciblée (ou toutes), public ciblé (ou tous).
 * Une annonce générale du Secrétariat (section nulle) apparaît dans toutes les sections.
 */
export async function publicationsVisibles(s: SessionLue, limite = 50) {
  const u = s.utilisateur;
  if (s.acces.espace === "secretariat") {
    return db.publication.findMany({ where: { statut: "PUBLIEE" }, orderBy: [{ urgente: "desc" }, { publieeLe: "desc" }], take: limite, include: { section: { select: { nom: true } } } });
  }
  const sections = s.acces.espace === "section" ? s.gerees : s.acces.sections;
  const publics: PublicCible[] = ["TOUS", u.role === "ETUDIANT" ? "ETUDIANTS" : u.role === "ENSEIGNANT" ? "ENSEIGNANTS" : "RESPONSABLES"];
  const promotionId = u.role === "ETUDIANT" ? (await db.profilEtudiant.findUnique({ where: { utilisateurId: u.id }, select: { promotionId: true } }))?.promotionId : null;
  const cible: Prisma.PublicationCibleWhereInput = {
    public: { in: publics },
    OR: [{ sectionId: null }, { sectionId: { in: sections } }],
    // Un enseignant ou un responsable voit les annonces de la section, toutes promotions confondues.
    ...(u.role === "ETUDIANT" ? { AND: [{ OR: [{ promotionId: null }, { promotionId: promotionId ?? "-" }] }] } : {}),
  };
  return db.publication.findMany({
    where: { statut: "PUBLIEE", cibles: { some: cible } },
    orderBy: [{ urgente: "desc" }, { publieeLe: "desc" }],
    take: limite,
    include: { section: { select: { nom: true } } },
  });
}

/** Publications d'une section (écran de gestion de la Section). */
export async function publicationsDeSection(sectionIds: string[]) {
  return db.publication.findMany({ where: { origine: "SECTION", sectionId: { in: sectionIds } }, orderBy: { majLe: "desc" }, take: 200, include: { section: { select: { nom: true } } } });
}

/** Publications du Secrétariat (annonces générales). */
export async function publicationsSecretariat() {
  return db.publication.findMany({ where: { origine: "SECRETARIAT" }, orderBy: { majLe: "desc" }, take: 200, include: { cibles: true } });
}

/** File d'examen du Secrétariat, et historique récent des décisions. */
export async function fileExamen() {
  const [aExaminer, traitees] = await Promise.all([
    db.publication.findMany({ where: { origine: "SECTION", statut: { in: ["SOUMISE", "EN_EXAMEN"] } }, orderBy: { soumiseLe: "asc" }, include: { section: { select: { nom: true } } } }),
    db.publication.findMany({ where: { origine: "SECTION", statut: { in: ["APPROUVEE_A_PUBLIER", "PROGRAMMEE", "PUBLIEE", "REJETEE", "CORRECTIONS_DEMANDEES", "RETIREE"] } }, orderBy: { majLe: "desc" }, take: 50, include: { section: { select: { nom: true } } } }),
  ]);
  return { aExaminer, traitees };
}

/** Détail d'une publication avec versions, décisions et noms des acteurs. */
export async function detailPublication(id: string) {
  const p = await db.publication.findUnique({
    where: { id },
    include: { section: { select: { nom: true } }, cibles: true, versions: { orderBy: { version: "desc" } }, decisions: { orderBy: { creeLe: "asc" } } },
  });
  if (!p) return null;
  const ids = [...new Set([p.auteurId, ...p.decisions.map((d) => d.acteurId), ...p.versions.map((v) => v.soumiseParId)])];
  const personnes = await db.utilisateur.findMany({ where: { id: { in: ids } }, select: { id: true, prenom: true, nom: true } });
  const noms = Object.fromEntries(personnes.map((x) => [x.id, `${x.prenom} ${x.nom}`]));
  const refs = await db.section.findMany({ where: { id: { in: p.cibles.map((c) => c.sectionId).filter((x): x is string => !!x) } }, select: { id: true, nom: true } });
  const promos = await db.promotion.findMany({ where: { id: { in: p.cibles.map((c) => c.promotionId).filter((x): x is string => !!x) } }, select: { id: true, libelle: true, sectionId: true } });
  return { p, noms, sections: Object.fromEntries(refs.map((s) => [s.id, s.nom])), promotions: Object.fromEntries(promos.map((x) => [x.id, x.libelle])) };
}

/** Notifications de la personne connectée (cloche). */
export async function notificationsDe(utilisateurId: string) {
  const [items, nonLues] = await Promise.all([
    db.notification.findMany({ where: { utilisateurId }, orderBy: { creeLe: "desc" }, take: 15 }),
    db.notification.count({ where: { utilisateurId, luLe: null } }),
  ]);
  return { items, nonLues };
}
