/**
 * Environnement du jeu de démonstration : force la base de TEST et le transport « memoire ».
 * Importé en premier par demo-comptes.ts, avant tout module qui lit l'environnement.
 */
import "dotenv/config";

const source = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL?.replace(/\/educ_institut(\?|$)/, "/educ_institut_test$1");
if (!source || !/\/[a-z0-9_]+_test(\?|$)/.test(source)) {
  throw new Error("Démonstration : base de test introuvable (la base réelle n'est jamais utilisée).");
}
process.env.DATABASE_URL = source;
process.env.EMAIL_TRANSPORT = "memoire";
