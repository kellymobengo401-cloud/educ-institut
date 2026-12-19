/**
 * Les 8 sections officielles de l'ISS/KIN (décision du 19/12/2026, docs/07 §1 et §6).
 *
 * Source unique pour le script de remplissage et les tests. Les écrans, eux, liront
 * toujours la base de données, en ne proposant que les sections actives.
 *
 * Section désactivée (doublon) : « Gestion commerciale et administrative », dont le
 * code ISSKIN-GCA est réservé. Elle ne doit jamais être recréée ni réactivée.
 */
export interface SectionOfficielle {
  nom: string;
  code: string;
}

export const SECTIONS_OFFICIELLES: readonly SectionOfficielle[] = [
  { nom: "Informatique appliquée à la gestion d'entreprise", code: "IAGE" },
  { nom: "Gestion des entreprises et organisation du travail", code: "GEOT" },
  { nom: "Sciences commerciales et financières", code: "SCF" },
  { nom: "Hygiène et sécurité au travail et environnement", code: "HSTE" },
  { nom: "Réseau et techniques de maintenance", code: "RTM" },
  { nom: "Statistique", code: "STAT" },
  { nom: "Sciences de transport", code: "ST" },
  { nom: "Sciences techniques documentaires", code: "STD" },
];

/** Codes qui ne peuvent jamais être attribués à une nouvelle section. */
export const CODES_RESERVES: readonly string[] = ["ISSKIN-GCA"];

/** Promotions de chaque section officielle. */
export const PROMOTIONS_OFFICIELLES: readonly string[] = ["L1", "L2", "L3", "M1", "M2"];
