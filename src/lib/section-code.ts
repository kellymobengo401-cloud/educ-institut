/**
 * Génération du code unique d'une section (décision P1).
 * Code = préfixe de l'établissement + initiales des mots significatifs du nom,
 * suivi d'un numéro si ce code existe déjà. Le code n'est jamais saisi à la main.
 *
 *   sectionCode("ISSKIN", "Gestion des entreprises", [])          → "ISSKIN-GE"
 *   sectionCode("ISSKIN", "Gestion des entreprises", ["ISSKIN-GE"]) → "ISSKIN-GE2"
 *   sectionCode("ISSKIN", "Statistique", [])                       → "ISSKIN-STAT"
 */
const MOTS_VIDES = new Set(["de", "des", "du", "la", "le", "les", "et", "au", "aux", "en", "a", "d", "l"]);

export function sectionInitials(nom: string): string {
  const mots = nom
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .split(/[^A-Za-z0-9]+/)
    .filter((m) => m.length > 0 && !MOTS_VIDES.has(m.toLowerCase()));
  // Un seul mot significatif : ses quatre premières lettres (« Statistique » → STAT).
  if (mots.length === 1) return mots[0].slice(0, 4).toUpperCase();
  return mots.map((m) => m[0].toUpperCase()).join("").slice(0, 5);
}

export function sectionCode(prefixe: string, nom: string, codesExistants: Iterable<string>): string {
  const initiales = sectionInitials(nom);
  if (!initiales) throw new Error("Nom de section invalide : impossible de générer un code.");
  const base = `${prefixe.toUpperCase()}-${initiales}`;
  const pris = new Set([...codesExistants].map((c) => c.toUpperCase()));
  if (!pris.has(base)) return base;
  let n = 2;
  while (pris.has(`${base}${n}`)) n++;
  return `${base}${n}`;
}
