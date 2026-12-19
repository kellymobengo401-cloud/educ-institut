import type { StatutPublication } from "@/generated/prisma/enums";

/** Étapes proposées à l'organisme auteur (affichage ; le serveur revérifie tout). */
export function etapesPossibles(p: { origine: string; statut: StatutPublication; versionApprouvee: number | null; versionCourante: number }) {
  const e: ("soumettre" | "publier" | "programmer" | "annuler" | "retirer")[] = [];
  if (p.origine === "SECTION") {
    if (p.statut === "BROUILLON" || p.statut === "CORRECTIONS_DEMANDEES") e.push("soumettre");
    if (p.statut === "APPROUVEE_A_PUBLIER" && p.versionApprouvee === p.versionCourante) e.push("publier", "programmer");
    if (p.statut === "PROGRAMMEE") e.push("publier", "annuler");
  } else {
    if (p.statut === "BROUILLON") e.push("publier", "programmer");
    if (p.statut === "PROGRAMMEE") e.push("publier", "annuler");
  }
  if (p.statut === "PUBLIEE") e.push("retirer");
  return e;
}

export function modifiable(p: { origine: string; statut: StatutPublication }) {
  return p.origine === "SECTION"
    ? ["BROUILLON", "CORRECTIONS_DEMANDEES", "APPROUVEE_A_PUBLIER", "PROGRAMMEE"].includes(p.statut)
    : ["BROUILLON", "PROGRAMMEE"].includes(p.statut);
}
