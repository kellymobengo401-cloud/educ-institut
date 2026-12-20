"use server";

import { revalidatePath } from "next/cache";
import { lireSession } from "@/lib/auth/session";
import { ErreurMetier } from "@/lib/comptes/commun";
import { deposer, schemaDepot, verifier, MOTIFS } from "@/lib/bordereaux";
import { acteurEtudiant, sectionsPour } from "@/lib/pedagogie/acces";
import { lireFichierFormulaire } from "@/lib/pedagogie/fichiers";
import { lireBordereau, type ChampsLus } from "@/lib/bordereaux-ocr";
import { compter, enregistrer, HEURE } from "@/lib/securite/limites";
import { versEtat, type EtatFormulaire } from "./formulaires";

/** Bordereaux : dépôt par l'étudiant, vérification par la Section. Droits recalculés depuis la session. */
const texte = (fd: FormData, k: string) => String(fd.get(k) ?? "");

// Remplacement : le type de frais du bordereau ne change pas (il n'est pas envoyé par le formulaire).
const SANS_TYPE = "00000000-0000-4000-8000-000000000000";
function donnees(fd: FormData, remplacement: boolean) {
  return schemaDepot.parse({
    typeFraisId: remplacement ? SANS_TYPE : texte(fd, "typeFraisId"), libelleAutre: texte(fd, "libelleAutre"), datePaiement: texte(fd, "datePaiement"),
    reference: texte(fd, "reference"), montant: texte(fd, "montant"), banque: texte(fd, "banque"), source: texte(fd, "source"), champsLus: texte(fd, "champsLus") || undefined,
  });
}

export async function actionDeposerBordereau(bordereauId: string | null, _p: EtatFormulaire, fd: FormData): Promise<EtatFormulaire> {
  try {
    const s = await lireSession();
    if (!s) throw new ErreurMetier("non_autorise");
    const a = await acteurEtudiant(s);
    const f = await lireFichierFormulaire(fd.get("fichier"));
    if (!f) throw new ErreurMetier("fichier_requis");
    const r = await deposer(a.id, donnees(fd, !!bordereauId), f, bordereauId);
    revalidatePath("/[locale]/[espace]", "layout");
    return { ok: true, donnees: r };
  } catch (e) {
    return versEtat(e, fd);
  }
}

export async function actionVerifierBordereau(bordereauId: string, _p: EtatFormulaire, fd: FormData): Promise<EtatFormulaire> {
  try {
    const s = await lireSession();
    if (!s) throw new ErreurMetier("non_autorise");
    const sections = await sectionsPour(s, "BORDEREAUX");
    const decision = fd.get("decision") === "NON_CONFORME" ? "NON_CONFORME" : "VERIFIE";
    const code = texte(fd, "motif");
    const precision = texte(fd, "precision").trim().slice(0, 240);
    let motif: string | null = null;
    if (decision === "NON_CONFORME") {
      if (!(MOTIFS as readonly string[]).includes(code)) throw new ErreurMetier("motif_requis");
      if (code === "autre" && !precision) throw new ErreurMetier("motif_requis");
      motif = `${code}${precision ? `|${precision}` : ""}`;
    }
    await verifier(s.utilisateur.id, sections, bordereauId, decision, motif);
    revalidatePath("/[locale]/[espace]", "layout");
    return { ok: true };
  } catch (e) {
    return versEtat(e, fd);
  }
}

/** Lecture automatique (proposition modifiable, D43). Limitée à 30 lectures par heure et par étudiant. */
export async function actionLireBordereau(fd: FormData): Promise<{ champs?: ChampsLus; erreur?: string }> {
  try {
    const s = await lireSession();
    if (!s) throw new ErreurMetier("non_autorise");
    const a = await acteurEtudiant(s);
    const f = await lireFichierFormulaire(fd.get("fichier"));
    if (!f) throw new ErreurMetier("fichier_requis");
    const ext = (f.nom.split(".").pop() ?? "").toLowerCase();
    if (!["jpg", "jpeg", "png"].includes(ext) || f.octets.length > 4.5 * 1024 * 1024) return { erreur: "lecture_impossible" };
    const cle = `ocr:${a.id}`;
    if ((await compter(cle, HEURE)) >= 30) return { erreur: "trop_de_tentatives" };
    await enregistrer(cle);
    return { champs: await lireBordereau(f.octets) };
  } catch (e) {
    if (e instanceof ErreurMetier) return { erreur: e.code };
    console.error("[ocr]", e);
    return { erreur: "lecture_impossible" };
  }
}
