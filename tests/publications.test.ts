/**
 * Circuit des publications (base de TEST) : soumission, examen, approbation sans publication
 * automatique (P1), publication par la section, modification après approbation (P2),
 * programmation (P4), annonces générales du Secrétariat et cloisonnement de la visibilité.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import type { SessionLue } from "@/lib/auth/session";
import { calculerAcces } from "@/lib/comptes/regles";
import { creerPublication, deciderPublication, modifierPublication, publier, publierProgrammees, programmer, soumettre, type ActeurPublication, type Ciblage, type ContenuPublication } from "@/lib/publications/circuit";
import { publicationsVisibles } from "@/lib/publications/lecture";

const T0 = new Date("2026-12-19T09:00:00Z");
const FIN = new Date("2027-12-19T09:00:00Z");
let n = 0;

async function vider() {
  if (!(await db.$queryRawUnsafe<{ d: string }[]>("select current_database() as d"))[0].d.endsWith("_test")) throw new Error("pas une base de test");
  await db.$executeRawUnsafe(`TRUNCATE "Utilisateur", "TentativeLimitee", "JournalAudit", "EnvoiEmail", "EvenementEmail", "Publication" CASCADE`);
}

async function section(code: string) {
  const s = await db.section.findUniqueOrThrow({ where: { code }, include: { promotions: { where: { actif: true }, orderBy: { ordre: "asc" } } } });
  return { id: s.id, l1: s.promotions[0].id, l2: s.promotions[1].id };
}

/** Compte ACTIF créé directement (le circuit d'activation est testé dans comptes.test.ts). */
async function compte(role: "ETUDIANT" | "ENSEIGNANT" | "SECTION_RESPONSABLE" | "SECRETARIAT_ACADEMIQUE", sectionId?: string, promotionId?: string) {
  const u = await db.utilisateur.create({ data: { role, statut: "ACTIF", email: `u${++n}@exemple.cd`, nom: `Nom${n}`, prenom: `P${n}`, activeLe: T0 } });
  if (sectionId) {
    const etudiant = role === "ETUDIANT";
    await db.rattachementSection.create({ data: { utilisateurId: u.id, sectionId, statut: "ACTIF", principal: etudiant, principalPour: etudiant ? u.id : null, valideDepuis: T0, valideJusquau: role === "SECTION_RESPONSABLE" ? null : FIN } });
    if (etudiant) await db.profilEtudiant.create({ data: { utilisateurId: u.id, sectionId, promotionId: promotionId! } });
  }
  return u.id;
}

async function session(id: string): Promise<SessionLue> {
  const u = await db.utilisateur.findUniqueOrThrow({ where: { id }, include: { rattachements: { include: { section: { select: { id: true, nom: true, code: true } } } } } });
  const acces = calculerAcces(u, T0);
  return { utilisateur: u, acces, gerees: u.role === "SECTION_RESPONSABLE" ? u.rattachements.map((r) => r.sectionId) : [] };
}

const voit = async (utilisateurId: string, publicationId: string) => (await publicationsVisibles(await session(utilisateurId))).some((p) => p.id === publicationId);
const contenu = (titre: string, urgente = false): ContenuPublication => ({ titre, contenu: "Contenu de la publication de test.", type: "COMMUNIQUE", categorie: "EXAMENS", urgente });
const tous: Ciblage = { sectionIds: [], promotionIds: [], publics: ["TOUS"] };

describe("circuit des publications", () => {
  beforeEach(vider);

  it("section : soumission, approbation SANS publication automatique, puis publication par la section", async () => {
    const iage = await section("IAGE"), geot = await section("GEOT");
    const sec = await compte("SECRETARIAT_ACADEMIQUE");
    const resp = await compte("SECTION_RESPONSABLE", iage.id);
    const etuIage = await compte("ETUDIANT", iage.id, iage.l1);
    const etuGeot = await compte("ETUDIANT", geot.id, geot.l1);
    const a: ActeurPublication = { id: resp, espace: "section", sectionsGerees: [iage.id] };

    const id = await creerPublication(a, contenu("Calendrier des examens"), tous, {}, T0);
    await soumettre(a, id, T0);
    expect(await db.notification.count({ where: { utilisateurId: sec, type: "publication_soumise" } })).toBe(1);

    await expect(deciderPublication(sec, id, "rejeter", "", T0)).rejects.toThrow("motif_requis");
    await deciderPublication(sec, id, "examiner", null, T0);
    await deciderPublication(sec, id, "approuver", null, T0);
    const p = await db.publication.findUniqueOrThrow({ where: { id } });
    expect(p.statut).toBe("APPROUVEE_A_PUBLIER");
    expect(p.publieeLe).toBeNull();
    expect(await voit(etuIage, id)).toBe(false); // P1 : pas de publication automatique
    expect(await db.notification.count({ where: { utilisateurId: resp, type: "publication_approuver" } })).toBe(1);

    await publier(a, id, T0);
    expect(await voit(etuIage, id)).toBe(true);
    expect(await voit(etuGeot, id)).toBe(false); // une section ne publie que pour elle-même
    expect(await db.notification.count({ where: { utilisateurId: etuIage, type: "publication_nouvelle" } })).toBe(1);
    expect(await db.notification.count({ where: { utilisateurId: etuGeot } })).toBe(0);
    const historique = (await db.decisionPublication.findMany({ where: { publicationId: id }, orderBy: { creeLe: "asc" } })).map((d) => d.decision);
    expect(historique).toEqual(["SOUMISE", "PRISE_EN_EXAMEN", "APPROUVEE", "PUBLIEE"]);
  });

  it("P2 : toute modification après approbation impose une nouvelle soumission ; P4 : programmation", async () => {
    const iage = await section("IAGE");
    const sec = await compte("SECRETARIAT_ACADEMIQUE");
    const resp = await compte("SECTION_RESPONSABLE", iage.id);
    const a: ActeurPublication = { id: resp, espace: "section", sectionsGerees: [iage.id] };
    const id = await creerPublication(a, contenu("Avis v1"), tous, {}, T0);
    await soumettre(a, id, T0);
    await deciderPublication(sec, id, "approuver", null, T0);

    const r = await modifierPublication(a, id, contenu("Avis v2 modifié"), tous, T0);
    expect(r.resoumissionRequise).toBe(true);
    const p = await db.publication.findUniqueOrThrow({ where: { id }, include: { versions: true } });
    expect(p.statut).toBe("BROUILLON");
    expect(p.versionApprouvee).toBe(1);
    expect(p.versions.map((v) => v.titre).sort()).toEqual(["Avis v1", "Avis v2 modifié"]); // version approuvée conservée
    await expect(publier(a, id, T0)).rejects.toThrow("decision_impossible");

    await soumettre(a, id, T0);
    await deciderPublication(sec, id, "approuver", null, T0);
    const demain = new Date(T0.getTime() + 86_400_000);
    await expect(programmer(a, id, new Date(T0.getTime() - 1000), T0)).rejects.toThrow("date_passee");
    await programmer(a, id, demain, T0);
    expect(await publierProgrammees(T0)).toBe(0);
    expect(await publierProgrammees(new Date(demain.getTime() + 1000))).toBe(1);
    expect((await db.publication.findUniqueOrThrow({ where: { id } })).statut).toBe("PUBLIEE");
  });

  it("cloisonnement : une section ne peut pas agir sur la publication d'une autre", async () => {
    const iage = await section("IAGE"), geot = await section("GEOT");
    const r1 = await compte("SECTION_RESPONSABLE", iage.id);
    const r2 = await compte("SECTION_RESPONSABLE", geot.id);
    const id = await creerPublication({ id: r1, espace: "section", sectionsGerees: [iage.id] }, contenu("Interne IAGE"), tous, {}, T0);
    const intrus: ActeurPublication = { id: r2, espace: "section", sectionsGerees: [geot.id] };
    await expect(soumettre(intrus, id, T0)).rejects.toThrow("hors_perimetre");
    await expect(modifierPublication(intrus, id, contenu("Piratage"), tous, T0)).rejects.toThrow("hors_perimetre");
  });

  it("Secrétariat : annonce générale stockée une fois, visible dans toutes les sections ; ciblage par section, promotion et public", async () => {
    const iage = await section("IAGE"), geot = await section("GEOT");
    const sec = await compte("SECRETARIAT_ACADEMIQUE");
    const s: ActeurPublication = { id: sec, espace: "secretariat", sectionsGerees: [] };
    const etuIageL1 = await compte("ETUDIANT", iage.id, iage.l1);
    const etuIageL2 = await compte("ETUDIANT", iage.id, iage.l2);
    const etuGeot = await compte("ETUDIANT", geot.id, geot.l1);
    const profIage = await compte("ENSEIGNANT", iage.id);

    const generale = await creerPublication(s, contenu("Rentrée académique", true), tous, {}, T0);
    expect(await db.publication.count()).toBe(1); // stockée une seule fois
    for (const u of [etuIageL1, etuIageL2, etuGeot, profIage]) expect(await voit(u, generale)).toBe(true);

    const geotSeule = await creerPublication(s, contenu("Réunion GEOT"), { sectionIds: [geot.id], promotionIds: [], publics: ["TOUS"] }, {}, T0);
    expect(await voit(etuGeot, geotSeule)).toBe(true);
    expect(await voit(etuIageL1, geotSeule)).toBe(false);

    const l1 = await creerPublication(s, contenu("Examens L1 IAGE"), { sectionIds: [iage.id], promotionIds: [iage.l1], publics: ["ETUDIANTS"] }, {}, T0);
    expect(await voit(etuIageL1, l1)).toBe(true);
    expect(await voit(etuIageL2, l1)).toBe(false);
    expect(await voit(profIage, l1)).toBe(false);

    const ens = await creerPublication(s, contenu("Note aux enseignants"), { sectionIds: [], promotionIds: [], publics: ["ENSEIGNANTS"] }, {}, T0);
    expect(await voit(profIage, ens)).toBe(true);
    expect(await voit(etuIageL1, ens)).toBe(false);

    // L'annonce urgente apparaît en premier.
    expect((await publicationsVisibles(await session(etuIageL1)))[0].id).toBe(generale);

    // Programmée : invisible avant l'heure.
    const plusTard = await creerPublication(s, contenu("Annonce programmée"), tous, { programmeeLe: new Date(T0.getTime() + 3_600_000) }, T0);
    expect(await voit(etuGeot, plusTard)).toBe(false);
  });
});
