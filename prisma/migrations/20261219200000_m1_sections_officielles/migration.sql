-- ============================================================================
-- M1 : sections officielles de l'ISS/KIN (décision du 19/12/2026, docs/07 §1 et §6)
--
-- Migration de DONNÉES uniquement : aucune table ni colonne n'est modifiée.
--   * 8 intitulés officiels et 8 codes validés, appliqués PAR IDENTIFIANT INTERNE
--     (les identifiants ne changent pas).
--   * « Gestion commerciale et administrative » (doublon) et ses promotions sont
--     DÉSACTIVÉES : rien n'est supprimé, le code ISSKIN-GCA reste réservé.
--   * Chaque modification est inscrite dans "JournalAudit" (valeur avant / après).
--
-- Sur une base neuve (aucune section), la migration ne fait rien : le script de
-- remplissage crée alors directement les 8 sections officielles.
-- Réexécution sans effet : seules les lignes réellement différentes sont modifiées
-- et journalisées.
-- ============================================================================

-- 1. Journal : une ligne par section dont l'intitulé ou le code change.
WITH cible (id, nom, code) AS (
  VALUES
    ('75ab5ca6-7b9c-46f6-a66b-61e95cbdbdc7', 'Informatique appliquée à la gestion d''entreprise',     'IAGE'),
    ('f0f70794-6911-4253-bba7-869600e6a881', 'Gestion des entreprises et organisation du travail',   'GEOT'),
    ('55da2d19-6b11-4af6-9690-275d70a91514', 'Sciences commerciales et financières',                 'SCF'),
    ('f0cd0f54-08e1-45d1-a433-73eb00403be7', 'Hygiène et sécurité au travail et environnement',      'HSTE'),
    ('730f7b8a-9443-47bd-8118-bd96f3a451f5', 'Réseau et techniques de maintenance',                  'RTM'),
    ('abc00545-da3b-4b09-8f50-3a866a74f8a0', 'Statistique',                                          'STAT'),
    ('f955a77b-afb5-4a0b-a7f6-a10174c2a9f2', 'Sciences de transport',                                'ST'),
    ('652ffb9d-6045-4495-af54-3d782b334312', 'Sciences techniques documentaires',                    'STD')
)
INSERT INTO "JournalAudit" ("id", "etablissementId", "sectionId", "acteurId", "action", "entite", "entiteId", "avant", "apres")
SELECT gen_random_uuid()::text, s."etablissementId", s."id", NULL,
       'SECTION_INTITULE_CODE_OFFICIELS', 'Section', s."id",
       jsonb_build_object('nom', s."nom", 'code', s."code", 'motif', 'M1 : sections officielles validées le 19/12/2026'),
       jsonb_build_object('nom', c."nom", 'code', c."code")
FROM "Section" s
JOIN cible c ON c."id" = s."id"
WHERE s."nom" IS DISTINCT FROM c."nom" OR s."code" IS DISTINCT FROM c."code";

-- 2. Application des intitulés et des codes officiels (identifiants inchangés).
WITH cible (id, nom, code) AS (
  VALUES
    ('75ab5ca6-7b9c-46f6-a66b-61e95cbdbdc7', 'Informatique appliquée à la gestion d''entreprise',     'IAGE'),
    ('f0f70794-6911-4253-bba7-869600e6a881', 'Gestion des entreprises et organisation du travail',   'GEOT'),
    ('55da2d19-6b11-4af6-9690-275d70a91514', 'Sciences commerciales et financières',                 'SCF'),
    ('f0cd0f54-08e1-45d1-a433-73eb00403be7', 'Hygiène et sécurité au travail et environnement',      'HSTE'),
    ('730f7b8a-9443-47bd-8118-bd96f3a451f5', 'Réseau et techniques de maintenance',                  'RTM'),
    ('abc00545-da3b-4b09-8f50-3a866a74f8a0', 'Statistique',                                          'STAT'),
    ('f955a77b-afb5-4a0b-a7f6-a10174c2a9f2', 'Sciences de transport',                                'ST'),
    ('652ffb9d-6045-4495-af54-3d782b334312', 'Sciences techniques documentaires',                    'STD')
)
UPDATE "Section" s
SET "nom" = c."nom", "code" = c."code"
FROM cible c
WHERE s."id" = c."id"
  AND (s."nom" IS DISTINCT FROM c."nom" OR s."code" IS DISTINCT FROM c."code");

-- 3. Journal : désactivation du doublon et de ses promotions encore actives.
INSERT INTO "JournalAudit" ("id", "etablissementId", "sectionId", "acteurId", "action", "entite", "entiteId", "avant", "apres")
SELECT gen_random_uuid()::text, s."etablissementId", s."id", NULL,
       'SECTION_DESACTIVEE', 'Section', s."id",
       jsonb_build_object('nom', s."nom", 'code', s."code", 'actif', true, 'motif', 'M1 : doublon, section non officielle (décision du 19/12/2026)'),
       jsonb_build_object('actif', false)
FROM "Section" s
WHERE s."id" = '8f3fafa8-4cc1-4223-aec0-16b57703964d' AND s."actif" = true;

INSERT INTO "JournalAudit" ("id", "etablissementId", "sectionId", "acteurId", "action", "entite", "entiteId", "avant", "apres")
SELECT gen_random_uuid()::text, p."etablissementId", p."sectionId", NULL,
       'PROMOTION_DESACTIVEE', 'Promotion', p."id",
       jsonb_build_object('libelle', p."libelle", 'actif', true, 'motif', 'M1 : promotion de la section désactivée Gestion commerciale et administrative'),
       jsonb_build_object('actif', false)
FROM "Promotion" p
WHERE p."sectionId" = '8f3fafa8-4cc1-4223-aec0-16b57703964d' AND p."actif" = true;

-- 4. Désactivation (aucune suppression).
UPDATE "Promotion" SET "actif" = false
WHERE "sectionId" = '8f3fafa8-4cc1-4223-aec0-16b57703964d' AND "actif" = true;

UPDATE "Section" SET "actif" = false
WHERE "id" = '8f3fafa8-4cc1-4223-aec0-16b57703964d' AND "actif" = true;
