-- ============================================================================
-- M4 : circuit de validation des publications (docs/07 §7 et §8)
-- La table "Publication" est COMPLÉTÉE (pas recréée). Garde-fou : elle doit être
-- vide, car "portee" est remplacée par la table de destinataires PublicationCible.
-- ============================================================================
DO $$
BEGIN
  IF (SELECT count(*) FROM "Publication") > 0 THEN
    RAISE EXCEPTION 'M4 interrompue : des publications existent, une migration de données dédiée est nécessaire.';
  END IF;
END $$;

-- CreateEnum
CREATE TYPE "StatutPublication" AS ENUM ('BROUILLON', 'SOUMISE', 'EN_EXAMEN', 'CORRECTIONS_DEMANDEES', 'APPROUVEE_A_PUBLIER', 'PROGRAMMEE', 'REJETEE', 'PUBLIEE', 'RETIREE');

-- CreateEnum
CREATE TYPE "OriginePublication" AS ENUM ('SECRETARIAT', 'SECTION');

-- CreateEnum
CREATE TYPE "CategoriePublication" AS ENUM ('CALENDRIER_ACADEMIQUE', 'INSCRIPTIONS', 'DIRECTIVE', 'PROGRAMME_OFFICIEL', 'EXAMENS', 'RESULTATS', 'ADMINISTRATIF', 'AUTRE');

-- CreateEnum
CREATE TYPE "PublicCible" AS ENUM ('TOUS', 'ETUDIANTS', 'ENSEIGNANTS', 'RESPONSABLES');

-- CreateEnum
CREATE TYPE "DecisionPublicationType" AS ENUM ('SOUMISE', 'PRISE_EN_EXAMEN', 'APPROUVEE', 'REJETEE', 'CORRECTIONS_DEMANDEES', 'PROGRAMMEE', 'PROGRAMMATION_ANNULEE', 'PUBLIEE', 'RETIREE');

-- AlterTable
ALTER TABLE "Publication" DROP COLUMN "portee",
DROP COLUMN "promotionId",
DROP COLUMN "publieLe",
ADD COLUMN     "approuveeLe" TIMESTAMP(3),
ADD COLUMN     "categorie" "CategoriePublication" NOT NULL DEFAULT 'AUTRE',
ADD COLUMN     "creeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "majLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "origine" "OriginePublication" NOT NULL,
ADD COLUMN     "programmeeLe" TIMESTAMP(3),
ADD COLUMN     "publieeLe" TIMESTAMP(3),
ADD COLUMN     "soumiseLe" TIMESTAMP(3),
ADD COLUMN     "statut" "StatutPublication" NOT NULL DEFAULT 'BROUILLON',
ADD COLUMN     "urgente" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "versionApprouvee" INTEGER,
ADD COLUMN     "versionCourante" INTEGER NOT NULL DEFAULT 1;

-- DropEnum
DROP TYPE "PorteePublication";

-- CreateTable
CREATE TABLE "PublicationCible" (
    "id" TEXT NOT NULL,
    "publicationId" TEXT NOT NULL,
    "sectionId" TEXT,
    "promotionId" TEXT,
    "public" "PublicCible" NOT NULL DEFAULT 'TOUS',

    CONSTRAINT "PublicationCible_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PublicationVersion" (
    "id" TEXT NOT NULL,
    "publicationId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "titre" TEXT NOT NULL,
    "contenu" TEXT NOT NULL,
    "soumiseParId" TEXT NOT NULL,
    "soumiseLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PublicationVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DecisionPublication" (
    "id" TEXT NOT NULL,
    "publicationId" TEXT NOT NULL,
    "version" INTEGER,
    "decision" "DecisionPublicationType" NOT NULL,
    "motif" TEXT,
    "acteurId" TEXT NOT NULL,
    "creeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DecisionPublication_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PublicationCible_sectionId_public_idx" ON "PublicationCible"("sectionId", "public");

-- CreateIndex
CREATE UNIQUE INDEX "PublicationVersion_publicationId_version_key" ON "PublicationVersion"("publicationId", "version");

-- CreateIndex
CREATE INDEX "DecisionPublication_publicationId_creeLe_idx" ON "DecisionPublication"("publicationId", "creeLe");

-- CreateIndex
CREATE INDEX "Publication_statut_programmeeLe_idx" ON "Publication"("statut", "programmeeLe");

-- CreateIndex
CREATE INDEX "Publication_sectionId_statut_idx" ON "Publication"("sectionId", "statut");

-- AddForeignKey
ALTER TABLE "PublicationCible" ADD CONSTRAINT "PublicationCible_publicationId_fkey" FOREIGN KEY ("publicationId") REFERENCES "Publication"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PublicationVersion" ADD CONSTRAINT "PublicationVersion_publicationId_fkey" FOREIGN KEY ("publicationId") REFERENCES "Publication"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DecisionPublication" ADD CONSTRAINT "DecisionPublication_publicationId_fkey" FOREIGN KEY ("publicationId") REFERENCES "Publication"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

