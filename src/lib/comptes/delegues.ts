import "server-only";
import { z } from "zod";
import type { GroupePermission } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { ErreurMetier, emettreLienActivation, journal } from "./commun";

/**
 * Délégués de section (D21–D22) : comptes nominatifs créés par le RESPONSABLE de la section,
 * activés par lien comme tous les comptes, avec des droits limités par groupe. Le responsable
 * modifie ou retire ces droits à tout moment ; rien n'est supprimé (historique conservé).
 */
export const GROUPES: GroupePermission[] = ["COMPTES", "REFERENTIEL", "NOTES", "SUPPORTS", "PUBLICATIONS", "BORDEREAUX"];

export const schemaDelegue = z.object({
  nom: z.string().trim().min(1, "requis").max(80, "trop_long"),
  postnom: z.string().trim().max(80, "trop_long").optional().transform((v) => v || null),
  prenom: z.string().trim().min(1, "requis").max(80, "trop_long"),
  email: z.string().trim().toLowerCase().email("email_invalide").max(160, "trop_long"),
  telephone: z.string().trim().max(30, "trop_long").optional().transform((v) => v || null),
  langue: z.enum(["fr", "en"]).default("fr"),
  sectionId: z.string().uuid("requis"),
  groupes: z.array(z.enum(GROUPES as [GroupePermission, ...GroupePermission[]])).min(1, "groupes_requis"),
});

export interface ActeurResponsable { id: string; role: string; sections: string[] }

function exigerResponsable(a: ActeurResponsable, sectionId: string) {
  if (a.role !== "SECTION_RESPONSABLE" || !a.sections.includes(sectionId)) throw new ErreurMetier("hors_perimetre");
}

export async function creerDelegue(a: ActeurResponsable, d: z.infer<typeof schemaDelegue>, maintenant = new Date()) {
  exigerResponsable(a, d.sectionId);
  return db.$transaction(async (tx) => {
    if (await tx.utilisateur.findUnique({ where: { email: d.email }, select: { id: true } })) throw new ErreurMetier("email_utilise");
    const u = await tx.utilisateur.create({
      data: { role: "SECTION_DELEGUE", statut: "DEMANDE", email: d.email, nom: d.nom, postnom: d.postnom, prenom: d.prenom, telephone: d.telephone, langue: d.langue, origine: "CREEE_PAR_SECTION", creeParId: a.id, creeLe: maintenant },
    });
    const r = await tx.rattachementSection.create({ data: { utilisateurId: u.id, sectionId: d.sectionId, statut: "APPROUVE", origine: "CREEE_PAR_SECTION", decideParId: a.id, decideLe: maintenant, demandeLe: maintenant } });
    await tx.decisionRattachement.create({ data: { rattachementId: r.id, type: "INSCRIPTION", decision: "APPROUVE", acteurId: a.id, creeLe: maintenant } });
    for (const groupe of d.groupes) await tx.permissionDelegue.create({ data: { utilisateurId: u.id, sectionId: d.sectionId, groupe, accordeParId: a.id, accordeLe: maintenant } });
    await journal(tx, { acteurId: a.id, sectionId: d.sectionId, action: "DELEGUE_CREE", entite: "Utilisateur", entiteId: u.id, apres: { email: d.email, groupes: d.groupes } });
    const envoi = await emettreLienActivation(tx, u, d.sectionId, maintenant);
    return { utilisateurId: u.id, envois: [envoi] };
  });
}

/** Remplace les droits d'un délégué dans une section (aucun droit = accès à la section suspendu). */
export async function modifierDroits(a: ActeurResponsable, delegueId: string, sectionId: string, groupes: GroupePermission[], maintenant = new Date()) {
  exigerResponsable(a, sectionId);
  const valides = [...new Set(groupes.filter((g) => GROUPES.includes(g)))];
  return db.$transaction(async (tx) => {
    const r = await tx.rattachementSection.findFirst({ where: { utilisateurId: delegueId, sectionId, utilisateur: { role: "SECTION_DELEGUE" } } });
    if (!r) throw new ErreurMetier("introuvable");
    const avant = (await tx.permissionDelegue.findMany({ where: { utilisateurId: delegueId, sectionId } })).map((p) => p.groupe);
    await tx.permissionDelegue.deleteMany({ where: { utilisateurId: delegueId, sectionId, groupe: { notIn: valides } } });
    for (const groupe of valides.filter((g) => !avant.includes(g))) await tx.permissionDelegue.create({ data: { utilisateurId: delegueId, sectionId, groupe, accordeParId: a.id, accordeLe: maintenant } });
    if (!valides.length && r.statut === "ACTIF") {
      await tx.rattachementSection.update({ where: { id: r.id }, data: { statut: "SUSPENDU" } });
      await tx.session.deleteMany({ where: { utilisateurId: delegueId } });
    } else if (valides.length && r.statut === "SUSPENDU") {
      await tx.rattachementSection.update({ where: { id: r.id }, data: { statut: "ACTIF" } });
    }
    await journal(tx, { acteurId: a.id, sectionId, action: valides.length ? "DELEGUE_DROITS_MODIFIES" : "DELEGUE_RETIRE", entite: "Utilisateur", entiteId: delegueId, avant: { groupes: avant }, apres: { groupes: valides } });
  });
}

export async function deleguesDe(sectionIds: string[]) {
  const r = await db.rattachementSection.findMany({
    where: { sectionId: { in: sectionIds }, utilisateur: { role: "SECTION_DELEGUE" } },
    include: { section: { select: { id: true, nom: true } }, utilisateur: { select: { id: true, nom: true, postnom: true, prenom: true, email: true, statut: true, permissions: { select: { sectionId: true, groupe: true } } } } },
    orderBy: [{ section: { nom: "asc" } }, { utilisateur: { nom: "asc" } }],
  });
  return r.map((x) => ({ ...x, groupes: x.utilisateur.permissions.filter((p) => p.sectionId === x.sectionId).map((p) => p.groupe) }));
}

/** Groupes accordés à un délégué (toutes sections actives confondues) : sert au filtrage du menu. */
export async function groupesDelegue(utilisateurId: string, sectionIds: string[]) {
  const p = await db.permissionDelegue.findMany({ where: { utilisateurId, sectionId: { in: sectionIds } }, select: { groupe: true } });
  return [...new Set(p.map((x) => x.groupe))];
}
