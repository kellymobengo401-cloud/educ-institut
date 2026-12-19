/**
 * Préparation des tests : la base utilisée est TOUJOURS une base dédiée dont le nom finit par
 * « _test » (par défaut educ_institut_test, dérivée de DATABASE_URL). Les tests n'envoient aucun
 * e-mail : transport « memoire ». Les secrets ci-dessous sont des valeurs de test, sans usage réel.
 */
import "dotenv/config";

const source = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL?.replace(/\/educ_institut(\?|$)/, "/educ_institut_test$1");
if (!source || !/\/[a-z0-9_]+_test(\?|$)/.test(source)) {
  throw new Error("Tests : base de test introuvable (TEST_DATABASE_URL ou DATABASE_URL vers educ_institut).");
}
process.env.DATABASE_URL = source;
Object.assign(process.env, {
  NODE_ENV: "test",
  EMAIL_TRANSPORT: "memoire",
  APP_URL: "http://localhost:3100",
  CODE_HMAC_SECRET: "test-uniquement-0123456789abcdef0123456789",
  EMAIL_PAYLOAD_KEY: Buffer.alloc(32, 7).toString("base64"),
  CRON_SECRET: "test-uniquement-cron-0123456789",
  ACTIVATION_CODE_TTL_MINUTES: "30",
  ACTIVATION_CODE_MAX_ATTEMPTS: "5",
  CODE_RESEND_PER_HOUR: "3",
  CODE_RESEND_PER_DAY: "5",
  CODE_RESEND_COOLDOWN_SECONDS: "60",
  RENEWAL_PERIOD_MONTHS: "12",
  RENEWAL_REMINDER_DAYS: "30,7,0",
});
