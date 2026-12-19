/**
 * Liste les clés de traduction utilisées dans src/ et absentes de messages/fr.json.
 * Repère les déclarations `x = useTranslations("ns")` / `getTranslations("ns")` ; un traducteur
 * reçu en paramètre (sans déclaration dans le fichier) est supposé être celui de « peda ».
 * Les clés dynamiques (gabarits `${…}`) sont listées à part pour vérification manuelle.
 */
const fs = require("fs");
const path = require("path");

const racine = path.join(__dirname, "..", "..");
const fr = JSON.parse(fs.readFileSync(path.join(racine, "messages", "fr.json"), "utf8"));
const existe = (cle) => cle.split(".").reduce((o, k) => (o && typeof o === "object" ? o[k] : undefined), fr) !== undefined;

const fichiers = [];
(function parcourir(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) parcourir(p);
    else if (/\.(tsx?|ts)$/.test(e.name)) fichiers.push(p);
  }
})(path.join(racine, "src"));

const manquantes = new Map();
const dynamiques = new Set();
for (const f of fichiers) {
  const src = fs.readFileSync(f, "utf8");
  const ns = {};
  for (const m of src.matchAll(/\b([a-zA-Z]+)\s*=\s*(?:await\s+)?(?:useTranslations|getTranslations)\(\s*(?:"([^"]*)"|\{[^}]*namespace:\s*"([^"]*)"[^}]*\})?\s*\)/g)) {
    ns[m[1]] = m[2] ?? m[3] ?? "";
  }
  const pedagogique = /pedagogie|\[espace\]/.test(f);
  for (const m of src.matchAll(/(?<![\w.])([a-z][a-zA-Z]{0,2})(?:\.rich|\.raw|\.has)?\(\s*(["'`])((?:(?!\2).)*)\2/g)) {
    const [, v, q, k] = m;
    let espace = ns[v];
    if (espace === undefined) {
      if (!pedagogique || !["t", "tc", "tj", "te"].includes(v)) continue;
      espace = v === "te" ? "erreurs" : "peda";
    }
    if (!/^[\w.${}]+$/.test(k) || k.includes("/")) continue;
    const cle = espace ? `${espace}.${k}` : k;
    if (q === "`" && k.includes("${")) { dynamiques.add(`${cle}   (${path.relative(racine, f)})`); continue; }
    if (!existe(cle)) {
      if (!manquantes.has(cle)) manquantes.set(cle, path.relative(racine, f));
    }
  }
}
console.log(`MANQUANTES (${manquantes.size})`);
for (const [k, f] of [...manquantes].sort()) console.log(`${k}\t${f}`);
console.log(`\nDYNAMIQUES (${dynamiques.size})`);
for (const d of [...dynamiques].sort()) console.log(d);
