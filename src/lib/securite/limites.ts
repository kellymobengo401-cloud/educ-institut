import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";

type Client = Prisma.TransactionClient | typeof db;

/**
 * Limites anti-abus stockées dans PostgreSQL (aucun service supplémentaire).
 * `cle` identifie ce qui est compté : « code:utilisateur:<id> », « renvoi:ip:<ip> »…
 */
export async function compter(cle: string, depuisMs: number, client: Client = db, maintenant = new Date()): Promise<number> {
  return client.tentativeLimitee.count({ where: { cle, creeLe: { gte: new Date(maintenant.getTime() - depuisMs) } } });
}

export async function enregistrer(cle: string, client: Client = db, maintenant = new Date()): Promise<void> {
  await client.tentativeLimitee.create({ data: { cle, creeLe: maintenant } });
}

/** Dernière tentative enregistrée pour une clé (délai entre deux renvois). */
export async function derniere(cle: string, client: Client = db): Promise<Date | null> {
  const t = await client.tentativeLimitee.findFirst({ where: { cle }, orderBy: { creeLe: "desc" }, select: { creeLe: true } });
  return t?.creeLe ?? null;
}

export const MINUTE = 60_000;
export const HEURE = 60 * MINUTE;
export const JOUR = 24 * HEURE;
