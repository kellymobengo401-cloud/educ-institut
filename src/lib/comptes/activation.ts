import "server-only";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { empreinteJeton, jetonAleatoire } from "@/lib/securite/crypto";
import { compter, derniere, enregistrer, HEURE, JOUR } from "@/lib/securite/limites";
import { hacherMotDePasse, verifierMotDePasse, verifierPolitique } from "@/lib/securite/mot-de-passe";
import { ErreurMetier, emettreLienActivation, journal, nomComplet } from "./commun";
import { enfiler } from "@/lib/email/file-envoi";
import { ajouterMois, debutNouvellePeriode } from "./regles";

/** Durée du jeton de changement obligatoire (comptes d'administration, après connexion). */
const JETON_MDP_MINUTES = 10;

/**
 * Le compte a-t-il une approbation encore valable, en attente d'activation ?
 * Une demande refusée, suspendue ou expirée n'en a pas : elle ne peut jamais être activée.
 */
async function approbationEnAttente(u: { id: string; role: string; statut: string; origine: string }) {
  if (u.statut === "ACTIF") return false;
  if (u.role === "SECRETARIAT_ACADEMIQUE") return u.statut === "DEMANDE" && u.origine === "CREEE_PAR_SECRETARIAT";
  return (await db.rattachementSection.count({ where: { utilisateurId: u.id, statut: "APPROUVE" } })) > 0;
}

/** Jeton utilisable ? (objet attendu, jamais utilisé, non expiré) */
async function lireJeton(jeton: string, objet: "ACTIVATION_COMPTE" | "CREATION_MOT_DE_PASSE" | "REINITIALISATION_MOT_DE_PASSE", maintenant: Date) {
  if (!/^[A-Za-z0-9_-]{20,128}$/.test(jeton)) return null;
  const j = await db.jetonUtilisateur.findUnique({ where: { jetonHash: empreinteJeton(jeton) }, include: { utilisateur: true } });
  if (!j || j.objet !== objet || j.utiliseLe || j.expireLe <= maintenant) return null;
  return j;
}

/**
 * Page ouverte depuis le bouton « ACTIVER MON COMPTE » de l'e-mail : le lien est-il valable ?
 * Une simple consultation (ou l'aperçu d'une messagerie) ne consomme jamais le lien.
 */
export async function lireLienActivation(jeton: string, maintenant = new Date()): Promise<{ prenom: string } | null> {
  const j = await lireJeton(jeton, "ACTIVATION_COMPTE", maintenant);
  if (!j || !(await approbationEnAttente(j.utilisateur))) return null;
  return { prenom: j.utilisateur.prenom };
}

/**
 * Activation par le lien reçu après l'approbation : la personne choisit son mot de passe, le
 * compte devient ACTIF, les rattachements approuvés ouvrent leur période, et le lien est consommé.
 * Le lien prouve que la personne détient l'adresse e-mail de la demande.
 */
export async function activerCompte(jeton: string, nouveau: string, maintenant = new Date()): Promise<{ utilisateurId: string }> {
  const j = await lireJeton(jeton, "ACTIVATION_COMPTE", maintenant);
  if (!j || !(await approbationEnAttente(j.utilisateur))) throw new ErreurMetier("lien_activation_invalide");
  return enregistrerMotDePasse(j.id, j.utilisateur, nouveau, maintenant, "COMPTE_ACTIVE");
}

/**
 * Changement obligatoire du mot de passe temporaire d'un compte d'administration installé
 * (jeton de 10 minutes délivré à la connexion, conservé dans un cookie httpOnly).
 */
export async function definirMotDePasse(jeton: string, nouveau: string, maintenant = new Date()): Promise<{ utilisateurId: string }> {
  const j = await lireJeton(jeton, "CREATION_MOT_DE_PASSE", maintenant);
  if (!j) throw new ErreurMetier("lien_invalide");
  return enregistrerMotDePasse(j.id, j.utilisateur, nouveau, maintenant, "MOT_DE_PASSE_CREE");
}

async function enregistrerMotDePasse(
  jetonId: string,
  u: { id: string; role: string; email: string; nom: string; prenom: string; motDePasseHash: string | null; motDePasseTemporaire: boolean; activeLe: Date | null },
  nouveau: string,
  maintenant: Date,
  action: string,
): Promise<{ utilisateurId: string }> {
  const e = env();
  const err = verifierPolitique(nouveau, u);
  if (err) throw new ErreurMetier(`mdp_${err}`);
  // Le mot de passe temporaire remis à l'installation ne peut pas être conservé.
  if (u.motDePasseTemporaire && (await verifierMotDePasse(u.motDePasseHash, nouveau))) throw new ErreurMetier("mdp_identique_temporaire");
  const empreinte = await hacherMotDePasse(nouveau);

  return db.$transaction(async (tx) => {
    // Usage unique, même en cas de double clic : un seul traitement peut consommer le jeton.
    const pris = await tx.jetonUtilisateur.updateMany({ where: { id: jetonId, utiliseLe: null, expireLe: { gt: maintenant } }, data: { utiliseLe: maintenant } });
    if (pris.count !== 1) throw new ErreurMetier(action === "COMPTE_ACTIVE" ? "lien_activation_invalide" : "lien_invalide");
    await tx.jetonUtilisateur.updateMany({ where: { utilisateurId: u.id, objet: { in: ["ACTIVATION_COMPTE", "CREATION_MOT_DE_PASSE", "REINITIALISATION_MOT_DE_PASSE"] }, utiliseLe: null }, data: { utiliseLe: maintenant } });
    await tx.utilisateur.update({ where: { id: u.id }, data: { motDePasseHash: empreinte, motDePasseTemporaire: false, statut: "ACTIF", activeLe: u.activeLe ?? maintenant } });

    const approuves = await tx.rattachementSection.findMany({ where: { utilisateurId: u.id, statut: "APPROUVE" } });
    const annuel = u.role === "ETUDIANT" || u.role === "ENSEIGNANT";
    for (const r of approuves) {
      const debut = annuel ? debutNouvellePeriode(r.valideJusquau, maintenant) : maintenant;
      const fin = annuel ? ajouterMois(debut, e.RENEWAL_PERIOD_MONTHS) : null;
      await tx.rattachementSection.update({ where: { id: r.id }, data: { statut: "ACTIF", valideDepuis: r.valideDepuis ?? maintenant, valideJusquau: fin } });
      await tx.decisionRattachement.create({ data: { rattachementId: r.id, type: r.valideDepuis ? "RENOUVELLEMENT" : "INSCRIPTION", decision: "ACTIVE", acteurId: u.id, periodeDebut: debut, periodeFin: fin, creeLe: maintenant } });
    }
    await tx.session.deleteMany({ where: { utilisateurId: u.id } });
    await journal(tx, { acteurId: u.id, action, entite: "Utilisateur", entiteId: u.id });
    return { utilisateurId: u.id };
  });
}

/**
 * « Recevoir un nouveau lien d'activation » (lien expiré ou perdu) : 60 s entre deux demandes,
 * 3 par heure, 5 par jour, seulement si l'approbation de la Section est toujours valable, et
 * toujours vers l'adresse e-mail du compte. Réponse identique dans tous les cas.
 */
export async function renvoyerLien(email: string, ip: string, maintenant = new Date()): Promise<{ envois: string[]; limiteIp: boolean }> {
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
    const envoi = await emettreLienActivation(tx, u, r?.sectionId ?? null, maintenant);
    await journal(tx, { acteurId: u.id, action: "LIEN_ACTIVATION_RENVOYE", entite: "Utilisateur", entiteId: u.id });
    return { envois: [envoi], limiteIp: false };
  });
}

/** Lit le jeton de changement obligatoire (page « Créer mon mot de passe » des comptes d'administration). */
export async function lireJetonMotDePasse(jeton: string, maintenant = new Date()) {
  const j = await lireJeton(jeton, "CREATION_MOT_DE_PASSE", maintenant);
  if (!j) return null;
  return { prenom: j.utilisateur.prenom, temporaire: j.utilisateur.motDePasseTemporaire };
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

/** Durée du lien « Mot de passe oublié » (annoncée dans l'e-mail). */
const JETON_REINIT_MINUTES = 30;

/**
 * « Mot de passe oublié » : lien à usage unique (30 min) envoyé UNIQUEMENT à l'adresse du compte,
 * pour un compte ACTIF. Mêmes limites que le renvoi du lien d'activation. Réponse identique
 * qu'un compte existe ou non (aucune information divulguée).
 */
export async function demanderReinitialisation(email: string, ip: string, maintenant = new Date()): Promise<{ envois: string[] }> {
  const e = env();
  const cleIp = `reinit:ip:${ip}`;
  if ((await compter(cleIp, HEURE, db, maintenant)) >= 10) return { envois: [] };
  await enregistrer(cleIp, db, maintenant);
  const u = await db.utilisateur.findUnique({ where: { email: email.trim().toLowerCase() } });
  if (!u || u.statut !== "ACTIF") return { envois: [] };
  const cle = `reinit:utilisateur:${u.id}`;
  const dernier = await derniere(cle);
  if (dernier && maintenant.getTime() - dernier.getTime() < e.CODE_RESEND_COOLDOWN_SECONDS * 1000) return { envois: [] };
  if ((await compter(cle, HEURE, db, maintenant)) >= e.CODE_RESEND_PER_HOUR) return { envois: [] };
  if ((await compter(cle, JOUR, db, maintenant)) >= e.CODE_RESEND_PER_DAY) return { envois: [] };
  return db.$transaction(async (tx) => {
    await enregistrer(cle, tx, maintenant);
    await tx.jetonUtilisateur.updateMany({ where: { utilisateurId: u.id, objet: "REINITIALISATION_MOT_DE_PASSE", utiliseLe: null }, data: { utiliseLe: maintenant } });
    const jeton = jetonAleatoire();
    const j = await tx.jetonUtilisateur.create({ data: { utilisateurId: u.id, objet: "REINITIALISATION_MOT_DE_PASSE", jetonHash: empreinteJeton(jeton), expireLe: new Date(maintenant.getTime() + JETON_REINIT_MINUTES * 60_000), creeLe: maintenant } });
    const langue = u.langue === "en" ? "en" : "fr";
    const envoi = await enfiler(tx, {
      parametres: { modele: "REINITIALISATION_MOT_DE_PASSE", nom: u.prenom, lien: `${e.APP_URL}/${langue}/mot-de-passe-oublie?jeton=${jeton}` },
      destinataire: u.email, nomDestinataire: nomComplet(u), langue: u.langue, utilisateurId: u.id, sectionId: null, cleUnicite: `reinit:${j.id}`,
    });
    await journal(tx, { acteurId: u.id, action: "REINITIALISATION_DEMANDEE", entite: "Utilisateur", entiteId: u.id });
    return { envois: [envoi] };
  });
}

/** Lien « Mot de passe oublié » encore valable ? (la consultation ne le consomme pas) */
export async function lireJetonReinitialisation(jeton: string, maintenant = new Date()) {
  const j = await lireJeton(jeton, "REINITIALISATION_MOT_DE_PASSE", maintenant);
  return j ? { prenom: j.utilisateur.prenom } : null;
}

/** Nouveau mot de passe choisi depuis le lien : toutes les sessions ouvertes sont fermées. */
export async function reinitialiserMotDePasse(jeton: string, nouveau: string, maintenant = new Date()): Promise<{ utilisateurId: string }> {
  const j = await lireJeton(jeton, "REINITIALISATION_MOT_DE_PASSE", maintenant);
  if (!j || j.utilisateur.statut !== "ACTIF") throw new ErreurMetier("lien_invalide");
  return enregistrerMotDePasse(j.id, j.utilisateur, nouveau, maintenant, "MOT_DE_PASSE_REINITIALISE");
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
