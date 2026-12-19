import "server-only";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { egaliteSure, empreinteCode, empreinteJeton, jetonAleatoire } from "@/lib/securite/crypto";
import { compter, derniere, enregistrer, HEURE, JOUR } from "@/lib/securite/limites";
import { hacherMotDePasse, verifierMotDePasse, verifierPolitique } from "@/lib/securite/mot-de-passe";
import { ErreurMetier, emettreCode, journal } from "./commun";
import { ajouterMois, debutNouvellePeriode } from "./regles";

const JETON_MDP_MINUTES = 10;

/** Le compte a-t-il une approbation administrative en attente d'activation personnelle ? */
async function approbationEnAttente(u: { id: string; role: string; statut: string; origine: string }) {
  if (u.role === "SECRETARIAT_ACADEMIQUE") return u.statut === "DEMANDE" && u.origine === "CREEE_PAR_SECRETARIAT";
  return (await db.rattachementSection.count({ where: { utilisateurId: u.id, statut: "APPROUVE" } })) > 0;
}

export type IssueCode =
  | { ok: true; jeton: string; renouvellement: boolean }
  | { ok: false; raison: "invalide" | "trop_de_tentatives" };

/**
 * Vérification du code (étape 5) : bon compte, encore valide, jamais utilisé, compte approuvé.
 * Le message d'échec est identique dans tous les cas pour ne rien révéler.
 * Un code correct NE CONNECTE PAS : il donne un jeton de 10 minutes pour créer le mot de passe.
 */
export async function verifierCode(email: string, code: string, ip: string, maintenant = new Date()): Promise<IssueCode> {
  const e = env();
  const cleIp = `code:ip:${ip}`;
  if ((await compter(cleIp, HEURE, db, maintenant)) >= 30) return { ok: false, raison: "trop_de_tentatives" };
  await enregistrer(cleIp, db, maintenant);

  const u = await db.utilisateur.findUnique({ where: { email: email.trim().toLowerCase() } });
  if (!u) return { ok: false, raison: "invalide" };
  const c = await db.codeActivation.findUnique({ where: { actifPour: u.id } });
  if (!c) return { ok: false, raison: "invalide" };
  if (c.expireLe <= maintenant || !(await approbationEnAttente(u))) {
    await db.codeActivation.updateMany({ where: { id: c.id, actifPour: u.id }, data: { actifPour: null, invalideLe: maintenant } });
    return { ok: false, raison: "invalide" };
  }

  if (!egaliteSure(c.codeHmac, empreinteCode(u.id, code))) {
    const essais = c.essais + 1;
    const epuise = essais >= e.ACTIVATION_CODE_MAX_ATTEMPTS;
    // Mise à jour conditionnelle : deux essais simultanés ne peuvent pas dépasser la limite.
    await db.codeActivation.updateMany({
      where: { id: c.id, essais: c.essais, actifPour: u.id },
      data: epuise ? { essais, actifPour: null, invalideLe: maintenant } : { essais },
    });
    return { ok: false, raison: epuise ? "trop_de_tentatives" : "invalide" };
  }

  return db.$transaction(async (tx) => {
    const pris = await tx.codeActivation.updateMany({ where: { id: c.id, actifPour: u.id, utiliseLe: null }, data: { utiliseLe: maintenant, actifPour: null } });
    if (pris.count !== 1) return { ok: false as const, raison: "invalide" as const };
    await tx.jetonUtilisateur.updateMany({ where: { utilisateurId: u.id, objet: "CREATION_MOT_DE_PASSE", utiliseLe: null }, data: { utiliseLe: maintenant } });
    const jeton = jetonAleatoire();
    await tx.jetonUtilisateur.create({ data: { utilisateurId: u.id, objet: "CREATION_MOT_DE_PASSE", jetonHash: empreinteJeton(jeton), expireLe: new Date(maintenant.getTime() + JETON_MDP_MINUTES * 60_000), creeLe: maintenant } });
    await journal(tx, { acteurId: u.id, action: "CODE_VERIFIE", entite: "CodeActivation", entiteId: c.id });
    return { ok: true as const, jeton, renouvellement: c.objet === "RENOUVELLEMENT" };
  });
}

/**
 * « Recevoir un nouveau code » : 60 s entre deux demandes, 3 par heure, 5 par jour, et seulement
 * si l'approbation de la Section est toujours valable. Réponse identique dans tous les cas.
 */
export async function renvoyerCode(email: string, ip: string, maintenant = new Date()): Promise<{ envois: string[]; limiteIp: boolean }> {
  const e = env();
  const cleIp = `renvoi:ip:${ip}`;
  if ((await compter(cleIp, HEURE, db, maintenant)) >= 10) return { envois: [], limiteIp: true };
  await enregistrer(cleIp, db, maintenant);

  const u = await db.utilisateur.findUnique({ where: { email: email.trim().toLowerCase() } });
  if (!u || !(await approbationEnAttente(u))) return { envois: [], limiteIp: false };
  const cle = `renvoi:utilisateur:${u.id}`;
  const dernier = await derniere(cle);
  if (dernier && maintenant.getTime() - dernier.getTime() < e.CODE_RESEND_COOLDOWN_SECONDS * 1000) return { envois: [], limiteIp: false };
  if ((await compter(cle, HEURE, db, maintenant)) >= e.CODE_RESEND_PER_HOUR) return { envois: [], limiteIp: false };
  if ((await compter(cle, JOUR, db, maintenant)) >= e.CODE_RESEND_PER_DAY) return { envois: [], limiteIp: false };

  return db.$transaction(async (tx) => {
    await enregistrer(cle, tx, maintenant);
    const r = await tx.rattachementSection.findFirst({ where: { utilisateurId: u.id, statut: "APPROUVE" }, select: { sectionId: true } });
    const envoi = await emettreCode(tx, u, u.statut === "ACTIF" ? "RENOUVELLEMENT" : "ACTIVATION", r?.sectionId ?? null, maintenant);
    await journal(tx, { acteurId: u.id, action: "CODE_RENVOYE", entite: "Utilisateur", entiteId: u.id });
    return { envois: [envoi], limiteIp: false };
  });
}

export type ChoixMotDePasse = { nouveau: string } | { actuel: string };

/**
 * Création du mot de passe (étape 6), ou confirmation du mot de passe lors d'un renouvellement.
 * Le compte devient ACTIF et les rattachements approuvés ouvrent une période de 12 mois.
 */
export async function definirMotDePasse(jeton: string, choix: ChoixMotDePasse, maintenant = new Date()): Promise<{ utilisateurId: string }> {
  const e = env();
  const j = await db.jetonUtilisateur.findUnique({ where: { jetonHash: empreinteJeton(jeton) }, include: { utilisateur: true } });
  if (!j || j.objet !== "CREATION_MOT_DE_PASSE" || j.utiliseLe || j.expireLe <= maintenant) throw new ErreurMetier("lien_invalide");
  const u = j.utilisateur;

  let empreinte = u.motDePasseHash;
  if ("nouveau" in choix) {
    const err = verifierPolitique(choix.nouveau, u);
    if (err) throw new ErreurMetier(`mdp_${err}`);
    // Le mot de passe temporaire remis à l'installation ne peut pas être conservé.
    if (u.motDePasseTemporaire && (await verifierMotDePasse(u.motDePasseHash, choix.nouveau))) throw new ErreurMetier("mdp_identique_temporaire");
    empreinte = await hacherMotDePasse(choix.nouveau);
  } else if (u.motDePasseTemporaire) {
    throw new ErreurMetier("mdp_identique_temporaire");
  } else if (!(await verifierMotDePasse(u.motDePasseHash, choix.actuel))) {
    throw new ErreurMetier("mdp_actuel_incorrect");
  }

  return db.$transaction(async (tx) => {
    const pris = await tx.jetonUtilisateur.updateMany({ where: { id: j.id, utiliseLe: null }, data: { utiliseLe: maintenant } });
    if (pris.count !== 1) throw new ErreurMetier("lien_invalide");
    await tx.utilisateur.update({ where: { id: u.id }, data: { motDePasseHash: empreinte, motDePasseTemporaire: false, statut: "ACTIF", activeLe: u.activeLe ?? maintenant } });

    const approuves = await tx.rattachementSection.findMany({ where: { utilisateurId: u.id, statut: "APPROUVE" } });
    const annuel = u.role === "ETUDIANT" || u.role === "ENSEIGNANT";
    for (const r of approuves) {
      const debut = annuel ? debutNouvellePeriode(r.valideJusquau, maintenant) : maintenant;
      const fin = annuel ? ajouterMois(debut, e.RENEWAL_PERIOD_MONTHS) : null;
      await tx.rattachementSection.update({ where: { id: r.id }, data: { statut: "ACTIF", valideDepuis: r.valideDepuis ?? maintenant, valideJusquau: fin } });
      await tx.decisionRattachement.create({ data: { rattachementId: r.id, type: r.valideDepuis ? "RENOUVELLEMENT" : "INSCRIPTION", decision: "ACTIVE", acteurId: u.id, periodeDebut: debut, periodeFin: fin, creeLe: maintenant } });
    }
    if ("nouveau" in choix) await tx.session.deleteMany({ where: { utilisateurId: u.id } });
    await journal(tx, { acteurId: u.id, action: "nouveau" in choix ? "MOT_DE_PASSE_CREE" : "MOT_DE_PASSE_CONFIRME", entite: "Utilisateur", entiteId: u.id });
    return { utilisateurId: u.id };
  });
}

/** Lit le jeton de création de mot de passe (page « Créer mon mot de passe »). */
export async function lireJetonMotDePasse(jeton: string, maintenant = new Date()) {
  const j = await db.jetonUtilisateur.findUnique({ where: { jetonHash: empreinteJeton(jeton) }, include: { utilisateur: { select: { prenom: true, motDePasseHash: true, motDePasseTemporaire: true } } } });
  if (!j || j.objet !== "CREATION_MOT_DE_PASSE" || j.utiliseLe || j.expireLe <= maintenant) return null;
  const temporaire = j.utilisateur.motDePasseTemporaire;
  return { prenom: j.utilisateur.prenom, aDejaUnMotDePasse: !!j.utilisateur.motDePasseHash && !temporaire, temporaire };
}

/**
 * Compte d'administration installé avec un mot de passe temporaire : la connexion n'ouvre PAS
 * l'espace, elle donne un jeton de 10 minutes pour choisir son propre mot de passe.
 */
export async function ouvrirChangementObligatoire(utilisateurId: string, maintenant = new Date()): Promise<string> {
  return db.$transaction(async (tx) => {
    await tx.jetonUtilisateur.updateMany({ where: { utilisateurId, objet: "CREATION_MOT_DE_PASSE", utiliseLe: null }, data: { utiliseLe: maintenant } });
    const jeton = jetonAleatoire();
    await tx.jetonUtilisateur.create({ data: { utilisateurId, objet: "CREATION_MOT_DE_PASSE", jetonHash: empreinteJeton(jeton), expireLe: new Date(maintenant.getTime() + JETON_MDP_MINUTES * 60_000), creeLe: maintenant } });
    await journal(tx, { acteurId: utilisateurId, action: "CHANGEMENT_MOT_DE_PASSE_EXIGE", entite: "Utilisateur", entiteId: utilisateurId });
    return jeton;
  });
}

/** Connexion par e-mail et mot de passe, avec limites anti-devinette (par IP et par compte). */
export async function authentifier(email: string, motDePasse: string, ip: string, maintenant = new Date()) {
  const cleIp = `connexion:ip:${ip}`;
  const adresse = email.trim().toLowerCase();
  const cleCompte = `connexion:compte:${adresse}`;
  if ((await compter(cleIp, 15 * 60_000, db, maintenant)) >= 30 || (await compter(cleCompte, 15 * 60_000, db, maintenant)) >= 10) {
    return { ok: false as const, raison: "trop_de_tentatives" as const };
  }
  const u = await db.utilisateur.findUnique({ where: { email: adresse } });
  const bon = await verifierMotDePasse(u?.motDePasseHash ?? null, motDePasse);
  if (!u || !bon || u.statut !== "ACTIF") {
    await enregistrer(cleIp, db, maintenant);
    await enregistrer(cleCompte, db, maintenant);
    return { ok: false as const, raison: "invalide" as const };
  }
  return { ok: true as const, utilisateurId: u.id, temporaire: u.motDePasseTemporaire };
}
