/**
 * Modèles d'e-mails EDUC_INSTITUT, en français et en anglais (docs/06 §B.6).
 * Couleurs de l'identité visuelle : bleu marine #142B4A, bleu #2878D0, fond blanc.
 * Le code et les données personnelles n'apparaissent JAMAIS dans l'objet du message.
 */
export type Langue = "fr" | "en";

export type ParametresModele =
  | { modele: "ACCUSE_RECEPTION"; nom: string; numeroDemande: string; sections: string[] }
  | { modele: "ACTIVATION"; nom: string; code: string; minutes: number; renouvellement?: boolean }
  | { modele: "REJET"; nom: string; section: string; motif: string }
  | { modele: "CORRECTION_DEMANDEE"; nom: string; section: string; motif: string; lien: string }
  | { modele: "RATTACHEMENT_APPROUVE"; nom: string; section: string }
  | { modele: "RAPPEL_RENOUVELLEMENT"; nom: string; section: string; echeance: string; jours: number }
  | { modele: "RENOUVELLEMENT_CONFIRME"; nom: string; section: string; echeance: string }
  | { modele: "REINITIALISATION_MOT_DE_PASSE"; nom: string; lien: string };

export interface MessageRendu {
  objet: string;
  html: string;
  texte: string;
}

const echapper = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

interface Corps {
  objet: string;
  salutation: string;
  paragraphes: string[];
  code?: string;
  bouton?: { texte: string; lien: string };
  apres?: string[];
}

function corps(p: ParametresModele, l: Langue, appUrl: string): Corps {
  const fr = l === "fr";
  const bonjour = (n: string) => (fr ? `Bonjour ${n},` : `Hello ${n},`);
  switch (p.modele) {
    case "ACCUSE_RECEPTION":
      return {
        objet: fr ? "Votre demande d'inscription a bien été reçue" : "Your registration request has been received",
        salutation: bonjour(p.nom),
        paragraphes: fr
          ? [`Votre demande d'inscription sur EDUC_INSTITUT a bien été enregistrée et transmise à : ${p.sections.join(", ")}.`,
             `Votre numéro de demande : ${p.numeroDemande}. Conservez-le : il vous permet de suivre l'état de votre demande.`,
             "Vous recevrez un e-mail dès qu'une décision aura été prise. Aucun accès à votre espace n'est ouvert avant cette validation."]
          : [`Your EDUC_INSTITUT registration request has been recorded and sent to: ${p.sections.join(", ")}.`,
             `Your request number: ${p.numeroDemande}. Keep it: it lets you track your request.`,
             "You will receive an e-mail as soon as a decision is made. Your personal space stays closed until then."],
        bouton: { texte: fr ? "Suivre ma demande" : "Track my request", lien: `${appUrl}/${l}/suivre-ma-demande` },
      };
    case "ACTIVATION":
      return {
        objet: p.renouvellement
          ? (fr ? "Votre renouvellement a été approuvé" : "Your renewal has been approved")
          : (fr ? "Votre demande a été approuvée" : "Your request has been approved"),
        salutation: bonjour(p.nom),
        paragraphes: p.renouvellement
          ? (fr ? ["Le renouvellement de votre accès à EDUC_INSTITUT a été approuvé par votre section.", "Voici votre code personnel :"]
                : ["The renewal of your EDUC_INSTITUT access has been approved by your section.", "Here is your personal code:"])
          : (fr ? ["Votre demande d'inscription sur EDUC_INSTITUT a été approuvée par votre section.", "Voici votre code personnel d'activation :"]
                : ["Your EDUC_INSTITUT registration request has been approved by your section.", "Here is your personal activation code:"]),
        code: p.code,
        apres: fr
          ? [`Veuillez utiliser ce code pour ${p.renouvellement ? "réactiver votre accès et confirmer votre mot de passe" : "activer votre compte et créer votre mot de passe"}.`,
             `Ce code est temporaire (${p.minutes} minutes) et ne peut être utilisé qu'une seule fois. Il n'est pas votre mot de passe.`,
             "Personne à l'ISS/KIN ne vous demandera jamais ce code. Si vous n'êtes pas à l'origine de cette demande, ignorez ce message."]
          : [`Please use this code to ${p.renouvellement ? "reactivate your access and confirm your password" : "activate your account and create your password"}.`,
             `This code is temporary (${p.minutes} minutes) and can only be used once. It is not your password.`,
             "No one at ISS/KIN will ever ask you for this code. If you did not make this request, ignore this message."],
        bouton: { texte: fr ? "Activer mon compte" : "Activate my account", lien: `${appUrl}/${l}/activer` },
      };
    case "REJET":
      return {
        objet: fr ? "Décision concernant votre demande" : "Decision on your request",
        salutation: bonjour(p.nom),
        paragraphes: fr
          ? [`Votre demande auprès de la section ${p.section} n'a pas été approuvée.`, `Motif : ${p.motif}`, "Pour toute question, adressez-vous au secrétariat de votre section."]
          : [`Your request to the ${p.section} section has not been approved.`, `Reason: ${p.motif}`, "For any question, contact your section's office."],
      };
    case "CORRECTION_DEMANDEE":
      return {
        objet: fr ? "Une correction est demandée sur votre demande" : "A correction is requested on your request",
        salutation: bonjour(p.nom),
        paragraphes: fr
          ? [`La section ${p.section} vous demande de corriger votre demande d'inscription.`, `Motif : ${p.motif}`, "Le lien ci-dessous est personnel et valable 7 jours."]
          : [`The ${p.section} section asks you to correct your registration request.`, `Reason: ${p.motif}`, "The link below is personal and valid for 7 days."],
        bouton: { texte: fr ? "Corriger ma demande" : "Correct my request", lien: p.lien },
      };
    case "RATTACHEMENT_APPROUVE":
      return {
        objet: fr ? "Nouvelle section ajoutée à votre espace" : "New section added to your space",
        salutation: bonjour(p.nom),
        paragraphes: fr
          ? [`La section ${p.section} a approuvé votre rattachement. Elle apparaît désormais dans votre espace EDUC_INSTITUT.`]
          : [`The ${p.section} section has approved your attachment. It now appears in your EDUC_INSTITUT space.`],
        bouton: { texte: fr ? "Ouvrir mon espace" : "Open my space", lien: `${appUrl}/${l}/connexion` },
      };
    case "RAPPEL_RENOUVELLEMENT":
      return {
        objet: p.jours > 0
          ? (fr ? `Renouvellement de votre accès : échéance dans ${p.jours} jours` : `Access renewal: due in ${p.jours} days`)
          : (fr ? "Renouvellement de votre accès : échéance aujourd'hui" : "Access renewal: due today"),
        salutation: bonjour(p.nom),
        paragraphes: fr
          ? [`Votre accès à EDUC_INSTITUT pour ${p.section} arrive à échéance le ${p.echeance}.`, "Pour le conserver, demandez son renouvellement depuis votre espace. Votre section vérifiera votre rattachement.", "Sans renouvellement, l'accès sera suspendu, mais aucune de vos données académiques ne sera supprimée."]
          : [`Your EDUC_INSTITUT access for ${p.section} expires on ${p.echeance}.`, "To keep it, request a renewal from your space. Your section will check your attachment.", "Without renewal, access will be suspended, but none of your academic data will be deleted."],
        bouton: { texte: fr ? "Renouveler mon accès" : "Renew my access", lien: `${appUrl}/${l}/renouveler` },
      };
    case "RENOUVELLEMENT_CONFIRME":
      return {
        objet: fr ? "Votre accès a été renouvelé" : "Your access has been renewed",
        salutation: bonjour(p.nom),
        paragraphes: fr
          ? [`Votre accès pour ${p.section} a été renouvelé jusqu'au ${p.echeance}.`]
          : [`Your access for ${p.section} has been renewed until ${p.echeance}.`],
      };
    case "REINITIALISATION_MOT_DE_PASSE":
      return {
        objet: fr ? "Réinitialisation de votre mot de passe" : "Password reset",
        salutation: bonjour(p.nom),
        paragraphes: fr
          ? ["Une réinitialisation du mot de passe a été demandée pour votre compte. Le lien ci-dessous est valable 30 minutes.", "Si vous n'êtes pas à l'origine de cette demande, ignorez ce message : votre mot de passe reste inchangé."]
          : ["A password reset was requested for your account. The link below is valid for 30 minutes.", "If you did not request it, ignore this message: your password stays unchanged."],
        bouton: { texte: fr ? "Choisir un nouveau mot de passe" : "Choose a new password", lien: p.lien },
      };
  }
}

export function rendre(p: ParametresModele, langue: Langue, appUrl: string): MessageRendu {
  const c = corps(p, langue, appUrl);
  const signature = langue === "fr" ? "L'équipe EDUC_INSTITUT — ISS/KIN" : "The EDUC_INSTITUT team — ISS/KIN";
  const pied = langue === "fr"
    ? "Message automatique envoyé par EDUC_INSTITUT, plateforme académique de l'Institut Supérieur de Statistique de Kinshasa. Merci de ne pas y répondre."
    : "Automatic message sent by EDUC_INSTITUT, the academic platform of the Institut Supérieur de Statistique de Kinshasa. Please do not reply.";
  const para = (t: string) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.55;color:#142B4A">${echapper(t)}</p>`;
  const html = `<!doctype html><html lang="${langue}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${echapper(c.objet)}</title></head>
<body style="margin:0;padding:0;background:#F4F7FB;font-family:Inter,Segoe UI,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F4F7FB;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#FFFFFF;border:1px solid #E2E8F1;border-radius:12px;overflow:hidden">
<tr><td style="background:#142B4A;padding:18px 24px;color:#FFFFFF;font-size:18px;font-weight:700;letter-spacing:.3px">EDUC_INSTITUT <span style="font-weight:400;color:#D6E6F9;font-size:14px">· ISS/KIN</span></td></tr>
<tr><td style="padding:28px 24px 8px">
${para(c.salutation)}
${c.paragraphes.map(para).join("\n")}
${c.code ? `<div style="margin:6px 0 18px;padding:16px;background:#EAF2FC;border:1px solid #D6E6F9;border-radius:10px;text-align:center;font-size:30px;font-weight:700;letter-spacing:8px;color:#142B4A;font-family:Consolas,Menlo,monospace">${echapper(c.code)}</div>` : ""}
${(c.apres ?? []).map(para).join("\n")}
${c.bouton ? `<p style="margin:8px 0 22px"><a href="${echapper(c.bouton.lien)}" style="display:inline-block;background:#2878D0;color:#FFFFFF;text-decoration:none;font-weight:600;padding:12px 22px;border-radius:8px;font-size:15px">${echapper(c.bouton.texte)}</a></p>` : ""}
${para(signature)}
</td></tr>
<tr><td style="padding:14px 24px 20px;border-top:1px solid #E2E8F1;font-size:12px;line-height:1.5;color:#4A5B73">${echapper(pied)}</td></tr>
</table></td></tr></table></body></html>`;
  const texte = [c.salutation, "", ...c.paragraphes, ...(c.code ? ["", `    ${c.code}`, ""] : []), ...(c.apres ?? []),
    ...(c.bouton ? ["", `${c.bouton.texte} : ${c.bouton.lien}`] : []), "", signature, "", pied].join("\n");
  return { objet: c.objet, html, texte };
}
