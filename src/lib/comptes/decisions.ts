import "server-only";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { enfiler } from "@/lib/email/file-envoi";
import { empreinteJeton, jetonAleatoire } from "@/lib/securite/crypto";
import { ErreurMetier, emettreCode, exigerSection, formaterDate, journal, nomComplet, type Acteur, type Tx } from "./commun";
import { ajouterMois, debutNouvellePeriode, renouvellementExigeCode } from "./regles";

const DECIDABLES = ["EN_ATTENTE", "EN_VERIFICATION", "RENOUVELLEMENT_DEMANDE"] as const;

async function charger(tx: Tx, acteur: Acteur, rattachementId: string) {
  const r = await tx.rattachementSection.findUnique({ where: { id: rattachementId }, include: { section: true, utilisateur: { include: { rattachements: true } } } });
  if (!r) throw new ErreurMetier("introuvable");
  // Cloisonnement : une section n'intervient jamais sur les demandes d'une autre section.
  exigerSection(acteur, r.sectionId);
  return r;
}

/** La Section ouvre la demande : elle passe « En cours de vérification ». */
export async function prendreEnCharge(acteur: Acteur, rattachementId: string, maintenant = new Date()) {
  return db.$transaction(async (tx) => {
    const r = await charger(tx, acteur, rattachementId);
    if (r.statut !== "EN_ATTENTE") return;
    await tx.rattachementSection.update({ where: { id: r.id }, data: { statut: "EN_VERIFICATION" } });
    await tx.decisionRattachement.create({ data: { rattachementId: r.id, type: "INSCRIPTION", decision: "PRISE_EN_CHARGE", acteurId: acteur.id, creeLe: maintenant } });
  });
}

/**
 * Approbation par la Section (étape 3). Selon la situation :
 *  - inscription d'un compte pas encore activé → APPROUVE + code d'activation par e-mail ;
 *  - enseignant déjà actif (autre section) → ACTIF directement + e-mail de confirmation ;
 *  - renouvellement → nouvelle période ; code seulement si l'accès était entièrement suspendu
 *    (décision Q5) ou pour un étudiant (spécification §6.1).
 * Retourne les identifiants des e-mails à envoyer.
 */
export async function approuverDansTx(tx: Tx, acteur: Acteur, rattachementId: string, maintenant = new Date()): Promise<string[]> {
  const e = env();
  const r = await charger(tx, acteur, rattachementId);
  if (!(DECIDABLES as readonly string[]).includes(r.statut)) throw new ErreurMetier("decision_impossible");
  const u = r.utilisateur;
  const renouvellement = r.statut === "RENOUVELLEMENT_DEMANDE";
  const type = renouvellement ? "RENOUVELLEMENT" : "INSCRIPTION";
  const envois: string[] = [];
  const base = { decideParId: acteur.id, decideLe: maintenant, motif: null };

  if (!renouvellement && u.statut !== "ACTIF") {
    await tx.rattachementSection.update({ where: { id: r.id }, data: { ...base, statut: "APPROUVE" } });
    await tx.decisionRattachement.create({ data: { rattachementId: r.id, type, decision: "APPROUVE", acteurId: acteur.id, creeLe: maintenant } });
    // Un seul code à la fois : si un code valide existe déjà (autre section ayant approuvé), on ne le remplace pas.
    const actif = await tx.codeActivation.findUnique({ where: { actifPour: u.id } });
    if (!actif || actif.expireLe <= maintenant) envois.push(await emettreCode(tx, u, "ACTIVATION", r.sectionId, maintenant));
  } else if (!renouvellement) {
    const fin = ajouterMois(maintenant, e.RENEWAL_PERIOD_MONTHS);
    await tx.rattachementSection.update({ where: { id: r.id }, data: { ...base, statut: "ACTIF", valideDepuis: maintenant, valideJusquau: fin } });
    await tx.decisionRattachement.create({ data: { rattachementId: r.id, type, decision: "APPROUVE", acteurId: acteur.id, periodeDebut: maintenant, periodeFin: fin, creeLe: maintenant } });
    envois.push(await enfiler(tx, { parametres: { modele: "RATTACHEMENT_APPROUVE", nom: u.prenom, section: r.section.nom }, destinataire: u.email, nomDestinataire: nomComplet(u), langue: u.langue, utilisateurId: u.id, sectionId: r.sectionId, cleUnicite: `rattachement:${r.id}:${maintenant.getTime()}` }));
  } else if (!renouvellementExigeCode(u, r.id, maintenant)) {
    const debut = debutNouvellePeriode(r.valideJusquau, maintenant);
    const fin = ajouterMois(debut, e.RENEWAL_PERIOD_MONTHS);
    await tx.rattachementSection.update({ where: { id: r.id }, data: { ...base, statut: "ACTIF", valideDepuis: r.valideDepuis ?? maintenant, valideJusquau: fin } });
    await tx.decisionRattachement.create({ data: { rattachementId: r.id, type, decision: "APPROUVE", acteurId: acteur.id, periodeDebut: debut, periodeFin: fin, creeLe: maintenant } });
    envois.push(await enfiler(tx, { parametres: { modele: "RENOUVELLEMENT_CONFIRME", nom: u.prenom, section: r.section.nom, echeance: formaterDate(fin, u.langue) }, destinataire: u.email, nomDestinataire: nomComplet(u), langue: u.langue, utilisateurId: u.id, sectionId: r.sectionId, cleUnicite: `renouvele:${r.id}:${fin.getTime()}` }));
  } else {
    // L'accès reste ouvert jusqu'à l'échéance en cours ; il est prolongé après le code et la confirmation du mot de passe.
    await tx.rattachementSection.update({ where: { id: r.id }, data: { ...base, statut: "APPROUVE" } });
    await tx.decisionRattachement.create({ data: { rattachementId: r.id, type, decision: "APPROUVE", acteurId: acteur.id, creeLe: maintenant } });
    envois.push(await emettreCode(tx, u, "RENOUVELLEMENT", r.sectionId, maintenant));
  }
  await journal(tx, { acteurId: acteur.id, sectionId: r.sectionId, action: renouvellement ? "RENOUVELLEMENT_APPROUVE" : "DEMANDE_APPROUVEE", entite: "RattachementSection", entiteId: r.id, avant: { statut: r.statut } });
  return envois;
}

export async function approuver(acteur: Acteur, rattachementId: string, maintenant = new Date()) {
  return db.$transaction((tx) => approuverDansTx(tx, acteur, rattachementId, maintenant));
}

/** Rejet avec motif obligatoire, communiqué par e-mail. */
export async function rejeter(acteur: Acteur, rattachementId: string, motif: string, maintenant = new Date()) {
  return db.$transaction(async (tx) => {
    const r = await charger(tx, acteur, rattachementId);
    if (!(DECIDABLES as readonly string[]).includes(r.statut)) throw new ErreurMetier("decision_impossible");
    const u = r.utilisateur;
    const renouvellement = r.statut === "RENOUVELLEMENT_DEMANDE";
    // Renouvellement refusé : la période en cours n'est pas raccourcie, elle s'achève à son échéance.
    const encoreValide = renouvellement && r.valideJusquau && r.valideJusquau > maintenant;
    await tx.rattachementSection.update({ where: { id: r.id }, data: { statut: encoreValide ? "ACTIF" : "REJETE", motif, decideParId: acteur.id, decideLe: maintenant } });
    await tx.decisionRattachement.create({ data: { rattachementId: r.id, type: renouvellement ? "RENOUVELLEMENT" : "INSCRIPTION", decision: "REJETE", motif, acteurId: acteur.id, creeLe: maintenant } });
    await journal(tx, { acteurId: acteur.id, sectionId: r.sectionId, action: renouvellement ? "RENOUVELLEMENT_REJETE" : "DEMANDE_REJETEE", entite: "RattachementSection", entiteId: r.id, avant: { statut: r.statut }, apres: { motif } });
    return [await enfiler(tx, { parametres: { modele: "REJET", nom: u.prenom, section: r.section.nom, motif }, destinataire: u.email, nomDestinataire: nomComplet(u), langue: u.langue, utilisateurId: u.id, sectionId: r.sectionId, cleUnicite: `rejet:${r.id}:${maintenant.getTime()}` })];
  });
}

/** Demande de correction : l'auteur reçoit un lien personnel (7 jours) vers son formulaire. */
export async function demanderCorrection(acteur: Acteur, rattachementId: string, motif: string, maintenant = new Date()) {
  return db.$transaction(async (tx) => {
    const r = await charger(tx, acteur, rattachementId);
    if (r.statut !== "EN_ATTENTE" && r.statut !== "EN_VERIFICATION") throw new ErreurMetier("decision_impossible");
    const u = r.utilisateur;
    await tx.rattachementSection.update({ where: { id: r.id }, data: { statut: "CORRECTION_DEMANDEE", motif, decideParId: acteur.id, decideLe: maintenant } });
    await tx.decisionRattachement.create({ data: { rattachementId: r.id, type: "INSCRIPTION", decision: "CORRECTION_DEMANDEE", motif, acteurId: acteur.id, creeLe: maintenant } });
    await tx.jetonUtilisateur.updateMany({ where: { utilisateurId: u.id, objet: "CORRECTION_DEMANDE", utiliseLe: null }, data: { utiliseLe: maintenant } });
    const jeton = jetonAleatoire();
    await tx.jetonUtilisateur.create({ data: { utilisateurId: u.id, objet: "CORRECTION_DEMANDE", jetonHash: empreinteJeton(jeton), expireLe: new Date(maintenant.getTime() + 7 * 86_400_000), creeLe: maintenant } });
    await journal(tx, { acteurId: acteur.id, sectionId: r.sectionId, action: "CORRECTION_DEMANDEE", entite: "RattachementSection", entiteId: r.id, apres: { motif } });
    const lien = `${env().APP_URL}/${u.langue === "en" ? "en" : "fr"}/corriger-ma-demande?jeton=${jeton}`;
    return [await enfiler(tx, { parametres: { modele: "CORRECTION_DEMANDEE", nom: u.prenom, section: r.section.nom, motif, lien }, destinataire: u.email, nomDestinataire: nomComplet(u), langue: u.langue, utilisateurId: u.id, sectionId: r.sectionId, cleUnicite: `correction:${r.id}:${maintenant.getTime()}` })];
  });
}

/**
 * « Renvoyer » un e-mail en échec, depuis l'écran de la Section, après correction éventuelle de
 * l'adresse. Pour un code : un NOUVEAU code est émis (l'ancien est invalidé), jamais deux codes valides.
 */
export async function renvoyerEnvoi(acteur: Acteur, envoiId: string, nouvelleAdresse?: string, maintenant = new Date()) {
  return db.$transaction(async (tx) => {
    const e = await tx.envoiEmail.findUnique({ where: { id: envoiId }, include: { utilisateur: true } });
    if (!e || !e.sectionId || !e.utilisateur) throw new ErreurMetier("introuvable");
    exigerSection(acteur, e.sectionId);
    if (e.statut !== "ECHEC") throw new ErreurMetier("decision_impossible");
    let u = e.utilisateur;
    if (nouvelleAdresse && nouvelleAdresse !== u.email) {
      if (u.statut === "ACTIF") throw new ErreurMetier("adresse_non_modifiable");
      if (await tx.utilisateur.findUnique({ where: { email: nouvelleAdresse } })) throw new ErreurMetier("email_utilise");
      await journal(tx, { acteurId: acteur.id, sectionId: e.sectionId, action: "ADRESSE_CORRIGEE", entite: "Utilisateur", entiteId: u.id, avant: { email: u.email }, apres: { email: nouvelleAdresse } });
      u = await tx.utilisateur.update({ where: { id: u.id }, data: { email: nouvelleAdresse } });
    }
    await journal(tx, { acteurId: acteur.id, sectionId: e.sectionId, action: "ENVOI_RELANCE", entite: "EnvoiEmail", entiteId: e.id, avant: { erreur: e.derniereErreur } });
    if (e.modele === "ACTIVATION") {
      const enAttente = await tx.rattachementSection.findFirst({ where: { utilisateurId: u.id, statut: "APPROUVE" } });
      if (!enAttente) throw new ErreurMetier("decision_impossible");
      return [await emettreCode(tx, u, u.statut === "ACTIF" ? "RENOUVELLEMENT" : "ACTIVATION", e.sectionId, maintenant)];
    }
    throw new ErreurMetier("renvoi_non_disponible");
  });
}

/**
 * Renvoi, par le Secrétariat, du code d'un compte de gestion qu'il a créé (responsable de section
 * ou Secrétariat) dont l'e-mail a échoué. Les comptes étudiants et enseignants restent du ressort des sections.
 */
export async function renvoyerCodeGestion(acteurId: string, envoiId: string, nouvelleAdresse?: string, maintenant = new Date()) {
  return db.$transaction(async (tx) => {
    const e = await tx.envoiEmail.findUnique({ where: { id: envoiId }, include: { utilisateur: true } });
    if (!e?.utilisateur || e.modele !== "ACTIVATION") throw new ErreurMetier("introuvable");
    let u = e.utilisateur;
    if (u.role !== "SECTION_RESPONSABLE" && u.role !== "SECRETARIAT_ACADEMIQUE") throw new ErreurMetier("hors_perimetre");
    if (e.statut !== "ECHEC" || u.statut === "ACTIF") throw new ErreurMetier("decision_impossible");
    if (nouvelleAdresse && nouvelleAdresse !== u.email) {
      if (await tx.utilisateur.findUnique({ where: { email: nouvelleAdresse } })) throw new ErreurMetier("email_utilise");
      await journal(tx, { acteurId, action: "ADRESSE_CORRIGEE", entite: "Utilisateur", entiteId: u.id, avant: { email: u.email }, apres: { email: nouvelleAdresse } });
      u = await tx.utilisateur.update({ where: { id: u.id }, data: { email: nouvelleAdresse } });
    }
    await journal(tx, { acteurId, action: "ENVOI_RELANCE", entite: "EnvoiEmail", entiteId: e.id, avant: { erreur: e.derniereErreur } });
    return [await emettreCode(tx, u, "ACTIVATION", e.sectionId, maintenant)];
  });
}
