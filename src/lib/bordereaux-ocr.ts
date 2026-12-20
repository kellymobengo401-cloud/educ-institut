import "server-only";
import { tmpdir } from "node:os";
import { join } from "node:path";

/**
 * Lecture automatique d'un bordereau (D43) : OCR côté serveur avec un logiciel libre (Tesseract via
 * tesseract.js, modèle français livré dans ressources/ocr). Le résultat n'est qu'une PROPOSITION :
 * l'étudiant voit et corrige chaque champ avant l'enregistrement ; rien n'est jamais validé
 * automatiquement. Seules les photos (JPEG, PNG) sont lues.
 */
export interface ChampsLus { datePaiement?: string; reference?: string; montant?: string; banque?: string }

const BANQUES = ["Rawbank", "Equity BCDC", "Equity Bank", "BCDC", "TMB", "Trust Merchant Bank", "Ecobank", "FBNBank", "FBN Bank", "Access Bank", "BOA", "Bank of Africa", "Sofibanque", "Afriland First Bank", "Afriland", "UBA", "Standard Bank", "Stanbic", "Solidaire Banque", "BGFIBank", "BGFI", "Advans", "Banque Commerciale du Congo", "Citigroup", "Finca", "BIC", "Banque Centrale du Congo"];

function dateIso(j: number, m: number, a: number): string | undefined {
  if (a < 100) a += 2000;
  const d = new Date(Date.UTC(a, m - 1, j));
  if (d.getUTCFullYear() !== a || d.getUTCMonth() !== m - 1 || d.getUTCDate() !== j || a < 2000 || a > 2100) return undefined;
  return d.toISOString().slice(0, 10);
}

/** Extraction des champs à partir du texte reconnu (exportée pour les tests). */
export function analyserTexte(texte: string): ChampsLus {
  const lignes = texte.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const r: ChampsLus = {};
  const prioritaire = <T,>(motCle: RegExp, extraire: (l: string) => T | undefined): T | undefined => {
    for (const l of lignes) if (motCle.test(l)) { const v = extraire(l); if (v) return v; }
    for (const l of lignes) { const v = extraire(l); if (v) return v; }
    return undefined;
  };
  r.datePaiement = prioritaire(/date/i, (l) => {
    const a = l.match(/\b(\d{4})[\/.\-](\d{1,2})[\/.\-](\d{1,2})\b/);
    if (a) return dateIso(+a[3], +a[2], +a[1]);
    const b = l.match(/\b(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})\b/);
    return b ? dateIso(+b[1], +b[2], +b[3]) : undefined;
  });
  r.montant = prioritaire(/montant|total|somme|amount/i, (l) => {
    const m = l.match(/(\d[\d\s.,]*\d|\d)\s*(USD|CDF|FC|EUR|\$)/i) ?? l.match(/(USD|CDF|FC|EUR|\$)\s*(\d[\d\s.,]*\d|\d)/i);
    if (!m) return undefined;
    const [n, dev] = /\d/.test(m[1]) ? [m[1], m[2]] : [m[2], m[1]];
    return `${n.replace(/\s+/g, " ").trim()} ${dev === "$" ? "USD" : dev.toUpperCase()}`;
  });
  r.reference = (() => {
    for (const l of lignes) {
      const m = l.match(/(?:r[ée]f[ée]rence|r[ée]f\.?|n[°o]\s*(?:de\s*)?(?:transaction|bordereau|op[ée]ration|re[çc]u)|transaction|bordereau\s*n[°o])\s*[:#.]?\s*([A-Z0-9][A-Z0-9\-\/]{3,40})/i);
      if (m && /\d/.test(m[1])) return m[1];
    }
    return undefined;
  })();
  const plat = lignes.join(" ").toLowerCase();
  r.banque = BANQUES.find((b) => plat.includes(b.toLowerCase())) ?? lignes.find((l) => /\b(bank|banque)\b/i.test(l))?.replace(/[^\p{L}\p{N} .&'-]/gu, "").trim().slice(0, 60);
  for (const k of Object.keys(r) as (keyof ChampsLus)[]) if (!r[k]) delete r[k];
  return r;
}

export async function lireBordereau(image: Buffer): Promise<ChampsLus> {
  const { createWorker } = await import("tesseract.js");
  const worker = await createWorker("fra", 1, {
    langPath: join(process.cwd(), "ressources", "ocr"),
    cachePath: join(tmpdir(), "educ-ocr"),
    gzip: false,
  });
  try {
    const { data } = await worker.recognize(image);
    return analyserTexte(data.text ?? "");
  } finally {
    await worker.terminate();
  }
}
