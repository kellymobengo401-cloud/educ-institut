import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { empreinteJeton, jetonAleatoire } from "@/lib/securite/crypto";
import { sectionsGerees, type Acteur } from "@/lib/comptes/commun";
import { calculerAcces, type Espace } from "@/lib/comptes/regles";

/**
 * Sessions : jeton aléatoire dans un cookie httpOnly ; seule son empreinte SHA-256 est en base.
 * L'accès à un espace est RECALCULÉ à chaque requête à partir des rattachements (aucun droit
 * n'est figé dans le cookie) : une expiration ou une suspension prend effet immédiatement.
 */
const COOKIE = "educ_session";

export async function adresseIp(): Promise<string> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0].trim() || h.get("x-real-ip") || "local";
}

export async function ouvrirSession(utilisateurId: string) {
  const e = env();
  const jeton = jetonAleatoire();
  const expireLe = new Date(Date.now() + e.SESSION_DAYS * 86_400_000);
  const h = await headers();
  await db.session.create({ data: { utilisateurId, jetonHash: empreinteJeton(jeton), expireLe, ip: await adresseIp(), agent: h.get("user-agent")?.slice(0, 300) ?? null } });
  (await cookies()).set(COOKIE, jeton, { httpOnly: true, sameSite: "lax", secure: e.NODE_ENV === "production", path: "/", expires: expireLe });
}

export async function fermerSession() {
  const c = await cookies();
  const jeton = c.get(COOKIE)?.value;
  if (jeton) await db.session.deleteMany({ where: { jetonHash: empreinteJeton(jeton) } });
  c.delete(COOKIE);
}

/** Session courante (une seule lecture par requête). */
export const lireSession = cache(async () => {
  const jeton = (await cookies()).get(COOKIE)?.value;
  if (!jeton) return null;
  const s = await db.session.findUnique({
    where: { jetonHash: empreinteJeton(jeton) },
    include: { utilisateur: { include: { rattachements: { include: { section: { select: { id: true, nom: true, code: true } } } } } } },
  });
  if (!s || s.expireLe <= new Date()) return null;
  const u = s.utilisateur;
  const maintenant = new Date();
  const acces = calculerAcces(u, maintenant);
  return { utilisateur: u, acces, gerees: u.role === "SECTION_RESPONSABLE" || u.role === "SECTION_DELEGUE" ? await sectionsGerees(u.id, u.role, maintenant) : [] };
});

export type SessionLue = NonNullable<Awaited<ReturnType<typeof lireSession>>>;

/** Où envoyer un utilisateur connecté (espace de son rôle, ou renouvellement). */
export function destination(s: SessionLue): string {
  if (s.acces.espace) return `/${s.acces.espace}`;
  return "/renouveler";
}

/** Garde d'un espace : connexion obligatoire et espace correspondant au rôle. */
export async function exigerEspace(espace: Espace, locale: string): Promise<SessionLue> {
  const s = await lireSession();
  if (!s) redirect(`/${locale}/connexion`);
  if (s.acces.espace !== espace) redirect(`/${locale}${destination(s)}`);
  return s;
}

/** Acteur d'une action de Section (sections réellement administrées, recalculées). */
export function acteurDe(s: SessionLue): Acteur {
  return { id: s.utilisateur.id, role: s.utilisateur.role, sectionsGerees: s.gerees };
}
