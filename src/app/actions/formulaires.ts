import "server-only";
import { z } from "zod";
import { ErreurMetier } from "@/lib/comptes/commun";

/** État renvoyé par une action de formulaire : codes d'erreur traduits par la page. */
export interface EtatFormulaire {
  erreur?: string;
  champs?: Record<string, string>;
  valeurs?: Record<string, string>;
  ok?: boolean;
  info?: string;
  donnees?: Record<string, unknown>;
}

export const ETAT_INITIAL: EtatFormulaire = {};

/** Valeurs saisies renvoyées au formulaire (jamais les mots de passe ni les codes). */
export function valeursSaisies(fd: FormData): Record<string, string> {
  const v: Record<string, string> = {};
  for (const [k, x] of fd.entries()) {
    if (typeof x === "string" && !/mot|mdp|password|code|^actuel$|^nouveau$|^confirmation$|^\$/i.test(k)) v[k] = k in v ? `${v[k]},${x}` : x;
  }
  return v;
}

/** Transforme une erreur connue en état de formulaire ; les erreurs inattendues sont journalisées sans détail exposé. */
export function versEtat(e: unknown, fd?: FormData): EtatFormulaire {
  const valeurs = fd ? valeursSaisies(fd) : undefined;
  if (e instanceof z.ZodError) {
    const champs: Record<string, string> = {};
    for (const i of e.issues) {
      const k = String(i.path[0] ?? "formulaire");
      if (!champs[k]) champs[k] = i.code === "invalid_type" ? "requis" : i.message;
    }
    return { champs, valeurs };
  }
  if (e instanceof ErreurMetier) return { erreur: e.code, valeurs };
  console.error("[formulaire]", e instanceof Error ? e.message : e);
  return { erreur: "erreur_interne", valeurs };
}
