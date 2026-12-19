import "server-only";
import { z } from "zod";
import { db } from "@/lib/db";
import { ErreurMetier, journal } from "@/lib/comptes/commun";
import { notifier } from "./notifications";

/**
 * Organisation pédagogique, gérée PAR LA SECTION (groupe de droits REFERENTIEL) :
 * matières, cours (matière × promotion × année × semestre), attribution des enseignants,
 * créneaux d'emploi du temps. Un enseignant ne peut jamais s'attribuer un cours lui-même.
 */
export interface ActeurSection { id: string; sections: string[] }

function exiger(a: ActeurSection, sectionId: string) {
  if (!a.sections.includes(sectionId)) throw new ErreurMetier("hors_perimetre");
}

const txt = (max: number) => z.string().trim().min(1, "requis").max(max, "trop_long");
const opt = (max: number) => z.string().trim().max(max, "trop_long").optional().transform((v) => v || null);

export const schemaMatiere = z.object({ intitule: txt(150), code: opt(30) });
export const schemaCours = z.object({
  matiereId: z.string().uuid("requis"), promotionId: z.string().uuid("requis"),
  semestre: z.coerce.number().int().min(1, "semestre_invalide").max(2, "semestre_invalide"),
  volumeHoraire: z.union([z.literal(""), z.coerce.number().int().min(1).max(1000)]).optional().transform((v) => (v === "" || v === undefined ? null : v)),
});
export const schemaCreneau = z.object({
  jour: z.coerce.number().int().min(1).max(7),
  heureDebut: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "heure_invalide"),
  heureFin: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "heure_invalide"),
  salle: opt(60),
}).refine((c) => c.heureFin > c.heureDebut, { message: "heure_invalide", path: ["heureFin"] });

export async function creerMatiere(a: ActeurSection, sectionId: string, d: z.infer<typeof schemaMatiere>) {
  exiger(a, sectionId);
  return db.$transaction(async (tx) => {
    if (await tx.matiere.findFirst({ where: { sectionId, intitule: { equals: d.intitule, mode: "insensitive" } } })) throw new ErreurMetier("matiere_existe");
    const m = await tx.matiere.create({ data: { sectionId, intitule: d.intitule, code: d.code } });
    await journal(tx, { acteurId: a.id, sectionId, action: "MATIERE_CREEE", entite: "Matiere", entiteId: m.id, apres: d });
    return m.id;
  });
}

export async function modifierMatiere(a: ActeurSection, id: string, d: z.infer<typeof schemaMatiere> & { actif: boolean }) {
  return db.$transaction(async (tx) => {
    const m = await tx.matiere.findUnique({ where: { id } });
    if (!m) throw new ErreurMetier("introuvable");
    exiger(a, m.sectionId);
    if (await tx.matiere.findFirst({ where: { sectionId: m.sectionId, id: { not: id }, intitule: { equals: d.intitule, mode: "insensitive" } } })) throw new ErreurMetier("matiere_existe");
    await tx.matiere.update({ where: { id }, data: { intitule: d.intitule, code: d.code, actif: d.actif } });
    await journal(tx, { acteurId: a.id, sectionId: m.sectionId, action: "MATIERE_MODIFIEE", entite: "Matiere", entiteId: id, avant: { intitule: m.intitule, code: m.code, actif: m.actif }, apres: d });
  });
}

export async function creerCours(a: ActeurSection, sectionId: string, d: z.infer<typeof schemaCours>) {
  exiger(a, sectionId);
  return db.$transaction(async (tx) => {
    const [m, p, annee] = await Promise.all([
      tx.matiere.findFirst({ where: { id: d.matiereId, sectionId, actif: true } }),
      tx.promotion.findFirst({ where: { id: d.promotionId, sectionId, actif: true } }),
      tx.anneeAcademique.findFirst({ where: { active: true } }),
    ]);
    if (!m || !p) throw new ErreurMetier("hors_perimetre");
    if (!annee) throw new ErreurMetier("annee_inactive");
    if (await tx.cours.findFirst({ where: { matiereId: m.id, promotionId: p.id, anneeId: annee.id, semestre: d.semestre } })) throw new ErreurMetier("cours_existe");
    const c = await tx.cours.create({ data: { sectionId, matiereId: m.id, promotionId: p.id, anneeId: annee.id, semestre: d.semestre, volumeHoraire: d.volumeHoraire } });
    await journal(tx, { acteurId: a.id, sectionId, action: "COURS_CREE", entite: "Cours", entiteId: c.id, apres: { matiere: m.intitule, promotion: p.libelle, annee: annee.libelle, semestre: d.semestre } });
    return c.id;
  });
}

/** Enseignants pouvant recevoir un cours de la section : compte actif ET rattachement ACTIF à cette section. */
export function enseignantsAttribuables(sectionId: string, maintenant = new Date()) {
  return db.utilisateur.findMany({
    where: { role: "ENSEIGNANT", statut: "ACTIF", rattachements: { some: { sectionId, statut: "ACTIF", valideDepuis: { not: null }, OR: [{ valideJusquau: null }, { valideJusquau: { gt: maintenant } }] } } },
    orderBy: [{ nom: "asc" }, { prenom: "asc" }],
    select: { id: true, nom: true, postnom: true, prenom: true, email: true },
  });
}

export async function attribuerCours(a: ActeurSection, coursId: string, enseignantId: string, maintenant = new Date()) {
  return db.$transaction(async (tx) => {
    const c = await tx.cours.findUnique({ where: { id: coursId }, include: { matiere: true, promotion: true } });
    if (!c) throw new ErreurMetier("introuvable");
    exiger(a, c.sectionId);
    const ok = await tx.rattachementSection.findFirst({ where: { utilisateurId: enseignantId, sectionId: c.sectionId, statut: "ACTIF", utilisateur: { role: "ENSEIGNANT", statut: "ACTIF" }, OR: [{ valideJusquau: null }, { valideJusquau: { gt: maintenant } }] } });
    if (!ok) throw new ErreurMetier("enseignant_non_rattache");
    const existe = await tx.affectationEnseignant.findUnique({ where: { coursId_enseignantId: { coursId, enseignantId } } });
    if (existe && !existe.retireLe) throw new ErreurMetier("deja_attribue");
    if (existe) await tx.affectationEnseignant.update({ where: { id: existe.id }, data: { retireLe: null, retireParId: null, confirmeParId: a.id, confirmeLe: maintenant } });
    else await tx.affectationEnseignant.create({ data: { coursId, enseignantId, confirmeParId: a.id, confirmeLe: maintenant } });
    await journal(tx, { acteurId: a.id, sectionId: c.sectionId, action: "COURS_ATTRIBUE", entite: "Cours", entiteId: coursId, apres: { enseignantId } });
    await notifier(tx, [enseignantId], "cours_attribue", { cours: c.matiere.intitule, promotion: c.promotion.libelle }, `/enseignant/cours/${coursId}`, maintenant);
  });
}

/** Fin d'attribution : l'enseignant perd l'accès au cours ; ses supports, évaluations et notes restent conservés. */
export async function retirerAttribution(a: ActeurSection, coursId: string, enseignantId: string, maintenant = new Date()) {
  return db.$transaction(async (tx) => {
    const c = await tx.cours.findUnique({ where: { id: coursId } });
    if (!c) throw new ErreurMetier("introuvable");
    exiger(a, c.sectionId);
    const r = await tx.affectationEnseignant.updateMany({ where: { coursId, enseignantId, retireLe: null }, data: { retireLe: maintenant, retireParId: a.id } });
    if (!r.count) throw new ErreurMetier("introuvable");
    await journal(tx, { acteurId: a.id, sectionId: c.sectionId, action: "ATTRIBUTION_RETIREE", entite: "Cours", entiteId: coursId, avant: { enseignantId } });
  });
}

export async function ajouterCreneau(a: ActeurSection, coursId: string, d: z.infer<typeof schemaCreneau>) {
  return db.$transaction(async (tx) => {
    const c = await tx.cours.findUnique({ where: { id: coursId } });
    if (!c) throw new ErreurMetier("introuvable");
    exiger(a, c.sectionId);
    const cr = await tx.creneauCours.create({ data: { coursId, jour: d.jour, heureDebut: d.heureDebut, heureFin: d.heureFin, salle: d.salle, creeParId: a.id } });
    await journal(tx, { acteurId: a.id, sectionId: c.sectionId, action: "CRENEAU_AJOUTE", entite: "CreneauCours", entiteId: cr.id, apres: d });
  });
}

export async function retirerCreneau(a: ActeurSection, creneauId: string, maintenant = new Date()) {
  return db.$transaction(async (tx) => {
    const cr = await tx.creneauCours.findUnique({ where: { id: creneauId }, include: { cours: true } });
    if (!cr || cr.archiveLe) throw new ErreurMetier("introuvable");
    exiger(a, cr.cours.sectionId);
    await tx.creneauCours.update({ where: { id: creneauId }, data: { archiveLe: maintenant } });
    await journal(tx, { acteurId: a.id, sectionId: cr.cours.sectionId, action: "CRENEAU_RETIRE", entite: "CreneauCours", entiteId: creneauId });
  });
}

/** Vue Section : matières, promotions et cours avec leurs enseignants. */
export async function organisationSection(sectionIds: string[]) {
  const [matieres, promotions, cours, annee] = await Promise.all([
    db.matiere.findMany({ where: { sectionId: { in: sectionIds } }, orderBy: { intitule: "asc" }, include: { section: { select: { nom: true } }, _count: { select: { cours: true } } } }),
    db.promotion.findMany({ where: { sectionId: { in: sectionIds } }, orderBy: [{ sectionId: "asc" }, { ordre: "asc" }], include: { section: { select: { nom: true } }, _count: { select: { etudiants: true, cours: true } } } }),
    db.cours.findMany({
      where: { sectionId: { in: sectionIds } }, orderBy: [{ promotion: { ordre: "asc" } }, { semestre: "asc" }],
      include: { matiere: true, promotion: true, section: { select: { nom: true } }, annee: true, affectations: { where: { retireLe: null } }, creneaux: { where: { archiveLe: null }, orderBy: [{ jour: "asc" }, { heureDebut: "asc" }] } },
    }),
    db.anneeAcademique.findFirst({ where: { active: true } }),
  ]);
  return { matieres, promotions, cours, annee };
}
