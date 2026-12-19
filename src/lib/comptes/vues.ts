import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";

/**
 * Lectures des écrans de gestion. Toutes les requêtes de Section sont FILTRÉES par les sections
 * administrées (recalculées depuis la session) : une section ne lit jamais les données d'une autre.
 */
const J = 86_400_000;

export async function statsSection(sectionIds: string[], maintenant = new Date()) {
  const s = { sectionId: { in: sectionIds } };
  const [demandes, enAttenteActivation, etudiants, enseignants, echecs, echeances] = await Promise.all([
    db.rattachementSection.count({ where: { ...s, statut: { in: ["EN_ATTENTE", "EN_VERIFICATION", "RENOUVELLEMENT_DEMANDE"] } } }),
    db.rattachementSection.count({ where: { ...s, statut: "APPROUVE" } }),
    db.rattachementSection.count({ where: { ...s, statut: "ACTIF", utilisateur: { role: "ETUDIANT" } } }),
    db.rattachementSection.count({ where: { ...s, statut: "ACTIF", utilisateur: { role: "ENSEIGNANT" } } }),
    db.envoiEmail.count({ where: { ...s, statut: "ECHEC" } }),
    db.rattachementSection.count({ where: { ...s, statut: "ACTIF", valideJusquau: { gt: maintenant, lte: new Date(maintenant.getTime() + 30 * J) } } }),
  ]);
  return { demandes, enAttenteActivation, etudiants, enseignants, echecs, echeances };
}

export const FILTRES_DEMANDES = {
  a_traiter: ["EN_ATTENTE", "EN_VERIFICATION", "RENOUVELLEMENT_DEMANDE"],
  correction: ["CORRECTION_DEMANDEE"],
  approuvees: ["APPROUVE"],
  actives: ["ACTIF"],
  refusees: ["REJETE"],
  toutes: null,
} as const;
export type FiltreDemandes = keyof typeof FILTRES_DEMANDES;

export async function listeDemandes(sectionIds: string[], filtre: FiltreDemandes) {
  const statuts = FILTRES_DEMANDES[filtre];
  return db.rattachementSection.findMany({
    where: { sectionId: { in: sectionIds }, utilisateur: { role: { in: ["ETUDIANT", "ENSEIGNANT"] } }, ...(statuts ? { statut: { in: [...statuts] } } : {}) },
    orderBy: { demandeLe: "desc" },
    take: 200,
    include: { section: { select: { nom: true } }, utilisateur: { select: { nom: true, postnom: true, prenom: true, role: true, numeroDemande: true, email: true } } },
  });
}

export async function detailDemande(sectionIds: string[], rattachementId: string) {
  const r = await db.rattachementSection.findFirst({
    where: { id: rattachementId, sectionId: { in: sectionIds } },
    include: {
      section: { select: { nom: true } },
      decisions: { orderBy: { creeLe: "asc" } },
      utilisateur: {
        select: {
          id: true, nom: true, postnom: true, prenom: true, email: true, telephone: true, role: true, statut: true, numeroDemande: true, origine: true, creeLe: true,
          profilEtudiant: { include: { promotion: { select: { libelle: true } } } }, profilEnseignant: true,
        },
      },
    },
  });
  if (!r) return null;
  // Seuls les envois de CETTE section sont visibles (jamais le contenu ni le code).
  const envoi = await db.envoiEmail.findFirst({
    where: { utilisateurId: r.utilisateurId, sectionId: r.sectionId, modele: "ACTIVATION" },
    orderBy: { creeLe: "desc" },
    select: { statut: true, creeLe: true, derniereErreur: true },
  });
  const acteurs = await nomsActeurs(r.decisions.map((d) => d.acteurId));
  return { r, envoi, acteurs };
}

export async function listeMembres(sectionIds: string[], role: "ETUDIANT" | "ENSEIGNANT") {
  return db.rattachementSection.findMany({
    where: { sectionId: { in: sectionIds }, utilisateur: { role }, statut: { in: ["ACTIF", "APPROUVE", "RENOUVELLEMENT_DEMANDE", "EXPIRE", "SUSPENDU"] } },
    orderBy: [{ utilisateur: { nom: "asc" } }],
    include: {
      section: { select: { nom: true } },
      utilisateur: { select: { nom: true, postnom: true, prenom: true, email: true, activeLe: true, profilEtudiant: { include: { promotion: { select: { libelle: true } } } }, profilEnseignant: true } },
    },
  });
}

/** E-mails en échec : d'une liste de sections, ou (Secrétariat) des comptes de gestion. */
export async function envoisEnEchec(sectionIds: string[] | "gestion") {
  const where: Prisma.EnvoiEmailWhereInput = sectionIds === "gestion"
    ? { statut: "ECHEC", utilisateur: { role: { in: ["SECTION_RESPONSABLE", "SECRETARIAT_ACADEMIQUE"] } } }
    : { statut: "ECHEC", sectionId: { in: sectionIds }, utilisateur: { role: { in: ["ETUDIANT", "ENSEIGNANT"] } } };
  return db.envoiEmail.findMany({
    where, orderBy: { echecLe: "desc" }, take: 100,
    select: { id: true, modele: true, destinataire: true, nomDestinataire: true, derniereErreur: true, echecLe: true, creeLe: true, sectionId: true },
  });
}

async function nomsActeurs(ids: (string | null)[]) {
  const uniques = [...new Set(ids.filter((x): x is string => !!x))];
  const u = await db.utilisateur.findMany({ where: { id: { in: uniques } }, select: { id: true, nom: true, prenom: true } });
  return Object.fromEntries(u.map((x) => [x.id, `${x.prenom} ${x.nom}`]));
}

export async function journal(sectionIds: string[] | null, limite = 200) {
  const lignes = await db.journalAudit.findMany({
    where: sectionIds ? { sectionId: { in: sectionIds } } : {},
    orderBy: { creeLe: "desc" }, take: limite,
    select: { id: true, action: true, entite: true, acteurId: true, creeLe: true, sectionId: true },
  });
  return { lignes, acteurs: await nomsActeurs(lignes.map((l) => l.acteurId)) };
}

export async function statsSecretariat(maintenant = new Date()) {
  const sections = await db.section.findMany({ where: { actif: true }, orderBy: { nom: "asc" }, select: { id: true, nom: true, code: true } });
  const groupes = await db.rattachementSection.groupBy({ by: ["sectionId", "statut"], _count: { _all: true }, where: { sectionId: { in: sections.map((s) => s.id) } } });
  const responsables = await db.rattachementSection.groupBy({ by: ["sectionId"], _count: { _all: true }, where: { statut: "ACTIF", utilisateur: { role: "SECTION_RESPONSABLE" } } });
  const compte = (sectionId: string, statuts: string[]) => groupes.filter((g) => g.sectionId === sectionId && statuts.includes(g.statut)).reduce((n, g) => n + g._count._all, 0);
  const etudiantsActifs = await db.rattachementSection.groupBy({ by: ["sectionId"], _count: { _all: true }, where: { statut: "ACTIF", utilisateur: { role: "ETUDIANT" }, OR: [{ valideJusquau: null }, { valideJusquau: { gt: maintenant } }] } });
  const enseignantsActifs = await db.rattachementSection.groupBy({ by: ["sectionId"], _count: { _all: true }, where: { statut: "ACTIF", utilisateur: { role: "ENSEIGNANT" }, OR: [{ valideJusquau: null }, { valideJusquau: { gt: maintenant } }] } });
  const n = (g: { sectionId: string; _count: { _all: number } }[], id: string) => g.find((x) => x.sectionId === id)?._count._all ?? 0;
  const parSection = sections.map((s) => ({
    ...s,
    demandes: compte(s.id, ["EN_ATTENTE", "EN_VERIFICATION", "RENOUVELLEMENT_DEMANDE"]),
    etudiants: n(etudiantsActifs, s.id), enseignants: n(enseignantsActifs, s.id), responsables: n(responsables, s.id),
  }));
  const echecsGestion = await db.envoiEmail.count({ where: { statut: "ECHEC", utilisateur: { role: { in: ["SECTION_RESPONSABLE", "SECRETARIAT_ACADEMIQUE"] } } } });
  const enAttenteValidation = await db.publication.count({ where: { statut: { in: ["SOUMISE", "EN_EXAMEN"] } } });
  return { parSection, echecsGestion, enAttenteValidation };
}

export async function listeResponsables() {
  return db.rattachementSection.findMany({
    where: { utilisateur: { role: "SECTION_RESPONSABLE" } },
    orderBy: [{ section: { nom: "asc" } }],
    include: { section: { select: { nom: true } }, utilisateur: { select: { nom: true, postnom: true, prenom: true, email: true, statut: true, activeLe: true } } },
  });
}
