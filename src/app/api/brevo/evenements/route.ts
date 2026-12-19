import { enregistrerEvenementBrevo } from "@/lib/email/file-envoi";
import { env } from "@/lib/env";
import { secretValide } from "@/lib/securite/secret-requete";

/** Webhook Brevo (livraison, rebond, blocage…), protégé par BREVO_WEBHOOK_SECRET. */
export async function POST(req: Request) {
  if (!secretValide(req, env().BREVO_WEBHOOK_SECRET)) return new Response(null, { status: 401 });
  let corps: unknown;
  try { corps = await req.json(); } catch { return new Response(null, { status: 400 }); }
  const evenements = Array.isArray(corps) ? corps : [corps];
  for (const e of evenements.slice(0, 100)) if (e && typeof e === "object") await enregistrerEvenementBrevo(e as Record<string, unknown>);
  return Response.json({ ok: true });
}
