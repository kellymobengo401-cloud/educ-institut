/** Bordereaux (étudiant + section) : [clé, français, anglais]. */
const B = (o) => Object.entries(o).map(([k, [f, e]]) => [`bordereaux.${k}`, f, e]);
module.exports = [
  ...B({
    introEtudiant: ["Déposez ici la photo ou le PDF de vos bordereaux de paiement. La section les vérifie ; vous êtes averti(e) du résultat.", "Submit a photo or PDF of your payment slips here. Your section checks them and you are notified of the result."],
    acces: ["Aucun paiement n'est effectué dans EDUC_INSTITUT : payez à la banque, puis déposez la preuve. L'état d'un bordereau ne bloque jamais votre accès à la plateforme.", "No payment is made in EDUC_INSTITUT: pay at the bank, then submit the proof. The status of a slip never blocks your access to the platform."],
    nouveau: ["Déposer un bordereau", "Submit a payment slip"], aucunEtudiant: ["Vous n'avez encore déposé aucun bordereau.", "You have not submitted any payment slip yet."],
    remplacer: ["Remplacer le justificatif", "Replace the proof"], remplacerNonConforme: ["Déposer un nouveau justificatif", "Submit a new proof"],
    historique: ["Versions précédentes ({n})", "Previous versions ({n})"], version: ["Version {n}", "Version {n}"],
    deposeLe: ["déposé le {date}", "submitted on {date}"], verifieLe: ["Décision de la section le {date}", "Section decision on {date}"],
    voir: ["Voir le justificatif", "View the proof"], copiePdf: ["Télécharger la copie PDF", "Download PDF copy"], motif: ["Motif", "Reason"],
    "statuts.DEPOSE": ["À vérifier", "To check"], "statuts.VERIFIE": ["Vérifié", "Checked"], "statuts.NON_CONFORME": ["Non conforme", "Not compliant"],
    introSection: ["Bordereaux déposés par les étudiants de vos sections. Ouvrez le justificatif, puis marquez-le vérifié ou non conforme (motif obligatoire). Rien n'est validé automatiquement.", "Payment slips submitted by students of your sections. Open the proof, then mark it checked or not compliant (reason required). Nothing is approved automatically."],
    tous: ["Tous", "All"], aucunSection: ["Aucun bordereau ne correspond à ces critères.", "No payment slip matches these criteria."],
    "filtres.promotion": ["Promotion", "Class"], "filtres.etat": ["État", "Status"], "filtres.recherche": ["Étudiant", "Student"], "filtres.rechercheAide": ["Nom, e-mail ou matricule", "Name, email or student ID"], "filtres.appliquer": ["Filtrer", "Filter"],
    marquerVerifie: ["Marquer vérifié", "Mark as checked"], verifieOk: ["Bordereau marqué vérifié ; l'étudiant est averti.", "Slip marked as checked; the student has been notified."],
    declarerNonConforme: ["Déclarer non conforme", "Mark as not compliant"], confirmerNonConforme: ["Confirmer : non conforme", "Confirm: not compliant"],
    nonConformeOk: ["Bordereau déclaré non conforme ; l'étudiant est averti et peut déposer un nouveau justificatif.", "Slip marked as not compliant; the student has been notified and can submit a new proof."],
    nonConformeAide: ["L'étudiant verra le motif et pourra déposer un nouveau justificatif. L'ancienne version reste conservée.", "The student will see the reason and can submit a new proof. The previous version is kept."],
    precision: ["Précision (facultative, obligatoire pour « Autre motif »)", "Details (optional, required for “Other reason”)"],
    "motifs.illisible": ["Justificatif illisible", "Unreadable proof"], "motifs.date_absente": ["Date de paiement absente ou différente", "Payment date missing or different"],
    "motifs.mauvais_type": ["Ne correspond pas au type de frais", "Does not match the fee type"], "motifs.montant_incoherent": ["Montant incohérent", "Inconsistent amount"],
    "motifs.doublon": ["Bordereau déjà déposé", "Slip already submitted"], "motifs.autre": ["Autre motif", "Other reason"],
    "depot.photo": ["Prendre une photo", "Take a photo"], "depot.importer": ["Importer un fichier", "Upload a file"], "depot.preparation": ["Préparation de l'image…", "Preparing the image…"],
    "depot.apercu": ["Aperçu du justificatif", "Proof preview"], "depot.sourcePhoto": ["photo prise dans l'application", "photo taken in the app"], "depot.sourceImport": ["fichier importé", "uploaded file"],
    "depot.formats": ["Photo (JPEG, PNG) ou PDF, 4 Mo au plus. Les photos sont automatiquement allégées avant l'envoi.", "Photo (JPEG, PNG) or PDF, 4 MB max. Photos are automatically reduced before sending."],
    "depot.type": ["Type de frais", "Fee type"], "depot.choisir": ["— Choisir —", "— Choose —"], "depot.libelleAutre": ["Précisez les frais", "Specify the fee"],
    "depot.date": ["Date de paiement", "Payment date"], "depot.reference": ["Référence (facultatif)", "Reference (optional)"], "depot.montant": ["Montant (facultatif)", "Amount (optional)"],
    "depot.montantExemple": ["ex. 150 USD", "e.g. 150 USD"], "depot.banque": ["Banque (facultatif)", "Bank (optional)"],
    "depot.bouton": ["Déposer le bordereau", "Submit the slip"], "depot.boutonRemplacer": ["Déposer ce nouveau justificatif", "Submit this new proof"],
    "depot.depose": ["Bordereau déposé : la section va le vérifier.", "Slip submitted: your section will check it."], "depot.remplace": ["Nouveau justificatif déposé ; l'ancien reste dans l'historique.", "New proof submitted; the previous one stays in the history."],
  }),
  ["notifications.bordereau_verifie", "Votre bordereau « {type} » a été vérifié par la section.", "Your payment slip “{type}” has been checked by your section."],
  ["notifications.bordereau_non_conforme", "Votre bordereau « {type} » est non conforme. Consultez le motif et déposez un nouveau justificatif.", "Your payment slip “{type}” is not compliant. See the reason and submit a new proof."],
  ["erreurs.date_invalide", "Date invalide.", "Invalid date."], ["erreurs.date_future", "La date de paiement ne peut pas être dans le futur.", "The payment date cannot be in the future."],
  ["erreurs.bordereau_verifie", "Ce bordereau est déjà vérifié : il ne peut plus être remplacé.", "This slip has already been checked and can no longer be replaced."],
  ["erreurs.type_frais_invalide", "Choisissez un type de frais.", "Choose a fee type."], ["erreurs.libelle_autre_requis", "Précisez de quels frais il s'agit.", "Specify which fee this is."],
  ["erreurs.motif_requis", "Choisissez un motif (et précisez-le pour « Autre motif »).", "Choose a reason (and give details for “Other reason”)."],
  ["erreurs.deja_verifie", "Ce bordereau a déjà été traité.", "This slip has already been processed."], ["erreurs.annee_absente", "Aucune année académique active.", "No active academic year."],
];
module.exports.push(
  ["bordereaux.champ.date", "Date de paiement", "Payment date"], ["bordereaux.champ.reference", "Référence", "Reference"],
  ["bordereaux.champ.montant", "Montant", "Amount"], ["bordereaux.champ.banque", "Banque", "Bank"],
);
module.exports.push(
  ["bordereaux.depot.lireAuto", "Lire automatiquement", "Read automatically"], ["bordereaux.depot.lectureEnCours", "Lecture en cours…", "Reading…"],
  ["bordereaux.depot.lectureOk", "Champs proposés par la lecture automatique : vérifiez-les et corrigez-les si besoin avant d'enregistrer.", "Fields suggested by automatic reading: check and correct them if needed before saving."],
  ["bordereaux.depot.lectureVide", "Aucune information n'a pu être lue sur cette photo : remplissez les champs vous-même.", "No information could be read from this photo: please fill in the fields yourself."],
  ["erreurs.lecture_impossible", "La lecture automatique n'est pas possible pour ce fichier : remplissez les champs vous-même.", "Automatic reading is not possible for this file: please fill in the fields yourself."],
);
module.exports.push(
  ["bordereaux.traceCorrigee", "Lecture automatique utilisée ; champs corrigés par l'étudiant : {champs}.", "Automatic reading used; fields corrected by the student: {champs}."],
  ["bordereaux.traceIdentique", "Lecture automatique utilisée ; aucun champ corrigé par l'étudiant.", "Automatic reading used; no field corrected by the student."],
);
