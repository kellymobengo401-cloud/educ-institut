/** Écran « Délégués » de la Section : [clé, français, anglais]. */
const G = (o) => Object.entries(o).map(([k, [f, e]]) => [`gestion.delegues.${k}`, f, e]);
module.exports = [
  ...G({
    intro: ["Confiez une partie de la gestion de vos sections à des délégués : chacun a son propre compte et uniquement les droits que vous cochez. Vous pouvez les modifier ou les retirer à tout moment.", "Delegate part of your sections' management: each delegate has their own account and only the rights you tick. You can change or remove them at any time."],
    nouveau: ["Nouveau délégué", "New delegate"], creer: ["Créer le délégué et envoyer le lien d'activation", "Create the delegate and send the activation link"],
    cree: ["Délégué créé : un lien d'activation a été envoyé à son adresse e-mail.", "Delegate created: an activation link has been sent to their email address."],
    droits: ["Droits accordés", "Rights granted"],
    activationNote: ["Le délégué reçoit un lien d'activation (48 h) et choisit lui-même son mot de passe. Le journal d'audit et cet écran restent réservés au responsable.", "The delegate receives an activation link (48 h) and chooses their own password. The audit log and this screen stay reserved to the section head."],
    aucun: ["Aucun délégué pour le moment.", "No delegates yet."], activationAttente: ["Activation en attente", "Activation pending"],
    enregistrerDroits: ["Enregistrer les droits", "Save rights"], droitsEnregistres: ["Droits enregistrés.", "Rights saved."],
    retirer: ["Retirer tous les droits", "Remove all rights"], retire: ["Accès du délégué retiré.", "Delegate access removed."],
    confirmerRetrait: ["Retirer tous les droits de ce délégué ? Son accès à la section sera suspendu (l'historique est conservé).", "Remove all rights from this delegate? Their access to the section will be suspended (history is kept)."],
    "champs.nom": ["Nom", "Last name"], "champs.postnom": ["Postnom (facultatif)", "Middle name (optional)"], "champs.prenom": ["Prénom", "First name"],
    "champs.email": ["Adresse e-mail", "Email address"], "champs.telephone": ["Téléphone (facultatif)", "Phone (optional)"], "champs.langue": ["Langue", "Language"], "champs.section": ["Section", "Section"],
    "groupes.COMPTES": ["Comptes", "Accounts"], "groupes.REFERENTIEL": ["Organisation des cours", "Course organisation"], "groupes.NOTES": ["Validation des notes", "Grade approval"],
    "groupes.SUPPORTS": ["Supports de cours", "Course materials"], "groupes.PUBLICATIONS": ["Publications", "Announcements"], "groupes.BORDEREAUX": ["Bordereaux", "Payment slips"],
    "aides.COMPTES": ["Demandes d'inscription, nouveaux comptes, listes des étudiants et enseignants, e-mails non remis.", "Registration requests, new accounts, student and teacher lists, undelivered emails."],
    "aides.REFERENTIEL": ["Promotions, matières, cours, attributions aux enseignants et emploi du temps.", "Classes, subjects, courses, teacher assignments and timetable."],
    "aides.NOTES": ["Valider ou retourner les notes, décider des rectifications.", "Approve or return grades, rule on corrections."],
    "aides.SUPPORTS": ["Consulter les supports publiés par les enseignants.", "View materials posted by teachers."],
    "aides.PUBLICATIONS": ["Rédiger et publier les communications de la section (circuit du Secrétariat).", "Write and publish section announcements (Secretariat approval process)."],
    "aides.BORDEREAUX": ["Vérifier les bordereaux déposés par les étudiants.", "Check payment slips submitted by students."],
  }),
  ["erreurs.groupes_requis", "Cochez au moins un droit.", "Tick at least one right."],
  ["erreurs.email_invalide", "Adresse e-mail invalide.", "Invalid email address."],
];
module.exports.push(["compte.renouveler.delegueRetire", "Votre accès de délégué a été retiré par le responsable de la section. Votre historique est conservé ; contactez votre responsable si vous pensez qu'il s'agit d'une erreur.", "Your delegate access has been removed by the section head. Your history is kept; contact your section head if you think this is a mistake."]);
