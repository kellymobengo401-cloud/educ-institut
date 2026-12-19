/**
 * Espace Enseignant ↔ Étudiant ↔ Section (base de TEST) : organisation des cours par la Section,
 * enseignant multi-section, cloisonnement entre sections, supports et téléchargement contrôlé,
 * exercices (correction automatique + manuelle, résultats masqués jusqu'à publication),
 * circuit des notes (saisie → soumission → validation / retour → rectification avec historique),
 * notes officielles visibles de l'étudiant.
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import type { SessionLue } from "@/lib/auth/session";
import { calculerAcces } from "@/lib/comptes/regles";
import { acteurEnseignant, acteurEtudiant, type ActeurEnseignant } from "@/lib/pedagogie/acces";
import { attribuerCours, creerCours, creerMatiere, retirerAttribution } from "@/lib/pedagogie/organisation";
import { archiverSupport, deposerSupport, remplacerSupport } from "@/lib/pedagogie/cours";
import { ajouterQuestion, cloturerActivite, corrigerTentative, creerActivite, demarrerTentative, publierActivite, publierResultats, soumettreTentative, validerQuestion } from "@/lib/pedagogie/activites";
import { creerFeuille, deciderRectification, demanderRectification, importerNotes, notesOfficielles, retournerFeuille, saisirNotes, soumettreFeuille, validerFeuille } from "@/lib/pedagogie/notes";
import { activitesEtudiant, coursEnseignant, etudiantsDuCours, supportsEtudiant } from "@/lib/pedagogie/lecture";
import { corrigerQuestion } from "@/lib/pedagogie/correction";

let sessionCourante: SessionLue | null = null;
vi.mock("@/lib/auth/session", () => ({ lireSession: async () => sessionCourante }));
const { GET: telecharger } = await import("@/app/api/fichiers/[id]/route");

const T0 = new Date("2026-12-20T09:00:00Z");
const FIN = new Date("2027-12-20T09:00:00Z");
const h = (n: number) => new Date(T0.getTime() + n * 3_600_000);
let n = 0;

async function vider() {
  if (!(await db.$queryRawUnsafe<{ d: string }[]>("select current_database() as d"))[0].d.endsWith("_test")) throw new Error("pas une base de test");
  await db.$executeRawUnsafe(`TRUNCATE "Utilisateur", "TentativeLimitee", "JournalAudit", "EnvoiEmail", "EvenementEmail", "Cours", "Matiere", "Fichier" CASCADE`);
}

async function section(code: string) {
  const s = await db.section.findUniqueOrThrow({ where: { code }, include: { promotions: { where: { actif: true }, orderBy: { ordre: "asc" } } } });
  return { id: s.id, l1: s.promotions[0].id, l2: s.promotions[1].id };
}

type Role = "ETUDIANT" | "ENSEIGNANT" | "SECTION_RESPONSABLE";
async function compte(role: Role, sections: { id: string; jusquau?: Date | null }[], promotionId?: string) {
  const u = await db.utilisateur.create({ data: { role, statut: "ACTIF", email: `p${++n}@exemple.cd`, nom: `Nom${n}`, prenom: `P${n}`, activeLe: T0 } });
  for (const s of sections) {
    const etudiant = role === "ETUDIANT";
    await db.rattachementSection.create({ data: { utilisateurId: u.id, sectionId: s.id, statut: "ACTIF", principal: etudiant, principalPour: etudiant ? u.id : null, valideDepuis: new Date("2026-01-01T00:00:00Z"), valideJusquau: role === "SECTION_RESPONSABLE" ? null : s.jusquau === undefined ? FIN : s.jusquau } });
  }
  if (role === "ETUDIANT") await db.profilEtudiant.create({ data: { utilisateurId: u.id, sectionId: sections[0].id, promotionId: promotionId!, matricule: `MAT${n}` } });
  return u.id;
}

async function session(id: string): Promise<SessionLue> {
  const u = await db.utilisateur.findUniqueOrThrow({ where: { id }, include: { rattachements: { include: { section: { select: { id: true, nom: true, code: true } } } } } });
  return { utilisateur: u, acces: calculerAcces(u, T0), gerees: u.role === "SECTION_RESPONSABLE" ? u.rattachements.map((r) => r.sectionId) : [] };
}

const PDF = { nom: "chapitre1.pdf", type: "application/pdf", octets: Buffer.from("%PDF-1.4\n% test\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n") };

/** Organisation par la Section : matière + cours (année active) + attribution. */
async function coursAttribue(resp: string, sectionId: string, promotionId: string, enseignant: string, intitule: string) {
  const a = { id: resp, sections: [sectionId] };
  const m = await creerMatiere(a, sectionId, { intitule, code: null });
  const c = await creerCours(a, sectionId, { matiereId: m, promotionId, semestre: 1, volumeHoraire: 45 });
  await attribuerCours(a, c, enseignant, T0);
  return c;
}

beforeAll(async () => {
  if (!(await db.anneeAcademique.findFirst({ where: { active: true } }))) await db.anneeAcademique.create({ data: { libelle: "2026-2027", active: true } });
});

describe("correction automatique", () => {
  const ch = (correct: boolean[]) => correct.map((c, i) => ({ id: `c${i}`, correct: c }));
  it("QCM exact, choix unique, vrai/faux, réponse courte normalisée, développement manuel", () => {
    expect(corrigerQuestion({ type: "QCM", points: 4, choix: ch([true, false, true]), reponsesAcceptees: [] }, "c0,c2")).toBe(4);
    expect(corrigerQuestion({ type: "QCM", points: 4, choix: ch([true, false, true]), reponsesAcceptees: [] }, "c0")).toBe(0);
    expect(corrigerQuestion({ type: "CHOIX_UNIQUE", points: 2, choix: ch([false, true]), reponsesAcceptees: [] }, "c1")).toBe(2);
    expect(corrigerQuestion({ type: "VRAI_FAUX", points: 1, choix: ch([true, false]), reponsesAcceptees: [] }, "c1")).toBe(0);
    expect(corrigerQuestion({ type: "COURTE", points: 3, choix: [], reponsesAcceptees: [{ valeur: "Kinshasa", sensibleCasse: false, sensibleAccents: false }] }, "  kinshasá ")).toBe(3);
    expect(corrigerQuestion({ type: "DEVELOPPEE", points: 5, choix: [], reponsesAcceptees: [] }, "texte")).toBeNull();
  });
});

describe("espace enseignant et échanges avec l'étudiant", () => {
  beforeEach(vider);

  it("parcours complet : sections multiples, cours, supports, exercice, correction, notes, validation, notes officielles", async () => {
    const iage = await section("IAGE"), geot = await section("GEOT");
    const respIage = await compte("SECTION_RESPONSABLE", [{ id: iage.id }]);
    const respGeot = await compte("SECTION_RESPONSABLE", [{ id: geot.id }]);
    const prof = await compte("ENSEIGNANT", [{ id: iage.id }, { id: geot.id }]);
    const autreProf = await compte("ENSEIGNANT", [{ id: iage.id }]);
    const etu1 = await compte("ETUDIANT", [{ id: iage.id }], iage.l1);
    const etu2 = await compte("ETUDIANT", [{ id: iage.id }], iage.l1);
    const etuL2 = await compte("ETUDIANT", [{ id: iage.id }], iage.l2);
    const etuGeot = await compte("ETUDIANT", [{ id: geot.id }], geot.l1);

    // 1-2. Connexion enseignant (session) et sections : un seul compte, deux sections actives.
    const a = acteurEnseignant(await session(prof));
    expect(a.sections.sort()).toEqual([iage.id, geot.id].sort());

    // 3. Cours attribués par chaque Section (jamais d'auto-attribution).
    const algo = await coursAttribue(respIage, iage.id, iage.l1, prof, "Algorithmique");
    const carto = await coursAttribue(respGeot, geot.id, geot.l1, prof, "Cartographie");
    const reseau = await coursAttribue(respIage, iage.id, iage.l1, autreProf, "Réseaux");
    expect(await db.notification.count({ where: { utilisateurId: prof, type: "cours_attribue" } })).toBe(2);
    await expect(attribuerCours({ id: respGeot, sections: [geot.id] }, algo, prof)).rejects.toThrow("hors_perimetre");
    const mesCours = (await coursEnseignant(a)).map((c) => c.id).sort();
    expect(mesCours).toEqual([algo, carto].sort());
    expect((await etudiantsDuCours({ sectionId: iage.id, promotionId: iage.l1 })).map((e) => e.utilisateurId).sort()).toEqual([etu1, etu2].sort());

    // 12. Cloisonnement : pas d'action sur le cours d'un collègue.
    await expect(deposerSupport(a, [reseau], { titre: "Intrus", description: null, chapitreId: null }, PDF, T0)).rejects.toThrow("cours_non_attribue");

    // 4. Support publié pour deux promotions de deux sections ; visible des seuls bons étudiants ; téléchargement contrôlé.
    const [supAlgo] = await deposerSupport(a, [algo, carto], { titre: "Chapitre 1", description: "Introduction", chapitreId: null }, PDF, T0);
    const e1 = await acteurEtudiant(await session(etu1));
    expect((await supportsEtudiant(e1)).map((s) => s.titre)).toEqual(["Chapitre 1"]);
    expect(await supportsEtudiant(await acteurEtudiant(await session(etuL2)))).toHaveLength(0);
    expect(await supportsEtudiant(await acteurEtudiant(await session(etuGeot)))).toHaveLength(1);
    const fichierId = (await db.support.findUniqueOrThrow({ where: { id: supAlgo } })).fichierId;
    sessionCourante = await session(etu1);
    const ok = await telecharger(new Request("http://x"), { params: Promise.resolve({ id: fichierId }) } as never);
    expect(ok.status).toBe(200);
    expect(Buffer.from(await ok.arrayBuffer()).subarray(0, 4).toString()).toBe("%PDF");
    sessionCourante = await session(etuL2);
    expect((await telecharger(new Request("http://x"), { params: Promise.resolve({ id: fichierId }) } as never)).status).toBe(404);
    await remplacerSupport(a, supAlgo, { ...PDF, nom: "chapitre1-v2.pdf" }, T0);
    expect(await db.supportVersion.count({ where: { supportId: supAlgo } })).toBe(2);
    await archiverSupport(a, supAlgo, true, T0);
    expect((await supportsEtudiant(e1)).filter((s) => s.id === supAlgo)).toHaveLength(0);

    // 5. Exercice : brouillon invisible, question IA à valider avant publication.
    const exo = await creerActivite(a, { type: "EXERCICE", coursId: algo, titre: "TP 1", description: "Consignes", ouvreLe: null, fermeLe: h(48), dureeMinutes: null, nombreQuestions: 3, baremeMax: 20 });
    expect(await activitesEtudiant(e1)).toHaveLength(0);
    await ajouterQuestion(a, exo, { type: "CHOIX_UNIQUE", enonce: "2+2 ?", points: 4, explication: null, choix: [{ libelle: "3", correct: false }, { libelle: "4", correct: true }], acceptees: [] }, {}, T0);
    await ajouterQuestion(a, exo, { type: "COURTE", enonce: "Capitale de la RDC ?", points: 2, explication: null, choix: [], acceptees: ["Kinshasa"] }, {}, T0);
    const qIA = await ajouterQuestion(a, exo, { type: "DEVELOPPEE", enonce: "Expliquez un tri.", points: 4, explication: null, choix: [], acceptees: [] }, { origineIA: true }, T0);
    await expect(publierActivite(a, exo, T0)).rejects.toThrow("questions_ia_non_validees");
    await validerQuestion(a, qIA, T0);
    await publierActivite(a, exo, T0);
    expect(await db.notification.count({ where: { type: "activite_publiee", utilisateurId: { in: [etu1, etu2] } } })).toBe(2);
    expect(await db.notification.count({ where: { type: "activite_publiee", utilisateurId: etuL2 } })).toBe(0);

    // 6. Remise par l'étudiant : correction automatique des questions objectives.
    const qs = await db.question.findMany({ where: { activiteId: exo }, include: { choix: true }, orderBy: { ordre: "asc" } });
    const bon = qs[0].choix.find((c) => c.correct)!.id;
    await demarrerTentative(e1, exo, h(1));
    await soumettreTentative(e1, exo, { [qs[0].id]: bon, [qs[1].id]: " kinshasa", [qs[2].id]: "Le tri par insertion…" }, h(1.5));
    await expect(soumettreTentative(e1, exo, {}, h(1.6))).rejects.toThrow("deja_soumise");
    const e2 = await acteurEtudiant(await session(etu2));
    await demarrerTentative(e2, exo, h(2));
    await soumettreTentative(e2, exo, { [qs[0].id]: qs[0].choix.find((c) => !c.correct)!.id }, h(2.2));
    const t1 = await db.tentative.findFirstOrThrow({ where: { activiteId: exo, etudiantId: etu1 } });
    expect(Number(t1.scoreAuto)).toBe(6);
    expect(t1.statutCorrection).toBe("A_CORRIGER");
    expect(await db.notification.count({ where: { utilisateurId: prof, type: "soumission_recue" } })).toBe(2);

    // 7. Correction manuelle ; résultats masqués tant que l'enseignant ne les publie pas.
    await expect(publierResultats(a, exo, h(3))).rejects.toThrow("copies_a_corriger");
    await expect(corrigerTentative(a, t1.id, { points: { [qs[2].id]: 9 }, observations: {} }, h(3))).rejects.toThrow("points_superieurs_bareme");
    await corrigerTentative(a, t1.id, { points: { [qs[2].id]: 3 }, observations: { [qs[2].id]: "Bien" }, observation: "Bon travail" }, h(3));
    expect(Number((await db.tentative.findUniqueOrThrow({ where: { id: t1.id } })).scoreFinal)).toBe(9);
    const autreAct = acteurEnseignant(await session(autreProf));
    await expect(corrigerTentative(autreAct, t1.id, { points: {}, observations: {} }, h(3))).rejects.toThrow("cours_non_attribue");
    await cloturerActivite(a, exo, h(4));
    await publierResultats(a, exo, h(4));
    expect(await db.notification.count({ where: { type: "resultats_publies", utilisateurId: { in: [etu1, etu2] } } })).toBe(2);

    // 8. Feuille de notes préremplie depuis l'exercice (9/10 → 18/20 ; 0/10 → 0), soumission.
    const f = await creerFeuille(a, { coursId: algo, libelleEvaluation: "TP 1", baremeMax: 20, activiteId: exo }, h(5));
    const notes = await db.note.findMany({ where: { feuilleId: f } });
    expect(Object.fromEntries(notes.map((x) => [x.etudiantId, Number(x.valeur)]))).toEqual({ [etu1]: 18, [etu2]: 0 });
    expect((await saisirNotes(a, f, [{ etudiantId: etuGeot, brut: "10" }], null, h(5))).erreurs).toEqual([etuGeot]);
    expect((await saisirNotes(a, f, [{ etudiantId: etu2, brut: "25" }], null, h(5))).erreurs).toEqual([etu2]);
    await saisirNotes(a, f, [{ etudiantId: etu2, brut: "11,5" }], null, h(5));
    await soumettreFeuille(a, f, h(6));
    await expect(saisirNotes(a, f, [{ etudiantId: etu2, brut: "12" }], null, h(6))).rejects.toThrow("feuille_verrouillee");
    expect(await db.notification.count({ where: { utilisateurId: respIage, type: "notes_soumises" } })).toBe(1);

    // 9. La Section retourne, l'enseignant corrige et resoumet, la Section valide.
    await expect(validerFeuille({ id: respGeot, sections: [geot.id] }, f, h(7))).rejects.toThrow("introuvable");
    await retournerFeuille({ id: respIage, sections: [iage.id] }, f, "Vérifier la note de P2", h(7));
    expect(await db.notification.count({ where: { utilisateurId: prof, type: "notes_retournees" } })).toBe(1);
    const matEtu2 = (await db.profilEtudiant.findUniqueOrThrow({ where: { utilisateurId: etu2 } })).matricule!;
    await expect(importerNotes(a, f, "INCONNU;10", null, h(8))).rejects.toThrow("import_matricules_inconnus");
    await importerNotes(a, f, `${matEtu2};12`, null, h(8));
    expect(await notesOfficielles(e1)).toHaveLength(0); // 10. rien d'officiel avant validation
    await soumettreFeuille(a, f, h(9));
    await validerFeuille({ id: respIage, sections: [iage.id] }, f, h(10));

    // 10. L'étudiant voit sa note officielle (et seulement la sienne).
    const off = await notesOfficielles(e1);
    expect(off.map((x) => Number(x.valeurValidee))).toEqual([18]);
    expect((await notesOfficielles(e2)).map((x) => Number(x.valeurValidee))).toEqual([12]);
    expect(await notesOfficielles(await acteurEtudiant(await session(etuGeot)))).toHaveLength(0);

    // Rectification : jamais de modification directe d'une note validée ; ancienne et nouvelle valeur conservées.
    await expect(saisirNotes(a, f, [{ etudiantId: etu2, brut: "13" }], "x", h(11))).rejects.toThrow("feuille_verrouillee");
    await demanderRectification(a, f, "Erreur de report pour P2", h(11));
    await deciderRectification({ id: respIage, sections: [iage.id] }, f, true, null, h(12));
    await expect(saisirNotes(a, f, [{ etudiantId: etu2, brut: "13" }], null, h(12))).rejects.toThrow("motif_requis");
    await saisirNotes(a, f, [{ etudiantId: etu2, brut: "13" }], "Erreur de report", h(12));
    expect((await notesOfficielles(e2)).map((x) => Number(x.valeurValidee))).toEqual([12]); // l'officielle reste jusqu'à revalidation
    await soumettreFeuille(a, f, h(13));
    await validerFeuille({ id: respIage, sections: [iage.id] }, f, h(14));
    expect((await notesOfficielles(e2)).map((x) => Number(x.valeurValidee))).toEqual([13]);
    const note2 = await db.note.findFirstOrThrow({ where: { feuilleId: f, etudiantId: etu2 }, include: { versions: { orderBy: { version: "asc" } } } });
    expect(note2.versions.map((v) => Number(v.valeur))).toEqual([0, 11.5, 12, 13]);
    expect(await db.journalAudit.count({ where: { action: { in: ["NOTES_SOUMISES", "NOTES_RECTIFIEES", "COPIE_CORRIGEE", "SUPPORT_PUBLIE", "COURS_ATTRIBUE"] } } })).toBeGreaterThanOrEqual(8);
  });

  it("11. un rattachement expiré ferme seulement cette section ; un retrait d'attribution coupe l'accès au cours", async () => {
    const iage = await section("IAGE"), geot = await section("GEOT");
    const respIage = await compte("SECTION_RESPONSABLE", [{ id: iage.id }]);
    const respGeot = await compte("SECTION_RESPONSABLE", [{ id: geot.id }]);
    const prof = await compte("ENSEIGNANT", [{ id: iage.id }, { id: geot.id }]);
    const algo = await coursAttribue(respIage, iage.id, iage.l1, prof, "Algorithmique");
    const carto = await coursAttribue(respGeot, geot.id, geot.l1, prof, "Cartographie");
    await db.rattachementSection.updateMany({ where: { utilisateurId: prof, sectionId: geot.id }, data: { valideJusquau: new Date("2026-12-01T00:00:00Z") } });

    const a: ActeurEnseignant = acteurEnseignant(await session(prof));
    expect(a.sections).toEqual([iage.id]);
    expect((await coursEnseignant(a)).map((c) => c.id)).toEqual([algo]);
    await expect(creerActivite(a, { type: "EXERCICE", coursId: carto, titre: "X", description: null, ouvreLe: null, fermeLe: null, dureeMinutes: null, nombreQuestions: null, baremeMax: null })).rejects.toThrow("cours_non_attribue");

    await retirerAttribution({ id: respIage, sections: [iage.id] }, algo, prof, T0);
    expect(await coursEnseignant(a)).toHaveLength(0);
    expect(await db.affectationEnseignant.count({ where: { coursId: algo } })).toBe(1); // historique conservé
  });

  it("interrogation chronométrée : réponses ignorées après le temps imparti", async () => {
    const iage = await section("IAGE");
    const resp = await compte("SECTION_RESPONSABLE", [{ id: iage.id }]);
    const prof = await compte("ENSEIGNANT", [{ id: iage.id }]);
    const etu = await compte("ETUDIANT", [{ id: iage.id }], iage.l1);
    const c = await coursAttribue(resp, iage.id, iage.l1, prof, "Statistique");
    const a = acteurEnseignant(await session(prof));
    const itg = await creerActivite(a, { type: "INTERROGATION", coursId: c, titre: "Interro 1", description: null, ouvreLe: null, fermeLe: h(24), dureeMinutes: 30, nombreQuestions: null, baremeMax: null });
    await ajouterQuestion(a, itg, { type: "VRAI_FAUX", enonce: "La moyenne est robuste.", points: 2, explication: null, choix: [{ libelle: "Vrai", correct: false }], acceptees: [] }, {}, T0);
    await publierActivite(a, itg, T0);
    const e = await acteurEtudiant(await session(etu));
    await demarrerTentative(e, itg, h(1));
    const q = await db.question.findFirstOrThrow({ where: { activiteId: itg }, include: { choix: true } });
    const r = await soumettreTentative(e, itg, { [q.id]: q.choix.find((x) => x.correct)!.id }, h(2));
    expect(r.horsDelai).toBe(true);
    const t = await db.tentative.findFirstOrThrow({ where: { activiteId: itg } });
    expect(Number(t.scoreAuto)).toBe(0);
  });
});
