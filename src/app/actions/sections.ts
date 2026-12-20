"use server";

import { revalidatePath } from "next/cache";
import type { GroupePermission } from "@/generated/prisma/enums";
import { lireSession } from "@/lib/auth/session";
import { ErreurMetier } from "@/lib/comptes/commun";
import { creerDelegue, modifierDroits, schemaDelegue, type ActeurResponsable } from "@/lib/comptes/delegues";
import { envoyerMaintenant } from "@/lib/email/file-envoi";
import { versEtat, type EtatFormulaire } from "./formulaires";

/** Actions du responsable de section (délégués). Les droits sont recalculés depuis la session. */
const texte = (fd: FormData, k: string) => String(fd.get(k) ?? "");

async function responsable(): Promise<ActeurResponsable> {
  const s = await lireSession();
  if (!s || s.acces.espace !== "section" || s.utilisateur.role !== "SECTION_RESPONSABLE") throw new ErreurMetier("non_autorise");
  return { id: s.utilisateur.id, role: s.utilisateur.role, sections: s.acces.sections };
}

export async function actionCreerDelegue(_p: EtatFormulaire, fd: FormData): Promise<EtatFormulaire> {
  try {
    const a = await responsable();
    const d = schemaDelegue.parse({
      nom: texte(fd, "nom"), postnom: texte(fd, "postnom"), prenom: texte(fd, "prenom"), email: texte(fd, "email"),
      telephone: texte(fd, "telephone"), langue: texte(fd, "langue") || "fr", sectionId: texte(fd, "sectionId"), groupes: fd.getAll("groupes").map(String),
    });
    const r = await creerDelegue(a, d);
    await envoyerMaintenant(r.envois);
    revalidatePath("/[locale]/[espace]", "layout");
    return { ok: true };
  } catch (e) {
    return versEtat(e, fd);
  }
}

export async function actionDroitsDelegue(delegueId: string, sectionId: string, _p: EtatFormulaire, fd: FormData): Promise<EtatFormulaire> {
  try {
    const groupes = fd.get("op") === "retirer" ? [] : (fd.getAll("groupes").map(String) as GroupePermission[]);
    await modifierDroits(await responsable(), delegueId, sectionId, groupes);
    revalidatePath("/[locale]/[espace]", "layout");
    return { ok: true };
  } catch (e) {
    return versEtat(e, fd);
  }
}
