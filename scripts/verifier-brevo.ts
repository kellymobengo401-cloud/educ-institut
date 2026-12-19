/** Vérifie la clé Brevo de .env SANS JAMAIS L'AFFICHER : npm run brevo:verifier */
import "dotenv/config";
import { verifierCleBrevo } from "@/lib/email/transport";

verifierCleBrevo().then((r) => { console.log(`Brevo : ${r.message}`); process.exitCode = r.ok ? 0 : 1; });
