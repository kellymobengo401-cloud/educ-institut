/** Formats d'affichage, fuseau de Kinshasa. */
const FUSEAU = "Africa/Kinshasa";

export function dateCourte(d: Date | string | null | undefined, locale: string): string {
  if (!d) return "—";
  return new Date(d).toLocaleDateString(locale, { timeZone: FUSEAU, day: "2-digit", month: "2-digit", year: "numeric" });
}

export function dateHeure(d: Date | string | null | undefined, locale: string): string {
  if (!d) return "—";
  return new Date(d).toLocaleString(locale, { timeZone: FUSEAU, day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

/** Couleur de badge d'un statut de rattachement. */
export function tonStatut(s: string): "success" | "warning" | "danger" | "info" | "neutral" {
  if (s === "ACTIF") return "success";
  if (s === "APPROUVE" || s === "CORRECTION_DEMANDEE" || s === "RENOUVELLEMENT_DEMANDE") return "warning";
  if (s === "REJETE" || s === "EXPIRE" || s === "SUSPENDU") return "danger";
  if (s === "EN_ATTENTE" || s === "EN_VERIFICATION") return "info";
  return "neutral";
}

export function tonEnvoi(s: string): "success" | "warning" | "danger" | "info" | "neutral" {
  if (s === "DELIVRE" || s === "ACCEPTE") return "success";
  if (s === "ECHEC") return "danger";
  if (s === "A_REESSAYER" || s === "EN_ATTENTE") return "warning";
  return "neutral";
}
