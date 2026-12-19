/**
 * Données de départ : organisation uniquement (aucun compte utilisateur — lot L2).
 * Réexécutable sans doublon (upsert).
 *
 * Sections de l'ISS/KIN : les 8 sections OFFICIELLES (src/config/sections-officielles.ts),
 * repérées par leur code. Le script crée une section manquante ou remet son intitulé
 * officiel, mais il ne modifie jamais le champ « actif » : il ne réactive donc jamais
 * une section désactivée. Il ne crée jamais l'ancienne section « Gestion commerciale
 * et administrative » (doublon désactivé par la migration M1, code réservé).
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { CODES_RESERVES, PROMOTIONS_OFFICIELLES, SECTIONS_OFFICIELLES } from "../src/config/sections-officielles";

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });

const PROMOTIONS = [...PROMOTIONS_OFFICIELLES];
const SECTIONS_ISSKIN: [string, string][] = SECTIONS_OFFICIELLES.map((s) => [s.nom, s.code]);
for (const [, code] of SECTIONS_ISSKIN) {
  if (CODES_RESERVES.includes(code)) throw new Error(`Code réservé interdit dans le remplissage : ${code}`);
}
const TYPES_FRAIS = ["Frais académiques", "Frais d'enrôlement", "Frais de stage", "Autres frais"];

async function main() {
  // Établissement unique (M2) : une seule ligne de paramètres.
  await db.parametresInstitut.upsert({
    where: { id: "ISSKIN" },
    update: {},
    create: { id: "ISSKIN", nom: "Institut Supérieur de Statistique de Kinshasa", sigle: "ISS/KIN", ville: "Kinshasa" },
  });

  await db.anneeAcademique.upsert({
    where: { libelle: "2026-2027" },
    update: {},
    create: { libelle: "2026-2027", active: true },
  });

  for (const [ordre, libelle] of PROMOTIONS.entries()) {
    await db.modelePromotion.upsert({ where: { libelle }, update: { ordre }, create: { libelle, ordre } });
  }

  for (const libelle of TYPES_FRAIS) {
    await db.typeFrais.upsert({ where: { libelle }, update: {}, create: { libelle } });
  }

  for (const [nom, code] of SECTIONS_ISSKIN) {
    // update : intitulé officiel uniquement, jamais « actif ».
    const section = await db.section.upsert({ where: { code }, update: { nom }, create: { nom, code } });
    for (const [ordre, libelle] of PROMOTIONS.entries()) {
      await db.promotion.upsert({
        where: { sectionId_libelle: { sectionId: section.id, libelle } },
        update: { ordre },
        create: { sectionId: section.id, libelle, ordre },
      });
    }
  }

  const [s, sa, p, pa, f] = await Promise.all([
    db.section.count(), db.section.count({ where: { actif: true } }),
    db.promotion.count(), db.promotion.count({ where: { actif: true } }), db.typeFrais.count(),
  ]);
  console.log(`Données prêtes (ISS/KIN) : ${s} sections (${sa} actives), ${p} promotions (${pa} actives), ${f} types de frais.`);
}

main()
  .catch((err) => { console.error(err); process.exitCode = 1; })
  .finally(() => db.$disconnect());
