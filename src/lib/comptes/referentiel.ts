import "server-only";
import { db } from "@/lib/db";

/** Sections ACTIVES et leurs promotions actives, pour les formulaires (GCA désactivée n'apparaît pas). */
export async function sectionsOuvertes() {
  const s = await db.section.findMany({
    where: { actif: true },
    orderBy: { nom: "asc" },
    select: { id: true, nom: true, code: true, promotions: { where: { actif: true }, orderBy: { ordre: "asc" }, select: { id: true, libelle: true } } },
  });
  return s;
}
