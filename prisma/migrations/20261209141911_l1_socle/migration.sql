-- CreateEnum
CREATE TYPE "Role" AS ENUM ('PLATEFORME', 'ADMIN_ETABLISSEMENT', 'SECTION_RESPONSABLE', 'SECTION_DELEGUE', 'ENSEIGNANT', 'ETUDIANT');

-- CreateEnum
CREATE TYPE "StatutCompte" AS ENUM ('EN_ATTENTE', 'ACTIF', 'REFUSE', 'SUSPENDU');

-- CreateEnum
CREATE TYPE "StatutEtablissement" AS ENUM ('EN_PREPARATION', 'ACTIF', 'SUSPENDU');

-- CreateEnum
CREATE TYPE "GroupePermission" AS ENUM ('COMPTES', 'REFERENTIEL', 'SUPPORTS', 'PUBLICATIONS', 'NOTES', 'BORDEREAUX');

-- CreateEnum
CREATE TYPE "StatutDecision" AS ENUM ('EN_ATTENTE', 'ACCEPTE', 'REFUSE');

-- CreateEnum
CREATE TYPE "TypeActivite" AS ENUM ('EXERCICE', 'INTERROGATION');

-- CreateEnum
CREATE TYPE "StatutActivite" AS ENUM ('BROUILLON', 'PUBLIEE', 'CLOTUREE');

-- CreateEnum
CREATE TYPE "TypeQuestion" AS ENUM ('QCM', 'VRAI_FAUX', 'COURTE', 'DEVELOPPEE', 'MANUELLE');

-- CreateEnum
CREATE TYPE "RegleResultats" AS ENUM ('IMMEDIAT', 'APRES_CLOTURE', 'MASQUE');

-- CreateEnum
CREATE TYPE "StatutCorrection" AS ENUM ('AUTOMATIQUE', 'A_CORRIGER', 'CORRIGEE');

-- CreateEnum
CREATE TYPE "StatutFeuille" AS ENUM ('BROUILLON', 'EN_ATTENTE_VALIDATION', 'A_CORRIGER', 'VALIDEE', 'RECTIFICATION_DEMANDEE', 'EN_RECTIFICATION');

-- CreateEnum
CREATE TYPE "TypePublication" AS ENUM ('COMMUNIQUE', 'ANNONCE', 'AFFICHE', 'AVIS');

-- CreateEnum
CREATE TYPE "PorteePublication" AS ENUM ('ETABLISSEMENT', 'SECTION', 'PROMOTION');

-- CreateEnum
CREATE TYPE "StatutBordereau" AS ENUM ('DEPOSE', 'VERIFIE', 'NON_CONFORME');

-- CreateEnum
CREATE TYPE "SourceBordereau" AS ENUM ('CAMERA_APPLI', 'IMPORT');

-- CreateEnum
CREATE TYPE "PerimetreAssistance" AS ENUM ('SECTION', 'CONFIGURATION_ETABLISSEMENT');

-- CreateEnum
CREATE TYPE "StatutAssistance" AS ENUM ('DEMANDE', 'AUTORISE', 'REFUSE', 'REVOQUE', 'EXPIRE');

-- CreateTable
CREATE TABLE "Etablissement" (
    "id" TEXT NOT NULL,
    "nom" TEXT NOT NULL,
    "sigle" TEXT NOT NULL,
    "prefixeCode" TEXT NOT NULL,
    "ville" TEXT,
    "pays" TEXT NOT NULL DEFAULT 'RDC',
    "statut" "StatutEtablissement" NOT NULL DEFAULT 'EN_PREPARATION',
    "creeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Etablissement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Section" (
    "id" TEXT NOT NULL,
    "etablissementId" TEXT NOT NULL,
    "nom" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "actif" BOOLEAN NOT NULL DEFAULT true,
    "creeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Section_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AnneeAcademique" (
    "id" TEXT NOT NULL,
    "etablissementId" TEXT NOT NULL,
    "libelle" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "AnneeAcademique_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ModelePromotion" (
    "id" TEXT NOT NULL,
    "etablissementId" TEXT NOT NULL,
    "libelle" TEXT NOT NULL,
    "ordre" INTEGER NOT NULL,

    CONSTRAINT "ModelePromotion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Promotion" (
    "id" TEXT NOT NULL,
    "etablissementId" TEXT NOT NULL,
    "sectionId" TEXT NOT NULL,
    "libelle" TEXT NOT NULL,
    "ordre" INTEGER NOT NULL,
    "actif" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "Promotion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Matiere" (
    "id" TEXT NOT NULL,
    "etablissementId" TEXT NOT NULL,
    "sectionId" TEXT NOT NULL,
    "intitule" TEXT NOT NULL,
    "code" TEXT,
    "actif" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "Matiere_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Cours" (
    "id" TEXT NOT NULL,
    "etablissementId" TEXT NOT NULL,
    "sectionId" TEXT NOT NULL,
    "matiereId" TEXT NOT NULL,
    "promotionId" TEXT NOT NULL,
    "anneeId" TEXT NOT NULL,
    "semestre" INTEGER NOT NULL,

    CONSTRAINT "Cours_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Utilisateur" (
    "id" TEXT NOT NULL,
    "etablissementId" TEXT,
    "role" "Role" NOT NULL,
    "statut" "StatutCompte" NOT NULL DEFAULT 'EN_ATTENTE',
    "motifStatut" TEXT,
    "email" TEXT NOT NULL,
    "telephone" TEXT,
    "nom" TEXT NOT NULL,
    "postnom" TEXT,
    "prenom" TEXT NOT NULL,
    "motDePasseHash" TEXT,
    "langue" TEXT NOT NULL DEFAULT 'fr',
    "creeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "archiveLe" TIMESTAMP(3),

    CONSTRAINT "Utilisateur_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Session" (
    "id" TEXT NOT NULL,
    "utilisateurId" TEXT NOT NULL,
    "jetonHash" TEXT NOT NULL,
    "expireLe" TIMESTAMP(3) NOT NULL,
    "creeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ip" TEXT,
    "agent" TEXT,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JetonReinitialisation" (
    "id" TEXT NOT NULL,
    "utilisateurId" TEXT NOT NULL,
    "jetonHash" TEXT NOT NULL,
    "expireLe" TIMESTAMP(3) NOT NULL,
    "utiliseLe" TIMESTAMP(3),

    CONSTRAINT "JetonReinitialisation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Invitation" (
    "id" TEXT NOT NULL,
    "utilisateurId" TEXT NOT NULL,
    "jetonHash" TEXT NOT NULL,
    "expireLe" TIMESTAMP(3) NOT NULL,
    "accepteeLe" TIMESTAMP(3),

    CONSTRAINT "Invitation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PermissionDelegue" (
    "id" TEXT NOT NULL,
    "utilisateurId" TEXT NOT NULL,
    "sectionId" TEXT NOT NULL,
    "groupe" "GroupePermission" NOT NULL,
    "accordeParId" TEXT NOT NULL,
    "accordeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PermissionDelegue_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProfilEtudiant" (
    "utilisateurId" TEXT NOT NULL,
    "etablissementId" TEXT NOT NULL,
    "sectionId" TEXT NOT NULL,
    "promotionId" TEXT NOT NULL,
    "matricule" TEXT,

    CONSTRAINT "ProfilEtudiant_pkey" PRIMARY KEY ("utilisateurId")
);

-- CreateTable
CREATE TABLE "ProfilEnseignant" (
    "utilisateurId" TEXT NOT NULL,
    "etablissementId" TEXT NOT NULL,
    "fonctionAcademique" TEXT NOT NULL,

    CONSTRAINT "ProfilEnseignant_pkey" PRIMARY KEY ("utilisateurId")
);

-- CreateTable
CREATE TABLE "RattachementSection" (
    "id" TEXT NOT NULL,
    "utilisateurId" TEXT NOT NULL,
    "sectionId" TEXT NOT NULL,
    "statut" "StatutDecision" NOT NULL DEFAULT 'EN_ATTENTE',
    "peutPublierCommuniques" BOOLEAN NOT NULL DEFAULT false,
    "decideParId" TEXT,
    "decideLe" TIMESTAMP(3),

    CONSTRAINT "RattachementSection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DemandeAffectation" (
    "id" TEXT NOT NULL,
    "enseignantId" TEXT NOT NULL,
    "sectionId" TEXT NOT NULL,
    "matiereId" TEXT NOT NULL,
    "promotionId" TEXT NOT NULL,
    "statut" "StatutDecision" NOT NULL DEFAULT 'EN_ATTENTE',

    CONSTRAINT "DemandeAffectation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AffectationEnseignant" (
    "id" TEXT NOT NULL,
    "coursId" TEXT NOT NULL,
    "enseignantId" TEXT NOT NULL,
    "confirmeParId" TEXT NOT NULL,
    "confirmeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AffectationEnseignant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChangementSection" (
    "id" TEXT NOT NULL,
    "etudiantId" TEXT NOT NULL,
    "sectionDepartId" TEXT NOT NULL,
    "sectionAccueilId" TEXT NOT NULL,
    "promotionAccueilId" TEXT NOT NULL,
    "accordDepart" "StatutDecision" NOT NULL DEFAULT 'EN_ATTENTE',
    "accordAccueil" "StatutDecision" NOT NULL DEFAULT 'EN_ATTENTE',
    "creeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChangementSection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Fichier" (
    "id" TEXT NOT NULL,
    "etablissementId" TEXT NOT NULL,
    "sectionId" TEXT,
    "cleStockage" TEXT NOT NULL,
    "nomOriginal" TEXT NOT NULL,
    "typeMime" TEXT NOT NULL,
    "taille" INTEGER NOT NULL,
    "empreinteSha256" TEXT NOT NULL,
    "televerseParId" TEXT NOT NULL,
    "televerseLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Fichier_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Support" (
    "id" TEXT NOT NULL,
    "etablissementId" TEXT NOT NULL,
    "sectionId" TEXT NOT NULL,
    "coursId" TEXT NOT NULL,
    "titre" TEXT NOT NULL,
    "description" TEXT,
    "fichierId" TEXT NOT NULL,
    "auteurId" TEXT NOT NULL,
    "publieLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "archiveLe" TIMESTAMP(3),

    CONSTRAINT "Support_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Activite" (
    "id" TEXT NOT NULL,
    "etablissementId" TEXT NOT NULL,
    "sectionId" TEXT NOT NULL,
    "coursId" TEXT NOT NULL,
    "type" "TypeActivite" NOT NULL,
    "titre" TEXT NOT NULL,
    "description" TEXT,
    "dureeMinutes" INTEGER,
    "ouvreLe" TIMESTAMP(3),
    "fermeLe" TIMESTAMP(3),
    "regleResultats" "RegleResultats" NOT NULL DEFAULT 'IMMEDIAT',
    "statut" "StatutActivite" NOT NULL DEFAULT 'BROUILLON',
    "supportSourceId" TEXT,
    "auteurId" TEXT NOT NULL,

    CONSTRAINT "Activite_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Question" (
    "id" TEXT NOT NULL,
    "activiteId" TEXT NOT NULL,
    "type" "TypeQuestion" NOT NULL,
    "enonce" TEXT NOT NULL,
    "points" DECIMAL(6,2) NOT NULL,
    "ordre" INTEGER NOT NULL,

    CONSTRAINT "Question_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChoixReponse" (
    "id" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "libelle" TEXT NOT NULL,
    "correct" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "ChoixReponse_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReponseAcceptee" (
    "id" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "valeur" TEXT NOT NULL,
    "sensibleCasse" BOOLEAN NOT NULL DEFAULT false,
    "sensibleAccents" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "ReponseAcceptee_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Tentative" (
    "id" TEXT NOT NULL,
    "activiteId" TEXT NOT NULL,
    "etudiantId" TEXT NOT NULL,
    "debutLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "soumiseLe" TIMESTAMP(3),
    "scoreAuto" DECIMAL(6,2),
    "scoreFinal" DECIMAL(6,2),
    "statutCorrection" "StatutCorrection" NOT NULL DEFAULT 'AUTOMATIQUE',

    CONSTRAINT "Tentative_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReponseEtudiant" (
    "id" TEXT NOT NULL,
    "tentativeId" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "contenu" TEXT NOT NULL,
    "pointsAuto" DECIMAL(6,2),
    "pointsManuels" DECIMAL(6,2),
    "corrigeParId" TEXT,

    CONSTRAINT "ReponseEtudiant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FeuilleNotes" (
    "id" TEXT NOT NULL,
    "etablissementId" TEXT NOT NULL,
    "sectionId" TEXT NOT NULL,
    "coursId" TEXT NOT NULL,
    "libelleEvaluation" TEXT NOT NULL,
    "baremeMax" DECIMAL(6,2) NOT NULL,
    "statut" "StatutFeuille" NOT NULL DEFAULT 'BROUILLON',
    "enseignantId" TEXT NOT NULL,
    "creeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FeuilleNotes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Note" (
    "id" TEXT NOT NULL,
    "feuilleId" TEXT NOT NULL,
    "etudiantId" TEXT NOT NULL,
    "valeur" DECIMAL(6,2),
    "observation" TEXT,

    CONSTRAINT "Note_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NoteVersion" (
    "id" TEXT NOT NULL,
    "noteId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "valeur" DECIMAL(6,2),
    "auteurId" TEXT NOT NULL,
    "motif" TEXT,
    "creeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NoteVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HistoriqueFeuilleNotes" (
    "id" TEXT NOT NULL,
    "feuilleId" TEXT NOT NULL,
    "deStatut" "StatutFeuille",
    "versStatut" "StatutFeuille" NOT NULL,
    "acteurId" TEXT NOT NULL,
    "commentaire" TEXT,
    "creeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HistoriqueFeuilleNotes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DemandeRectification" (
    "id" TEXT NOT NULL,
    "feuilleId" TEXT NOT NULL,
    "demandeurId" TEXT NOT NULL,
    "motif" TEXT NOT NULL,
    "statut" "StatutDecision" NOT NULL DEFAULT 'EN_ATTENTE',
    "decideurId" TEXT,
    "decideLe" TIMESTAMP(3),
    "creeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DemandeRectification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Publication" (
    "id" TEXT NOT NULL,
    "etablissementId" TEXT NOT NULL,
    "sectionId" TEXT,
    "promotionId" TEXT,
    "portee" "PorteePublication" NOT NULL,
    "type" "TypePublication" NOT NULL,
    "titre" TEXT NOT NULL,
    "contenu" TEXT NOT NULL,
    "auteurId" TEXT NOT NULL,
    "publieLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Publication_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PublicationImage" (
    "publicationId" TEXT NOT NULL,
    "fichierId" TEXT NOT NULL,

    CONSTRAINT "PublicationImage_pkey" PRIMARY KEY ("publicationId","fichierId")
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" TEXT NOT NULL,
    "utilisateurId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "cleMessage" TEXT NOT NULL,
    "parametres" JSONB,
    "lien" TEXT,
    "luLe" TIMESTAMP(3),
    "creeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TypeFrais" (
    "id" TEXT NOT NULL,
    "etablissementId" TEXT NOT NULL,
    "libelle" TEXT NOT NULL,
    "actif" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "TypeFrais_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Bordereau" (
    "id" TEXT NOT NULL,
    "etablissementId" TEXT NOT NULL,
    "sectionId" TEXT NOT NULL,
    "etudiantId" TEXT NOT NULL,
    "typeFraisId" TEXT NOT NULL,
    "libelleAutre" TEXT,
    "anneeId" TEXT NOT NULL,
    "versionCourante" INTEGER NOT NULL DEFAULT 1,
    "statut" "StatutBordereau" NOT NULL DEFAULT 'DEPOSE',
    "creeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Bordereau_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BordereauVersion" (
    "id" TEXT NOT NULL,
    "bordereauId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "fichierId" TEXT NOT NULL,
    "source" "SourceBordereau" NOT NULL,
    "datePaiement" DATE NOT NULL,
    "reference" TEXT,
    "montant" TEXT,
    "banque" TEXT,
    "champsLus" JSONB,
    "champsModifies" JSONB,
    "statut" "StatutBordereau" NOT NULL DEFAULT 'DEPOSE',
    "motif" TEXT,
    "verifieParId" TEXT,
    "verifieLe" TIMESTAMP(3),
    "deposeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BordereauVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AccesAssistance" (
    "id" TEXT NOT NULL,
    "etablissementId" TEXT NOT NULL,
    "sectionId" TEXT,
    "perimetre" "PerimetreAssistance" NOT NULL,
    "modules" TEXT[],
    "motif" TEXT NOT NULL,
    "demandeurId" TEXT NOT NULL,
    "statut" "StatutAssistance" NOT NULL DEFAULT 'DEMANDE',
    "autoriseParId" TEXT,
    "debutLe" TIMESTAMP(3),
    "finLe" TIMESTAMP(3),
    "revoqueLe" TIMESTAMP(3),
    "creeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AccesAssistance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JournalAudit" (
    "id" TEXT NOT NULL,
    "etablissementId" TEXT,
    "sectionId" TEXT,
    "acteurId" TEXT,
    "accesAssistanceId" TEXT,
    "action" TEXT NOT NULL,
    "entite" TEXT NOT NULL,
    "entiteId" TEXT,
    "avant" JSONB,
    "apres" JSONB,
    "ip" TEXT,
    "creeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "JournalAudit_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Etablissement_sigle_key" ON "Etablissement"("sigle");

-- CreateIndex
CREATE UNIQUE INDEX "Etablissement_prefixeCode_key" ON "Etablissement"("prefixeCode");

-- CreateIndex
CREATE UNIQUE INDEX "Section_code_key" ON "Section"("code");

-- CreateIndex
CREATE INDEX "Section_etablissementId_idx" ON "Section"("etablissementId");

-- CreateIndex
CREATE UNIQUE INDEX "Section_etablissementId_nom_key" ON "Section"("etablissementId", "nom");

-- CreateIndex
CREATE UNIQUE INDEX "AnneeAcademique_etablissementId_libelle_key" ON "AnneeAcademique"("etablissementId", "libelle");

-- CreateIndex
CREATE UNIQUE INDEX "ModelePromotion_etablissementId_libelle_key" ON "ModelePromotion"("etablissementId", "libelle");

-- CreateIndex
CREATE INDEX "Promotion_etablissementId_sectionId_idx" ON "Promotion"("etablissementId", "sectionId");

-- CreateIndex
CREATE UNIQUE INDEX "Promotion_sectionId_libelle_key" ON "Promotion"("sectionId", "libelle");

-- CreateIndex
CREATE INDEX "Matiere_etablissementId_sectionId_idx" ON "Matiere"("etablissementId", "sectionId");

-- CreateIndex
CREATE UNIQUE INDEX "Matiere_sectionId_intitule_key" ON "Matiere"("sectionId", "intitule");

-- CreateIndex
CREATE INDEX "Cours_etablissementId_sectionId_idx" ON "Cours"("etablissementId", "sectionId");

-- CreateIndex
CREATE UNIQUE INDEX "Cours_matiereId_promotionId_anneeId_semestre_key" ON "Cours"("matiereId", "promotionId", "anneeId", "semestre");

-- CreateIndex
CREATE UNIQUE INDEX "Utilisateur_email_key" ON "Utilisateur"("email");

-- CreateIndex
CREATE INDEX "Utilisateur_etablissementId_role_statut_idx" ON "Utilisateur"("etablissementId", "role", "statut");

-- CreateIndex
CREATE UNIQUE INDEX "Session_jetonHash_key" ON "Session"("jetonHash");

-- CreateIndex
CREATE UNIQUE INDEX "JetonReinitialisation_jetonHash_key" ON "JetonReinitialisation"("jetonHash");

-- CreateIndex
CREATE UNIQUE INDEX "Invitation_jetonHash_key" ON "Invitation"("jetonHash");

-- CreateIndex
CREATE UNIQUE INDEX "PermissionDelegue_utilisateurId_sectionId_groupe_key" ON "PermissionDelegue"("utilisateurId", "sectionId", "groupe");

-- CreateIndex
CREATE INDEX "ProfilEtudiant_etablissementId_sectionId_promotionId_idx" ON "ProfilEtudiant"("etablissementId", "sectionId", "promotionId");

-- CreateIndex
CREATE UNIQUE INDEX "ProfilEtudiant_etablissementId_matricule_key" ON "ProfilEtudiant"("etablissementId", "matricule");

-- CreateIndex
CREATE UNIQUE INDEX "RattachementSection_utilisateurId_sectionId_key" ON "RattachementSection"("utilisateurId", "sectionId");

-- CreateIndex
CREATE UNIQUE INDEX "AffectationEnseignant_coursId_enseignantId_key" ON "AffectationEnseignant"("coursId", "enseignantId");

-- CreateIndex
CREATE UNIQUE INDEX "Fichier_cleStockage_key" ON "Fichier"("cleStockage");

-- CreateIndex
CREATE INDEX "Support_etablissementId_sectionId_coursId_idx" ON "Support"("etablissementId", "sectionId", "coursId");

-- CreateIndex
CREATE INDEX "Activite_etablissementId_sectionId_coursId_idx" ON "Activite"("etablissementId", "sectionId", "coursId");

-- CreateIndex
CREATE UNIQUE INDEX "Tentative_activiteId_etudiantId_key" ON "Tentative"("activiteId", "etudiantId");

-- CreateIndex
CREATE UNIQUE INDEX "ReponseEtudiant_tentativeId_questionId_key" ON "ReponseEtudiant"("tentativeId", "questionId");

-- CreateIndex
CREATE INDEX "FeuilleNotes_etablissementId_sectionId_statut_idx" ON "FeuilleNotes"("etablissementId", "sectionId", "statut");

-- CreateIndex
CREATE UNIQUE INDEX "Note_feuilleId_etudiantId_key" ON "Note"("feuilleId", "etudiantId");

-- CreateIndex
CREATE UNIQUE INDEX "NoteVersion_noteId_version_key" ON "NoteVersion"("noteId", "version");

-- CreateIndex
CREATE INDEX "Notification_utilisateurId_luLe_idx" ON "Notification"("utilisateurId", "luLe");

-- CreateIndex
CREATE UNIQUE INDEX "TypeFrais_etablissementId_libelle_key" ON "TypeFrais"("etablissementId", "libelle");

-- CreateIndex
CREATE INDEX "Bordereau_etablissementId_sectionId_statut_idx" ON "Bordereau"("etablissementId", "sectionId", "statut");

-- CreateIndex
CREATE INDEX "Bordereau_etudiantId_idx" ON "Bordereau"("etudiantId");

-- CreateIndex
CREATE UNIQUE INDEX "BordereauVersion_bordereauId_version_key" ON "BordereauVersion"("bordereauId", "version");

-- CreateIndex
CREATE INDEX "JournalAudit_etablissementId_sectionId_creeLe_idx" ON "JournalAudit"("etablissementId", "sectionId", "creeLe");

-- AddForeignKey
ALTER TABLE "Section" ADD CONSTRAINT "Section_etablissementId_fkey" FOREIGN KEY ("etablissementId") REFERENCES "Etablissement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnneeAcademique" ADD CONSTRAINT "AnneeAcademique_etablissementId_fkey" FOREIGN KEY ("etablissementId") REFERENCES "Etablissement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ModelePromotion" ADD CONSTRAINT "ModelePromotion_etablissementId_fkey" FOREIGN KEY ("etablissementId") REFERENCES "Etablissement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Promotion" ADD CONSTRAINT "Promotion_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "Section"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Matiere" ADD CONSTRAINT "Matiere_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "Section"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Cours" ADD CONSTRAINT "Cours_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "Section"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Cours" ADD CONSTRAINT "Cours_matiereId_fkey" FOREIGN KEY ("matiereId") REFERENCES "Matiere"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Cours" ADD CONSTRAINT "Cours_promotionId_fkey" FOREIGN KEY ("promotionId") REFERENCES "Promotion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Cours" ADD CONSTRAINT "Cours_anneeId_fkey" FOREIGN KEY ("anneeId") REFERENCES "AnneeAcademique"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Utilisateur" ADD CONSTRAINT "Utilisateur_etablissementId_fkey" FOREIGN KEY ("etablissementId") REFERENCES "Etablissement"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_utilisateurId_fkey" FOREIGN KEY ("utilisateurId") REFERENCES "Utilisateur"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JetonReinitialisation" ADD CONSTRAINT "JetonReinitialisation_utilisateurId_fkey" FOREIGN KEY ("utilisateurId") REFERENCES "Utilisateur"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invitation" ADD CONSTRAINT "Invitation_utilisateurId_fkey" FOREIGN KEY ("utilisateurId") REFERENCES "Utilisateur"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PermissionDelegue" ADD CONSTRAINT "PermissionDelegue_utilisateurId_fkey" FOREIGN KEY ("utilisateurId") REFERENCES "Utilisateur"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PermissionDelegue" ADD CONSTRAINT "PermissionDelegue_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "Section"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProfilEtudiant" ADD CONSTRAINT "ProfilEtudiant_utilisateurId_fkey" FOREIGN KEY ("utilisateurId") REFERENCES "Utilisateur"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProfilEtudiant" ADD CONSTRAINT "ProfilEtudiant_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "Section"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProfilEtudiant" ADD CONSTRAINT "ProfilEtudiant_promotionId_fkey" FOREIGN KEY ("promotionId") REFERENCES "Promotion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProfilEnseignant" ADD CONSTRAINT "ProfilEnseignant_utilisateurId_fkey" FOREIGN KEY ("utilisateurId") REFERENCES "Utilisateur"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RattachementSection" ADD CONSTRAINT "RattachementSection_utilisateurId_fkey" FOREIGN KEY ("utilisateurId") REFERENCES "Utilisateur"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RattachementSection" ADD CONSTRAINT "RattachementSection_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "Section"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DemandeAffectation" ADD CONSTRAINT "DemandeAffectation_matiereId_fkey" FOREIGN KEY ("matiereId") REFERENCES "Matiere"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DemandeAffectation" ADD CONSTRAINT "DemandeAffectation_promotionId_fkey" FOREIGN KEY ("promotionId") REFERENCES "Promotion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AffectationEnseignant" ADD CONSTRAINT "AffectationEnseignant_coursId_fkey" FOREIGN KEY ("coursId") REFERENCES "Cours"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Support" ADD CONSTRAINT "Support_coursId_fkey" FOREIGN KEY ("coursId") REFERENCES "Cours"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Support" ADD CONSTRAINT "Support_fichierId_fkey" FOREIGN KEY ("fichierId") REFERENCES "Fichier"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Activite" ADD CONSTRAINT "Activite_coursId_fkey" FOREIGN KEY ("coursId") REFERENCES "Cours"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Question" ADD CONSTRAINT "Question_activiteId_fkey" FOREIGN KEY ("activiteId") REFERENCES "Activite"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChoixReponse" ADD CONSTRAINT "ChoixReponse_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "Question"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReponseAcceptee" ADD CONSTRAINT "ReponseAcceptee_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "Question"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Tentative" ADD CONSTRAINT "Tentative_activiteId_fkey" FOREIGN KEY ("activiteId") REFERENCES "Activite"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReponseEtudiant" ADD CONSTRAINT "ReponseEtudiant_tentativeId_fkey" FOREIGN KEY ("tentativeId") REFERENCES "Tentative"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReponseEtudiant" ADD CONSTRAINT "ReponseEtudiant_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "Question"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeuilleNotes" ADD CONSTRAINT "FeuilleNotes_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "Section"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeuilleNotes" ADD CONSTRAINT "FeuilleNotes_coursId_fkey" FOREIGN KEY ("coursId") REFERENCES "Cours"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Note" ADD CONSTRAINT "Note_feuilleId_fkey" FOREIGN KEY ("feuilleId") REFERENCES "FeuilleNotes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NoteVersion" ADD CONSTRAINT "NoteVersion_noteId_fkey" FOREIGN KEY ("noteId") REFERENCES "Note"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HistoriqueFeuilleNotes" ADD CONSTRAINT "HistoriqueFeuilleNotes_feuilleId_fkey" FOREIGN KEY ("feuilleId") REFERENCES "FeuilleNotes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DemandeRectification" ADD CONSTRAINT "DemandeRectification_feuilleId_fkey" FOREIGN KEY ("feuilleId") REFERENCES "FeuilleNotes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Publication" ADD CONSTRAINT "Publication_etablissementId_fkey" FOREIGN KEY ("etablissementId") REFERENCES "Etablissement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Publication" ADD CONSTRAINT "Publication_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "Section"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PublicationImage" ADD CONSTRAINT "PublicationImage_publicationId_fkey" FOREIGN KEY ("publicationId") REFERENCES "Publication"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PublicationImage" ADD CONSTRAINT "PublicationImage_fichierId_fkey" FOREIGN KEY ("fichierId") REFERENCES "Fichier"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_utilisateurId_fkey" FOREIGN KEY ("utilisateurId") REFERENCES "Utilisateur"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TypeFrais" ADD CONSTRAINT "TypeFrais_etablissementId_fkey" FOREIGN KEY ("etablissementId") REFERENCES "Etablissement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Bordereau" ADD CONSTRAINT "Bordereau_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "Section"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Bordereau" ADD CONSTRAINT "Bordereau_typeFraisId_fkey" FOREIGN KEY ("typeFraisId") REFERENCES "TypeFrais"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Bordereau" ADD CONSTRAINT "Bordereau_anneeId_fkey" FOREIGN KEY ("anneeId") REFERENCES "AnneeAcademique"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BordereauVersion" ADD CONSTRAINT "BordereauVersion_bordereauId_fkey" FOREIGN KEY ("bordereauId") REFERENCES "Bordereau"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BordereauVersion" ADD CONSTRAINT "BordereauVersion_fichierId_fkey" FOREIGN KEY ("fichierId") REFERENCES "Fichier"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccesAssistance" ADD CONSTRAINT "AccesAssistance_etablissementId_fkey" FOREIGN KEY ("etablissementId") REFERENCES "Etablissement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
