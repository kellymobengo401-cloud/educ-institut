import "server-only";
import type { Prisma, Role } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { enfiler } from "@/lib/email/file-envoi";
import { empreinteJeton, jetonAleatoire } from "@/lib/securite/crypto";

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
 * Émet le LIEN D'ACTIVATION d'un compte approuvé : invalide les liens précédents non utilisés,
 * crée un jeton à usage unique (empreinte seulement en base) et inscrit l'e-mail dans la file,
 * dans la même transaction. Le lien en clair n'existe que dans le contenu CHIFFRÉ de l'e-mail
 * en attente, effacé dès l'envoi. Il n'est adressé qu'à l'adresse e-mail du compte.
 */
export async function emettreLienActivation(tx: Tx, u: { id: string; email: string; prenom: string; nom: string; postnom?: string | null; langue: string; role: string }, sectionId: string | null, maintenant = new Date()): Promise<string> {
  const e = env();
  await tx.jetonUtilisateur.updateMany({ where: { utilisateurId: u.id, objet: "ACTIVATION_COMPTE", utiliseLe: null }, data: { utiliseLe: maintenant } });
  const jeton = jetonAleatoire();
  const j = await tx.jetonUtilisateur.create({
    data: { utilisateurId: u.id, objet: "ACTIVATION_COMPTE", jetonHash: empreinteJeton(jeton), expireLe: new Date(maintenant.getTime() + e.ACTIVATION_LINK_TTL_HOURS * 3_600_000), creeLe: maintenant },
  });
  const langue = u.langue === "en" ? "en" : "fr";
  return enfiler(tx, {
    parametres: { modele: "ACTIVATION", nom: u.prenom, lien: `${e.APP_URL}/${langue}/activer?jeton=${jeton}`, heures: e.ACTIVATION_LINK_TTL_HOURS, gestion: u.role === "SECTION_RESPONSABLE" || u.role === "SECRETARIAT_ACADEMIQUE" },
    destinataire: u.email,
    nomDestinataire: nomComplet(u),
    langue: u.langue,
    utilisateurId: u.id,
    sectionId,
    cleUnicite: `activation:${j.id}`,
  });
}

/** Le compte a-t-il déjà un lien d'activation encore utilisable ? */
export async function lienActivationEnCours(tx: Tx, utilisateurId: string, maintenant = new Date()): Promise<boolean> {
  return (await tx.jetonUtilisateur.count({ where: { utilisateurId, objet: "ACTIVATION_COMPTE", utiliseLe: null, expireLe: { gt: maintenant } } })) > 0;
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
