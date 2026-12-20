import "server-only";
import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import type { Space } from "@/config/navigation";
import type { GroupePermission } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { exigerEspace } from "./session";

/**
 * Ouvre une page réservée à un ou plusieurs espaces : 404 ailleurs, garde de session sinon.
 * `droit` (espace Section uniquement) : groupe exigé d'un délégué, ou « responsable » pour un
 * écran réservé au responsable de section. Le responsable a tous les droits de ses sections.
 */
export async function pageEspace<E extends Space>(params: Promise<{ locale: string; espace: string }>, attendus: readonly E[], droit?: GroupePermission | "responsable") {
  const { locale, espace } = await params;
  if (!(attendus as readonly string[]).includes(espace)) notFound();
  setRequestLocale(locale);
  const session = await exigerEspace(espace as E, locale);
  if (droit && espace === "section" && session.utilisateur.role !== "SECTION_RESPONSABLE") {
    if (droit === "responsable") notFound();
    const n = await db.permissionDelegue.count({ where: { utilisateurId: session.utilisateur.id, groupe: droit, sectionId: { in: session.acces.sections } } });
    if (!n) notFound();
  }
  return { locale, espace: espace as E, session };
}
