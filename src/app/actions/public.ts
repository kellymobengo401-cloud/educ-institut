"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { activerCompte, authentifier, definirMotDePasse, demanderReinitialisation, ouvrirChangementObligatoire, reinitialiserMotDePasse, renvoyerLien } from "@/lib/comptes/activation";
import { ErreurMetier } from "@/lib/comptes/commun";
import { corrigerDemande, deposerDemande } from "@/lib/comptes/demandes";
import { demanderRenouvellement } from "@/lib/comptes/renouvellement";
import { correction, demande } from "@/lib/comptes/schemas";
import { suivreDemande } from "@/lib/comptes/suivi";
import { adresseIp, destination, fermerSession, lireSession, ouvrirSession } from "@/lib/auth/session";
import { envoyerMaintenant } from "@/lib/email/file-envoi";
import { versEtat, type EtatFormulaire } from "./formulaires";

/** Jeton de 10 minutes du changement obligatoire de mot de passe temporaire (cookie httpOnly). */
const COOKIE_MDP = "educ_mdp";
const langue = (l: string) => (l === "en" ? "en" : "fr");
const texte = (fd: FormData, k: string) => String(fd.get(k) ?? "");

export async function actionConnexion(locale: string, _p: EtatFormulaire, fd: FormData): Promise<EtatFormulaire> {
  const r = await authentifier(texte(fd, "email"), texte(fd, "motDePasse"), await adresseIp());
  if (!r.ok) return { erreur: r.raison === "trop_de_tentatives" ? "trop_de_tentatives" : "connexion_invalide", valeurs: { email: texte(fd, "email") } };
  if (r.temporaire) {
    // Mot de passe temporaire : aucun accès à l'espace avant d'avoir choisi son propre mot de passe.
    (await cookies()).set(COOKIE_MDP, await ouvrirChangementObligatoire(r.utilisateurId), { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 600 });
    redirect(`/${langue(locale)}/mot-de-passe`);
  }
  await ouvrirSession(r.utilisateurId);
  const s = await lireSession();
  redirect(`/${langue(locale)}${s ? destination(s) : "/connexion"}`);
}

export async function actionDeconnexion(locale: string) {
  await fermerSession();
  redirect(`/${langue(locale)}/connexion`);
}

export async function actionInscription(locale: string, _p: EtatFormulaire, fd: FormData): Promise<EtatFormulaire> {
  try {
    const role = texte(fd, "role");
    const brut = {
      role, nom: texte(fd, "nom"), postnom: texte(fd, "postnom"), prenom: texte(fd, "prenom"), email: texte(fd, "email"),
      telephone: texte(fd, "telephone"), langue: langue(locale),
      ...(role === "ETUDIANT"
        ? { sectionId: texte(fd, "sectionId"), promotionId: texte(fd, "promotionId"), matricule: texte(fd, "matricule") }
        : { sectionIds: fd.getAll("sectionIds").map(String), fonctionAcademique: texte(fd, "fonctionAcademique") }),
    };
    const r = await deposerDemande(demande.parse(brut));
    await envoyerMaintenant(r.envois);
    return { ok: true, donnees: { numero: r.numeroDemande } };
  } catch (e) {
    return versEtat(e, fd);
  }
}

export async function actionSuivi(_p: EtatFormulaire, fd: FormData): Promise<EtatFormulaire> {
  const r = await suivreDemande(texte(fd, "numero"), texte(fd, "email"), await adresseIp());
  const valeurs = { numero: texte(fd, "numero"), email: texte(fd, "email") };
  if (r === "introuvable") return { erreur: "suivi_introuvable", valeurs };
  if (r === "trop_de_tentatives") return { erreur: "trop_de_tentatives", valeurs };
  return {
    ok: true, valeurs,
    donnees: { prenom: r.prenom, deposeeLe: r.deposeeLe.toISOString(), sections: r.sections.map((s) => ({ ...s, decideLe: s.decideLe?.toISOString() ?? null })) },
  };
}

/**
 * Activation depuis le lien reçu par e-mail : la personne choisit son mot de passe, le compte
 * est activé et son espace s'ouvre directement.
 */
export async function actionActiverCompte(locale: string, jeton: string, _p: EtatFormulaire, fd: FormData): Promise<EtatFormulaire> {
  if (texte(fd, "nouveau") !== texte(fd, "confirmation")) return { champs: { confirmation: "mdp_differents" } };
  let utilisateurId: string;
  try {
    ({ utilisateurId } = await activerCompte(jeton, texte(fd, "nouveau")));
  } catch (e) {
    if (e instanceof ErreurMetier && e.code.startsWith("mdp_")) return { champs: { nouveau: e.code } };
    return versEtat(e);
  }
  await ouvrirSession(utilisateurId);
  const s = await lireSession();
  redirect(`/${langue(locale)}${s ? destination(s) : "/connexion"}`);
}

export async function actionNouveauLien(_p: EtatFormulaire, fd: FormData): Promise<EtatFormulaire> {
  const r = await renvoyerLien(texte(fd, "email"), await adresseIp());
  await envoyerMaintenant(r.envois);
  // Réponse identique, qu'un compte existe ou non (aucune information divulguée).
  return { info: "nouveau_lien", valeurs: { email: texte(fd, "email") } };
}

/** « Mot de passe oublié » : réponse identique, qu'un compte existe ou non. */
export async function actionDemanderReinitialisation(_p: EtatFormulaire, fd: FormData): Promise<EtatFormulaire> {
  const r = await demanderReinitialisation(texte(fd, "email"), await adresseIp());
  await envoyerMaintenant(r.envois);
  return { info: "reinit_envoye", valeurs: { email: texte(fd, "email") } };
}

/** Nouveau mot de passe depuis le lien reçu par e-mail ; l'espace s'ouvre ensuite. */
export async function actionReinitialiser(locale: string, jeton: string, _p: EtatFormulaire, fd: FormData): Promise<EtatFormulaire> {
  if (texte(fd, "nouveau") !== texte(fd, "confirmation")) return { champs: { confirmation: "mdp_differents" } };
  let utilisateurId: string;
  try {
    ({ utilisateurId } = await reinitialiserMotDePasse(jeton, texte(fd, "nouveau")));
  } catch (e) {
    if (e instanceof ErreurMetier && e.code.startsWith("mdp_")) return { champs: { nouveau: e.code } };
    return versEtat(e);
  }
  await ouvrirSession(utilisateurId);
  const s = await lireSession();
  redirect(`/${langue(locale)}${s ? destination(s) : "/connexion"}`);
}

/** Changement obligatoire du mot de passe temporaire (comptes d'administration installés). */
export async function actionMotDePasse(locale: string, _p: EtatFormulaire, fd: FormData): Promise<EtatFormulaire> {
  const c = await cookies();
  const jeton = c.get(COOKIE_MDP)?.value;
  if (!jeton) return { erreur: "lien_invalide" };
  if (texte(fd, "nouveau") !== texte(fd, "confirmation")) return { champs: { confirmation: "mdp_differents" } };
  let utilisateurId: string;
  try {
    ({ utilisateurId } = await definirMotDePasse(jeton, texte(fd, "nouveau")));
  } catch (e) {
    if (e instanceof ErreurMetier && e.code.startsWith("mdp_")) return { champs: { nouveau: e.code } };
    return versEtat(e);
  }
  c.delete(COOKIE_MDP);
  await ouvrirSession(utilisateurId);
  const s = await lireSession();
  redirect(`/${langue(locale)}${s ? destination(s) : "/connexion"}`);
}

export async function actionCorrection(jeton: string, _p: EtatFormulaire, fd: FormData): Promise<EtatFormulaire> {
  try {
    await corrigerDemande(jeton, correction.parse({
      nom: texte(fd, "nom"), postnom: texte(fd, "postnom"), prenom: texte(fd, "prenom"), telephone: texte(fd, "telephone"),
      promotionId: texte(fd, "promotionId") || undefined, matricule: texte(fd, "matricule"), fonctionAcademique: texte(fd, "fonctionAcademique"),
    }));
    return { ok: true };
  } catch (e) {
    return versEtat(e, fd);
  }
}

export async function actionRenouveler(_p: EtatFormulaire, fd: FormData): Promise<EtatFormulaire> {
  const s = await lireSession();
  if (!s) return { erreur: "non_autorise" };
  try {
    await demanderRenouvellement(s.utilisateur.id, fd.getAll("rattachementIds").map(String));
    return { ok: true };
  } catch (e) {
    return versEtat(e);
  }
}
