import "server-only";
import type { Tx } from "@/lib/comptes/commun";

/**
 * Notifications de l'application (cloche + historique). Le texte est une clé de traduction
 * (notifications.<type>) : il s'affiche dans la langue de la personne.
 * Les catégories OBLIGATOIRES ne peuvent pas être désactivées dans les préférences.
 */
export const CATEGORIES_NOTIFICATION = {
  rattachement_valide: "comptes", cours_attribue: "cours", soumission_recue: "evaluations",
  cloture_proche: "evaluations", notes_retournees: "notes", notes_validees: "notes",
  rectification_decidee: "notes", support_publie: "cours", activite_publiee: "evaluations",
  resultats_publies: "evaluations", information_cours: "cours", notes_soumises: "notes",
  rectification_demandee: "notes", renouvellement_proche: "comptes",
  bordereau_verifie: "comptes", bordereau_non_conforme: "comptes",
} as const;
export type TypeNotification = keyof typeof CATEGORIES_NOTIFICATION;
export const CATEGORIES = ["cours", "evaluations", "notes", "comptes"] as const;
/** Ne peuvent pas être désactivées : elles conditionnent l'accès ou une note officielle. */
export const OBLIGATOIRES: TypeNotification[] = ["notes_retournees", "notes_validees", "renouvellement_proche", "rattachement_valide", "cours_attribue", "bordereau_non_conforme"];

export function categoriesDesactivees(prefs: unknown): string[] {
  const d = (prefs as { desactivees?: unknown } | null)?.desactivees;
  return Array.isArray(d) ? d.filter((x): x is string => typeof x === "string") : [];
}

export async function notifier(tx: Tx, ids: string[], type: TypeNotification, parametres: Record<string, string>, lien: string | null, maintenant = new Date()) {
  let uniques = [...new Set(ids)];
  if (!uniques.length) return 0;
  if (!OBLIGATOIRES.includes(type)) {
    const cat = CATEGORIES_NOTIFICATION[type];
    const prefs = await tx.utilisateur.findMany({ where: { id: { in: uniques } }, select: { id: true, prefsNotifications: true } });
    const refus = new Set(prefs.filter((p) => categoriesDesactivees(p.prefsNotifications).includes(cat)).map((p) => p.id));
    uniques = uniques.filter((id) => !refus.has(id));
  }
  for (let i = 0; i < uniques.length; i += 1000) {
    await tx.notification.createMany({ data: uniques.slice(i, i + 1000).map((utilisateurId) => ({ utilisateurId, type, cleMessage: `notifications.${type}`, parametres, lien, creeLe: maintenant })) });
  }
  return uniques.length;
}
