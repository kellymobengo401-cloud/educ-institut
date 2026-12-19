/**
 * Tests d'intégration du circuit des comptes, sur la base de TEST (jamais la base réelle) :
 * demande → transmission → approbation → code → vérification → mot de passe → accès,
 * puis rappels, expiration et renouvellement. Aucun e-mail réel : transport « memoire ».
 */
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { boiteMemoire } from "@/lib/email/transport";
import { envoyerMaintenant } from "@/lib/email/file-envoi";
import { authentifier, definirMotDePasse, renvoyerCode, verifierCode } from "@/lib/comptes/activation";
import { ErreurMetier, sectionsGerees, type Acteur } from "@/lib/comptes/commun";
import { approuver, demanderCorrection, rejeter } from "@/lib/comptes/decisions";
import { creerCompteGestion, deposerDemande } from "@/lib/comptes/demandes";
import { demanderRenouvellement, executerEcheances } from "@/lib/comptes/renouvellement";
import { suivreDemande } from "@/lib/comptes/suivi";
import { calculerAcces } from "@/lib/comptes/regles";
import { demande } from "@/lib/comptes/schemas";

const J = 86_400_000;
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

/** Dernier code reçu par une adresse (lu dans le message, comme le ferait l'utilisateur). */
function dernierCode(email: string): string {
  const m = [...boiteMemoire].reverse().find((x) => x.a === email && /\n {4}\d{6}\n/.test(x.texte));
  if (!m) throw new Error(`aucun code reçu par ${email}`);
  return m.texte.match(/\n {4}(\d{6})\n/)![1];
}

async function activer(email: string, quand: Date) {
  const v = await verifierCode(email, dernierCode(email), IP, quand);
  if (!v.ok) throw new Error(`code refusé : ${v.raison}`);
  return definirMotDePasse(v.jeton, { nouveau: MDP }, quand);
}

/** Responsable de section créé par le Secrétariat, activé, et son « acteur ». */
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

describe("circuit des comptes", () => {
  beforeEach(viderComptes);

  it("étudiant : demande, approbation, code, mot de passe, accès", async () => {
    const iage = await section("IAGE");
    const geot = await section("GEOT");
    const respIage = await responsable(iage.id, "resp.iage@exemple.cd");
    const respGeot = await responsable(geot.id, "resp.geot@exemple.cd");

    const d = await deposerDemande(etudiant(iage.id, iage.promotionId), null, T0);
    await envoyerMaintenant(d.envois, T0);
    expect(boiteMemoire.at(-1)?.objet).toMatch(/bien été reçue/);
    expect(await acces(d.utilisateurId, T0)).toMatchObject({ espace: null });

    // Pas de connexion ni de code avant l'approbation.
    expect((await authentifier("etudiant@exemple.cd", MDP, IP, T0)).ok).toBe(false);
    const r = await db.rattachementSection.findFirstOrThrow({ where: { utilisateurId: d.utilisateurId } });
    expect(r.statut).toBe("EN_ATTENTE");

    // Cloisonnement : la section GEOT ne peut pas décider pour IAGE.
    await expect(approuver(respGeot, r.id, T0)).rejects.toThrow(ErreurMetier);

    await envoyerMaintenant(await approuver(respIage, r.id, T0), T0);
    const code = dernierCode("etudiant@exemple.cd");
    const codeEnBase = await db.codeActivation.findFirstOrThrow({ where: { utilisateurId: d.utilisateurId } });
    expect(codeEnBase.codeHmac).not.toContain(code); // jamais en clair
    const envoi = await db.envoiEmail.findFirstOrThrow({ where: { utilisateurId: d.utilisateurId, modele: "ACTIVATION" } });
    expect(envoi.statut).toBe("DEV_FICHIER"); // pas de prétendu envoi réel
    expect(envoi.contenuChiffre).toBeNull(); // charge effacée après traitement

    const s = await suivreDemande(d.numeroDemande, "etudiant@exemple.cd", IP, T0);
    expect(s).toMatchObject({ sections: [{ etat: "code_envoye" }] });
    expect(await suivreDemande(d.numeroDemande, "autre@exemple.cd", IP, T0)).toBe("introuvable");

    // Mauvais code, puis bon code ; le code ne connecte pas, il ouvre la création du mot de passe.
    const faux = code === "000000" ? "111111" : "000000";
    expect(await verifierCode("etudiant@exemple.cd", faux, IP, T0)).toEqual({ ok: false, raison: "invalide" });
    const v = await verifierCode("etudiant@exemple.cd", code, IP, T0);
    expect(v.ok).toBe(true);
    if (!v.ok) return;
    expect(await verifierCode("etudiant@exemple.cd", code, IP, T0)).toEqual({ ok: false, raison: "invalide" }); // usage unique

    await expect(definirMotDePasse(v.jeton, { nouveau: "Kabila12345" }, T0)).rejects.toThrow("mdp_contient_identite");
    await definirMotDePasse(v.jeton, { nouveau: MDP }, T0);
    await expect(definirMotDePasse(v.jeton, { nouveau: MDP }, T0)).rejects.toThrow("lien_invalide");

    expect((await authentifier("etudiant@exemple.cd", MDP, IP, T0)).ok).toBe(true);
    expect(await acces(d.utilisateurId, T0)).toMatchObject({ espace: "etudiant", sections: [iage.id] });
    const actif = await db.rattachementSection.findUniqueOrThrow({ where: { id: r.id } });
    expect(actif.statut).toBe("ACTIF");
    expect(actif.valideJusquau?.toISOString()).toBe("2027-12-19T09:00:00.000Z");
  });

  it("le code expire après 30 minutes et se bloque après 5 essais", async () => {
    const iage = await section("IAGE");
    const resp = await responsable(iage.id, "resp.iage@exemple.cd");
    const d = await deposerDemande(etudiant(iage.id, iage.promotionId), null, T0);
    const r = await db.rattachementSection.findFirstOrThrow({ where: { utilisateurId: d.utilisateurId } });
    await envoyerMaintenant(await approuver(resp, r.id, T0), T0);
    const code = dernierCode("etudiant@exemple.cd");
    expect(await verifierCode("etudiant@exemple.cd", code, IP, new Date(T0.getTime() + 31 * 60_000))).toEqual({ ok: false, raison: "invalide" });

    // Nouveau code : délai de 60 s, puis 5 essais au maximum.
    const t1 = new Date(T0.getTime() + 40 * 60_000);
    expect((await renvoyerCode("etudiant@exemple.cd", IP, t1)).envois).toHaveLength(1);
    expect((await renvoyerCode("etudiant@exemple.cd", IP, new Date(t1.getTime() + 10_000))).envois).toHaveLength(0);
    await envoyerMaintenant((await db.envoiEmail.findMany({ where: { statut: "EN_ATTENTE" } })).map((e) => e.id), t1);
    const code2 = dernierCode("etudiant@exemple.cd");
    expect(code2).toMatch(/^\d{6}$/);
    const faux = code2 === "000000" ? "111111" : "000000";
    for (let i = 0; i < 4; i++) expect((await verifierCode("etudiant@exemple.cd", faux, IP, t1)).ok).toBe(false);
    expect(await verifierCode("etudiant@exemple.cd", faux, IP, t1)).toEqual({ ok: false, raison: "trop_de_tentatives" });
    expect((await verifierCode("etudiant@exemple.cd", code2, IP, t1)).ok).toBe(false); // bloqué même avec le bon code

    // Limite horaire : 3 renvois par heure (avec 60 s d'écart).
    const t2 = new Date(t1.getTime() + 2 * 60_000);
    expect((await renvoyerCode("etudiant@exemple.cd", IP, t2)).envois).toHaveLength(1);
    expect((await renvoyerCode("etudiant@exemple.cd", IP, new Date(t2.getTime() + 2 * 60_000))).envois).toHaveLength(1);
    expect((await renvoyerCode("etudiant@exemple.cd", IP, new Date(t2.getTime() + 4 * 60_000))).envois).toHaveLength(0);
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
    expect(await db.codeActivation.count({ where: { utilisateurId: d2.utilisateurId } })).toBe(0);
  });

  it("enseignant multi-sections : chaque section valide séparément, sans nouveau code", async () => {
    const iage = await section("IAGE");
    const geot = await section("GEOT");
    const respIage = await responsable(iage.id, "resp.iage@exemple.cd");
    const respGeot = await responsable(geot.id, "resp.geot@exemple.cd");
    const d = await deposerDemande(demande.parse({ role: "ENSEIGNANT", nom: "Lumumba", prenom: "Paul", email: "prof@exemple.cd", langue: "fr", sectionIds: [iage.id, geot.id], fonctionAcademique: "Chef de travaux" }), null, T0);
    const rs = await db.rattachementSection.findMany({ where: { utilisateurId: d.utilisateurId } });
    const rIage = rs.find((x) => x.sectionId === iage.id)!;
    const rGeot = rs.find((x) => x.sectionId === geot.id)!;

    await envoyerMaintenant(await approuver(respIage, rIage.id, T0), T0);
    await activer("prof@exemple.cd", T0);
    expect(await acces(d.utilisateurId, T0)).toMatchObject({ espace: "enseignant", sections: [iage.id] });

    const avant = await db.codeActivation.count({ where: { utilisateurId: d.utilisateurId } });
    const t = new Date(T0.getTime() + 3 * J);
    await envoyerMaintenant(await approuver(respGeot, rGeot.id, t), t);
    expect(await db.codeActivation.count({ where: { utilisateurId: d.utilisateurId } })).toBe(avant);
    expect((await acces(d.utilisateurId, t)).sections.sort()).toEqual([iage.id, geot.id].sort());
    const g = await db.rattachementSection.findUniqueOrThrow({ where: { id: rGeot.id } });
    expect(g.valideJusquau?.toISOString()).toBe("2027-12-22T09:00:00.000Z"); // échéance propre à la section
  });

  it("rappels J-30/J-7/J-0, expiration sans suppression, renouvellement", async () => {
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
    const v = await verifierCode("etudiant@exemple.cd", dernierCode("etudiant@exemple.cd"), IP, apres);
    expect(v).toMatchObject({ ok: true, renouvellement: true });
    if (!v.ok) return;
    await expect(definirMotDePasse(v.jeton, { actuel: "mauvais-mdp-1" }, apres)).rejects.toThrow("mdp_actuel_incorrect");
    await definirMotDePasse(v.jeton, { actuel: MDP }, apres);
    const renouvele = await db.rattachementSection.findUniqueOrThrow({ where: { id: r.id } });
    expect(renouvele.statut).toBe("ACTIF");
    expect(renouvele.valideJusquau?.toISOString()).toBe("2028-12-19T09:01:00.000Z");
    expect(await db.decisionRattachement.count({ where: { rattachementId: r.id, decision: "EXPIRE" } })).toBe(1);
  });
});
