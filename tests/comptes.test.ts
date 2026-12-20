/**
 * Tests d'intégration du circuit des comptes, sur la base de TEST (jamais la base réelle) :
 * demande → approbation par la section → LIEN D'ACTIVATION par e-mail → mot de passe choisi →
 * accès direct, puis rappels, expiration et renouvellement. Aucun e-mail réel : transport « memoire ».
 */
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { boiteMemoire } from "@/lib/email/transport";
import { envoyerMaintenant } from "@/lib/email/file-envoi";
import { activerCompte, authentifier, demanderReinitialisation, lireJetonReinitialisation, lireLienActivation, reinitialiserMotDePasse, renvoyerLien } from "@/lib/comptes/activation";
import { ErreurMetier, sectionsGerees, type Acteur } from "@/lib/comptes/commun";
import { approuver, demanderCorrection, rejeter } from "@/lib/comptes/decisions";
import { creerCompteGestion, deposerDemande } from "@/lib/comptes/demandes";
import { demanderRenouvellement, executerEcheances } from "@/lib/comptes/renouvellement";
import { suivreDemande } from "@/lib/comptes/suivi";
import { calculerAcces } from "@/lib/comptes/regles";
import { demande } from "@/lib/comptes/schemas";
import { empreinteJeton } from "@/lib/securite/crypto";

const J = 86_400_000;
const H = 3_600_000;
const T0 = new Date("2026-12-19T09:00:00Z");
const MDP = "Baobab-Fleuve-42";
const IP = "127.0.0.1";

async function viderComptes() {
  if (!(await db.$queryRawUnsafe<{ d: string }[]>("select current_database() as d"))[0].d.endsWith("_test")) throw new Error("pas une base de test");
  await db.$executeRawUnsafe(`TRUNCATE "Utilisateur", "TentativeLimitee", "JournalAudit", "EnvoiEmail", "EvenementEmail" CASCADE`);
  boiteMemoire.length = 0;
}

async function section(code: string) {
  const s = await db.section.findUniqueOrThrow({ where: { code }, include: { promotions: { where: { actif: true }, orderBy: { ordre: "asc" } } } });
  return { id: s.id, promotionId: s.promotions[0].id };
}

/** Dernier lien d'activation reçu par une adresse (lu dans le message, comme le ferait l'utilisateur). */
function dernierLien(email: string): string {
  const m = [...boiteMemoire].reverse().find((x) => x.a === email && /\/activer\?jeton=/.test(x.texte));
  if (!m) throw new Error(`aucun lien reçu par ${email}`);
  return m.texte.match(/\/activer\?jeton=([A-Za-z0-9_-]+)/)![1];
}

async function activer(email: string, quand: Date) {
  return activerCompte(dernierLien(email), MDP, quand);
}

/** Responsable de section créé par le Secrétariat, activé par son lien, et son « acteur ». */
async function responsable(sectionId: string, email: string): Promise<Acteur> {
  const r = await creerCompteGestion({ role: "SECTION_RESPONSABLE", nom: "Responsable", prenom: "Test", email, langue: "fr", sectionId }, null, T0);
  await envoyerMaintenant(r.envois, T0);
  await activer(email, T0);
  return { id: r.utilisateurId, role: "SECTION_RESPONSABLE", sectionsGerees: await sectionsGerees(r.utilisateurId, "SECTION_RESPONSABLE", T0) };
}

async function acces(utilisateurId: string, quand: Date) {
  const u = await db.utilisateur.findUniqueOrThrow({ where: { id: utilisateurId }, include: { rattachements: true } });
  return calculerAcces(u, quand);
}

const etudiant = (sectionId: string, promotionId: string, email = "etudiant@exemple.cd") => demande.parse({ role: "ETUDIANT" as const, nom: "Kabila", prenom: "Grace", email, langue: "fr" as const, sectionId, promotionId });

describe("circuit des comptes (activation par lien)", () => {
  beforeEach(viderComptes);

  it("étudiant : demande, approbation, lien par e-mail, mot de passe choisi, accès direct", async () => {
    const iage = await section("IAGE");
    const geot = await section("GEOT");
    const respIage = await responsable(iage.id, "resp.iage@exemple.cd");
    const respGeot = await responsable(geot.id, "resp.geot@exemple.cd");

    const d = await deposerDemande(etudiant(iage.id, iage.promotionId), null, T0);
    await envoyerMaintenant(d.envois, T0);
    expect(boiteMemoire.at(-1)?.objet).toMatch(/bien été reçue/);
    expect(boiteMemoire.at(-1)?.texte).not.toMatch(/jeton=/); // aucun lien avant l'approbation
    expect(await acces(d.utilisateurId, T0)).toMatchObject({ espace: null });
    expect((await authentifier("etudiant@exemple.cd", MDP, IP, T0)).ok).toBe(false);
    const r = await db.rattachementSection.findFirstOrThrow({ where: { utilisateurId: d.utilisateurId } });
    expect(r.statut).toBe("EN_ATTENTE");

    // Cloisonnement : la section GEOT ne peut pas décider pour IAGE.
    await expect(approuver(respGeot, r.id, T0)).rejects.toThrow(ErreurMetier);

    await envoyerMaintenant(await approuver(respIage, r.id, T0), T0);
    const mail = boiteMemoire.at(-1)!;
    expect(mail.a).toBe("etudiant@exemple.cd"); // uniquement l'adresse de la demande
    expect(mail.objet).toBe("Votre demande d'inscription à EDUC_INSTITUT a été approuvée !");
    expect(mail.html).toContain("ACTIVER MON COMPTE");
    expect(mail.texte).toContain("utilisable une seule fois");
    expect(mail.texte).not.toMatch(/\b\d{6}\b/); // plus aucun code à 6 chiffres
    const jeton = dernierLien("etudiant@exemple.cd");
    const enBase = await db.jetonUtilisateur.findFirstOrThrow({ where: { utilisateurId: d.utilisateurId, objet: "ACTIVATION_COMPTE" } });
    expect(enBase.jetonHash).toBe(empreinteJeton(jeton)); // empreinte seulement, jamais le lien en clair
    expect(enBase.jetonHash).not.toContain(jeton);
    expect(enBase.expireLe.getTime() - T0.getTime()).toBe(48 * H);
    const envoi = await db.envoiEmail.findFirstOrThrow({ where: { utilisateurId: d.utilisateurId, modele: "ACTIVATION" } });
    expect(envoi.contenuChiffre).toBeNull(); // charge effacée après traitement
    expect(await db.codeActivation.count()).toBe(0); // l'ancien système de code n'est plus utilisé

    // Suivre ma demande reste disponible, mais n'est pas une étape de l'activation.
    expect(await suivreDemande(d.numeroDemande, "etudiant@exemple.cd", IP, T0)).toMatchObject({ sections: [{ etat: "lien_envoye" }] });

    // Ouvrir la page (ou l'aperçu d'une messagerie) ne consomme pas le lien.
    expect(await lireLienActivation(jeton, T0)).toEqual({ prenom: "Grace" });
    expect(await lireLienActivation(jeton, T0)).toEqual({ prenom: "Grace" });
    expect(await lireLienActivation(jeton.slice(0, -2) + "xx", T0)).toBeNull(); // lien altéré

    // Mot de passe refusé : le lien reste utilisable.
    await expect(activerCompte(jeton, "Kabila12345", T0)).rejects.toThrow("mdp_contient_identite");
    const { utilisateurId } = await activerCompte(jeton, MDP, T0);
    expect(utilisateurId).toBe(d.utilisateurId);

    // Usage unique : le même lien ne réactive jamais le compte.
    await expect(activerCompte(jeton, "Autre-Mot-2027", T0)).rejects.toThrow("lien_activation_invalide");
    expect(await lireLienActivation(jeton, T0)).toBeNull();

    const u = await db.utilisateur.findUniqueOrThrow({ where: { id: d.utilisateurId } });
    expect(u.statut).toBe("ACTIF");
    expect(u.motDePasseHash).not.toContain(MDP); // haché (Argon2id), jamais en clair
    expect((await authentifier("etudiant@exemple.cd", MDP, IP, T0)).ok).toBe(true);
    expect((await authentifier("etudiant@exemple.cd", "Autre-Mot-2027", IP, T0)).ok).toBe(false);
    expect(await acces(d.utilisateurId, T0)).toMatchObject({ espace: "etudiant", sections: [iage.id] });
    const actif = await db.rattachementSection.findUniqueOrThrow({ where: { id: r.id } });
    expect(actif.statut).toBe("ACTIF");
    expect(actif.valideJusquau?.toISOString()).toBe("2027-12-19T09:00:00.000Z");
    expect(await suivreDemande(d.numeroDemande, "etudiant@exemple.cd", IP, T0)).toMatchObject({ sections: [{ etat: "compte_active" }] });
  });

  it("le lien expire après 48 h ; un nouveau lien remplace l'ancien, avec limites de renvoi", async () => {
    const iage = await section("IAGE");
    const resp = await responsable(iage.id, "resp.iage@exemple.cd");
    const d = await deposerDemande(etudiant(iage.id, iage.promotionId), null, T0);
    const r = await db.rattachementSection.findFirstOrThrow({ where: { utilisateurId: d.utilisateurId } });
    await envoyerMaintenant(await approuver(resp, r.id, T0), T0);
    const ancien = dernierLien("etudiant@exemple.cd");

    const t1 = new Date(T0.getTime() + 49 * H);
    expect(await lireLienActivation(ancien, t1)).toBeNull();
    await expect(activerCompte(ancien, MDP, t1)).rejects.toThrow("lien_activation_invalide");
    expect(await suivreDemande(d.numeroDemande, "etudiant@exemple.cd", IP, t1)).toMatchObject({ sections: [{ etat: "lien_expire" }] });

    // Nouveau lien : délai de 60 s entre deux demandes ; l'ancien lien reste invalide.
    expect((await renvoyerLien("etudiant@exemple.cd", IP, t1)).envois).toHaveLength(1);
    expect((await renvoyerLien("etudiant@exemple.cd", IP, new Date(t1.getTime() + 10_000))).envois).toHaveLength(0);
    await envoyerMaintenant((await db.envoiEmail.findMany({ where: { statut: "EN_ATTENTE" } })).map((e) => e.id), t1);
    const nouveau = dernierLien("etudiant@exemple.cd");
    expect(nouveau).not.toBe(ancien);

    // Un lien plus récent invalide le précédent, même non expiré.
    const t2 = new Date(t1.getTime() + 2 * 60_000);
    expect((await renvoyerLien("etudiant@exemple.cd", IP, t2)).envois).toHaveLength(1);
    await envoyerMaintenant((await db.envoiEmail.findMany({ where: { statut: "EN_ATTENTE" } })).map((e) => e.id), t2);
    expect(await lireLienActivation(nouveau, t2)).toBeNull();
    const dernier = dernierLien("etudiant@exemple.cd");
    expect(await lireLienActivation(dernier, t2)).toEqual({ prenom: "Grace" });

    // Limite horaire : 3 renvois par heure.
    expect((await renvoyerLien("etudiant@exemple.cd", IP, new Date(t2.getTime() + 2 * 60_000))).envois).toHaveLength(1);
    expect((await renvoyerLien("etudiant@exemple.cd", IP, new Date(t2.getTime() + 4 * 60_000))).envois).toHaveLength(0);

    // Adresse inconnue : même réponse, aucun envoi.
    expect((await renvoyerLien("inconnu@exemple.cd", IP, t2)).envois).toHaveLength(0);
    await envoyerMaintenant((await db.envoiEmail.findMany({ where: { statut: "EN_ATTENTE" } })).map((e) => e.id), t2);
    await activerCompte(dernierLien("etudiant@exemple.cd"), MDP, new Date(t2.getTime() + 5 * 60_000));
    // Compte déjà activé : plus aucun lien d'activation.
    expect((await renvoyerLien("etudiant@exemple.cd", IP, new Date(t2.getTime() + 70 * 60_000))).envois).toHaveLength(0);
  });

  it("une demande refusée, en attente ou retirée ne peut jamais être activée", async () => {
    const iage = await section("IAGE");
    const resp = await responsable(iage.id, "resp.iage@exemple.cd");

    // En attente : aucun lien, et aucun lien ne peut être demandé.
    const d0 = await deposerDemande(etudiant(iage.id, iage.promotionId, "attente@exemple.cd"), null, T0);
    expect((await renvoyerLien("attente@exemple.cd", IP, T0)).envois).toHaveLength(0);
    expect(await db.jetonUtilisateur.count({ where: { utilisateurId: d0.utilisateurId, objet: "ACTIVATION_COMPTE" } })).toBe(0);

    // Refusée : aucun lien.
    const d1 = await deposerDemande(etudiant(iage.id, iage.promotionId, "refus@exemple.cd"), null, T0);
    const r1 = await db.rattachementSection.findFirstOrThrow({ where: { utilisateurId: d1.utilisateurId } });
    await envoyerMaintenant(await rejeter(resp, r1.id, "Inconnu de la section", T0), T0);
    expect(await db.jetonUtilisateur.count({ where: { utilisateurId: d1.utilisateurId, objet: "ACTIVATION_COMPTE" } })).toBe(0);
    expect((await renvoyerLien("refus@exemple.cd", IP, T0)).envois).toHaveLength(0);

    // Approuvée puis retirée (suspendue) avant l'activation : le lien reçu devient inutilisable.
    const d2 = await deposerDemande(etudiant(iage.id, iage.promotionId, "retrait@exemple.cd"), null, T0);
    const r2 = await db.rattachementSection.findFirstOrThrow({ where: { utilisateurId: d2.utilisateurId } });
    await envoyerMaintenant(await approuver(resp, r2.id, T0), T0);
    const jeton = dernierLien("retrait@exemple.cd");
    await db.rattachementSection.update({ where: { id: r2.id }, data: { statut: "SUSPENDU" } });
    expect(await lireLienActivation(jeton, T0)).toBeNull();
    await expect(activerCompte(jeton, MDP, T0)).rejects.toThrow("lien_activation_invalide");
    expect((await db.utilisateur.findUniqueOrThrow({ where: { id: d2.utilisateurId } })).statut).toBe("DEMANDE");
  });

  it("rejet et demande de correction, avec motif communiqué", async () => {
    const iage = await section("IAGE");
    const resp = await responsable(iage.id, "resp.iage@exemple.cd");
    const d = await deposerDemande(etudiant(iage.id, iage.promotionId), null, T0);
    const r = await db.rattachementSection.findFirstOrThrow({ where: { utilisateurId: d.utilisateurId } });
    await envoyerMaintenant(await demanderCorrection(resp, r.id, "Matricule manquant", T0), T0);
    expect(boiteMemoire.at(-1)?.texte).toContain("Matricule manquant");
    expect(await suivreDemande(d.numeroDemande, "etudiant@exemple.cd", IP, T0)).toMatchObject({ sections: [{ etat: "correction_demandee", motif: "Matricule manquant" }] });

    const d2 = await deposerDemande(etudiant(iage.id, iage.promotionId, "autre@exemple.cd"), null, T0);
    const r2 = await db.rattachementSection.findFirstOrThrow({ where: { utilisateurId: d2.utilisateurId } });
    await envoyerMaintenant(await rejeter(resp, r2.id, "Inconnu de la section", T0), T0);
    expect(await suivreDemande(d2.numeroDemande, "autre@exemple.cd", IP, T0)).toMatchObject({ sections: [{ etat: "rejetee" }] });
  });

  it("enseignant multi-sections : chaque section décide indépendamment, un seul lien", async () => {
    const iage = await section("IAGE");
    const geot = await section("GEOT");
    const stat = await section("STAT");
    const respIage = await responsable(iage.id, "resp.iage@exemple.cd");
    const respGeot = await responsable(geot.id, "resp.geot@exemple.cd");
    const respStat = await responsable(stat.id, "resp.stat@exemple.cd");
    const d = await deposerDemande(demande.parse({ role: "ENSEIGNANT", nom: "Lumumba", prenom: "Paul", email: "prof@exemple.cd", langue: "fr", sectionIds: [iage.id, geot.id, stat.id], fonctionAcademique: "Chef de travaux" }), null, T0);
    const rs = await db.rattachementSection.findMany({ where: { utilisateurId: d.utilisateurId } });
    const rIage = rs.find((x) => x.sectionId === iage.id)!;
    const rGeot = rs.find((x) => x.sectionId === geot.id)!;
    const rStat = rs.find((x) => x.sectionId === stat.id)!;

    // IAGE approuve, STAT refuse : le refus de STAT ne bloque pas IAGE.
    await envoyerMaintenant(await approuver(respIage, rIage.id, T0), T0);
    await envoyerMaintenant(await rejeter(respStat, rStat.id, "Pas d'enseignement prévu", T0), T0);
    await activer("prof@exemple.cd", T0);
    expect(await acces(d.utilisateurId, T0)).toMatchObject({ espace: "enseignant", sections: [iage.id] });

    // GEOT approuve plus tard : accès ouvert directement, sans nouveau lien.
    const liensAvant = await db.jetonUtilisateur.count({ where: { utilisateurId: d.utilisateurId, objet: "ACTIVATION_COMPTE" } });
    const t = new Date(T0.getTime() + 3 * J);
    await envoyerMaintenant(await approuver(respGeot, rGeot.id, t), t);
    expect(await db.jetonUtilisateur.count({ where: { utilisateurId: d.utilisateurId, objet: "ACTIVATION_COMPTE" } })).toBe(liensAvant);
    expect(boiteMemoire.at(-1)?.texte).not.toMatch(/jeton=/);
    expect((await acces(d.utilisateurId, t)).sections.sort()).toEqual([iage.id, geot.id].sort());
    const g = await db.rattachementSection.findUniqueOrThrow({ where: { id: rGeot.id } });
    expect(g.valideJusquau?.toISOString()).toBe("2027-12-22T09:00:00.000Z"); // échéance propre à la section
    expect((await db.rattachementSection.findUniqueOrThrow({ where: { id: rStat.id } })).statut).toBe("REJETE");
  });

  it("deux sections approuvent avant l'activation : un seul lien active les deux", async () => {
    const iage = await section("IAGE");
    const geot = await section("GEOT");
    const respIage = await responsable(iage.id, "resp.iage@exemple.cd");
    const respGeot = await responsable(geot.id, "resp.geot@exemple.cd");
    const d = await deposerDemande(demande.parse({ role: "ENSEIGNANT", nom: "Lumumba", prenom: "Paul", email: "prof@exemple.cd", langue: "fr", sectionIds: [iage.id, geot.id], fonctionAcademique: "Assistant" }), null, T0);
    const rs = await db.rattachementSection.findMany({ where: { utilisateurId: d.utilisateurId } });
    await envoyerMaintenant(await approuver(respIage, rs.find((x) => x.sectionId === iage.id)!.id, T0), T0);
    await envoyerMaintenant(await approuver(respGeot, rs.find((x) => x.sectionId === geot.id)!.id, T0), T0);
    expect(await db.jetonUtilisateur.count({ where: { utilisateurId: d.utilisateurId, objet: "ACTIVATION_COMPTE" } })).toBe(1);
    await activer("prof@exemple.cd", T0);
    expect((await acces(d.utilisateurId, T0)).sections.sort()).toEqual([iage.id, geot.id].sort());
  });

  it("rappels J-30/J-7/J-0, expiration sans suppression, renouvellement sans code ni lien", async () => {
    const iage = await section("IAGE");
    const resp = await responsable(iage.id, "resp.iage@exemple.cd");
    const d = await deposerDemande(etudiant(iage.id, iage.promotionId), null, T0);
    const r = await db.rattachementSection.findFirstOrThrow({ where: { utilisateurId: d.utilisateurId } });
    await envoyerMaintenant(await approuver(resp, r.id, T0), T0);
    await activer("etudiant@exemple.cd", T0);
    const echeance = new Date("2027-12-19T09:00:00Z");

    const j25 = new Date(echeance.getTime() - 25 * J);
    expect((await executerEcheances(j25)).rappels).toBe(1);
    expect((await executerEcheances(j25)).rappels).toBe(0); // jamais deux fois
    expect((await executerEcheances(new Date(echeance.getTime() - 6 * J))).rappels).toBe(1);

    const apres = new Date(echeance.getTime() + 60_000);
    const b = await executerEcheances(apres);
    expect(b.expires).toBe(1);
    expect(await acces(d.utilisateurId, apres)).toMatchObject({ espace: null, renouvelables: [r.id] });
    expect(await db.utilisateur.count({ where: { id: d.utilisateurId } })).toBe(1); // compte conservé
    expect(await db.profilEtudiant.count({ where: { utilisateurId: d.utilisateurId } })).toBe(1);

    await demanderRenouvellement(d.utilisateurId, [r.id], apres);
    await envoyerMaintenant(await approuver(resp, r.id, apres), apres);
    expect(boiteMemoire.at(-1)?.texte).not.toMatch(/jeton=/);
    const renouvele = await db.rattachementSection.findUniqueOrThrow({ where: { id: r.id } });
    expect(renouvele.statut).toBe("ACTIF");
    expect(renouvele.valideJusquau?.toISOString()).toBe("2028-12-19T09:01:00.000Z");
    expect(await acces(d.utilisateurId, apres)).toMatchObject({ espace: "etudiant" });
    expect((await authentifier("etudiant@exemple.cd", MDP, IP, apres)).ok).toBe(true); // même mot de passe
    expect(await db.decisionRattachement.count({ where: { rattachementId: r.id, decision: "EXPIRE" } })).toBe(1);
  });

  it("mot de passe oublié : lien de 30 min à usage unique, sessions fermées, aucune information divulguée", async () => {
    const iage = await section("IAGE");
    const resp = await responsable(iage.id, "resp.oubli@exemple.cd");
    await db.session.create({ data: { utilisateurId: resp.id, jetonHash: "x".repeat(64), expireLe: new Date(T0.getTime() + J), creeLe: T0 } });
    const avant = boiteMemoire.length;
    // Adresse inconnue : même réponse, aucun e-mail.
    expect((await demanderReinitialisation("inconnu@exemple.cd", IP, T0)).envois).toHaveLength(0);
    const r = await demanderReinitialisation("RESP.oubli@exemple.cd ", IP, T0);
    await envoyerMaintenant(r.envois, T0);
    expect(boiteMemoire.length).toBe(avant + 1);
    const mail = boiteMemoire.at(-1)!;
    expect(mail.a).toBe("resp.oubli@exemple.cd");
    const jeton = mail.texte.match(/\/mot-de-passe-oublie\?jeton=([A-Za-z0-9_-]+)/)![1];
    expect(await lireJetonReinitialisation(jeton, T0)).toEqual({ prenom: "Test" });
    // Délai de 60 s entre deux demandes.
    expect((await demanderReinitialisation("resp.oubli@exemple.cd", IP, new Date(T0.getTime() + 10_000))).envois).toHaveLength(0);
    // Expiré après 30 minutes.
    await expect(reinitialiserMotDePasse(jeton, "Nouveau-Fleuve-77", new Date(T0.getTime() + 31 * 60_000))).rejects.toThrow("lien_invalide");
    await reinitialiserMotDePasse(jeton, "Nouveau-Fleuve-77", new Date(T0.getTime() + 5 * 60_000));
    await expect(reinitialiserMotDePasse(jeton, "Autre-Fleuve-78", new Date(T0.getTime() + 6 * 60_000))).rejects.toThrow("lien_invalide");
    expect((await authentifier("resp.oubli@exemple.cd", MDP, IP, T0)).ok).toBe(false);
    expect((await authentifier("resp.oubli@exemple.cd", "Nouveau-Fleuve-77", IP, T0)).ok).toBe(true);
    expect(await db.session.count({ where: { utilisateurId: resp.id } })).toBe(0);
    expect(await db.journalAudit.count({ where: { action: "MOT_DE_PASSE_REINITIALISE", acteurId: resp.id } })).toBe(1);
  });
});
