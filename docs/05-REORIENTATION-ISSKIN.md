# 05 — Réorientation : EDUC_INSTITUT exclusivement pour l'ISS/KIN

Date : 19/12/2026 · Statut : **analyse et plan proposés, en attente de validation**.
Rien n'a été supprimé, la base de données n'a pas été modifiée.

---

## 1. État actuel du projet

| Élément | État |
|---|---|
| Maquettes HTML (`maquettes/`, 15 pages) | Validées (D1–D43). Contiennent 5 espaces : Plateforme, Établissement, Section, Enseignant, Étudiant. |
| Socle technique (lot L1) | Terminé : Next.js 16, FR/EN (next-intl), pages publiques, coques des 5 espaces, menus. |
| Base de données | PostgreSQL 17 installé, base `educ_institut`, 1 migration (`l1_socle`), 45 tables. |
| Données présentes | **Uniquement les données de démonstration du seed** : ISS/KIN (9 sections), un établissement fictif DEMO-B, l'année 2026-2027, 4 types de frais. **Aucun compte utilisateur, aucune donnée réelle.** |
| Écrans fonctionnels | Aucun écran métier n'est encore développé (ils commencent au lot L2). Les menus affichent « Écran en préparation ». |
| Tests | 4 tests (génération du code de section), tous au vert. |
| Git | Dépôt initialisé, **aucun commit encore** (pas d'historique pour revenir en arrière). |

Conséquence importante : la réorientation arrive **au bon moment**. Il n'y a ni données réelles à migrer ni écrans métier à réécrire. L'essentiel du coût porte sur les maquettes, le modèle de données et la navigation.

---

## 2. Éléments liés au multi-établissements (à supprimer)

### 2.1 Base de données (`prisma/schema.prisma`)
| Élément | Rôle actuel | Proposition |
|---|---|---|
| Table `Etablissement` + enum `StatutEtablissement` | Une ligne par université | **Supprimer.** Le nom, le sigle et le logo de l'ISS/KIN passent dans un petit paramétrage unique (`ParametresInstitut`, une seule ligne) |
| Colonne `etablissementId` (42 occurrences, environ 20 tables) | Cloisonnement par université | **Supprimer partout** |
| Champ `prefixeCode` (ISSKIN) | Préfixe des codes de section par université | Supprimer : le code de section devient simplement « IAGE », « GE », « STAT »… |
| Rôle `PLATEFORME` (Groupe KEDO) | Administrateur global | **Supprimer** |
| Rôle `ADMIN_ETABLISSEMENT` | Administrateur d'une université | **Supprimer** : ses fonctions passent à l'espace Section |
| Table `AccesAssistance` + enums `PerimetreAssistance`, `StatutAssistance` | KEDO / l'établissement demandent un accès d'assistance (D40) | **Supprimer** |
| Valeur `ETABLISSEMENT` de `PorteePublication` | Communiqué destiné à toute l'université | Renommer en `INSTITUT` (annonce à tout l'ISS/KIN) |
| Seed `DEMO-B` | 2ᵉ établissement de test | **Supprimer** |
| Sécurité RLS par établissement (prévue au L2) | Cloisonnement entre universités | Abandonnée. Le contrôle se fait par rôle et par section/cours attribués |

### 2.2 Application (`src/`, `messages/`)
- `src/config/navigation.ts` : supprimer les espaces `plateforme` et `etablissement`, et les entrées « Établissements », « Administrateurs », « Journal plateforme », « Paramètres plateforme ». Il reste 3 espaces.
- `messages/fr.json` et `en.json` : retirer les textes de ces espaces et adapter les textes d'accueil (« plateforme multi-établissements » devient « plateforme de l'ISS/KIN »).
- Page d'accueil, page Profils, en-tête public : retirer toute présentation multi-universités. **Groupe KEDO ne figure plus qu'en mention discrète dans le pied de page** (« Développé par Groupe KEDO »).

### 2.3 Maquettes (`maquettes/`)
- `plateforme.html` : **à retirer** (archivée, pas effacée).
- `etablissement.html` : **à fusionner** dans l'espace Section (sections, modèles de promotion, années académiques, communiqués, journal).
- `connexion.html` : retirer les comptes de démonstration « Plateforme » et « Établissement ».
- `accueil.html`, `profils.html`, `index.html`, `apercu-mobile.html`, `assets/js/app.js` : retirer les mentions multi-établissements (18 mentions de KEDO à revoir).

---

## 3. Ce qui est conservé tel quel

- **Identité visuelle** : logo officiel, couleurs bleu marine, bleu et blanc, fond blanc, polices, barre latérale sur ordinateur, menu mobile, images. Aucune nouvelle identité.
- **FR/EN**, français par défaut.
- **Socle Next.js, PostgreSQL, Prisma**.
- **Comptes** : connexion par e-mail et mot de passe, matricule comme identifiant académique uniquement, validation des comptes par la Section, tables `Session`, `JetonReinitialisation`, `Invitation`, `PermissionDelegue` (délégation avec permissions limitées).
- **Organisation** : `Section`, `AnneeAcademique`, `ModelePromotion`, `Promotion`, `Matiere`, `Cours`, `RattachementSection`, `DemandeAffectation`, `AffectationEnseignant`, `ChangementSection`.
- **Supports** : `Fichier`, `Support`.
- **Exercices et interrogations** : `Activite`, `Question` (QCM, vrai/faux, réponse courte, développement), `ChoixReponse`, `ReponseAcceptee`, `Tentative`, `ReponseEtudiant`, correction automatique ou manuelle. Les résultats restent séparés des notes officielles.
- **Notes** : `FeuilleNotes`, `Note`, `NoteVersion` (historique ancienne/nouvelle valeur), `DemandeRectification`. Le circuit saisie → soumission → validation ou retour → publication est conservé à l'identique.
- **Communication** : `Publication`, `Notification`.
- **Journal d'audit** (`JournalAudit`).

## 4. Ce qui manque par rapport au nouveau cahier des charges (à ajouter)

| Besoin du cahier | Situation actuelle | Ajout proposé |
|---|---|---|
| Semestres | Absent | Table `Semestre` (S1, S2…) rattachée à l'année académique, les cours étant rattachés à un semestre |
| Unités d'enseignement | Seulement des « matières » | Table `UniteEnseignement` regroupant les matières et cours (crédits, code UE) |
| Inscriptions | Rattachement à une section seulement | Table `Inscription` : étudiant × promotion × année académique, avec statut |
| Classes | Absent (on a des promotions) | À préciser (question Q3) |
| Documents administratifs publiés par la Section | Partiel (supports de cours uniquement) | Étendre `Publication` avec pièces jointes PDF |
| Statistiques de l'ISS/KIN | Prévues pour l'établissement | Déplacées dans l'espace Section |
| Création de comptes par la Section | Prévu par invitation | Ajouter la création directe (en plus de l'inscription en ligne) |
| Suspendre / réactiver un compte | `StatutCompte` existe | Vérifier les valeurs (EN_ATTENTE, ACTIF, REJETE, SUSPENDU) |

---

## 5. Conséquences

- **Base de données** : le schéma change de structure (suppression d'une table centrale et d'une colonne présente partout). Le plus propre est de **repartir d'une migration initiale neuve** plutôt que d'empiler des migrations de suppression. Comme la base ne contient que des données de démonstration, rien de réel n'est perdu. Une **sauvegarde complète (`pg_dump`)** est faite avant, et le seed recrée ensuite l'ISS/KIN.
- **Authentification** : non encore développée (L2), donc aucun impact sur l'existant. Elle sera construite directement pour 4 rôles : responsable de Section, délégué, enseignant, étudiant.
- **Rôles et droits** : plus simples. Il n'y a plus de cloisonnement entre universités, seulement entre rôles, et pour l'enseignant, entre cours attribués.
- **Interfaces** : 3 espaces au lieu de 5. L'espace Section absorbe les écrans de l'ancien espace Établissement.

---

## 6. Points à trancher avant de commencer

**Q1. Bordereaux de paiement.** Le cahier indique « aucun module de paiement », mais ne mentionne pas les bordereaux validés en D29–D43 (photo du bordereau par l'étudiant, lecture automatique, PDF, contrôle par la Section). Ce n'est pas un paiement en ligne, seulement le dépôt et le contrôle d'une preuve. Faut-il **conserver** les bordereaux ou les **retirer** (avec les types de frais) ?

**Q2. Qui est « la Section » ?** Le cahier confie à l'espace Section la gestion *des* sections, des années académiques et des statistiques de tout l'ISS/KIN. Cela ressemble à une **administration académique centrale**. Deux organisations sont possibles :
- **(a) Recommandé** : un espace Section unique. L'administration académique centrale a accès à tout l'ISS/KIN. Les chefs de section y accèdent avec un périmètre limité à leur section, par délégation de permissions.
- **(b)** Chaque section garde un espace indépendant (décision antérieure), et un compte « administration académique » gère la structure commune.

**Q3. Classes.** Une « classe » est-elle autre chose qu'une promotion, par exemple un groupe A/B à l'intérieur d'une promotion L1 ? Ou peut-on considérer classe = promotion ?

**Q4. Inscription en ligne des étudiants.** Le cahier dit que l'étudiant crée son compte et attend la validation, et que la Section peut aussi créer les comptes. Les deux voies sont donc conservées. Est-ce bien cela ?

---

## 7. Plan de restructuration par étapes

Chaque étape se termine par une vérification et votre accord avant la suivante.

| Étape | Contenu | Validation |
|---|---|---|
| **R0. Sauvegarde** | Premier commit Git de l'état actuel (point de retour), `pg_dump` de la base, copie des anciennes maquettes dans `maquettes/archive-multi-etablissements/` | Aucune suppression |
| **R1. Maquettes** | Retrait de Plateforme et Établissement. Espace Section enrichi : années et semestres, UE et cours, inscriptions, affectations, comptes, statistiques, documents. Mise à jour de la connexion, de l'accueil et des profils. Même identité visuelle | **Vous validez les maquettes** |
| **R2. Modèle de données** | Nouveau schéma mono-institut (§2 et §4), sauvegarde, nouvelle migration initiale, seed ISS/KIN uniquement, tests | Vous validez avant la réinitialisation de la base |
| **R3. Socle applicatif** | 3 espaces, menus, textes FR/EN, pages publiques sans multi-établissements | Vérification visuelle ordinateur et mobile |
| **L2. Comptes et accès** | Connexion, inscription, validation, suspension et réactivation, délégation, journal. **Vous pourrez alors vous connecter.** | Test de chaque rôle |
| **L3. Organisation académique** | Sections, promotions, années, semestres, UE, cours, inscriptions, affectations | Test espace Section |
| **L4. Supports et documents** | Supports PDF des enseignants, documents de la Section | Test Enseignant et Étudiant |
| **L5. Exercices et interrogations** | Création, passation, correction automatique et manuelle | Test Enseignant et Étudiant |
| **L6. Notes** | Saisie, soumission, validation ou retour, publication, rectification avec historique | Test des 3 espaces |
| **L7. Annonces et notifications** | Communications officielles | Test |
| **L8. Statistiques, journal, finitions** | Tableau de bord ISS/KIN, sécurité, responsive, recette complète | Recette finale |

(Si les bordereaux sont conservés en Q1, ils forment un lot supplémentaire après L6.)
