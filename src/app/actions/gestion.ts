"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { acteurDe, lireSession } from "@/lib/auth/session";
import { ErreurMetier } from "@/lib/comptes/commun";
import { approuver, demanderCorrection, prendreEnCharge, rejeter, renvoyerActivationGestion, renvoyerEnvoi } from "@/lib/comptes/decisions";
import { creerCompteGestion, deposerDemande } from "@/lib/comptes/demandes";
import { compteGestion, demande, motif as schemaMotif } from "@/lib/comptes/schemas";
import { envoyerMaintenant } from "@/lib/email/file-envoi";
import { versEtat, type EtatFormulaire } from "./formulaires";

const texte = (fd: FormData, k: string) => String(fd.get(k) ?? "");

/** Session d'un compte de Section (recalculée : jamais de droit lu depuis le navigateur). */
async function sessionSection() {
  const s = await lireSession();
  if (!s || s.acces.espace !== "section") throw new ErreurMetier("non_autorise");
  return s;
}

async function sessionSecretariat() {
  const s = await lireSession();
  if (!s || s.acces.espace !== "secretariat") throw new ErreurMetier("non_autorise");
  return s;
}

/** Décision de la Section sur une demande : prise en charge, approbation, correction ou rejet. */
export async function actionDecision(rattachementId: string, _p: EtatFormulaire, fd: FormData): Promise<EtatFormulaire> {
  try {
    const acteur = acteurDe(await sessionSection());
    const choix = texte(fd, "decision");
    let envois: string[] = [];
    if (choix === "prendre") await prendreEnCharge(acteur, rattachementId);
    else if (choix === "approuver") envois = await approuver(acteur, rattachementId);
    else if (choix === "corriger") envois = await demanderCorrection(acteur, rattachementId, schemaMotif.parse(texte(fd, "motif")));
    else if (choix === "rejeter") envois = await rejeter(acteur, rattachementId, schemaMotif.parse(texte(fd, "motif")));
    else throw new ErreurMetier("non_autorise");
    await envoyerMaintenant(envois);
    revalidatePath("/[locale]/[espace]", "layout");
    return { ok: true, info: choix };
  } catch (e) {
    if (e instanceof z.ZodError) return { champs: { motif: e.issues[0]?.message ?? "motif_requis" }, valeurs: { motif: texte(fd, "motif") } };
    return versEtat(e);
  }
}

/** Demande créée par la Section pour une personne de son périmètre (vaut approbation pour CETTE section). */
export async function actionCreerDemande(_p: EtatFormulaire, fd: FormData): Promise<EtatFormulaire> {
  try {
    const s = await sessionSection();
    const acteur = acteurDe(s);
    const sectionId = texte(fd, "sectionId");
    const role = texte(fd, "role");
    const brut = {
      role, nom: texte(fd, "nom"), postnom: texte(fd, "postnom"), prenom: texte(fd, "prenom"), email: texte(fd, "email"),
      telephone: texte(fd, "telephone"), langue: texte(fd, "langue") === "en" ? "en" : "fr",
      ...(role === "ETUDIANT"
        ? { sectionId, promotionId: texte(fd, "promotionId"), matricule: texte(fd, "matricule") }
        : { sectionIds: [sectionId], fonctionAcademique: texte(fd, "fonctionAcademique") }),
    };
    const r = await deposerDemande(demande.parse(brut), { acteur, sectionId });
    await envoyerMaintenant(r.envois);
    revalidatePath("/[locale]/[espace]", "layout");
    return { ok: true, donnees: { numero: r.numeroDemande } };
  } catch (e) {
    return versEtat(e, fd);
  }
}

/** Renvoi d'un e-mail de code en échec (adresse corrigée si besoin). */
export async function actionRenvoyer(envoiId: string, _p: EtatFormulaire, fd: FormData): Promise<EtatFormulaire> {
  try {
    const adresse = texte(fd, "email").trim().toLowerCase() || undefined;
    if (adresse && !z.email().safeParse(adresse).success) return { champs: { email: "email_invalide" }, valeurs: { email: adresse } };
    const s = await lireSession();
    let envois: string[];
    if (s?.acces.espace === "section") envois = await renvoyerEnvoi(acteurDe(s), envoiId, adresse);
    else if (s?.acces.espace === "secretariat") envois = await renvoyerActivationGestion(s.utilisateur.id, envoiId, adresse);
    else throw new ErreurMetier("non_autorise");
    await envoyerMaintenant(envois);
    revalidatePath("/[locale]/[espace]", "layout");
    return { ok: true };
  } catch (e) {
    return versEtat(e, fd);
  }
}

/** Création d'un compte de responsable de section par le Secrétariat académique. */
export async function actionCreerResponsable(_p: EtatFormulaire, fd: FormData): Promise<EtatFormulaire> {
  try {
    const s = await sessionSecretariat();
    const d = compteGestion.parse({
      role: "SECTION_RESPONSABLE", nom: texte(fd, "nom"), postnom: texte(fd, "postnom"), prenom: texte(fd, "prenom"), email: texte(fd, "email"),
      telephone: texte(fd, "telephone"), langue: texte(fd, "langue") === "en" ? "en" : "fr", sectionId: texte(fd, "sectionId") || undefined,
    });
    const r = await creerCompteGestion({ ...d, role: "SECTION_RESPONSABLE" }, s.utilisateur.id);
    await envoyerMaintenant(r.envois);
    revalidatePath("/[locale]/[espace]", "layout");
    return { ok: true , donnees: { id: r.utilisateurId } };
  } catch (e) {
    return versEtat(e, fd);
  }
}
