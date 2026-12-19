import "server-only";
import { db } from "@/lib/db";
import { compter, enregistrer, HEURE } from "@/lib/securite/limites";
import { etatSuivi, type EtatSuivi } from "./regles";

export interface SuiviDemande {
  numeroDemande: string;
  prenom: string;
  role: string;
  deposeeLe: Date;
  sections: { section: string; etat: EtatSuivi; motif: string | null; decideLe: Date | null }[];
}

/**
 * « Suivre ma demande » : numéro de demande + e-mail, les deux doivent correspondre.
 * Facultatif : l'activation se fait par le lien reçu par e-mail. Ne révèle jamais le lien ; le motif n'est affiché que pour un rejet ou une correction.
 */
export async function suivreDemande(numero: string, email: string, ip: string, maintenant = new Date()): Promise<SuiviDemande | "introuvable" | "trop_de_tentatives"> {
  const cle = `suivi:ip:${ip}`;
  if ((await compter(cle, HEURE, db, maintenant)) >= 20) return "trop_de_tentatives";
  const u = await db.utilisateur.findFirst({
    where: { numeroDemande: numero.trim().toUpperCase(), email: email.trim().toLowerCase() },
    include: {
      rattachements: { include: { section: { select: { nom: true } } }, orderBy: { demandeLe: "asc" } },
      jetons: { where: { objet: "ACTIVATION_COMPTE", utiliseLe: null }, orderBy: { creeLe: "desc" }, take: 1, select: { expireLe: true } },
    },
  });
  if (!u) {
    await enregistrer(cle, db, maintenant);
    return "introuvable";
  }
  const lien = u.jetons[0] ?? null;
  return {
    numeroDemande: u.numeroDemande!,
    prenom: u.prenom,
    role: u.role,
    deposeeLe: u.creeLe,
    sections: u.rattachements.map((r) => ({
      section: r.section.nom,
      etat: etatSuivi(r, u.statut === "ACTIF", lien, maintenant),
      motif: r.statut === "REJETE" || r.statut === "CORRECTION_DEMANDEE" ? r.motif : null,
      decideLe: r.decideLe,
    })),
  };
}
