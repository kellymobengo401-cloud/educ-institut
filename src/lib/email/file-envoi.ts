import "server-only";
import type { ModeleEmail, Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { chiffrer, dechiffrer } from "@/lib/securite/crypto";
import { rendre, type Langue, type ParametresModele } from "./modeles";
import { envoyer } from "./transport";

type Tx = Prisma.TransactionClient;

/** Délais entre deux tentatives après une erreur temporaire (réseau, limite, 5xx). */
const DELAIS_MINUTES = [1, 5, 30, 120];
export const ESSAIS_MAX = DELAIS_MINUTES.length + 1;

export interface DemandeEnvoi {
  parametres: ParametresModele;
  destinataire: string;
  nomDestinataire?: string | null;
  langue?: string;
  utilisateurId?: string | null;
  sectionId?: string | null;
  codeActivationId?: string | null;
  /** Rend l'envoi unique : un double clic ou un double traitement ne crée pas deux e-mails. */
  cleUnicite: string;
}

/**
 * Inscrit un e-mail dans la file, DANS la transaction de l'événement métier : il ne peut pas
 * y avoir d'approbation sans e-mail prévu, ni d'e-mail sans approbation.
 */
export async function enfiler(tx: Tx, d: DemandeEnvoi): Promise<string> {
  const existant = await tx.envoiEmail.findUnique({ where: { cleUnicite: d.cleUnicite }, select: { id: true } });
  if (existant) return existant.id;
  const e = await tx.envoiEmail.create({
    data: {
      modele: d.parametres.modele as ModeleEmail,
      langue: d.langue === "en" ? "en" : "fr",
      destinataire: d.destinataire,
      nomDestinataire: d.nomDestinataire ?? null,
      utilisateurId: d.utilisateurId ?? null,
      sectionId: d.sectionId ?? null,
      codeActivationId: d.codeActivationId ?? null,
      contenuChiffre: chiffrer(d.parametres),
      cleUnicite: d.cleUnicite,
    },
    select: { id: true },
  });
  return e.id;
}

export type Issue = "accepte" | "dev" | "reessai" | "echec" | "ignore";

/** Traite un envoi : un seul processus peut le prendre (réservation par compteur d'essais). */
export async function traiterEnvoi(id: string, maintenant = new Date()): Promise<Issue> {
  const env0 = await db.envoiEmail.findUnique({ where: { id }, include: { codeActivation: true } });
  if (!env0 || !["EN_ATTENTE", "A_REESSAYER"].includes(env0.statut)) return "ignore";
  if (env0.prochainEssaiLe && env0.prochainEssaiLe > maintenant) return "ignore";

  const reserve = await db.envoiEmail.updateMany({
    where: { id, statut: env0.statut, essais: env0.essais },
    data: { essais: { increment: 1 } },
  });
  if (reserve.count !== 1) return "ignore";

  const c = env0.codeActivation;
  if (c && (c.utiliseLe || c.invalideLe || c.expireLe <= maintenant)) {
    await db.envoiEmail.update({ where: { id }, data: { statut: "ECHEC", echecLe: maintenant, contenuChiffre: null, derniereErreur: "Code expiré ou remplacé avant l'envoi : un nouveau code doit être demandé." } });
    return "echec";
  }
  if (!env0.contenuChiffre) {
    await db.envoiEmail.update({ where: { id }, data: { statut: "ECHEC", echecLe: maintenant, derniereErreur: "Contenu indisponible." } });
    return "echec";
  }

  let parametres: ParametresModele;
  try {
    parametres = dechiffrer<ParametresModele>(env0.contenuChiffre);
  } catch {
    // Clé de chiffrement changée ou contenu altéré : échec définitif de CET envoi, sans bloquer la file.
    await db.envoiEmail.update({ where: { id }, data: { statut: "ECHEC", echecLe: maintenant, contenuChiffre: null, derniereErreur: "Contenu illisible (clé de chiffrement différente ou contenu altéré) : renvoyer depuis l'écran des e-mails non remis." } });
    return "echec";
  }
  const message = rendre(parametres, env0.langue as Langue, env().APP_URL);
  const r = await envoyer({ email: env0.destinataire, nom: env0.nomDestinataire }, message, env0.modele.toLowerCase(), env0.cleUnicite);

  if (r.ok && r.mode === "brevo") {
    await db.envoiEmail.update({ where: { id }, data: { statut: "ACCEPTE", accepteLe: maintenant, brevoMessageId: r.messageId, contenuChiffre: null, derniereErreur: null, prochainEssaiLe: null } });
    return "accepte";
  }
  if (r.ok) {
    await db.envoiEmail.update({ where: { id }, data: { statut: "DEV_FICHIER", contenuChiffre: null, derniereErreur: `Mode ${r.mode} : AUCUN envoi réel (${r.reference})`, prochainEssaiLe: null } });
    return "dev";
  }
  const essais = env0.essais + 1;
  if (r.definitif || essais >= ESSAIS_MAX) {
    await db.envoiEmail.update({ where: { id }, data: { statut: "ECHEC", echecLe: maintenant, contenuChiffre: null, derniereErreur: r.erreur, prochainEssaiLe: null } });
    return "echec";
  }
  const delai = DELAIS_MINUTES[Math.min(essais - 1, DELAIS_MINUTES.length - 1)];
  await db.envoiEmail.update({ where: { id }, data: { statut: "A_REESSAYER", derniereErreur: r.erreur, prochainEssaiLe: new Date(maintenant.getTime() + delai * 60_000) } });
  return "reessai";
}

/** Traite les envois en attente et les nouvelles tentatives arrivées à échéance. */
export async function traiterFile(maintenant = new Date(), limite = 50) {
  const ids = await db.envoiEmail.findMany({
    where: { statut: { in: ["EN_ATTENTE", "A_REESSAYER"] }, OR: [{ prochainEssaiLe: null }, { prochainEssaiLe: { lte: maintenant } }] },
    orderBy: { creeLe: "asc" },
    take: limite,
    select: { id: true },
  });
  const bilan: Record<Issue, number> = { accepte: 0, dev: 0, reessai: 0, echec: 0, ignore: 0 };
  for (const { id } of ids) {
    try {
      bilan[await traiterEnvoi(id, maintenant)]++;
    } catch (e) {
      // Une erreur imprévue sur un envoi ne doit jamais bloquer les suivants.
      console.error("[file-envoi]", id, e instanceof Error ? e.message : e);
      bilan.ignore++;
    }
  }
  return bilan;
}

/** Envoie immédiatement les e-mails créés par une action (sans attendre la tâche planifiée). */
export async function envoyerMaintenant(ids: string[], maintenant = new Date()) {
  for (const id of ids) {
    try {
      await traiterEnvoi(id, maintenant);
    } catch {
      // L'envoi reste EN_ATTENTE : la tâche planifiée le reprendra.
    }
  }
}

/** Événements Brevo (webhook) : livraison confirmée ou échec définitif. */
const LIVRE = new Set(["delivered"]);
const ECHEC = new Set(["hard_bounce", "invalid_email", "blocked", "error", "spam", "unsubscribed"]);

export async function enregistrerEvenementBrevo(evt: { event?: string; "message-id"?: string; [k: string]: unknown }) {
  const messageId = typeof evt["message-id"] === "string" ? evt["message-id"] : null;
  const nom = typeof evt.event === "string" ? evt.event : "inconnu";
  const envoi = messageId ? await db.envoiEmail.findUnique({ where: { brevoMessageId: messageId } }) : null;
  await db.evenementEmail.create({ data: { envoiId: envoi?.id ?? null, brevoMessageId: messageId, evenement: nom, details: { event: nom, date: typeof evt.date === "string" ? evt.date : null, reason: typeof evt.reason === "string" ? evt.reason : null } } });
  if (!envoi) return;
  if (LIVRE.has(nom) && envoi.statut === "ACCEPTE") {
    await db.envoiEmail.update({ where: { id: envoi.id }, data: { statut: "DELIVRE", delivreLe: new Date() } });
  } else if (ECHEC.has(nom) && envoi.statut !== "ECHEC") {
    await db.envoiEmail.update({ where: { id: envoi.id }, data: { statut: "ECHEC", echecLe: new Date(), derniereErreur: `Brevo : ${nom}${typeof evt.reason === "string" ? ` (${evt.reason})` : ""}` } });
  }
}
