import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { env } from "@/lib/env";
import { ErreurMetier, type Tx } from "@/lib/comptes/commun";

/**
 * Fichiers pédagogiques. Le contenu est stocké EN BASE (table FichierContenu) : il n'est jamais
 * exposé par une adresse publique et n'est servi qu'après contrôle des droits (route /api/fichiers).
 * Types acceptés : PDF, Word, PowerPoint, Excel, texte, images. Taille maximale : FICHIER_MAX_MO.
 */
const TYPES: Record<string, string[]> = {
  pdf: ["application/pdf"],
  doc: ["application/msword"],
  docx: ["application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
  ppt: ["application/vnd.ms-powerpoint"],
  pptx: ["application/vnd.openxmlformats-officedocument.presentationml.presentation"],
  xls: ["application/vnd.ms-excel"],
  xlsx: ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"],
  odt: ["application/vnd.oasis.opendocument.text"],
  odp: ["application/vnd.oasis.opendocument.presentation"],
  txt: ["text/plain"],
  png: ["image/png"],
  jpg: ["image/jpeg"],
  jpeg: ["image/jpeg"],
  webp: ["image/webp"],
};
export const EXTENSIONS_ACCEPTEES = Object.keys(TYPES);

/** Vérifie la signature réelle des formats courants (un .pdf doit commencer par %PDF…). */
function signatureValide(ext: string, b: Buffer): boolean {
  const debut = (s: string) => b.subarray(0, s.length).toString("latin1") === s;
  if (ext === "pdf") return debut("%PDF");
  if (["docx", "pptx", "xlsx", "odt", "odp"].includes(ext)) return debut("PK");
  if (["doc", "ppt", "xls"].includes(ext)) return b[0] === 0xd0 && b[1] === 0xcf;
  if (ext === "png") return b[0] === 0x89 && debut("\x89PNG");
  if (ext === "jpg" || ext === "jpeg") return b[0] === 0xff && b[1] === 0xd8;
  if (ext === "webp") return debut("RIFF") && b.subarray(8, 12).toString("latin1") === "WEBP";
  return true;
}

export interface FichierRecu { nom: string; type: string; octets: Buffer }

export async function lireFichierFormulaire(f: FormDataEntryValue | null): Promise<FichierRecu | null> {
  if (!f || typeof f === "string" || f.size === 0) return null;
  return { nom: f.name, type: f.type, octets: Buffer.from(await f.arrayBuffer()) };
}

export function verifierFichier(f: FichierRecu): { ext: string; mime: string } {
  const max = env().FICHIER_MAX_MO * 1024 * 1024;
  if (f.octets.length > max) throw new ErreurMetier("fichier_trop_lourd");
  const ext = (f.nom.split(".").pop() ?? "").toLowerCase();
  const mimes = TYPES[ext];
  if (!mimes) throw new ErreurMetier("fichier_type");
  if (!signatureValide(ext, f.octets)) throw new ErreurMetier("fichier_type");
  return { ext, mime: mimes[0] };
}

/** Enregistre un fichier vérifié et son contenu ; renvoie son identifiant. */
export async function enregistrerFichier(tx: Tx, f: FichierRecu, meta: { sectionId: string | null; auteurId: string }): Promise<string> {
  const { mime } = verifierFichier(f);
  const nom = f.nom.replace(/[\\/\u0000-\u001f]/g, "_").slice(0, 200);
  const fichier = await tx.fichier.create({
    data: {
      sectionId: meta.sectionId, cleStockage: `base:${randomUUID()}`, nomOriginal: nom, typeMime: mime,
      taille: f.octets.length, empreinteSha256: createHash("sha256").update(f.octets).digest("hex"), televerseParId: meta.auteurId,
    },
  });
  await tx.fichierContenu.create({ data: { fichierId: fichier.id, donnees: new Uint8Array(f.octets) } });
  return fichier.id;
}
