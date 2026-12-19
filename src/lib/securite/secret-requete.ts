import "server-only";
import { egaliteSure } from "./crypto";

/** Vérifie un secret transmis par « Authorization: Bearer … » (ou « ?cle= » pour les webhooks). */
export function secretValide(req: Request, attendu: string | undefined): boolean {
  if (!attendu) return false;
  const entete = req.headers.get("authorization") ?? "";
  const fourni = entete.startsWith("Bearer ") ? entete.slice(7) : new URL(req.url).searchParams.get("cle") ?? "";
  return egaliteSure(fourni, attendu);
}
