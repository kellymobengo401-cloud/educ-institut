import "server-only";
import { z } from "zod";
import type { StatutBordereau } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { ErreurMetier, journal } from "@/lib/comptes/commun";
import { enregistrerFichier, type FichierRecu } from "@/lib/pedagogie/fichiers";
import { notifier } from "@/lib/pedagogie/notifications";

/**
 * Bordereaux de paiement (E1, D33–D36, D41–D43, P2). AUCUN paiement n'est géré : l'étudiant dépose
 * la preuve d'un paiement fait à la banque, la Section la vérifie. Règles :
 * - date de paiement obligatoire ; référence, montant et banque facultatifs (D33/D42) ;
 * - formats : photo (JPEG, PNG) ou PDF ; chaque nouveau dépôt crée une VERSION, rien n'est effacé (P2) ;
 * - l'état du bordereau ne bloque JAMAIS l'accès de l'étudiant (D35) ;
 * - « non conforme » exige un motif ; la vérification n'est jamais automatique (D43).
 */
export const EXTENSIONS_BORDEREAU = ["jpg", "jpeg", "png", "pdf"];
export const MOTIFS = ["illisible", "date_absente", "mauvais_type", "montant_incoherent", "doublon", "autre"] as const;
const AUTRES = "Autres frais";

const optionnel = (max: number) => z.string().trim().max(max).transform((v) => v || null);
export const schemaDepot = z.object({
  typeFraisId: z.string().uuid({ message: "requis" }),
  libelleAutre: optionnel(120),
  datePaiement: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { message: "date_invalide" }),
  reference: optionnel(80),
  montant: optionnel(40),
  banque: optionnel(80),
  source: z.enum(["CAMERA_APPLI", "IMPORT"]).catch("IMPORT"),
  champsLus: z.string().max(4000).optional(),
});
export type DonneesDepot = z.infer<typeof schemaDepot>;

function dateValide(s: string, maintenant: Date): Date {
  const d = new Date(`${s}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s) throw new ErreurMetier("date_invalide");
  if (d.getTime() > maintenant.getTime() + 24 * 3600 * 1000) throw new ErreurMetier("date_future");
  if (d.getUTCFullYear() < 2000) throw new ErreurMetier("date_invalide");
  return d;
}

/** Champs lus automatiquement (proposés) et ceux que l'étudiant a corrigés avant d'enregistrer (D43). */
function tracesLecture(d: DonneesDepot) {
  if (!d.champsLus) return { champsLus: undefined, champsModifies: undefined };
  let lus: Record<string, string> = {};
  try {
    const brut = JSON.parse(d.champsLus) as Record<string, unknown>;
    for (const k of ["datePaiement", "reference", "montant", "banque"]) if (typeof brut[k] === "string" && brut[k]) lus[k] = String(brut[k]).slice(0, 80);
  } catch {
    lus = {};
  }
  if (!Object.keys(lus).length) return { champsLus: undefined, champsModifies: undefined };
  const finaux: Record<string, string | null> = { datePaiement: d.datePaiement, reference: d.reference, montant: d.montant, banque: d.banque };
  const modifies = Object.keys(lus).filter((k) => (finaux[k] ?? "") !== lus[k]);
  return { champsLus: lus, champsModifies: modifies };
}

function verifierFormat(f: FichierRecu) {
  const ext = (f.nom.split(".").pop() ?? "").toLowerCase();
  if (!EXTENSIONS_BORDEREAU.includes(ext)) throw new ErreurMetier("fichier_type");
}

/** Dépôt d'un nouveau bordereau, ou d'une nouvelle version d'un bordereau existant (remplacement). */
export async function deposer(etudiantId: string, d: DonneesDepot, f: FichierRecu, bordereauId: string | null, maintenant = new Date()) {
  verifierFormat(f);
  const date = dateValide(d.datePaiement, maintenant);
  const profil = await db.profilEtudiant.findUnique({ where: { utilisateurId: etudiantId } });
  if (!profil) throw new ErreurMetier("non_autorise");
  const traces = tracesLecture(d);
  return db.$transaction(async (tx) => {
    let b;
    if (bordereauId) {
      b = await tx.bordereau.findUnique({ where: { id: bordereauId } });
      if (!b || b.etudiantId !== etudiantId) throw new ErreurMetier("introuvable");
      if (b.statut === "VERIFIE") throw new ErreurMetier("bordereau_verifie");
    } else {
      const [annee, type] = await Promise.all([tx.anneeAcademique.findFirst({ where: { active: true } }), tx.typeFrais.findUnique({ where: { id: d.typeFraisId } })]);
      if (!annee) throw new ErreurMetier("annee_absente");
      if (!type?.actif) throw new ErreurMetier("type_frais_invalide");
      if (type.libelle === AUTRES && !d.libelleAutre) throw new ErreurMetier("libelle_autre_requis");
      b = await tx.bordereau.create({
        data: { sectionId: profil.sectionId, etudiantId, typeFraisId: type.id, libelleAutre: type.libelle === AUTRES ? d.libelleAutre : null, anneeId: annee.id, versionCourante: 0, creeLe: maintenant },
      });
    }
    const version = b.versionCourante + 1;
    const fichierId = await enregistrerFichier(tx, f, { sectionId: b.sectionId, auteurId: etudiantId });
    await tx.bordereauVersion.create({
      data: {
        bordereauId: b.id, version, fichierId, source: d.source, datePaiement: date, reference: d.reference, montant: d.montant, banque: d.banque,
        champsLus: traces.champsLus, champsModifies: traces.champsModifies, deposeLe: maintenant,
      },
    });
    await tx.bordereau.update({ where: { id: b.id }, data: { versionCourante: version, statut: "DEPOSE" } });
    await journal(tx, { acteurId: etudiantId, sectionId: b.sectionId, action: version === 1 ? "BORDEREAU_DEPOSE" : "BORDEREAU_REMPLACE", entite: "Bordereau", entiteId: b.id, apres: { version, datePaiement: d.datePaiement } });
    return { id: b.id, version };
  });
}

/** Vérification par la Section (version courante uniquement). */
export async function verifier(acteurId: string, sectionsAutorisees: string[], bordereauId: string, decision: "VERIFIE" | "NON_CONFORME", motif: string | null, maintenant = new Date()) {
  if (decision === "NON_CONFORME" && !motif) throw new ErreurMetier("motif_requis");
  return db.$transaction(async (tx) => {
    const b = await tx.bordereau.findUnique({ where: { id: bordereauId }, include: { typeFrais: true } });
    if (!b || !sectionsAutorisees.includes(b.sectionId)) throw new ErreurMetier("introuvable");
    if (b.statut !== "DEPOSE") throw new ErreurMetier("deja_verifie");
    const v = await tx.bordereauVersion.findUnique({ where: { bordereauId_version: { bordereauId, version: b.versionCourante } } });
    if (!v) throw new ErreurMetier("introuvable");
    const m = decision === "NON_CONFORME" ? motif!.slice(0, 300) : null;
    await tx.bordereauVersion.update({ where: { id: v.id }, data: { statut: decision, motif: m, verifieParId: acteurId, verifieLe: maintenant } });
    await tx.bordereau.update({ where: { id: b.id }, data: { statut: decision } });
    await journal(tx, { acteurId, sectionId: b.sectionId, action: decision === "VERIFIE" ? "BORDEREAU_VERIFIE" : "BORDEREAU_NON_CONFORME", entite: "Bordereau", entiteId: b.id, avant: { statut: "DEPOSE" }, apres: { statut: decision, version: v.version, motif: m } });
    await notifier(tx, [b.etudiantId], decision === "VERIFIE" ? "bordereau_verifie" : "bordereau_non_conforme", { type: b.libelleAutre ?? b.typeFrais.libelle, motif: m ?? "" }, "/etudiant/bordereaux", maintenant);
  });
}

const inclureVersions = {
  typeFrais: true, annee: { select: { libelle: true } },
  versions: { orderBy: { version: "desc" as const }, include: { fichier: { select: { id: true, nomOriginal: true, typeMime: true, taille: true } } } },
};

export async function bordereauxEtudiant(etudiantId: string) {
  return db.bordereau.findMany({ where: { etudiantId }, include: inclureVersions, orderBy: { creeLe: "desc" } });
}

export interface FiltresBordereaux { promotionId?: string; typeFraisId?: string; statut?: StatutBordereau; recherche?: string }

export async function bordereauxSection(sectionIds: string[], f: FiltresBordereaux) {
  const etudiants = await db.profilEtudiant.findMany({
    where: {
      sectionId: { in: sectionIds },
      ...(f.promotionId ? { promotionId: f.promotionId } : {}),
      ...(f.recherche ? { OR: [{ matricule: { contains: f.recherche, mode: "insensitive" as const } }, { utilisateur: { OR: [{ nom: { contains: f.recherche, mode: "insensitive" as const } }, { prenom: { contains: f.recherche, mode: "insensitive" as const } }, { email: { contains: f.recherche, mode: "insensitive" as const } }] } }] } : {}),
    },
    include: { utilisateur: { select: { nom: true, postnom: true, prenom: true, email: true } }, promotion: { select: { libelle: true } } },
  });
  const parId = new Map(etudiants.map((e) => [e.utilisateurId, e]));
  const liste = await db.bordereau.findMany({
    where: { sectionId: { in: sectionIds }, etudiantId: { in: [...parId.keys()] }, ...(f.typeFraisId ? { typeFraisId: f.typeFraisId } : {}), ...(f.statut ? { statut: f.statut } : {}) },
    include: inclureVersions,
    orderBy: [{ statut: "asc" }, { creeLe: "desc" }],
    take: 300,
  });
  return liste.map((b) => ({ ...b, etudiant: parId.get(b.etudiantId)! }));
}

/** Droit de lire un fichier de bordereau : l'étudiant propriétaire, ou la Section (groupe BORDEREAUX). */
export async function bordereauDuFichier(fichierId: string) {
  return db.bordereauVersion.findFirst({ where: { fichierId }, select: { bordereau: { select: { etudiantId: true, sectionId: true } } } });
}
