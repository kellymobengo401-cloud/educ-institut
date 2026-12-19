-- ============================================================================
-- M3 : comptes, activation par code, renouvellement annuel, e-mails (docs/06)
--
-- Structure uniquement (aucune donnée transformée). Garde-fou : les tables de
-- comptes doivent être VIDES (elles le sont : 0 utilisateur au 19/12/2026), car
-- les statuts de compte et de rattachement changent de type.
-- Invitation et JetonReinitialisation (vides) sont remplacées par JetonUtilisateur.
-- ============================================================================
DO $$
BEGIN
  IF (SELECT count(*) FROM "Utilisateur") + (SELECT count(*) FROM "RattachementSection")
     + (SELECT count(*) FROM "Invitation") + (SELECT count(*) FROM "JetonReinitialisation") > 0 THEN
    RAISE EXCEPTION 'M3 interrompue : des comptes existent déjà, une migration de données dédiée est nécessaire.';
  END IF;
END $$;

-- CreateEnum
CREATE TYPE "StatutRattachement" AS ENUM ('EN_ATTENTE', 'EN_VERIFICATION', 'CORRECTION_DEMANDEE', 'APPROUVE', 'ACTIF', 'REJETE', 'RENOUVELLEMENT_DEMANDE', 'EXPIRE', 'SUSPENDU');

-- CreateEnum
CREATE TYPE "OrigineDemande" AS ENUM ('INSCRIPTION_EN_LIGNE', 'CREEE_PAR_SECTION', 'CREEE_PAR_SECRETARIAT');

-- CreateEnum
CREATE TYPE "TypeDemande" AS ENUM ('INSCRIPTION', 'RENOUVELLEMENT');

-- CreateEnum
CREATE TYPE "DecisionRattachementType" AS ENUM ('PRISE_EN_CHARGE', 'APPROUVE', 'REJETE', 'CORRECTION_DEMANDEE', 'CORRIGEE_PAR_DEMANDEUR', 'ACTIVE', 'EXPIRE', 'SUSPENDU', 'REACTIVE');

-- CreateEnum
CREATE TYPE "ObjetCode" AS ENUM ('ACTIVATION', 'RENOUVELLEMENT');

-- CreateEnum
CREATE TYPE "ObjetJeton" AS ENUM ('CREATION_MOT_DE_PASSE', 'REINITIALISATION_MOT_DE_PASSE', 'CORRECTION_DEMANDE');

-- CreateEnum
CREATE TYPE "StatutEnvoiEmail" AS ENUM ('EN_ATTENTE', 'ACCEPTE', 'DELIVRE', 'A_REESSAYER', 'ECHEC', 'DEV_FICHIER');

-- CreateEnum
CREATE TYPE "ModeleEmail" AS ENUM ('ACCUSE_RECEPTION', 'ACTIVATION', 'REJET', 'CORRECTION_DEMANDEE', 'RATTACHEMENT_APPROUVE', 'RAPPEL_RENOUVELLEMENT', 'RENOUVELLEMENT_CONFIRME', 'REINITIALISATION_MOT_DE_PASSE', 'ANNONCE_URGENTE');

-- AlterEnum
ALTER TYPE "Role" ADD VALUE 'SECRETARIAT_ACADEMIQUE';

-- AlterEnum
BEGIN;
CREATE TYPE "StatutCompte_new" AS ENUM ('DEMANDE', 'ACTIF', 'SUSPENDU', 'ARCHIVE');
ALTER TABLE "public"."Utilisateur" ALTER COLUMN "statut" DROP DEFAULT;
ALTER TABLE "Utilisateur" ALTER COLUMN "statut" TYPE "StatutCompte_new" USING ("statut"::text::"StatutCompte_new");
ALTER TYPE "StatutCompte" RENAME TO "StatutCompte_old";
ALTER TYPE "StatutCompte_new" RENAME TO "StatutCompte";
DROP TYPE "public"."StatutCompte_old";
ALTER TABLE "Utilisateur" ALTER COLUMN "statut" SET DEFAULT 'DEMANDE';
COMMIT;

-- DropForeignKey
ALTER TABLE "Invitation" DROP CONSTRAINT "Invitation_utilisateurId_fkey";

-- DropForeignKey
ALTER TABLE "JetonReinitialisation" DROP CONSTRAINT "JetonReinitialisation_utilisateurId_fkey";

-- AlterTable
ALTER TABLE "RattachementSection" ADD COLUMN     "demandeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "motif" TEXT,
ADD COLUMN     "origine" "OrigineDemande" NOT NULL DEFAULT 'INSCRIPTION_EN_LIGNE',
ADD COLUMN     "principal" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "principalPour" TEXT,
ADD COLUMN     "valideDepuis" TIMESTAMP(3),
ADD COLUMN     "valideJusquau" TIMESTAMP(3),
DROP COLUMN "statut",
ADD COLUMN     "statut" "StatutRattachement" NOT NULL DEFAULT 'EN_ATTENTE';

-- AlterTable
ALTER TABLE "Utilisateur" ADD COLUMN     "activeLe" TIMESTAMP(3),
ADD COLUMN     "creeParId" TEXT,
ADD COLUMN     "numeroDemande" TEXT,
ADD COLUMN     "origine" "OrigineDemande" NOT NULL DEFAULT 'INSCRIPTION_EN_LIGNE',
ALTER COLUMN "statut" SET DEFAULT 'DEMANDE';

-- DropTable
DROP TABLE "Invitation";

-- DropTable
DROP TABLE "JetonReinitialisation";

-- CreateTable
CREATE TABLE "JetonUtilisateur" (
    "id" TEXT NOT NULL,
    "utilisateurId" TEXT NOT NULL,
    "objet" "ObjetJeton" NOT NULL,
    "jetonHash" TEXT NOT NULL,
    "expireLe" TIMESTAMP(3) NOT NULL,
    "utiliseLe" TIMESTAMP(3),
    "creeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "JetonUtilisateur_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CodeActivation" (
    "id" TEXT NOT NULL,
    "utilisateurId" TEXT NOT NULL,
    "objet" "ObjetCode" NOT NULL,
    "codeHmac" TEXT NOT NULL,
    "expireLe" TIMESTAMP(3) NOT NULL,
    "essais" INTEGER NOT NULL DEFAULT 0,
    "utiliseLe" TIMESTAMP(3),
    "invalideLe" TIMESTAMP(3),
    "actifPour" TEXT,
    "creeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CodeActivation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DecisionRattachement" (
    "id" TEXT NOT NULL,
    "rattachementId" TEXT NOT NULL,
    "type" "TypeDemande" NOT NULL,
    "decision" "DecisionRattachementType" NOT NULL,
    "motif" TEXT,
    "acteurId" TEXT,
    "periodeDebut" TIMESTAMP(3),
    "periodeFin" TIMESTAMP(3),
    "creeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DecisionRattachement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RappelEnvoye" (
    "id" TEXT NOT NULL,
    "rattachementId" TEXT NOT NULL,
    "echeance" TIMESTAMP(3) NOT NULL,
    "palierJours" INTEGER NOT NULL,
    "envoyeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RappelEnvoye_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EnvoiEmail" (
    "id" TEXT NOT NULL,
    "modele" "ModeleEmail" NOT NULL,
    "langue" TEXT NOT NULL DEFAULT 'fr',
    "destinataire" TEXT NOT NULL,
    "nomDestinataire" TEXT,
    "utilisateurId" TEXT,
    "sectionId" TEXT,
    "codeActivationId" TEXT,
    "contenuChiffre" TEXT,
    "statut" "StatutEnvoiEmail" NOT NULL DEFAULT 'EN_ATTENTE',
    "essais" INTEGER NOT NULL DEFAULT 0,
    "prochainEssaiLe" TIMESTAMP(3),
    "brevoMessageId" TEXT,
    "derniereErreur" TEXT,
    "cleUnicite" TEXT NOT NULL,
    "creeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "accepteLe" TIMESTAMP(3),
    "delivreLe" TIMESTAMP(3),
    "echecLe" TIMESTAMP(3),

    CONSTRAINT "EnvoiEmail_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EvenementEmail" (
    "id" TEXT NOT NULL,
    "envoiId" TEXT,
    "brevoMessageId" TEXT,
    "evenement" TEXT NOT NULL,
    "details" JSONB,
    "recuLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EvenementEmail_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TentativeLimitee" (
    "id" TEXT NOT NULL,
    "cle" TEXT NOT NULL,
    "creeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TentativeLimitee_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "JetonUtilisateur_jetonHash_key" ON "JetonUtilisateur"("jetonHash");

-- CreateIndex
CREATE INDEX "JetonUtilisateur_utilisateurId_objet_idx" ON "JetonUtilisateur"("utilisateurId", "objet");

-- CreateIndex
CREATE UNIQUE INDEX "CodeActivation_actifPour_key" ON "CodeActivation"("actifPour");

-- CreateIndex
CREATE INDEX "CodeActivation_utilisateurId_creeLe_idx" ON "CodeActivation"("utilisateurId", "creeLe");

-- CreateIndex
CREATE INDEX "DecisionRattachement_rattachementId_creeLe_idx" ON "DecisionRattachement"("rattachementId", "creeLe");

-- CreateIndex
CREATE UNIQUE INDEX "RappelEnvoye_rattachementId_echeance_palierJours_key" ON "RappelEnvoye"("rattachementId", "echeance", "palierJours");

-- CreateIndex
CREATE UNIQUE INDEX "EnvoiEmail_brevoMessageId_key" ON "EnvoiEmail"("brevoMessageId");

-- CreateIndex
CREATE UNIQUE INDEX "EnvoiEmail_cleUnicite_key" ON "EnvoiEmail"("cleUnicite");

-- CreateIndex
CREATE INDEX "EnvoiEmail_statut_prochainEssaiLe_idx" ON "EnvoiEmail"("statut", "prochainEssaiLe");

-- CreateIndex
CREATE INDEX "EnvoiEmail_sectionId_statut_idx" ON "EnvoiEmail"("sectionId", "statut");

-- CreateIndex
CREATE INDEX "EvenementEmail_brevoMessageId_idx" ON "EvenementEmail"("brevoMessageId");

-- CreateIndex
CREATE INDEX "TentativeLimitee_cle_creeLe_idx" ON "TentativeLimitee"("cle", "creeLe");

-- CreateIndex
CREATE UNIQUE INDEX "RattachementSection_principalPour_key" ON "RattachementSection"("principalPour");

-- CreateIndex
CREATE INDEX "RattachementSection_sectionId_statut_idx" ON "RattachementSection"("sectionId", "statut");

-- CreateIndex
CREATE INDEX "RattachementSection_statut_valideJusquau_idx" ON "RattachementSection"("statut", "valideJusquau");

-- CreateIndex
CREATE UNIQUE INDEX "Utilisateur_numeroDemande_key" ON "Utilisateur"("numeroDemande");

-- AddForeignKey
ALTER TABLE "JetonUtilisateur" ADD CONSTRAINT "JetonUtilisateur_utilisateurId_fkey" FOREIGN KEY ("utilisateurId") REFERENCES "Utilisateur"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CodeActivation" ADD CONSTRAINT "CodeActivation_utilisateurId_fkey" FOREIGN KEY ("utilisateurId") REFERENCES "Utilisateur"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DecisionRattachement" ADD CONSTRAINT "DecisionRattachement_rattachementId_fkey" FOREIGN KEY ("rattachementId") REFERENCES "RattachementSection"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RappelEnvoye" ADD CONSTRAINT "RappelEnvoye_rattachementId_fkey" FOREIGN KEY ("rattachementId") REFERENCES "RattachementSection"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EnvoiEmail" ADD CONSTRAINT "EnvoiEmail_utilisateurId_fkey" FOREIGN KEY ("utilisateurId") REFERENCES "Utilisateur"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EnvoiEmail" ADD CONSTRAINT "EnvoiEmail_codeActivationId_fkey" FOREIGN KEY ("codeActivationId") REFERENCES "CodeActivation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EvenementEmail" ADD CONSTRAINT "EvenementEmail_envoiId_fkey" FOREIGN KEY ("envoiId") REFERENCES "EnvoiEmail"("id") ON DELETE SET NULL ON UPDATE CASCADE;

