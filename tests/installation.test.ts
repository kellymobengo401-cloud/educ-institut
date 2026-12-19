/**
 * Installation des comptes d'administration (base de TEST) : 9 comptes, aucun doublon,
 * mot de passe temporaire qui n'ouvre aucun espace, changement obligatoire, cloisonnement.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { boiteMemoire } from "@/lib/email/transport";
import { authentifier, definirMotDePasse, lireJetonMotDePasse, ouvrirChangementObligatoire } from "@/lib/comptes/activation";
import { ErreurMetier, sectionsGerees } from "@/lib/comptes/commun";
import { installerComptesAdministration, motDePasseTemporaire } from "@/lib/comptes/installation";
import { calculerAcces } from "@/lib/comptes/regles";
import { deposerDemande } from "@/lib/comptes/demandes";
import { demande } from "@/lib/comptes/schemas";

const IP = "127.0.0.1";
const BASE = "educ.test@exemple.cd";

beforeEach(async () => {
  if (!(await db.$queryRawUnsafe<{ d: string }[]>("select current_database() as d"))[0].d.endsWith("_test")) throw new Error("pas une base de test");
  await db.$executeRawUnsafe(`TRUNCATE "Utilisateur", "TentativeLimitee", "JournalAudit", "EnvoiEmail", "EvenementEmail" CASCADE`);
  boiteMemoire.length = 0;
});

describe("installation des comptes d'administration", () => {
  it("crée 9 comptes distincts, sans e-mail, et ne duplique rien à la relance", async () => {
    const r = await installerComptesAdministration(BASE);
    expect(r).toHaveLength(9);
    expect(r.every((c) => c.etat === "cree" && c.motDePasse)).toBe(true);
    expect(new Set(r.map((c) => c.email)).size).toBe(9);
    expect(new Set(r.map((c) => c.motDePasse)).size).toBe(9);
    expect(r[0]).toMatchObject({ espace: "Secrétariat académique", email: "educ.test+secretariat@exemple.cd" });
    expect(r.map((c) => c.email)).toContain("educ.test+section-iage@exemple.cd");
    expect(boiteMemoire).toHaveLength(0);
    expect(await db.envoiEmail.count()).toBe(0);

    // Jamais de mot de passe en clair en base.
    const u = await db.utilisateur.findUniqueOrThrow({ where: { email: r[1].email } });
    expect(u.motDePasseHash).not.toContain(r[1].motDePasse!);
    expect(u.motDePasseTemporaire).toBe(true);

    const encore = await installerComptesAdministration(BASE);
    expect(encore.every((c) => c.etat === "existant" && c.motDePasse === null)).toBe(true);
    expect(await db.utilisateur.count()).toBe(9);
    expect(await db.journalAudit.count({ where: { action: "COMPTE_ADMINISTRATION_INSTALLE" } })).toBe(9);
  });

  it("le mot de passe temporaire n'ouvre aucun espace et doit être remplacé", async () => {
    const [, iage] = await installerComptesAdministration(BASE);
    const a = await authentifier(iage.email, iage.motDePasse!, IP);
    expect(a).toMatchObject({ ok: true, temporaire: true });
    if (!a.ok) return;
    expect(await db.session.count({ where: { utilisateurId: a.utilisateurId } })).toBe(0);

    const jeton = await ouvrirChangementObligatoire(a.utilisateurId);
    expect(await lireJetonMotDePasse(jeton)).toMatchObject({ temporaire: true });
    await expect(definirMotDePasse(jeton, iage.motDePasse!)).rejects.toThrow("mdp_identique_temporaire");
    await expect(definirMotDePasse(jeton, iage.motDePasse!)).rejects.toThrow(ErreurMetier);
    await definirMotDePasse(jeton, "Fleuve-Congo-2027");
    await expect(definirMotDePasse(jeton, "Autre-Fleuve-2028")).rejects.toThrow("lien_invalide"); // usage unique

    expect((await authentifier(iage.email, iage.motDePasse!, IP)).ok).toBe(false);
    expect(await authentifier(iage.email, "Fleuve-Congo-2027", IP)).toMatchObject({ ok: true, temporaire: false });

    // Cloisonnement : le responsable IAGE ne gère que la section IAGE.
    const s = await db.section.findUniqueOrThrow({ where: { code: "IAGE" } });
    expect(await sectionsGerees(a.utilisateurId, "SECTION_RESPONSABLE")).toEqual([s.id]);
    const u = await db.utilisateur.findUniqueOrThrow({ where: { id: a.utilisateurId }, include: { rattachements: true } });
    expect(calculerAcces(u)).toMatchObject({ espace: "section", sections: [s.id] });
  });

  it("n'affecte pas le circuit des étudiants : demande en attente, aucun accès", async () => {
    await installerComptesAdministration(BASE);
    const iage = await db.section.findUniqueOrThrow({ where: { code: "IAGE" }, include: { promotions: { where: { actif: true }, orderBy: { ordre: "asc" } } } });
    const d = await deposerDemande(demande.parse({ role: "ETUDIANT", nom: "Kabila", prenom: "Grace", email: "grace@exemple.cd", langue: "fr", sectionId: iage.id, promotionId: iage.promotions[0].id }), null);
    const u = await db.utilisateur.findUniqueOrThrow({ where: { id: d.utilisateurId }, include: { rattachements: true } });
    expect(u.motDePasseTemporaire).toBe(false);
    expect(u.motDePasseHash).toBeNull();
    expect(calculerAcces(u).espace).toBeNull();
    expect(u.rattachements[0].statut).toBe("EN_ATTENTE");
  });

  it("génère des mots de passe temporaires conformes et différents", () => {
    const l = Array.from({ length: 50 }, motDePasseTemporaire);
    expect(new Set(l).size).toBe(50);
    for (const m of l) expect(m).toMatch(/^[A-Za-z2-9]{4}(-[A-Za-z2-9]{4}){3}$/);
  });
});
