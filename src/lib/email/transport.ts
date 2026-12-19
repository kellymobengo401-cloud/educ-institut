import "server-only";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { env } from "@/lib/env";
import type { MessageRendu } from "./modeles";

/**
 * Transports d'e-mails.
 *  - brevo   : envoi RÉEL par l'API Brevo (serveur uniquement).
 *  - fichier : développement, AUCUN envoi : le message est écrit dans .secrets/emails-dev/.
 *  - memoire : tests automatiques, AUCUN envoi : le message est gardé en mémoire.
 * Seul « brevo » peut produire les états ACCEPTE / DELIVRE.
 */
export interface Destinataire {
  email: string;
  nom?: string | null;
}

export type ResultatTransport =
  | { ok: true; mode: "brevo"; messageId: string }
  | { ok: true; mode: "fichier" | "memoire"; reference: string }
  | { ok: false; definitif: boolean; erreur: string };

export const boiteMemoire: { a: string; objet: string; texte: string; html: string; etiquette: string }[] = [];

export async function envoyer(dest: Destinataire, msg: MessageRendu, etiquette: string, cleUnicite: string): Promise<ResultatTransport> {
  const e = env();
  if (e.EMAIL_TRANSPORT === "memoire") {
    boiteMemoire.push({ a: dest.email, objet: msg.objet, texte: msg.texte, html: msg.html, etiquette });
    return { ok: true, mode: "memoire", reference: `memoire-${boiteMemoire.length}` };
  }
  if (e.EMAIL_TRANSPORT === "fichier") {
    const dossier = join(process.cwd(), ".secrets", "emails-dev");
    await mkdir(dossier, { recursive: true });
    const nom = `${new Date().toISOString().replace(/[:.]/g, "-")}_${etiquette}_${dest.email.replace(/[^a-z0-9@._-]/gi, "_")}.html`;
    const avertissement = `<!-- MODE DÉVELOPPEMENT : cet e-mail n'a PAS été envoyé. Destinataire prévu : ${dest.email} -->\n`;
    await writeFile(join(dossier, nom), avertissement + msg.html, "utf8");
    return { ok: true, mode: "fichier", reference: nom };
  }
  return envoyerBrevo(dest, msg, etiquette, cleUnicite);
}

/** Appel de l'API transactionnelle Brevo : POST /v3/smtp/email. */
async function envoyerBrevo(dest: Destinataire, msg: MessageRendu, etiquette: string, cleUnicite: string): Promise<ResultatTransport> {
  const e = env();
  let rep: Response;
  try {
    rep = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": e.BREVO_API_KEY, "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({
        sender: { email: e.BREVO_SENDER_EMAIL, name: e.BREVO_SENDER_NAME },
        to: [{ email: dest.email, ...(dest.nom ? { name: dest.nom } : {}) }],
        subject: msg.objet,
        htmlContent: msg.html,
        textContent: msg.texte,
        tags: ["educ-institut", etiquette],
        headers: { "X-Educ-Envoi": cleUnicite },
      }),
      signal: AbortSignal.timeout(15_000),
    });
  } catch (err) {
    return { ok: false, definitif: false, erreur: `Réseau : ${(err as Error).name === "TimeoutError" ? "délai dépassé" : "Brevo injoignable"}` };
  }
  if (rep.status === 201 || rep.status === 200) {
    const corps = (await rep.json().catch(() => ({}))) as { messageId?: string };
    return corps.messageId ? { ok: true, mode: "brevo", messageId: corps.messageId } : { ok: false, definitif: false, erreur: "Réponse Brevo sans identifiant de message" };
  }
  const detail = ((await rep.json().catch(() => ({}))) as { message?: string; code?: string });
  const brut = `${rep.status}${detail.code ? ` ${detail.code}` : ""}${detail.message ? ` : ${detail.message}` : ""}`.slice(0, 300);
  if (rep.status === 401 || rep.status === 403) return { ok: false, definitif: true, erreur: `Configuration Brevo (clé ou expéditeur refusé) — ${brut}` };
  if (rep.status === 402) return { ok: false, definitif: true, erreur: `Crédits Brevo épuisés — ${brut}` };
  if (rep.status === 400) return { ok: false, definitif: true, erreur: `Demande refusée par Brevo (adresse ou contenu) — ${brut}` };
  if (rep.status === 429) return { ok: false, definitif: false, erreur: `Limite d'envoi Brevo atteinte — ${brut}` };
  return { ok: false, definitif: rep.status < 500, erreur: `Erreur Brevo — ${brut}` };
}

/** Vérifie la clé sans jamais l'afficher : GET /v3/account. */
export async function verifierCleBrevo(): Promise<{ ok: boolean; message: string }> {
  const e = env();
  if (!e.BREVO_API_KEY) return { ok: false, message: "clé absente (BREVO_API_KEY vide dans .env)" };
  try {
    const r = await fetch("https://api.brevo.com/v3/account", { headers: { "api-key": e.BREVO_API_KEY, accept: "application/json" }, signal: AbortSignal.timeout(15_000) });
    if (r.ok) return { ok: true, message: "clé acceptée par Brevo" };
    return { ok: false, message: r.status === 401 ? "clé refusée par Brevo" : `Brevo répond ${r.status}` };
  } catch {
    return { ok: false, message: "Brevo injoignable (réseau)" };
  }
}
