/**
 * Règles d'accès PURES (sans base de données), testées unitairement (docs/06 §B.2, §B.5).
 *
 * L'autorisation d'accès est portée par le RATTACHEMENT à une section, pas par le compte :
 *  - étudiant : son rattachement principal doit être dans une période valide ;
 *  - enseignant : au moins un rattachement valide ; il ne voit QUE ces sections ;
 *  - responsable / délégué de section : rattachement actif (sans échéance annuelle) ;
 *  - Secrétariat académique : compte actif.
 */
import type { Role, StatutCompte, StatutRattachement } from "@/generated/prisma/enums";

export interface RattachementLu {
  id: string;
  sectionId: string;
  statut: StatutRattachement;
  principal: boolean;
  valideDepuis: Date | null;
  valideJusquau: Date | null;
}

export interface CompteLu {
  role: Role;
  statut: StatutCompte;
  rattachements: RattachementLu[];
}

export type Espace = "secretariat" | "section" | "enseignant" | "etudiant";

export interface Acces {
  /** Espace ouvert, ou `null` si l'utilisateur doit d'abord renouveler (ou attendre une décision). */
  espace: Espace | null;
  /** Sections dans lesquelles l'utilisateur peut agir maintenant. */
  sections: string[];
  /** Rattachements échus ou proches de l'échéance (pour l'écran de renouvellement). */
  renouvelables: string[];
}

const STATUTS_EN_PERIODE: StatutRattachement[] = ["ACTIF", "RENOUVELLEMENT_DEMANDE", "APPROUVE"];

/** Une période d'accès est en cours : déjà activée, non échue, ni rejetée ni suspendue. */
export function periodeValide(r: RattachementLu, maintenant: Date): boolean {
  if (!STATUTS_EN_PERIODE.includes(r.statut) || !r.valideDepuis) return false;
  return r.valideJusquau === null || r.valideJusquau > maintenant;
}

export function calculerAcces(c: CompteLu, maintenant = new Date(), joursAvantEcheance = 30): Acces {
  if (c.statut !== "ACTIF") return { espace: null, sections: [], renouvelables: [] };
  if (c.role === "SECRETARIAT_ACADEMIQUE") return { espace: "secretariat", sections: [], renouvelables: [] };

  const valides = c.rattachements.filter((r) => periodeValide(r, maintenant));
  const seuil = new Date(maintenant.getTime() + joursAvantEcheance * 86_400_000);
  const renouvelables = c.rattachements
    .filter((r) => r.valideDepuis && r.valideJusquau && (r.valideJusquau <= seuil || r.statut === "EXPIRE") && r.statut !== "REJETE" && r.statut !== "SUSPENDU")
    .map((r) => r.id);

  if (c.role === "ETUDIANT") {
    const p = valides.find((r) => r.principal);
    return { espace: p ? "etudiant" : null, sections: p ? [p.sectionId] : [], renouvelables };
  }
  const sections = [...new Set(valides.map((r) => r.sectionId))];
  if (c.role === "ENSEIGNANT") return { espace: sections.length ? "enseignant" : null, sections, renouvelables };
  return { espace: sections.length ? "section" : null, sections, renouvelables: [] };
}

/** Ajoute des mois calendaires (le 31 janvier + 1 mois donne le dernier jour de février). */
export function ajouterMois(d: Date, mois: number): Date {
  const r = new Date(d.getTime());
  const jour = r.getUTCDate();
  r.setUTCDate(1);
  r.setUTCMonth(r.getUTCMonth() + mois);
  const dernier = new Date(Date.UTC(r.getUTCFullYear(), r.getUTCMonth() + 1, 0)).getUTCDate();
  r.setUTCDate(Math.min(jour, dernier));
  return r;
}

/**
 * Début de la nouvelle période lors d'un renouvellement : à la fin de la période en cours si elle
 * n'est pas échue (aucun jour perdu), sinon maintenant.
 */
export function debutNouvellePeriode(valideJusquau: Date | null, maintenant: Date): Date {
  return valideJusquau && valideJusquau > maintenant ? valideJusquau : maintenant;
}

/**
 * Renouvellement d'un rattachement : faut-il un nouveau code ?
 * Décision du 19/12/2026 : pas de code général si un ENSEIGNANT reste actif dans une AUTRE section.
 * L'étudiant reçoit un code à chaque renouvellement (spécification §6.1, étape 7).
 */
export function renouvellementExigeCode(c: CompteLu, rattachementId: string, maintenant: Date): boolean {
  if (c.role !== "ENSEIGNANT") return true;
  return !c.rattachements.some((r) => r.id !== rattachementId && periodeValide(r, maintenant));
}

/**
 * Paliers de rappel à marquer pour une échéance : on n'envoie que le plus proche (si la tâche
 * a pris du retard, on n'envoie pas « J-30 » et « J-7 » le même jour), mais on marque aussi
 * les paliers plus lointains comme traités.
 */
export function paliersDus(echeance: Date, maintenant: Date, paliers: number[]): { envoyer: number | null; marquer: number[] } {
  const reste = (echeance.getTime() - maintenant.getTime()) / 86_400_000;
  const dus = paliers.filter((p) => reste <= p).sort((a, b) => a - b);
  return { envoyer: dus[0] ?? null, marquer: dus };
}

/** État affiché sur « Suivre ma demande » pour une section (docs/06 §B.4). */
export type EtatSuivi =
  | "en_attente" | "en_verification" | "correction_demandee" | "rejetee"
  | "approuvee" | "code_envoye" | "code_expire" | "compte_active"
  | "renouvellement_demande" | "expire" | "suspendu";

export function etatSuivi(r: { statut: StatutRattachement }, compteActif: boolean, code: { expireLe: Date } | null, maintenant: Date): EtatSuivi {
  switch (r.statut) {
    case "EN_ATTENTE": return "en_attente";
    case "EN_VERIFICATION": return "en_verification";
    case "CORRECTION_DEMANDEE": return "correction_demandee";
    case "REJETE": return "rejetee";
    case "RENOUVELLEMENT_DEMANDE": return "renouvellement_demande";
    case "EXPIRE": return "expire";
    case "SUSPENDU": return "suspendu";
    case "ACTIF": return "compte_active";
    case "APPROUVE":
      if (compteActif) return "approuvee";
      if (!code) return "code_expire";
      return code.expireLe > maintenant ? "code_envoye" : "code_expire";
  }
}
