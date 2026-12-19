import "server-only";
import { z } from "zod";
import { db } from "@/lib/db";
import { compter, enregistrer, HEURE } from "@/lib/securite/limites";
import { hacherMotDePasse, verifierMotDePasse, verifierPolitique } from "@/lib/securite/mot-de-passe";
import { CATEGORIES, categoriesDesactivees } from "@/lib/pedagogie/notifications";
import { ErreurMetier, journal } from "./commun";

/**
 * Profil et paramètres de la personne connectée.
 * Modifiables : téléphone, langue, préférences de notification, mot de passe (ancien mot de passe exigé,
 * politique de sécurité, tentatives limitées, autres sessions fermées). L'identité (nom, e-mail,
 * matricule, section, fonction) reste gérée par la Section : elle n'est pas modifiable ici.
 */
export const schemaProfil = z.object({
  telephone: z.string().trim().max(30, "trop_long").refine((v) => !v || /^[+0-9 ()-]{6,30}$/.test(v), "telephone_invalide").transform((v) => v || null),
  langue: z.enum(["fr", "en"]),
});

export async function modifierProfil(utilisateurId: string, d: z.infer<typeof schemaProfil>) {
  const u = await db.utilisateur.findUniqueOrThrow({ where: { id: utilisateurId } });
  await db.$transaction(async (tx) => {
    await tx.utilisateur.update({ where: { id: utilisateurId }, data: { telephone: d.telephone, langue: d.langue } });
    await journal(tx, { acteurId: utilisateurId, action: "PROFIL_MODIFIE", entite: "Utilisateur", entiteId: utilisateurId, avant: { telephone: u.telephone, langue: u.langue }, apres: d });
  });
}

export async function changerMotDePasse(utilisateurId: string, actuel: string, nouveau: string, confirmation: string, maintenant = new Date()) {
  const cle = `mdp:changement:${utilisateurId}`;
  if ((await compter(cle, HEURE, db, maintenant)) >= 5) throw new ErreurMetier("trop_de_tentatives");
  const u = await db.utilisateur.findUniqueOrThrow({ where: { id: utilisateurId } });
  if (!(await verifierMotDePasse(u.motDePasseHash, actuel))) {
    await enregistrer(cle, db, maintenant);
    throw new ErreurMetier("mdp_actuel_incorrect");
  }
  if (nouveau !== confirmation) throw new ErreurMetier("mdp_differents");
  const err = verifierPolitique(nouveau, { email: u.email, nom: u.nom, prenom: u.prenom });
  if (err) throw new ErreurMetier(`mdp_${err}`);
  if (await verifierMotDePasse(u.motDePasseHash, nouveau)) throw new ErreurMetier("mdp_identique");
  const hash = await hacherMotDePasse(nouveau);
  await db.$transaction(async (tx) => {
    await tx.utilisateur.update({ where: { id: utilisateurId }, data: { motDePasseHash: hash, motDePasseTemporaire: false } });
    await tx.session.deleteMany({ where: { utilisateurId } });
    await journal(tx, { acteurId: utilisateurId, action: "MOT_DE_PASSE_CHANGE", entite: "Utilisateur", entiteId: utilisateurId });
  });
}

export async function modifierPreferences(utilisateurId: string, actives: string[]) {
  const desactivees = CATEGORIES.filter((c) => !actives.includes(c));
  await db.$transaction(async (tx) => {
    await tx.utilisateur.update({ where: { id: utilisateurId }, data: { prefsNotifications: { desactivees } } });
    await journal(tx, { acteurId: utilisateurId, action: "PREFERENCES_NOTIFICATION", entite: "Utilisateur", entiteId: utilisateurId, apres: { desactivees } });
  });
}

export { categoriesDesactivees };
