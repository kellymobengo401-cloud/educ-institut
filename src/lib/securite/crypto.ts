import "server-only";
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { env } from "@/lib/env";

/** Code d'activation à 6 chiffres, tiré par le générateur cryptographique. */
export function genererCode(): string {
  return randomInt(0, 1_000_000).toString().padStart(6, "0");
}

/**
 * Empreinte HMAC-SHA256 d'un code, liée au compte : même avec une copie de la base,
 * le code ne peut pas être retrouvé sans la clé du serveur.
 */
export function empreinteCode(utilisateurId: string, code: string): string {
  return createHmac("sha256", env().CODE_HMAC_SECRET).update(`${utilisateurId}:${code}`).digest("hex");
}

/** Comparaison en temps constant (évite de deviner un code par la durée de réponse). */
export function egaliteSure(a: string, b: string): boolean {
  const x = Buffer.from(a, "utf8");
  const y = Buffer.from(b, "utf8");
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Jeton aléatoire (session, création du mot de passe, lien de correction). */
export function jetonAleatoire(): string {
  return randomBytes(32).toString("base64url");
}

/** Seule l'empreinte d'un jeton est stockée en base. */
export function empreinteJeton(jeton: string): string {
  return createHash("sha256").update(jeton).digest("hex");
}

/** Chiffrement AES-256-GCM des paramètres d'un e-mail en attente (dont un code éventuel). */
export function chiffrer(donnees: unknown): string {
  const cle = Buffer.from(env().EMAIL_PAYLOAD_KEY, "base64");
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", cle, iv);
  const corps = Buffer.concat([c.update(JSON.stringify(donnees), "utf8"), c.final()]);
  return [iv, c.getAuthTag(), corps].map((b) => b.toString("base64url")).join(".");
}

export function dechiffrer<T = unknown>(texte: string): T {
  const [iv, tag, corps] = texte.split(".").map((p) => Buffer.from(p, "base64url"));
  const d = createDecipheriv("aes-256-gcm", Buffer.from(env().EMAIL_PAYLOAD_KEY, "base64"), iv);
  d.setAuthTag(tag);
  return JSON.parse(Buffer.concat([d.update(corps), d.final()]).toString("utf8")) as T;
}
