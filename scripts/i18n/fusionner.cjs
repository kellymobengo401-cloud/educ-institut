/**
 * Fusionne des textes [clé, français, anglais] dans messages/fr.json et messages/en.json,
 * puis vérifie la parité des clés. Usage : node scripts/i18n/fusionner.cjs scripts/i18n/peda-*.cjs
 */
const fs = require("fs");
const path = require("path");

const entrees = process.argv.slice(2).flatMap((f) => require(path.resolve(f)));
for (const [lang, i] of [["fr", 1], ["en", 2]]) {
  const f = path.join(__dirname, "..", "..", "messages", `${lang}.json`);
  const o = JSON.parse(fs.readFileSync(f, "utf8"));
  for (const e of entrees) {
    const ks = e[0].split(".");
    let x = o;
    for (const k of ks.slice(0, -1)) {
      if (typeof x[k] !== "object" || x[k] === null) x[k] = {};
      x = x[k];
    }
    x[ks.at(-1)] = e[i];
  }
  fs.writeFileSync(f, JSON.stringify(o, null, 2) + "\n");
}
const plat = (o, p = "") => Object.entries(o).flatMap(([k, v]) => (typeof v === "object" ? plat(v, p + k + ".") : [p + k]));
const fr = new Set(plat(JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "messages", "fr.json"), "utf8"))));
const en = new Set(plat(JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "messages", "en.json"), "utf8"))));
console.log(`entrées ${entrees.length} · fr ${fr.size} · en ${en.size}`);
console.log("absentes en anglais :", [...fr].filter((k) => !en.has(k)));
console.log("absentes en français :", [...en].filter((k) => !fr.has(k)));
