/**
 * Données de TEST du lot L1 : organisation uniquement (aucun compte utilisateur — lot L2).
 * Sections de l'ISS/KIN : base de travail validée (D37), noms et codes à confirmer avec l'ISS/KIN.
 * Réexécutable sans doublon (upsert).
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });

const PROMOTIONS = ["L1", "L2", "L3", "M1", "M2"];
const SECTIONS_ISSKIN: [string, string][] = [
  ["Informatique appliquée à la gestion d'entreprise", "ISSKIN-IAGE"],
  ["Gestion des entreprises", "ISSKIN-GE"],
  ["Sciences commerciales", "ISSKIN-SC"],
  ["Hygiène, sécurité au travail et environnement", "ISSKIN-HSE"],
  ["Réseau technique de maintenance", "ISSKIN-RTM"],
  ["Statistique", "ISSKIN-STAT"],
  ["Gestion commerciale et administrative", "ISSKIN-GCA"],
  ["Sciences de transport", "ISSKIN-ST"],
  ["Sciences techniques documentaires", "ISSKIN-STD"],
];
const TYPES_FRAIS = ["Frais académiques", "Frais d'enrôlement", "Frais de stage", "Autres frais"];

async function seedEtablissement(e: { nom: string; sigle: string; prefixe: string; ville: string; sections: [string, string][]; promotions: string[] }) {
  const etab = await db.etablissement.upsert({
    where: { sigle: e.sigle },
    update: { nom: e.nom, ville: e.ville },
    create: { nom: e.nom, sigle: e.sigle, prefixeCode: e.prefixe, ville: e.ville, statut: "ACTIF" },
  });

  await db.anneeAcademique.upsert({
    where: { etablissementId_libelle: { etablissementId: etab.id, libelle: "2026-2027" } },
    update: { active: true },
    create: { etablissementId: etab.id, libelle: "2026-2027", active: true },
  });

  for (const [ordre, libelle] of e.promotions.entries()) {
    await db.modelePromotion.upsert({
      where: { etablissementId_libelle: { etablissementId: etab.id, libelle } },
      update: { ordre },
      create: { etablissementId: etab.id, libelle, ordre },
    });
  }

  for (const libelle of TYPES_FRAIS) {
    await db.typeFrais.upsert({
      where: { etablissementId_libelle: { etablissementId: etab.id, libelle } },
      update: {},
      create: { etablissementId: etab.id, libelle },
    });
  }

  for (const [nom, code] of e.sections) {
    const section = await db.section.upsert({
      where: { code },
      update: { nom },
      create: { etablissementId: etab.id, nom, code },
    });
    for (const [ordre, libelle] of e.promotions.entries()) {
      await db.promotion.upsert({
        where: { sectionId_libelle: { sectionId: section.id, libelle } },
        update: { ordre },
        create: { etablissementId: etab.id, sectionId: section.id, libelle, ordre },
      });
    }
  }
  return etab;
}

async function main() {
  await seedEtablissement({
    nom: "Institut Supérieur de Statistique de Kinshasa",
    sigle: "ISS/KIN",
    prefixe: "ISSKIN",
    ville: "Kinshasa",
    sections: SECTIONS_ISSKIN,
    promotions: PROMOTIONS,
  });
  // Second établissement fictif : sert à vérifier le cloisonnement entre établissements.
  await seedEtablissement({
    nom: "Institut de démonstration B (TEST)",
    sigle: "DEMO-B",
    prefixe: "DEMOB",
    ville: "Kinshasa",
    sections: [["Section générale (TEST)", "DEMOB-SG"]],
    promotions: ["L1", "L2"],
  });

  const [e, s, p, f] = await Promise.all([db.etablissement.count(), db.section.count(), db.promotion.count(), db.typeFrais.count()]);
  console.log(`Données de test prêtes : ${e} établissements, ${s} sections, ${p} promotions, ${f} types de frais.`);
}

main()
  .catch((err) => { console.error(err); process.exitCode = 1; })
  .finally(() => db.$disconnect());
