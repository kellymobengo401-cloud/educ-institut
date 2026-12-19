import "server-only";
import { z } from "zod";

/**
 * Configuration du serveur, lue et vérifiée UNE fois. Les secrets (clé Brevo, clés de
 * chiffrement) ne quittent jamais le serveur : ce module est marqué `server-only`, ce qui
 * fait échouer la compilation s'il est importé par un composant du navigateur.
 */
const entier = (defaut: number) => z.coerce.number().int().positive().default(defaut);

const schema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    DATABASE_URL: z.string().min(1),
    APP_URL: z.url().default("http://localhost:3100"),
    CODE_HMAC_SECRET: z.string().min(32, "CODE_HMAC_SECRET : 32 caractères minimum"),
    EMAIL_PAYLOAD_KEY: z.string().refine((v) => Buffer.from(v, "base64").length === 32, "EMAIL_PAYLOAD_KEY : 32 octets en base64"),
    CRON_SECRET: z.string().min(24),
    SESSION_DAYS: entier(7),
    EMAIL_TRANSPORT: z.enum(["brevo", "fichier", "memoire"]).default("fichier"),
    BREVO_API_KEY: z.string().optional().default(""),
    BREVO_SENDER_EMAIL: z.string().optional().default(""),
    BREVO_SENDER_NAME: z.string().default("EDUC_INSTITUT — ISS/KIN"),
    BREVO_WEBHOOK_SECRET: z.string().optional().default(""),
    ACTIVATION_LINK_TTL_HOURS: entier(48),
    CODE_RESEND_PER_HOUR: entier(3),
    CODE_RESEND_PER_DAY: entier(5),
    CODE_RESEND_COOLDOWN_SECONDS: entier(60),
    RENEWAL_PERIOD_MONTHS: entier(12),
    // Fichiers pédagogiques stockés en base (Vercel limite le corps d'une requête à 4,5 Mo).
    FICHIER_MAX_MO: entier(4),
    // Proposition de questions par IA (facultatif) : sans clé, la fonction s'affiche « non configurée ».
    ANTHROPIC_API_KEY: z.string().optional().default(""),
    IA_MODELE: z.string().default("claude-opus-5-5"),
    RENEWAL_REMINDER_DAYS: z
      .string()
      .default("30,7,0")
      .transform((v) => [...new Set(v.split(",").map((x) => Number(x.trim())).filter((n) => Number.isInteger(n) && n >= 0))].sort((a, b) => b - a)),
  })
  .superRefine((e, ctx) => {
    if (e.EMAIL_TRANSPORT === "brevo" && (!e.BREVO_API_KEY || !e.BREVO_SENDER_EMAIL)) {
      ctx.addIssue({ code: "custom", message: "EMAIL_TRANSPORT=brevo exige BREVO_API_KEY et BREVO_SENDER_EMAIL." });
    }
    if (e.NODE_ENV === "production" && e.EMAIL_TRANSPORT !== "brevo") {
      ctx.addIssue({ code: "custom", message: "En production, EMAIL_TRANSPORT doit valoir « brevo » : aucun envoi simulé n'est permis." });
    }
  });

export type Env = z.infer<typeof schema>;

let cache: Env | null = null;

export function env(): Env {
  if (cache) return cache;
  const r = schema.safeParse(process.env);
  if (!r.success) {
    // Le message ne contient que les NOMS des variables en défaut, jamais leurs valeurs.
    throw new Error("Configuration du serveur invalide : " + r.error.issues.map((i) => `${i.path.join(".") || "config"} (${i.message})`).join(" ; "));
  }
  cache = r.data;
  return cache;
}

/** Pour les tests uniquement. */
export function resetEnvCache() {
  cache = null;
}
