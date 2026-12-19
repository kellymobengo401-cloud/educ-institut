import "server-only";
import { hash, verify } from "@node-rs/argon2";

/** Mots de passe trop courants, refusés même s'ils respectent la longueur. */
const COURANTS = new Set([
  "motdepasse1", "motdepasse123", "password123", "password1234", "azerty1234", "azertyuiop1",
  "qwerty12345", "1234567890", "0123456789", "123456789a", "abcdef12345", "bonjour1234",
  "iss2026kin", "isskin2026", "educinstitut1", "kinshasa2026", "congo123456", "admin123456",
]);

export type ErreurMotDePasse = "trop_court" | "lettres_chiffres" | "contient_identite" | "trop_courant" | "trop_long";

/**
 * Règles de la plateforme : 10 caractères minimum, au moins une lettre et un chiffre,
 * ne pas contenir l'e-mail ou le nom, ne pas être un mot de passe courant.
 */
export function verifierPolitique(mdp: string, identite: { email: string; nom?: string; prenom?: string }): ErreurMotDePasse | null {
  if (mdp.length < 10) return "trop_court";
  if (mdp.length > 128) return "trop_long";
  if (!/[A-Za-zÀ-ÿ]/.test(mdp) || !/[0-9]/.test(mdp)) return "lettres_chiffres";
  const bas = mdp.toLowerCase();
  const morceaux = [identite.email.split("@")[0], identite.nom, identite.prenom]
    .filter((m): m is string => !!m && m.length >= 3)
    .map((m) => m.toLowerCase());
  if (morceaux.some((m) => bas.includes(m))) return "contient_identite";
  if (COURANTS.has(bas)) return "trop_courant";
  return null;
}

/** Argon2id (algorithme par défaut de @node-rs/argon2). */
export function hacherMotDePasse(mdp: string): Promise<string> {
  return hash(mdp, { memoryCost: 19456, timeCost: 2, parallelism: 1 });
}

export async function verifierMotDePasse(empreinte: string | null, mdp: string): Promise<boolean> {
  if (!empreinte) return false;
  try {
    return await verify(empreinte, mdp);
  } catch {
    return false;
  }
}
