import "server-only";
import { randomInt } from "node:crypto";
import { db } from "@/lib/db";
import { enfiler } from "@/lib/email/file-envoi";
import { empreinteJeton } from "@/lib/securite/crypto";
import { ErreurMetier, emettreLienActivation, exigerSection, journal, nomComplet, type Acteur, type Tx } from "./commun";
import { approuverDansTx } from "./decisions";
import type { DonneesCorrection, DonneesDemande } from "./schemas";

async function numeroUnique(tx: Tx, annee: number): Promise<string> {
  for (let i = 0; i < 8; i++) {
    const n = `DEM-${annee}-${randomInt(0, 1_000_000).toString().padStart(6, "0")}`;
    if (!(await tx.utilisateur.findUnique({ where: { numeroDemande: n }, select: { id: true } }))) return n;
  }
  throw new ErreurMetier("erreur_interne");
}

export interface ResultatDemande {
  numeroDemande: string;
  utilisateurId: string;
  envois: string[];
}

/**
 * Dépôt d'une demande de compte (étape 1) et transmission à la ou aux sections (étape 2).
 * - En ligne : rattachements EN_ATTENTE, accusé de réception par e-mail.
 * - Créée par une Section (décision Q6) : vaut approbation POUR CETTE SECTION uniquement ;
 *   l'utilisateur reçoit un lien d'activation et crée lui-même son mot de passe.
 * Aucun accès à l'espace personnel n'est ouvert à cette étape.
 */
export async function deposerDemande(d: DonneesDemande, origine: { acteur: Acteur; sectionId: string } | null = null, maintenant = new Date()): Promise<ResultatDemande> {
  const sectionIds = d.role === "ETUDIANT" ? [d.sectionId] : d.sectionIds;
  if (origine) {
    exigerSection(origine.acteur, origine.sectionId);
    if (!sectionIds.includes(origine.sectionId) || (d.role === "ETUDIANT" && d.sectionId !== origine.sectionId)) throw new ErreurMetier("hors_perimetre");
  }

  return db.$transaction(async (tx) => {
    const sections = await tx.section.findMany({ where: { id: { in: sectionIds }, actif: true }, select: { id: true, nom: true } });
    if (sections.length !== sectionIds.length) throw new ErreurMetier("section_invalide");
    if (d.role === "ETUDIANT") {
      const p = await tx.promotion.findFirst({ where: { id: d.promotionId, sectionId: d.sectionId, actif: true } });
      if (!p) throw new ErreurMetier("promotion_invalide");
      if (d.matricule && (await tx.profilEtudiant.findUnique({ where: { matricule: d.matricule } }))) throw new ErreurMetier("matricule_utilise");
    }
    if (await tx.utilisateur.findUnique({ where: { email: d.email }, select: { id: true } })) throw new ErreurMetier("email_utilise");

    const numeroDemande = await numeroUnique(tx, maintenant.getUTCFullYear());
    const origineDemande = origine ? "CREEE_PAR_SECTION" : "INSCRIPTION_EN_LIGNE";
    const u = await tx.utilisateur.create({
      data: {
        role: d.role, statut: "DEMANDE", email: d.email, telephone: d.telephone ?? null, nom: d.nom, postnom: d.postnom ?? null,
        prenom: d.prenom, langue: d.langue, numeroDemande, origine: origineDemande, creeParId: origine?.acteur.id ?? null, creeLe: maintenant,
      },
    });
    if (d.role === "ETUDIANT") {
      await tx.profilEtudiant.create({ data: { utilisateurId: u.id, sectionId: d.sectionId, promotionId: d.promotionId, matricule: d.matricule ?? null } });
    } else {
      await tx.profilEnseignant.create({ data: { utilisateurId: u.id, fonctionAcademique: d.fonctionAcademique } });
    }
    const rattachements = [];
    for (const s of sections) {
      const principal = d.role === "ETUDIANT";
      rattachements.push(await tx.rattachementSection.create({
        data: { utilisateurId: u.id, sectionId: s.id, statut: "EN_ATTENTE", principal, principalPour: principal ? u.id : null, origine: origineDemande, demandeLe: maintenant },
      }));
    }
    await journal(tx, { acteurId: origine?.acteur.id, sectionId: origine?.sectionId, action: "DEMANDE_DEPOSEE", entite: "Utilisateur", entiteId: u.id, apres: { role: d.role, numeroDemande, sections: sections.map((s) => s.id), origine: origineDemande } });

    const envois: string[] = [];
    if (origine) {
      const r = rattachements.find((x) => x.sectionId === origine.sectionId)!;
      envois.push(...(await approuverDansTx(tx, origine.acteur, r.id, maintenant)));
    } else {
      envois.push(await enfiler(tx, {
        parametres: { modele: "ACCUSE_RECEPTION", nom: d.prenom, numeroDemande, sections: sections.map((s) => s.nom) },
        destinataire: d.email, nomDestinataire: nomComplet(d), langue: d.langue, utilisateurId: u.id, sectionId: sections[0].id,
        cleUnicite: `accuse:${u.id}`,
      }));
    }
    return { numeroDemande, utilisateurId: u.id, envois };
  });
}

/** Correction d'une demande par son auteur, via le lien personnel reçu par e-mail (7 jours). */
export async function corrigerDemande(jeton: string, d: DonneesCorrection, maintenant = new Date()) {
  return db.$transaction(async (tx) => {
    const j = await tx.jetonUtilisateur.findUnique({ where: { jetonHash: empreinteJeton(jeton) }, include: { utilisateur: { include: { profilEtudiant: true, rattachements: true } } } });
    if (!j || j.objet !== "CORRECTION_DEMANDE" || j.utiliseLe || j.expireLe <= maintenant) throw new ErreurMetier("lien_invalide");
    const u = j.utilisateur;
    const aCorriger = u.rattachements.filter((r) => r.statut === "CORRECTION_DEMANDEE");
    if (!aCorriger.length) throw new ErreurMetier("lien_invalide");
    if (u.role === "ETUDIANT" && d.promotionId) {
      const p = await tx.promotion.findFirst({ where: { id: d.promotionId, sectionId: u.profilEtudiant!.sectionId, actif: true } });
      if (!p) throw new ErreurMetier("promotion_invalide");
    }
    const avant = { nom: u.nom, postnom: u.postnom, prenom: u.prenom, telephone: u.telephone };
    await tx.utilisateur.update({ where: { id: u.id }, data: { nom: d.nom, postnom: d.postnom ?? null, prenom: d.prenom, telephone: d.telephone ?? null } });
    if (u.role === "ETUDIANT") {
      if (d.matricule && d.matricule !== u.profilEtudiant?.matricule && (await tx.profilEtudiant.findUnique({ where: { matricule: d.matricule } }))) throw new ErreurMetier("matricule_utilise");
      await tx.profilEtudiant.update({ where: { utilisateurId: u.id }, data: { ...(d.promotionId ? { promotionId: d.promotionId } : {}), matricule: d.matricule ?? u.profilEtudiant?.matricule ?? null } });
    } else if (d.fonctionAcademique) {
      await tx.profilEnseignant.update({ where: { utilisateurId: u.id }, data: { fonctionAcademique: d.fonctionAcademique } });
    }
    for (const r of aCorriger) {
      await tx.rattachementSection.update({ where: { id: r.id }, data: { statut: "EN_ATTENTE", motif: null } });
      await tx.decisionRattachement.create({ data: { rattachementId: r.id, type: "INSCRIPTION", decision: "CORRIGEE_PAR_DEMANDEUR", acteurId: u.id, creeLe: maintenant } });
    }
    await tx.jetonUtilisateur.update({ where: { id: j.id }, data: { utiliseLe: maintenant } });
    await journal(tx, { acteurId: u.id, action: "DEMANDE_CORRIGEE", entite: "Utilisateur", entiteId: u.id, avant, apres: { nom: d.nom, postnom: d.postnom, prenom: d.prenom, telephone: d.telephone } });
    return { numeroDemande: u.numeroDemande };
  });
}

/** Lit la demande liée à un lien de correction (pour pré-remplir le formulaire). */
export async function lireDemandeACorriger(jeton: string, maintenant = new Date()) {
  const j = await db.jetonUtilisateur.findUnique({
    where: { jetonHash: empreinteJeton(jeton) },
    include: { utilisateur: { include: { profilEtudiant: true, profilEnseignant: true, rattachements: { include: { section: true } } } } },
  });
  if (!j || j.objet !== "CORRECTION_DEMANDE" || j.utiliseLe || j.expireLe <= maintenant) return null;
  const u = j.utilisateur;
  const r = u.rattachements.filter((x) => x.statut === "CORRECTION_DEMANDEE");
  if (!r.length) return null;
  return { utilisateur: u, motifs: r.map((x) => ({ section: x.section.nom, motif: x.motif })) };
}

/**
 * Création d'un compte de gestion : responsable de section (par le Secrétariat) ou compte du
 * Secrétariat (par le script d'installation). L'activation reste personnelle : lien par e-mail + mot de passe choisi.
 */
export async function creerCompteGestion(d: { role: "SECTION_RESPONSABLE" | "SECRETARIAT_ACADEMIQUE"; nom: string; postnom?: string; prenom: string; email: string; telephone?: string; langue: "fr" | "en"; sectionId?: string }, acteurId: string | null, maintenant = new Date()) {
  return db.$transaction(async (tx) => {
    if (await tx.utilisateur.findUnique({ where: { email: d.email }, select: { id: true } })) throw new ErreurMetier("email_utilise");
    let section: { id: string } | null = null;
    if (d.role === "SECTION_RESPONSABLE") {
      section = await tx.section.findFirst({ where: { id: d.sectionId, actif: true }, select: { id: true } });
      if (!section) throw new ErreurMetier("section_invalide");
    }
    const u = await tx.utilisateur.create({
      data: { role: d.role, statut: "DEMANDE", email: d.email, nom: d.nom, postnom: d.postnom ?? null, prenom: d.prenom, telephone: d.telephone ?? null, langue: d.langue, origine: "CREEE_PAR_SECRETARIAT", creeParId: acteurId, creeLe: maintenant },
    });
    if (section) {
      const r = await tx.rattachementSection.create({ data: { utilisateurId: u.id, sectionId: section.id, statut: "APPROUVE", origine: "CREEE_PAR_SECRETARIAT", decideParId: acteurId, decideLe: maintenant, demandeLe: maintenant } });
      await tx.decisionRattachement.create({ data: { rattachementId: r.id, type: "INSCRIPTION", decision: "APPROUVE", acteurId, creeLe: maintenant } });
    }
    await journal(tx, { acteurId, sectionId: section?.id, action: "COMPTE_GESTION_CREE", entite: "Utilisateur", entiteId: u.id, apres: { role: d.role, email: d.email, sectionId: section?.id ?? null } });
    const envoi = await emettreLienActivation(tx, u, section?.id ?? null, maintenant);
    return { utilisateurId: u.id, envois: [envoi] };
  });
}

