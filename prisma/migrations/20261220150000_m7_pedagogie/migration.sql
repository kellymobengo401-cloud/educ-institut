-- M7 : espace Enseignant (cours, chapitres, supports versionnés, emploi du temps, évaluations, notes officielles). Ajouts uniquement.
-- AlterEnum

-- AlterEnum
ALTER TYPE "TypeQuestion" ADD VALUE 'CHOIX_UNIQUE';

-- AlterTable
ALTER TABLE "Activite" ADD COLUMN     "baremeMax" DECIMAL(6,2),
ADD COLUMN     "clotureeLe" TIMESTAMP(3),
ADD COLUMN     "creeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "nombreQuestions" INTEGER,
ADD COLUMN     "publieeLe" TIMESTAMP(3),
ADD COLUMN     "resultatsPubliesLe" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Cours" ADD COLUMN     "description" TEXT,
ADD COLUMN     "majLe" TIMESTAMP(3),
ADD COLUMN     "objectifs" TEXT,
ADD COLUMN     "volumeHoraire" INTEGER;

-- AlterTable
ALTER TABLE "FeuilleNotes" ADD COLUMN     "activiteId" TEXT,
ADD COLUMN     "motifRetour" TEXT,
ADD COLUMN     "soumiseLe" TIMESTAMP(3),
ADD COLUMN     "valideeLe" TIMESTAMP(3),
ADD COLUMN     "valideeParId" TEXT;

-- AlterTable
ALTER TABLE "Note" ADD COLUMN     "observationValidee" TEXT,
ADD COLUMN     "valeurValidee" DECIMAL(6,2),
ADD COLUMN     "valideeLe" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Question" ADD COLUMN     "explication" TEXT,
ADD COLUMN     "origineIA" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "valideeLe" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "ReponseEtudiant" ADD COLUMN     "observation" TEXT;

-- AlterTable
ALTER TABLE "Support" ADD COLUMN     "chapitreId" TEXT,
ADD COLUMN     "majLe" TIMESTAMP(3),
ADD COLUMN     "version" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "Tentative" ADD COLUMN     "corrigeeLe" TIMESTAMP(3),
ADD COLUMN     "corrigeeParId" TEXT,
ADD COLUMN     "observation" TEXT;

-- AlterTable
ALTER TABLE "Utilisateur" ADD COLUMN     "prefsNotifications" JSONB;

-- CreateTable
CREATE TABLE "FichierContenu" (
    "fichierId" TEXT NOT NULL,
    "donnees" BYTEA NOT NULL,

    CONSTRAINT "FichierContenu_pkey" PRIMARY KEY ("fichierId")
);

-- CreateTable
CREATE TABLE "SupportVersion" (
    "id" TEXT NOT NULL,
    "supportId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "fichierId" TEXT NOT NULL,
    "auteurId" TEXT NOT NULL,
    "creeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SupportVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChapitreCours" (
    "id" TEXT NOT NULL,
    "coursId" TEXT NOT NULL,
    "titre" TEXT NOT NULL,
    "description" TEXT,
    "ordre" INTEGER NOT NULL,
    "creeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "archiveLe" TIMESTAMP(3),

    CONSTRAINT "ChapitreCours_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InformationCours" (
    "id" TEXT NOT NULL,
    "coursId" TEXT NOT NULL,
    "auteurId" TEXT NOT NULL,
    "titre" TEXT NOT NULL,
    "contenu" TEXT NOT NULL,
    "publieLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "archiveLe" TIMESTAMP(3),

    CONSTRAINT "InformationCours_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CreneauCours" (
    "id" TEXT NOT NULL,
    "coursId" TEXT NOT NULL,
    "jour" INTEGER NOT NULL,
    "heureDebut" TEXT NOT NULL,
    "heureFin" TEXT NOT NULL,
    "salle" TEXT,
    "creeParId" TEXT NOT NULL,
    "creeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "archiveLe" TIMESTAMP(3),

    CONSTRAINT "CreneauCours_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SupportVersion_supportId_version_key" ON "SupportVersion"("supportId", "version");

-- CreateIndex
CREATE INDEX "ChapitreCours_coursId_idx" ON "ChapitreCours"("coursId");

-- CreateIndex
CREATE INDEX "InformationCours_coursId_publieLe_idx" ON "InformationCours"("coursId", "publieLe");

-- CreateIndex
CREATE INDEX "CreneauCours_coursId_idx" ON "CreneauCours"("coursId");

-- AddForeignKey
ALTER TABLE "FichierContenu" ADD CONSTRAINT "FichierContenu_fichierId_fkey" FOREIGN KEY ("fichierId") REFERENCES "Fichier"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Support" ADD CONSTRAINT "Support_chapitreId_fkey" FOREIGN KEY ("chapitreId") REFERENCES "ChapitreCours"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupportVersion" ADD CONSTRAINT "SupportVersion_supportId_fkey" FOREIGN KEY ("supportId") REFERENCES "Support"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupportVersion" ADD CONSTRAINT "SupportVersion_fichierId_fkey" FOREIGN KEY ("fichierId") REFERENCES "Fichier"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChapitreCours" ADD CONSTRAINT "ChapitreCours_coursId_fkey" FOREIGN KEY ("coursId") REFERENCES "Cours"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InformationCours" ADD CONSTRAINT "InformationCours_coursId_fkey" FOREIGN KEY ("coursId") REFERENCES "Cours"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CreneauCours" ADD CONSTRAINT "CreneauCours_coursId_fkey" FOREIGN KEY ("coursId") REFERENCES "Cours"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Fin d'attribution d'un cours (la ligne d'attribution est conservée).
ALTER TABLE "AffectationEnseignant" ADD COLUMN "retireLe" TIMESTAMP(3), ADD COLUMN "retireParId" TEXT;
