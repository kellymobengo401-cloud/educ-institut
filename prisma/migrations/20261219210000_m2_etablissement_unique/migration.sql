-- ============================================================================
-- M2 : un seul établissement, l'ISS/KIN (docs/05, docs/07 §2 et §6.1)
--
-- Étape A (données) :
--   1. Garde-fou : la migration S'ARRÊTE si DEMO-B porte autre chose que sa
--      configuration de test (utilisateur, cours, note, bordereau, publication…).
--   2. Les lignes de DEMO-B sont copiées intégralement dans "JournalAudit"
--      (valeur « avant »), puis supprimées : 4 types de frais, 2 promotions,
--      2 modèles, 1 année, 1 section. Suppression validée le 19/12/2026.
--   3. Les informations de l'ISS/KIN sont copiées dans "ParametresInstitut".
-- Étape B (structure, générée par Prisma) : retrait des colonnes "etablissementId"
--   (toutes égales à l'ISS/KIN après l'étape A), de la table "Etablissement", des
--   rôles PLATEFORME / ADMIN_ETABLISSEMENT et des accès d'assistance (tous vides).
-- "JournalAudit"."etablissementId" est CONSERVÉ pour l'historique.
-- ============================================================================

-- A.1 Garde-fou
DO $$
DECLARE n integer;
BEGIN
  SELECT
    (SELECT count(*) FROM "Utilisateur"   WHERE "etablissementId" = '8d2aae73-bdc9-41b5-b876-7edc2e7f049f') +
    (SELECT count(*) FROM "Cours"         WHERE "etablissementId" = '8d2aae73-bdc9-41b5-b876-7edc2e7f049f') +
    (SELECT count(*) FROM "Matiere"       WHERE "etablissementId" = '8d2aae73-bdc9-41b5-b876-7edc2e7f049f') +
    (SELECT count(*) FROM "Bordereau"     WHERE "etablissementId" = '8d2aae73-bdc9-41b5-b876-7edc2e7f049f') +
    (SELECT count(*) FROM "Publication"   WHERE "etablissementId" = '8d2aae73-bdc9-41b5-b876-7edc2e7f049f') +
    (SELECT count(*) FROM "ProfilEtudiant" WHERE "etablissementId" = '8d2aae73-bdc9-41b5-b876-7edc2e7f049f') +
    (SELECT count(*) FROM "FeuilleNotes"  WHERE "etablissementId" = '8d2aae73-bdc9-41b5-b876-7edc2e7f049f') +
    (SELECT count(*) FROM "Fichier"       WHERE "etablissementId" = '8d2aae73-bdc9-41b5-b876-7edc2e7f049f') +
    (SELECT count(*) FROM "AccesAssistance") +
    (SELECT count(*) FROM "Utilisateur"   WHERE "role" IN ('PLATEFORME', 'ADMIN_ETABLISSEMENT'))
  INTO n;
  IF n > 0 THEN
    RAISE EXCEPTION 'M2 interrompue : % ligne(s) utile(s) liées à DEMO-B, à un accès d''assistance ou à un rôle supprimé.', n;
  END IF;
  IF (SELECT count(*) FROM "Etablissement" WHERE "id" NOT IN ('64da051e-3f84-4f28-98cf-5c08ce784fd4', '8d2aae73-bdc9-41b5-b876-7edc2e7f049f')) > 0 THEN
    RAISE EXCEPTION 'M2 interrompue : établissement inattendu.';
  END IF;
END $$;

-- A.2 Copie au journal puis suppression des données de test DEMO-B
INSERT INTO "JournalAudit" ("id", "etablissementId", "sectionId", "acteurId", "action", "entite", "entiteId", "avant", "apres")
SELECT gen_random_uuid()::text, '8d2aae73-bdc9-41b5-b876-7edc2e7f049f', x.section_id, NULL, 'DEMO_B_SUPPRIME', x.entite, x.id,
       x.ligne || jsonb_build_object('motif', 'M2 : établissement fictif de test supprimé (décision du 19/12/2026)'), NULL
FROM (
  SELECT 'TypeFrais' entite, t."id", NULL::text section_id, to_jsonb(t) ligne FROM "TypeFrais" t WHERE t."etablissementId" = '8d2aae73-bdc9-41b5-b876-7edc2e7f049f'
  UNION ALL SELECT 'Promotion', p."id", p."sectionId", to_jsonb(p) FROM "Promotion" p WHERE p."etablissementId" = '8d2aae73-bdc9-41b5-b876-7edc2e7f049f'
  UNION ALL SELECT 'ModelePromotion', m."id", NULL, to_jsonb(m) FROM "ModelePromotion" m WHERE m."etablissementId" = '8d2aae73-bdc9-41b5-b876-7edc2e7f049f'
  UNION ALL SELECT 'AnneeAcademique', a."id", NULL, to_jsonb(a) FROM "AnneeAcademique" a WHERE a."etablissementId" = '8d2aae73-bdc9-41b5-b876-7edc2e7f049f'
  UNION ALL SELECT 'Section', s."id", s."id", to_jsonb(s) FROM "Section" s WHERE s."etablissementId" = '8d2aae73-bdc9-41b5-b876-7edc2e7f049f'
  UNION ALL SELECT 'Etablissement', e."id", NULL, to_jsonb(e) FROM "Etablissement" e WHERE e."id" = '8d2aae73-bdc9-41b5-b876-7edc2e7f049f'
) x;

DELETE FROM "TypeFrais"       WHERE "etablissementId" = '8d2aae73-bdc9-41b5-b876-7edc2e7f049f';
DELETE FROM "Promotion"       WHERE "etablissementId" = '8d2aae73-bdc9-41b5-b876-7edc2e7f049f';
DELETE FROM "ModelePromotion" WHERE "etablissementId" = '8d2aae73-bdc9-41b5-b876-7edc2e7f049f';
DELETE FROM "AnneeAcademique" WHERE "etablissementId" = '8d2aae73-bdc9-41b5-b876-7edc2e7f049f';
DELETE FROM "Section"         WHERE "etablissementId" = '8d2aae73-bdc9-41b5-b876-7edc2e7f049f';
DELETE FROM "Etablissement"   WHERE "id" = '8d2aae73-bdc9-41b5-b876-7edc2e7f049f';

-- A.3 Informations de l'ISS/KIN
-- CreateTable
CREATE TABLE "ParametresInstitut" (
    "id" TEXT NOT NULL DEFAULT 'ISSKIN',
    "nom" TEXT NOT NULL,
    "sigle" TEXT NOT NULL,
    "ville" TEXT,
    "pays" TEXT NOT NULL DEFAULT 'RDC',
    "majLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ParametresInstitut_pkey" PRIMARY KEY ("id")
);

INSERT INTO "ParametresInstitut" ("id", "nom", "sigle", "ville", "pays")
SELECT 'ISSKIN', e."nom", e."sigle", e."ville", e."pays" FROM "Etablissement" e WHERE e."id" = '64da051e-3f84-4f28-98cf-5c08ce784fd4';

INSERT INTO "JournalAudit" ("id", "etablissementId", "sectionId", "acteurId", "action", "entite", "entiteId", "avant", "apres")
SELECT gen_random_uuid()::text, e."id", NULL, NULL, 'ETABLISSEMENT_UNIQUE', 'ParametresInstitut', 'ISSKIN',
       to_jsonb(e), jsonb_build_object('nom', e."nom", 'sigle', e."sigle", 'ville', e."ville", 'pays', e."pays")
FROM "Etablissement" e WHERE e."id" = '64da051e-3f84-4f28-98cf-5c08ce784fd4';

-- ============================================================================
-- Étape B : structure
-- ============================================================================
-- AlterEnum
BEGIN;
CREATE TYPE "Role_new" AS ENUM ('SECTION_RESPONSABLE', 'SECTION_DELEGUE', 'ENSEIGNANT', 'ETUDIANT');
ALTER TABLE "Utilisateur" ALTER COLUMN "role" TYPE "Role_new" USING ("role"::text::"Role_new");
ALTER TYPE "Role" RENAME TO "Role_old";
ALTER TYPE "Role_new" RENAME TO "Role";
DROP TYPE "public"."Role_old";
COMMIT;

-- DropForeignKey
ALTER TABLE "AccesAssistance" DROP CONSTRAINT "AccesAssistance_etablissementId_fkey";

-- DropForeignKey
ALTER TABLE "AnneeAcademique" DROP CONSTRAINT "AnneeAcademique_etablissementId_fkey";

-- DropForeignKey
ALTER TABLE "ModelePromotion" DROP CONSTRAINT "ModelePromotion_etablissementId_fkey";

-- DropForeignKey
ALTER TABLE "Publication" DROP CONSTRAINT "Publication_etablissementId_fkey";

-- DropForeignKey
ALTER TABLE "Section" DROP CONSTRAINT "Section_etablissementId_fkey";

-- DropForeignKey
ALTER TABLE "TypeFrais" DROP CONSTRAINT "TypeFrais_etablissementId_fkey";

-- DropForeignKey
ALTER TABLE "Utilisateur" DROP CONSTRAINT "Utilisateur_etablissementId_fkey";

-- DropIndex
DROP INDEX "Activite_etablissementId_sectionId_coursId_idx";

-- DropIndex
DROP INDEX "AnneeAcademique_etablissementId_libelle_key";

-- DropIndex
DROP INDEX "Bordereau_etablissementId_sectionId_statut_idx";

-- DropIndex
DROP INDEX "Cours_etablissementId_sectionId_idx";

-- DropIndex
DROP INDEX "FeuilleNotes_etablissementId_sectionId_statut_idx";

-- DropIndex
DROP INDEX "JournalAudit_etablissementId_sectionId_creeLe_idx";

-- DropIndex
DROP INDEX "Matiere_etablissementId_sectionId_idx";

-- DropIndex
DROP INDEX "ModelePromotion_etablissementId_libelle_key";

-- DropIndex
DROP INDEX "ProfilEtudiant_etablissementId_matricule_key";

-- DropIndex
DROP INDEX "ProfilEtudiant_etablissementId_sectionId_promotionId_idx";

-- DropIndex
DROP INDEX "Promotion_etablissementId_sectionId_idx";

-- DropIndex
DROP INDEX "Section_etablissementId_idx";

-- DropIndex
DROP INDEX "Section_etablissementId_nom_key";

-- DropIndex
DROP INDEX "Support_etablissementId_sectionId_coursId_idx";

-- DropIndex
DROP INDEX "TypeFrais_etablissementId_libelle_key";

-- DropIndex
DROP INDEX "Utilisateur_etablissementId_role_statut_idx";

-- AlterTable
ALTER TABLE "Activite" DROP COLUMN "etablissementId";

-- AlterTable
ALTER TABLE "AnneeAcademique" DROP COLUMN "etablissementId";

-- AlterTable
ALTER TABLE "Bordereau" DROP COLUMN "etablissementId";

-- AlterTable
ALTER TABLE "Cours" DROP COLUMN "etablissementId";

-- AlterTable
ALTER TABLE "FeuilleNotes" DROP COLUMN "etablissementId";

-- AlterTable
ALTER TABLE "Fichier" DROP COLUMN "etablissementId";

-- AlterTable
ALTER TABLE "JournalAudit" DROP COLUMN "accesAssistanceId";

-- AlterTable
ALTER TABLE "Matiere" DROP COLUMN "etablissementId";

-- AlterTable
ALTER TABLE "ModelePromotion" DROP COLUMN "etablissementId";

-- AlterTable
ALTER TABLE "ProfilEnseignant" DROP COLUMN "etablissementId";

-- AlterTable
ALTER TABLE "ProfilEtudiant" DROP COLUMN "etablissementId";

-- AlterTable
ALTER TABLE "Promotion" DROP COLUMN "etablissementId";

-- AlterTable
ALTER TABLE "Publication" DROP COLUMN "etablissementId";

-- AlterTable
ALTER TABLE "Section" DROP COLUMN "etablissementId";

-- AlterTable
ALTER TABLE "Support" DROP COLUMN "etablissementId";

-- AlterTable
ALTER TABLE "TypeFrais" DROP COLUMN "etablissementId";

-- AlterTable
ALTER TABLE "Utilisateur" DROP COLUMN "etablissementId";

-- DropTable
DROP TABLE "AccesAssistance";

-- DropTable
DROP TABLE "Etablissement";

-- DropEnum
DROP TYPE "PerimetreAssistance";

-- DropEnum
DROP TYPE "StatutAssistance";

-- DropEnum
DROP TYPE "StatutEtablissement";


-- CreateIndex
CREATE INDEX "Activite_sectionId_coursId_idx" ON "Activite"("sectionId", "coursId");

-- CreateIndex
CREATE UNIQUE INDEX "AnneeAcademique_libelle_key" ON "AnneeAcademique"("libelle");

-- CreateIndex
CREATE INDEX "Bordereau_sectionId_statut_idx" ON "Bordereau"("sectionId", "statut");

-- CreateIndex
CREATE INDEX "Cours_sectionId_idx" ON "Cours"("sectionId");

-- CreateIndex
CREATE INDEX "FeuilleNotes_sectionId_statut_idx" ON "FeuilleNotes"("sectionId", "statut");

-- CreateIndex
CREATE INDEX "JournalAudit_sectionId_creeLe_idx" ON "JournalAudit"("sectionId", "creeLe");

-- CreateIndex
CREATE INDEX "JournalAudit_entite_entiteId_idx" ON "JournalAudit"("entite", "entiteId");

-- CreateIndex
CREATE INDEX "Matiere_sectionId_idx" ON "Matiere"("sectionId");

-- CreateIndex
CREATE UNIQUE INDEX "ModelePromotion_libelle_key" ON "ModelePromotion"("libelle");

-- CreateIndex
CREATE INDEX "ProfilEtudiant_sectionId_promotionId_idx" ON "ProfilEtudiant"("sectionId", "promotionId");

-- CreateIndex
CREATE UNIQUE INDEX "ProfilEtudiant_matricule_key" ON "ProfilEtudiant"("matricule");

-- CreateIndex
CREATE INDEX "Promotion_sectionId_idx" ON "Promotion"("sectionId");

-- CreateIndex
CREATE UNIQUE INDEX "Section_nom_key" ON "Section"("nom");

-- CreateIndex
CREATE INDEX "Support_sectionId_coursId_idx" ON "Support"("sectionId", "coursId");

-- CreateIndex
CREATE UNIQUE INDEX "TypeFrais_libelle_key" ON "TypeFrais"("libelle");

-- CreateIndex
CREATE INDEX "Utilisateur_role_statut_idx" ON "Utilisateur"("role", "statut");

