import "server-only";
import type { Prisma, Role } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { enfiler } from "@/lib/email/file-envoi";
import { genererCode, empreinteCode } from "@/lib/securite/crypto";

export type Tx = Prisma.TransactionClient;

/** Erreur métier : `code` est une clé de traduction (messages : erreurs.<code>). */
export class ErreurMetier extends Error {
  constructor(public code: string) {
    super(code);
  }
}

/** Personne connectée qui agit, telle que reconstruite CÔTÉ SERVEUR depuis la session. */
export interface Acteur {
  id: string;
  role: Role;
  /** Sections que la personne peut administrer (responsable ou délégué « COMPTES »). */
  sectionsGerees: string[];
}

export function exigerSection(acteur: Acteur, sectionId: string) {
  if (!acteur.sectionsGerees.includes(sectionId)) throw new ErreurMetier("hors_perimetre");
}

export async function journal(tx: Tx, e: { acteurId?: string | null; sectionId?: string | null; action: string; entite: string; entiteId?: string | null; avant?: unknown; apres?: unknown }) {
  await tx.journalAudit.create({
    data: {
      acteurId: e.acteurId ?? null,
      sectionId: e.sectionId ?? null,
      action: e.action,
      entite: e.entite,
      entiteId: e.entiteId ?? null,
      avant: (e.avant ?? undefined) as Prisma.InputJsonValue | undefined,
      apres: (e.apres ?? undefined) as Prisma.InputJsonValue | undefined,
    },
  });
}

export function nomComplet(u: { prenom: string; nom: string; postnom?: string | null }) {
  return [u.prenom, u.nom, u.postnom].filter(Boolean).join(" ");
}

export function formaterDate(d: Date, langue: string) {
  return new Intl.DateTimeFormat(langue === "en" ? "en-GB" : "fr-FR", { dateStyle: "long", timeZone: "Africa/Kinshasa" }).format(d);
}

/**
 * Émet un code d'activation : invalide l'ancien code du compte, crée le nouveau (empreinte
 * seulement) et inscrit l'e-mail dans la file, dans la même transaction.
 * Le code en clair n'existe que dans le contenu CHIFFRÉ de l'e-mail en attente.
 */
export async function emettreCode(tx: Tx, u: { id: string; email: string; prenom: string; nom: string; postnom?: string | null; langue: string }, objet: "ACTIVATION" | "RENOUVELLEMENT", sectionId: string | null, maintenant = new Date()): Promise<string> {
  const e = env();
  await tx.codeActivation.updateMany({ where: { actifPour: u.id }, data: { actifPour: null, invalideLe: maintenant } });
  const code = genererCode();
  const c = await tx.codeActivation.create({
    data: {
      utilisateurId: u.id,
      objet,
      codeHmac: empreinteCode(u.id, code),
      expireLe: new Date(maintenant.getTime() + e.ACTIVATION_CODE_TTL_MINUTES * 60_000),
      actifPour: u.id,
      creeLe: maintenant,
    },
  });
  return enfiler(tx, {
    parametres: { modele: "ACTIVATION", nom: u.prenom, code, minutes: e.ACTIVATION_CODE_TTL_MINUTES, renouvellement: objet === "RENOUVELLEMENT" },
    destinataire: u.email,
    nomDestinataire: nomComplet(u),
    langue: u.langue,
    utilisateurId: u.id,
    sectionId,
    codeActivationId: c.id,
    cleUnicite: `code:${c.id}`,
  });
}

/** Sections qu'un compte administre (responsable, ou délégué disposant du groupe COMPTES). */
export async function sectionsGerees(utilisateurId: string, role: Role, maintenant = new Date()): Promise<string[]> {
  if (role !== "SECTION_RESPONSABLE" && role !== "SECTION_DELEGUE") return [];
  const r = await db.rattachementSection.findMany({
    where: { utilisateurId, statut: "ACTIF", valideDepuis: { not: null }, OR: [{ valideJusquau: null }, { valideJusquau: { gt: maintenant } }] },
    select: { sectionId: true },
  });
  const ids = r.map((x) => x.sectionId);
  if (role === "SECTION_RESPONSABLE") return ids;
  const p = await db.permissionDelegue.findMany({ where: { utilisateurId, groupe: "COMPTES", sectionId: { in: ids } }, select: { sectionId: true } });
  return p.map((x) => x.sectionId);
}
