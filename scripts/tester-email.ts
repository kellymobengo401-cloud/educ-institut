/**
 * Envoi RÉEL d'un e-mail de test par Brevo, à travers la file d'envoi de l'application.
 *   npm run email:tester                 → à l'adresse expéditrice (BREVO_SENDER_EMAIL)
 *   npm run email:tester -- --a adresse  → à une autre adresse
 * La trace de l'envoi est écrite dans la base de TEST, jamais dans la base réelle.
 * Ni la clé ni le contenu chiffré ne sont affichés.
 */
import "./demo-env";
import { parseArgs } from "node:util";

process.env.EMAIL_TRANSPORT = "brevo";

async function principal() {
  const { db } = await import("@/lib/db");
  const { enfiler, envoyerMaintenant } = await import("@/lib/email/file-envoi");
  const { values } = parseArgs({ options: { a: { type: "string" } } });
  const a = values.a ?? process.env.BREVO_SENDER_EMAIL ?? "";
  if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(a)) throw new Error("adresse destinataire invalide");
  try {
    const id = await db.$transaction((tx) => enfiler(tx, {
      parametres: { modele: "ACCUSE_RECEPTION", nom: "Test d'envoi", numeroDemande: "TEST-BREVO", sections: ["Test de configuration Brevo"] },
      destinataire: a,
      langue: "fr",
      cleUnicite: `test-brevo-${Date.now()}`,
    }));
    await envoyerMaintenant([id]);
    const e = await db.envoiEmail.findUniqueOrThrow({ where: { id }, select: { statut: true, brevoMessageId: true, derniereErreur: true } });
    console.log(`Statut : ${e.statut}${e.brevoMessageId ? " (Brevo a accepté le message et lui a donné un identifiant)" : ""}`);
    if (e.derniereErreur) console.log(`Erreur : ${e.derniereErreur}`);
    process.exitCode = e.statut === "ACCEPTE" ? 0 : 1;
  } finally {
    await db.$disconnect();
  }
}

principal().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exitCode = 1; });
