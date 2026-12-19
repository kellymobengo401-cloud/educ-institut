/**
 * Sauvegarde JSON de toutes les tables (base locale ou production) avant une migration.
 *   node scripts/sauvegarder.cjs <nom>   (utilise DATABASE_URL ; écrit dans .secrets/sauvegardes/)
 * Le fichier n'est jamais versionné (.secrets est exclu de git).
 */
const fs = require("fs");
const path = require("path");
const { Client } = require("pg");
(async () => {
  const nom = process.argv[2] || "sauvegarde";
  const c = new Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();
  const tables = (await c.query(`select tablename from pg_tables where schemaname='public' order by 1`)).rows.map((r) => r.tablename);
  const out = {};
  let lignes = 0;
  for (const t of tables) {
    const r = await c.query(`select * from "${t}"`);
    out[t] = r.rows.map((row) => { for (const k in row) if (Buffer.isBuffer(row[k])) row[k] = { base64: row[k].toString("base64") }; return row; });
    lignes += r.rowCount;
  }
  await c.end();
  const dir = path.join(__dirname, "..", ".secrets", "sauvegardes");
  fs.mkdirSync(dir, { recursive: true });
  const f = path.join(dir, `${nom}-${Date.now()}.json`);
  fs.writeFileSync(f, JSON.stringify(out), { mode: 0o600 });
  console.log(`${path.basename(f)} : ${tables.length} tables, ${lignes} lignes`);
})().catch((e) => { console.error(e.message); process.exit(1); });
