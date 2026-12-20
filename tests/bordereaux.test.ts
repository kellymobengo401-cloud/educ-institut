/**
 * Bordereaux (base de TEST) : dépôt par l'étudiant (date obligatoire, champs facultatifs, formats),
 * versions conservées (P2), vérification par la Section avec motif obligatoire pour « non conforme »,
 * notification de l'étudiant, cloisonnement entre sections, accès au fichier et copie PDF.
 */
import { beforeAll, describe, expect, it, vi } from "vitest";
import { PDFDocument } from "pdf-lib";
import { db } from "@/lib/db";
import type { SessionLue } from "@/lib/auth/session";
import { calculerAcces } from "@/lib/comptes/regles";
import { bordereauxEtudiant, bordereauxSection, deposer, verifier, schemaDepot } from "@/lib/bordereaux";

let sessionCourante: SessionLue | null = null;
vi.mock("@/lib/auth/session", () => ({ lireSession: async () => sessionCourante }));
const { GET: telecharger } = await import("@/app/api/fichiers/[id]/route");
const { GET: copie } = await import("@/app/api/bordereaux/[id]/copie/route");

const T0 = new Date("2026-12-20T09:00:00Z");
let n = 0;
// Plus petit JPEG valide (1×1 px).
const JPEG = Buffer.from("/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=", "base64");
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
const PHOTO = { nom: "bordereau.png", type: "image/png", octets: PNG };
const JPEG_ABIME = { nom: "abime.jpg", type: "image/jpeg", octets: JPEG };

async function compte(role: "ETUDIANT" | "SECTION_RESPONSABLE", sectionId: string, promotionId?: string) {
  const u = await db.utilisateur.create({ data: { role, statut: "ACTIF", email: `b${++n}@exemple.cd`, nom: `Nom${n}`, prenom: `B${n}`, activeLe: T0 } });
  const etu = role === "ETUDIANT";
  await db.rattachementSection.create({ data: { utilisateurId: u.id, sectionId, statut: "ACTIF", principal: etu, principalPour: etu ? u.id : null, valideDepuis: new Date("2026-01-01T00:00:00Z"), valideJusquau: etu ? new Date("2027-12-20T00:00:00Z") : null } });
  if (etu) await db.profilEtudiant.create({ data: { utilisateurId: u.id, sectionId, promotionId: promotionId!, matricule: `BM${n}` } });
  return u.id;
}
async function session(id: string): Promise<SessionLue> {
  const u = await db.utilisateur.findUniqueOrThrow({ where: { id }, include: { rattachements: { include: { section: { select: { id: true, nom: true, code: true } } } } } });
  return { utilisateur: u, acces: calculerAcces(u, new Date()), gerees: u.role === "SECTION_RESPONSABLE" ? u.rattachements.map((r) => r.sectionId) : [] };
}
const depot = (o: Record<string, string>) => schemaDepot.parse({ libelleAutre: "", reference: "", montant: "", banque: "", source: "CAMERA_APPLI", ...o });

describe("bordereaux", () => {
  let iage: { id: string; l1: string }, geot: { id: string; l1: string }, frais: string, autres: string;
  beforeAll(async () => {
    if (!(await db.$queryRawUnsafe<{ d: string }[]>("select current_database() as d"))[0].d.endsWith("_test")) throw new Error("pas une base de test");
    await db.$executeRawUnsafe(`TRUNCATE "Utilisateur", "TentativeLimitee", "JournalAudit", "EnvoiEmail", "EvenementEmail", "Cours", "Matiere", "Fichier" CASCADE`);
    if (!(await db.anneeAcademique.findFirst({ where: { active: true } }))) await db.anneeAcademique.create({ data: { libelle: "2026-2027", active: true } });
    const sec = async (code: string) => { const s = await db.section.findUniqueOrThrow({ where: { code }, include: { promotions: { orderBy: { ordre: "asc" } } } }); return { id: s.id, l1: s.promotions[0].id }; };
    const codes = (await db.section.findMany({ orderBy: { code: "asc" }, take: 2 })).map((s) => s.code);
    [iage, geot] = [await sec(codes[0]), await sec(codes[1])];
    for (const l of ["Frais académiques", "Autres frais"]) await db.typeFrais.upsert({ where: { libelle: l }, update: {}, create: { libelle: l } });
    frais = (await db.typeFrais.findUniqueOrThrow({ where: { libelle: "Frais académiques" } })).id;
    autres = (await db.typeFrais.findUniqueOrThrow({ where: { libelle: "Autres frais" } })).id;
  });

  it("dépôt, refus, versions, vérification, notification, cloisonnement et copie PDF", async () => {
    const etu = await compte("ETUDIANT", iage.id, iage.l1);
    const autre = await compte("ETUDIANT", iage.id, iage.l1);
    const resp = await compte("SECTION_RESPONSABLE", iage.id);
    const respGeot = await compte("SECTION_RESPONSABLE", geot.id);

    // Date obligatoire, pas dans le futur ; « Autres frais » exige une précision ; formats limités.
    expect(() => depot({ typeFraisId: frais, datePaiement: "" })).toThrow();
    await expect(deposer(etu, depot({ typeFraisId: frais, datePaiement: "2027-06-01" }), PHOTO, null, T0)).rejects.toThrow("date_future");
    await expect(deposer(etu, depot({ typeFraisId: autres, datePaiement: "2026-12-01" }), PHOTO, null, T0)).rejects.toThrow("libelle_autre_requis");
    await expect(deposer(etu, depot({ typeFraisId: frais, datePaiement: "2026-12-01" }), { nom: "x.docx", type: "x", octets: Buffer.from("PK..") }, null, T0)).rejects.toThrow("fichier_type");
    await expect(deposer(etu, depot({ typeFraisId: frais, datePaiement: "2026-12-01" }), { nom: "faux.jpg", type: "image/jpeg", octets: Buffer.from("pas une image") }, null, T0)).rejects.toThrow("fichier_type");

    // Dépôt valide (champs facultatifs absents) avec trace de la lecture automatique corrigée.
    const r = await deposer(etu, depot({ typeFraisId: frais, datePaiement: "2026-12-01", montant: "150 USD", champsLus: JSON.stringify({ montant: "15O USD", banque: "Rawbank" }) }), PHOTO, null, T0);
    let [b] = await bordereauxEtudiant(etu);
    expect(b.statut).toBe("DEPOSE");
    expect(b.versions[0]).toMatchObject({ version: 1, montant: "150 USD", reference: null, banque: null, source: "CAMERA_APPLI" });
    expect(b.versions[0].champsModifies).toEqual(["montant", "banque"]);

    // Cloisonnement : un autre étudiant ou une autre section n'y ont pas accès.
    await expect(deposer(autre, depot({ typeFraisId: frais, datePaiement: "2026-12-02" }), PHOTO, r.id, T0)).rejects.toThrow("introuvable");
    await expect(verifier(respGeot, [geot.id], r.id, "VERIFIE", null)).rejects.toThrow("introuvable");
    expect(await bordereauxSection([geot.id], {})).toHaveLength(0);

    // Non conforme : motif obligatoire ; notification ; l'étudiant dépose une version 2 (v1 conservée).
    await expect(verifier(resp, [iage.id], r.id, "NON_CONFORME", null)).rejects.toThrow("motif_requis");
    await verifier(resp, [iage.id], r.id, "NON_CONFORME", "illisible");
    await expect(verifier(resp, [iage.id], r.id, "VERIFIE", null)).rejects.toThrow("deja_verifie");
    expect(await db.notification.count({ where: { utilisateurId: etu, type: "bordereau_non_conforme" } })).toBe(1);
    await deposer(etu, depot({ typeFraisId: frais, datePaiement: "2026-12-01", reference: "RB-778" }), PHOTO, r.id, T0);
    [b] = await bordereauxEtudiant(etu);
    expect(b.versionCourante).toBe(2);
    expect(b.statut).toBe("DEPOSE");
    expect(b.versions.map((v) => [v.version, v.statut, v.motif])).toEqual([[2, "DEPOSE", null], [1, "NON_CONFORME", "illisible"]]);

    // Vérifié : plus de remplacement possible ; journal complet.
    await verifier(resp, [iage.id], r.id, "VERIFIE", null);
    await expect(deposer(etu, depot({ typeFraisId: frais, datePaiement: "2026-12-01" }), PHOTO, r.id, T0)).rejects.toThrow("bordereau_verifie");
    expect(await db.notification.count({ where: { utilisateurId: etu, type: "bordereau_verifie" } })).toBe(1);
    const actions = (await db.journalAudit.findMany({ where: { entiteId: r.id }, orderBy: { creeLe: "asc" } })).map((j) => j.action);
    expect(actions).toEqual(["BORDEREAU_DEPOSE", "BORDEREAU_NON_CONFORME", "BORDEREAU_REMPLACE", "BORDEREAU_VERIFIE"]);
    const filtres = await bordereauxSection([iage.id], { statut: "VERIFIE", recherche: `BM${n - 3}` });
    expect(filtres).toHaveLength(1);

    // Fichier et copie PDF : propriétaire et Section oui ; autre étudiant et autre section non (404).
    const fichierId = b.versions[1].fichier.id;
    const appel = async (id: string | null, f: () => Promise<Response>) => { sessionCourante = id ? await session(id) : null; return (await f()).status; };
    const get = () => telecharger(new Request("http://x"), { params: Promise.resolve({ id: fichierId }) } as never);
    expect(await appel(etu, get)).toBe(200);
    expect(await appel(resp, get)).toBe(200);
    expect(await appel(autre, get)).toBe(404);
    expect(await appel(respGeot, get)).toBe(404);
    expect(await appel(null, get)).toBe(404);
    const pdf = (v: number) => () => copie(new Request(`http://x/api/bordereaux/${r.id}/copie?v=${v}`), { params: Promise.resolve({ id: r.id }) } as never);
    expect(await appel(autre, pdf(1))).toBe(404);
    expect(await appel(respGeot, pdf(1))).toBe(404);
    sessionCourante = await session(etu);
    const rep = await pdf(1)();
    expect(rep.status).toBe(200);
    expect(rep.headers.get("Content-Type")).toBe("application/pdf");
    const doc = await PDFDocument.load(Buffer.from(await rep.arrayBuffer()));
    expect(doc.getPageCount()).toBe(2);
    // Image abîmée (signature JPEG correcte mais contenu illisible) : la copie est quand même produite.
    const r2 = await deposer(etu, depot({ typeFraisId: autres, libelleAutre: "Frais de bibliothèque", datePaiement: "2026-12-03" }), JPEG_ABIME, null, T0);
    const rep2 = await copie(new Request(`http://x/api/bordereaux/${r2.id}/copie`), { params: Promise.resolve({ id: r2.id }) } as never);
    expect(rep2.status).toBe(200);
  });
});

describe("lecture automatique (OCR)", () => {
  it("extrait date, référence, montant et banque d'un texte reconnu", async () => {
    const { analyserTexte } = await import("@/lib/bordereaux-ocr");
    expect(analyserTexte("EQUITY BCDC\nBordereau n° EQ-55120\nDate de versement 03-11-2026\nTOTAL USD 1 250,00")).toEqual({ datePaiement: "2026-11-03", reference: "EQ-55120", montant: "1 250,00 USD", banque: "Equity BCDC" });
    expect(analyserTexte("Date : 31/02/2026\nrien d'autre")).toEqual({});
  });
  it("lit une vraie photo de bordereau (Tesseract, modèle français livré)", async () => {
    const { readFileSync } = await import("node:fs");
    const { lireBordereau } = await import("@/lib/bordereaux-ocr");
    const r = await lireBordereau(readFileSync("tests/fixtures/bordereau-exemple.jpg"));
    expect(r).toEqual({ datePaiement: "2026-12-14", reference: "RB-2026-118734", montant: "250,00 USD", banque: "Rawbank" });
  }, 60_000);
});
