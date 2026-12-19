# 07 — Sections officielles : tableau avant → après, impacts et plan actualisé

Date : 19/12/2026 · Statut : **proposition, en attente de validation**. Aucune donnée, aucun code et aucune base n'ont été modifiés.

Ce document s'appuie sur les docs 05 (réorientation ISS/KIN) et 06 (comptes et Brevo), dont les décisions sont confirmées.

---

## 1. Tableau définitif avant → après

Les identifiants et les codes ci-dessous ont été relevés dans la base `educ_institut` le 19/12/2026.

| # | Identifiant interne (conservé) | Intitulé actuel | Intitulé officiel | Code actuel | Code proposé | Action |
|---|---|---|---|---|---|---|
| 1 | `75ab5ca6-7b9c-46f6-a66b-61e95cbdbdc7` | Informatique appliquée à la gestion d'entreprise | *(identique)* | ISSKIN-IAGE | **IAGE** | Conservée |
| 2 | `f0f70794-6911-4253-bba7-869600e6a881` | Gestion des entreprises | **Gestion des entreprises et organisation du travail** | ISSKIN-GE | **GEOT** | Renommée |
| 3 | `55da2d19-6b11-4af6-9690-275d70a91514` | Sciences commerciales | **Sciences commerciales et financières** | ISSKIN-SC | **SCF** | Renommée |
| 4 | `f0cd0f54-08e1-45d1-a433-73eb00403be7` | Hygiène, sécurité au travail et environnement | **Hygiène et sécurité au travail et environnement** | ISSKIN-HSE | **HSTE** | Renommée |
| 5 | `730f7b8a-9443-47bd-8118-bd96f3a451f5` | Réseau technique de maintenance | **Réseau et techniques de maintenance** | ISSKIN-RTM | **RTM** | Renommée |
| 6 | `abc00545-da3b-4b09-8f50-3a866a74f8a0` | Statistique | *(identique)* | ISSKIN-STAT | **STAT** | Conservée |
| 7 | `f955a77b-afb5-4a0b-a7f6-a10174c2a9f2` | Sciences de transport | *(identique)* | ISSKIN-ST | **ST** | Conservée |
| 8 | `652ffb9d-6045-4495-af54-3d782b334312` | Sciences techniques documentaires | *(identique)* | ISSKIN-STD | **STD** | Conservée |
| — | `8f3fafa8-4cc1-4223-aec0-16b57703964d` | Gestion commerciale et administrative | *(doublon)* | ISSKIN-GCA | **ISSKIN-GCA (inchangé, réservé)** | **Désactivée** (`actif = false`) : ni supprimée ni renommée |

**Comment sont obtenus les codes proposés.** Ils sont générés par la règle déjà validée (P1), appliquée aux intitulés officiels : initiales sans les mots de liaison, ou les 4 premières lettres pour un nom d'un seul mot. J'ai lancé le générateur réel du projet pour les obtenir. Le préfixe `ISSKIN-` disparaît, puisqu'il ne servait qu'à distinguer plusieurs établissements (doc 05).

**Variante, si vous préférez garder les codes actuels** : IAGE, GE, SC, HSE, RTM, STAT, ST, STD, avec ou sans le préfixe. Les seuls codes qui changent réellement sont **GE → GEOT**, **SC → SCF** et **HSE → HSTE**. C'est le dernier moment où on peut le faire sans aucun impact : aucun utilisateur ni document n'existe encore. Après la mise en service, un code ne changera plus jamais (règle P1).

**Promotions.**
- Les 8 sections officielles conservent L1, L2, L3, M1 et M2 (40 promotions actives).
- Les 5 promotions de la section désactivée sont désactivées avec elle. Elles ne sont pas supprimées.

**Facultés.** Je ne crée aucune faculté ni aucune correspondance, comme vous le demandez (voir §5, point 3).

---

## 2. Changements dans la base de données

**Changement de méthode par rapport au doc 05.** J'y proposais de repartir d'une migration initiale neuve, ce qui recréait la base. Comme vous demandez de **conserver les identifiants internes et de ne supprimer aucune donnée**, je remplace cette méthode par des **migrations successives qui modifient la base existante sur place**. Les identifiants ci-dessus restent donc identiques.

### Migration M1 : sections officielles (données uniquement)
```sql
-- par identifiant, jamais par nom
UPDATE "Section" SET nom = 'Gestion des entreprises et organisation du travail', code = 'GEOT' WHERE id = 'f0f70794-…';
UPDATE "Section" SET nom = 'Sciences commerciales et financières',               code = 'SCF'  WHERE id = '55da2d19-…';
UPDATE "Section" SET nom = 'Hygiène et sécurité au travail et environnement',    code = 'HSTE' WHERE id = 'f0cd0f54-…';
UPDATE "Section" SET nom = 'Réseau et techniques de maintenance',                code = 'RTM'  WHERE id = '730f7b8a-…';
UPDATE "Section" SET code = 'IAGE' WHERE id = '75ab5ca6-…';  -- idem STAT, ST, STD
UPDATE "Section"   SET actif = false WHERE id = '8f3fafa8-…';           -- GCA
UPDATE "Promotion" SET actif = false WHERE "sectionId" = '8f3fafa8-…';  -- ses 5 promotions
-- + une ligne JournalAudit par section modifiée (valeur avant / valeur après)
```

### Migration M2 : passage à un seul établissement (structure)
- Les colonnes `etablissementId` sont retirées des 20 tables concernées. Elles contiennent toutes la même valeur ISS/KIN ou celle de DEMO-B, donc aucune information propre à l'ISS/KIN n'est perdue.
- Les contraintes d'unicité sont ajustées. Par exemple, `(etablissementId, nom)` devient `(nom)` pour les sections, et les 9 intitulés sont bien distincts.
- La ligne ISS/KIN de la table `Etablissement` (nom, sigle, ville) est **copiée** dans une table `ParametresInstitut` avant que la table `Etablissement` ne soit retirée.
- Les rôles `PLATEFORME` et `ADMIN_ETABLISSEMENT`, ainsi que la table `AccesAssistance`, sont retirés. Il n'y a ni compte ni accès d'assistance enregistré.
- **DEMO-B** (établissement fictif de test) : voir §5, point 2. Je ne touche à rien sans votre accord.

### Migration M3 : comptes et activation (doc 06 §B.8)
- Ajout de `SECRETARIAT_ACADEMIQUE`.
- Nouveaux statuts.
- `RattachementSection` complété (statut détaillé, `principal`, `valideDepuis`, `valideJusquau`).
- Nouvelles tables : `DecisionRattachement`, `CodeActivation`, `JetonMotDePasse`, `EnvoiEmail`, `EvenementEmail`, `RappelEnvoye`, `LimiteTentative`.
- **Pas de table Faculté** pour le moment.

**Avant chaque migration :**
- sauvegarde complète avec `pg_dump`, horodatée et conservée dans `C:\dev\educ-institut\.secrets\sauvegardes\`, un dossier exclu de Git ;
- vérification que la sauvegarde se restaure, en la rechargeant dans une base temporaire ;
- après la migration, contrôle des comptes : 9 sections dont 8 actives, 40 promotions actives, identifiants inchangés.

---

## 3. Risques et conséquences sur l'existant

| Élément existant | Conséquence | Mesure |
|---|---|---|
| **Seed** (`prisma/seed.ts`) | Il recrée les sections **par nom**. S'il était relancé sans modification, il recréerait les anciens intitulés et réactiverait GCA. | Le seed est réécrit **en même temps que M1** : 8 sections officielles repérées par leur identifiant ou leur code, sans jamais réactiver une section désactivée ni créer GCA. |
| **Génération des codes** (`src/lib/section-code.ts`) et ses 4 tests | Elle utilise le préfixe d'établissement. Les tests citent d'anciens intitulés. | Le préfixe est retiré, la règle des initiales est inchangée. Les tests sont mis à jour avec les intitulés officiels, et un test est ajouté pour vérifier qu'un code désactivé n'est jamais réattribué. |
| **Maquettes** (`section.html`, `enseignant.html`, `connexion.html`, `index.html`, `assets/js/referentiel-test.js`) | Elles affichent les 9 anciens intitulés, dont GCA. | Mise à jour dans l'étape R1 : seulement les 8 sections officielles. |
| **Formulaires et listes de l'application** | Aucun écran ne liste encore les sections. | Règle appliquée dès leur création : seules les sections `actif = true` sont proposées. Une section désactivée n'apparaît que dans l'historique. |
| **Codes uniques** | Les nouveaux codes ne doivent pas entrer en conflit avec les anciens. | Vérifié : GEOT, SCF, HSTE, IAGE, RTM, STAT, ST et STD sont tous libres. |
| **Données métier** | Aucune n'est touchée : 0 utilisateur, 0 note, 0 bordereau, 0 cours, 0 matière. | — |
| **Inscription étudiant** | Vous demandez que l'étudiant choisisse sa faculté, mais aucune faculté n'existe encore. | Voir §5, point 3. |
| **Envoi d'e-mails** | Aucun envoi réel n'est possible avant le domaine et la clé Brevo. | Développement avec le transport `memoire`, réservé aux tests et clairement signalé. L'envoi est déclaré fonctionnel uniquement après réception d'un vrai e-mail de test. |

---

## 4. Plan technique actualisé

Les étapes déjà proposées sont conservées. Seule la méthode de l'étape R2 change (migrations successives au lieu d'une recréation).

| Étape | Contenu | Votre validation |
|---|---|---|
| **R0. Sauvegarde** | Premier commit Git de l'état actuel, `pg_dump` vérifié, archive des maquettes actuelles | Accord pour démarrer |
| **R1. Maquettes** | Retrait des espaces Plateforme et Établissement. Ajout de l'espace Secrétariat académique. 8 sections officielles. Écrans du doc 06 : inscription, suivi, code, mot de passe, file de la Section, envois en échec, renouvellement, tableaux de bord, e-mail FR/EN | Vous validez les maquettes |
| **R2. Base de données** | M1 sections, M2 établissement unique, M3 comptes. Seed et tests mis à jour en même temps | Vous validez le contrôle après chaque migration |
| **R3. Socle applicatif** | 4 espaces (Secrétariat, Section, Enseignant, Étudiant), menus, textes FR/EN | Vérification ordinateur et mobile |
| **L2.1 → L2.7** | Comptes, activation, Brevo, rattachements multiples, renouvellement, tableaux de bord (doc 06 §C) | Test réel de chaque sous-lot |
| **Brevo, en parallèle** | Accompagnement pas à pas, de votre côté (doc 06 §G) : domaine, compte, authentification DNS, expéditeur, clé dans `.env` | Premier e-mail réel reçu |

Installation de `@node-rs/argon2` et `zod` : autorisée. Elle sera faite au début de L2.

---

## 5. Ce qui attend encore votre information ou votre validation

1. **Codes des sections** : codes proposés (IAGE, GEOT, SCF, HSTE, RTM, STAT, ST, STD) ou codes actuels conservés ?
2. **Établissement fictif DEMO-B.** Il ne contient que des données de test : 1 section, 2 promotions, 1 année, 4 types de frais, quelques modèles de promotion, et aucun utilisateur. Il faut le **supprimer** pour passer à un seul établissement. Autorisez-vous cette suppression, après la sauvegarde `pg_dump` ? Sans accord, je le laisse en place et l'étape M2 attend.
3. **Faculté dans l'inscription étudiant.** Tant que les 8 facultés ne sont pas confirmées, je propose que le formulaire demande **section puis promotion**. Le choix de la faculté sera ajouté dès la réception de la liste, par une petite migration et sans rien refaire. Êtes-vous d'accord ?
4. **Liste des 8 facultés** et leur correspondance avec les sections, quand elle sera confirmée.
5. **Commit Git de sauvegarde (R0)** : j'en ai besoin pour pouvoir revenir en arrière à tout moment. Le dépôt reste local, rien n'est envoyé sur GitHub.
6. **Brevo** : dites-moi quand vous voulez commencer. La première étape est le choix du nom de domaine.

---

## 6. Décisions reçues (19/12/2026, 2ᵉ retour)

| Point | Décision |
|---|---|
| Sections | Les 8 intitulés officiels et les codes **IAGE, GEOT, SCF, HSTE, RTM, STAT, ST, STD** sont validés. Les identifiants internes restent inchangés. GCA est désactivée avec son historique. Les promotions L1 à M2 sont conservées. |
| DEMO-B | Suppression validée, à trois conditions : vérifier qu'il ne contient aucune donnée utile, qu'aucune fonctionnalité n'en dépend, et faire une sauvegarde au préalable. |
| Facultés | Le formulaire provisoire demande **section puis promotion**. La structure devra permettre d'ajouter les facultés plus tard. Aucune faculté n'est inventée. |
| Organisation | 4 espaces : Secrétariat académique, Section, Enseignant, Étudiant. Chacun a ses fonctions, ses permissions et son tableau de bord. |

### 6.1 Vérification de DEMO-B (lecture seule, 19/12/2026)

**Données en base.** Ce sont uniquement des données de configuration de test :

| Table | Lignes DEMO-B |
|---|---|
| Section | 1 (« Section générale (TEST) », `ddc0da04-…`) |
| Promotion | 2 (L1, L2) |
| AnneeAcademique | 1 |
| ModelePromotion | 2 |
| TypeFrais | 4 |
| Toutes les autres tables (utilisateurs, notes, bordereaux, publications, journal…) | 0 |

**Dépendances dans le code :**
- `prisma/seed.ts`, lignes 82–90 : il crée DEMO-B pour tester le cloisonnement entre établissements, qui est abandonné. Ce bloc sera retiré.
- `maquettes/assets/js/referentiel-test.js` : un jeu d'essai « demo-b » sert dans les maquettes. Il sera retiré à l'étape R1.
- Aucun écran, aucun test automatique et aucune route de l'application ne dépend de DEMO-B.

**Conclusion.** Aucune donnée utile et aucune dépendance fonctionnelle. La suppression se fera dans la migration M2, juste après la sauvegarde `pg_dump`, dont je vérifie la restauration. Elle supprime, dans cet ordre : types de frais, promotions, modèles, année, section, puis l'établissement DEMO-B.

### 6.2 Facultés ajoutables plus tard sans reconstruction

Aujourd'hui, rien n'est créé. Quand la liste sera confirmée, une **migration additive** suffira :
- une nouvelle table `Faculte` ;
- une colonne `Section.faculteId`, facultative au départ ;
- le remplissage des 8 correspondances que vous aurez validées.

Le formulaire affichera alors faculté, puis section, puis promotion. Aucune donnée existante ne sera touchée : le profil de l'étudiant pointe vers sa section, et la faculté s'en déduit.

---

## 7. Conception : Secrétariat académique et circuit des publications

### 7.1 Place dans la hiérarchie
- Nouveau rôle `SECRETARIAT_ACADEMIQUE`, au-dessus des sections, avec une **vision sur les 8 sections**.
- Ce n'est **pas** une section : il n'a ni étudiants, ni promotions, ni validation de comptes. Il supervise les communications.
- Les comptes du Secrétariat sont créés par invitation : code par e-mail, puis mot de passe créé par la personne elle-même, comme pour tous les comptes.
- Les délégations sont limitées par groupe de droits : par exemple, un agent qui examine les publications sans pouvoir publier d'annonces institutionnelles.

### 7.2 Statuts d'une publication de section

```
BROUILLON ──soumettre──► SOUMISE ──le Secrétariat l'ouvre──► EN_EXAMEN ──┬─► APPROUVEE_A_PUBLIER ──la section publie──► PUBLIEE
    ▲                                                                      ├─► REJETEE (motif obligatoire, fin)
    └──────── la section corrige et soumet à nouveau ◄── CORRECTIONS_DEMANDEES (motif obligatoire)
```

- Vous citez à la fois « Approuvée » et « Approuvée, en attente de publication ». Je propose d'en faire **un seul statut stocké**, `APPROUVEE_A_PUBLIER`, affiché « Approuvée, en attente de publication », jusqu'à ce que la section clique sur « Publier ». L'approbation ne publie donc jamais automatiquement (question P1).
- **Le contenu approuvé est verrouillé.** Si la section veut le modifier après l'approbation, la publication repasse en brouillon et doit être soumise à nouveau. On ne peut pas publier un texte différent de celui qui a été approuvé.
- **Chaque soumission est conservée** dans une table `PublicationVersion`. Le Secrétariat voit ce qui a changé entre deux soumissions.
- **Publication programmée** : la section peut aussi programmer la publication d'un texte approuvé, avec le statut « programmée ».

### 7.3 Publications du Secrétariat
- Il publie **sans validation** : publication immédiate ou **programmée** à une date et une heure.
- Il peut marquer une publication comme **urgente**. Elle est alors mise en évidence et placée en tête dans tous les espaces destinataires. Un envoi d'e-mail par Brevo pour les urgences est possible plus tard (question P3).
- **Un seul enregistrement, plusieurs audiences.** Une annonce générale est enregistrée **une seule fois** et s'affiche automatiquement dans les 8 espaces de section et chez les destinataires. Il n'y a jamais 8 copies.
- **Destinataires**, enregistrés dans une table `PublicationCible`, en combinant :
  - **où** : tout l'ISS/KIN, ou une ou plusieurs sections, ou une ou plusieurs promotions ;
  - **qui** : étudiants, enseignants, responsables de section, ou tous.

  Par exemple : « Examens, aux étudiants de STAT et IAGE ».
- **Catégories** : calendrier académique, inscriptions, directive, programme officiel, examens, résultats, communication administrative, autre.

### 7.4 Tableau de bord du Secrétariat
- Les 8 sections, avec pour chacune le nombre de publications en attente, approuvées et publiées.
- La file des **demandes à examiner**, la plus ancienne en premier, avec les urgences signalées.
- Les publications approuvées en attente de publication par les sections.
- Les publications publiées.
- Ses propres annonces : brouillons, programmées, publiées.
- L'historique complet, avec des filtres par section, par statut et par période.

### 7.5 Notifications et historique
- **Notifications dans l'application** :
  - une section soumet : le Secrétariat est notifié ;
  - le Secrétariat approuve, rejette ou demande des corrections : la section est notifiée ;
  - la section publie : le Secrétariat est notifié.
- **Historique** (`DecisionPublication`, plus le `JournalAudit`) :
  - l'auteur et la section ;
  - les dates de soumission, d'examen, de décision et de **publication effective** ;
  - la personne qui a décidé ;
  - le motif du rejet ou des corrections.
- **Ce que chacun voit** : le Secrétariat voit tout. Une section ne voit que ses propres publications et les annonces qui lui sont destinées. Ce filtrage est fait côté serveur.

### 7.6 Impact sur le modèle de données existant
La table `Publication` existe déjà. On la **complète**, sans la recréer :

| Élément | Changement |
|---|---|
| `Publication` | Ajout de `statut`, `origine` (SECRETARIAT / SECTION), `categorie`, `urgente`, `programmeeLe`, `publieeLe` (rempli **seulement** au moment de la publication effective), `soumiseLe`. Le champ actuel `publieLe @default(now())`, qui donnerait une date de publication dès la création, est corrigé. |
| `PorteePublication` | Remplacée par `PublicationCible`, qui permet plusieurs cibles. |
| Nouvelles tables | `PublicationCible`, `PublicationVersion`, `DecisionPublication` |
| `Notification` | Inchangée, déjà adaptée : textes en FR/EN par clé de traduction, avec un lien. |
| Tâche automatique | La même tâche planifiée que pour Brevo et les échéances publie les annonces programmées. |

Ces changements entrent dans une migration **M4 : publications**.

### 7.7 Points à valider
- **P1.** Un seul statut stocké pour « Approuvée » et « Approuvée, en attente de publication », sans publication automatique : d'accord ?
- **P2.** Un texte approuvé est verrouillé, et toute modification oblige à le soumettre à nouveau : d'accord ?
- **P3.** Faut-il, en plus de l'affichage dans l'application, **envoyer par e-mail** (Brevo) les annonces urgentes, maintenant ou plus tard ?
- **P4.** Une section peut-elle programmer la publication d'un texte approuvé, ou seulement le publier immédiatement ?

---

## 8. Décisions reçues (19/12/2026, 3ᵉ retour)

- **Espace Section.** Il gère ses étudiants et valide leurs inscriptions. Il gère ses enseignants et valide ou rejette, de façon indépendante, leurs demandes de rattachement. Il gère ses promotions et ses cours. Il supervise les notes et valide les résultats avant leur publication officielle. Il rédige ses publications, les soumet au Secrétariat, puis les publie lui-même une fois approuvées. Il dispose de son propre tableau de bord. **Aucune intervention n'est possible dans les données administratives d'une autre section** : le contrôle se fait côté serveur, sur chaque requête.
- **Secrétariat académique.** Sa conception (§7) est validée sans réserve.
- **P1 validée** : un seul statut, « Approuvée – en attente de publication », qui reste actif jusqu'à la publication effective par la section.
- **P2 validée** : toute modification après approbation impose une nouvelle soumission. La version approuvée reste dans l'historique (`PublicationVersion`).
- **P3** : l'envoi par e-mail des annonces urgentes est prévu dans l'architecture, mais **développé plus tard**. Pour l'instant, les urgences s'affichent seulement dans la plateforme.
  - Architecture prévue : un champ `urgente`, plus un futur modèle d'e-mail `ANNONCE_URGENTE` dans la file `EnvoiEmail`.
- **P4 validée** : une section peut programmer la publication d'un contenu approuvé.
  - Garantie technique : on ne peut programmer que si le statut est « approuvée – en attente de publication » et que la version approuvée est inchangée.
  - Une modification annule la programmation et remet la publication en brouillon.
  - La tâche automatique vérifie à nouveau ces deux conditions au moment de publier.
- **Table des publications** : elle est complétée et non recréée. Les données et les relations existantes sont préservées. La table ne contient actuellement aucune ligne.
- **Comptes** : les décisions du doc 06 §E sont confirmées.

---

## 9. Résultat de l'étape R0 (19/12/2026, 19 h 13)

| Sauvegarde | Détail | Vérification |
|---|---|---|
| **Commit Git local** | `4ecf2cd`, étiquette `r0-sauvegarde-avant-reorientation`, 91 fichiers | Aucun dépôt distant configuré, rien n'est envoyé. Avant le commit, vérification qu'aucun secret n'est inclus : `.env`, `.secrets/` et `src/generated/` sont exclus, et le mot de passe de la base n'apparaît dans aucun fichier versionné. |
| **Base complète** | `.secrets/sauvegardes/educ_institut-R0-20261219-191348.dump` (format PostgreSQL) et `.sql` (texte lisible), avec empreintes SHA-256 | **Test de restauration réel** dans une base temporaire. Les 40 tables ont été comparées une à une (nombre de lignes et empreinte du contenu) : **identiques**. La base temporaire a ensuite été supprimée. |
| **Maquettes** | `.secrets/sauvegardes/maquettes-R0-20261219.zip` (33 fichiers) | Extraites du commit R0 |
| **Projet complet** | `.secrets/sauvegardes/projet-R0-20261219.zip` | Extrait du commit R0 |

**État vérifié au moment de la sauvegarde :**
- 10 sections (9 ISS/KIN et 1 DEMO-B), 47 promotions, 2 établissements, 2 années, 7 modèles, 8 types de frais ;
- 0 utilisateur ;
- 1 migration appliquée (`l1_socle`), schéma à jour ;
- tests : 4/4 au vert, contrôle des types sans erreur.

**Revenir en arrière** : `git checkout r0-sauvegarde-avant-reorientation` pour le code, `pg_restore --clean` du fichier `.dump` pour la base.

**Conseil** : copiez le dossier `.secrets/sauvegardes/` sur un second support (clé USB ou disque externe), car le disque C: est rempli à 96 %.

**Étape suivante, après votre accord** : M1 (sections officielles), puis M2 (établissement unique et suppression de DEMO-B), puis M3 (comptes et activation), avec un contrôle présenté après chacune.

---

## 10. Rapport de la migration M1 (19/12/2026, 19 h 21)

### 10.1 Modifications effectuées

| Fichier | Changement |
|---|---|
| `prisma/migrations/20261219200000_m1_sections_officielles/migration.sql` | **Nouvelle migration, données uniquement.** Elle ne modifie aucune structure. 8 intitulés et codes sont appliqués **par identifiant**. GCA et ses 5 promotions sont désactivées, sans suppression. 14 lignes sont inscrites au journal. Rejouer la migration n'a aucun effet. |
| `src/config/sections-officielles.ts` | **Nouveau.** Liste unique des 8 sections officielles, des codes réservés (`ISSKIN-GCA`) et des promotions L1 à M2. |
| `prisma/seed.ts` | Les 8 sections officielles proviennent de cette liste. Le script ne modifie jamais le champ « actif », donc il ne réactive rien, et refuse tout code réservé. Le bilan affiché indique le nombre de sections et de promotions actives. |
| `src/lib/section-code.ts` | Le générateur fonctionne sans préfixe (règle P1 inchangée). Il ne réattribue jamais un code existant ou réservé. |
| `src/lib/section-code.test.ts` | 7 tests au lieu de 4 : les codes officiels sont retrouvés à partir des intitulés, l'unicité est vérifiée, un code réservé n'est jamais réattribué. |
| Maquettes : `referentiel-test.js`, `section.html`, `section-bordereaux.html`, `connexion.html`, `index.html`, `app.js`, `etablissement.html`, `plateforme.html` | Intitulés et codes officiels. GCA est rangée dans « sections désactivées », jamais proposée. Les mentions « 9 sections » deviennent « 8 sections officielles ». Les pages `etablissement.html` et `plateforme.html` seront retirées à l'étape R1. |

**Non modifié**, comme prévu : la structure de la base, l'établissement DEMO-B (réservé à M2), les comptes (M3), et les écrans de l'application, dont aucun ne liste encore les sections.

### 10.2 Démarche de sécurité suivie
1. **Sauvegarde avant M1** : `educ_institut-avant-M1-20261219-191631.dump`.
2. **Essai sur une copie restaurée** de cette sauvegarde, avec deux passages : le premier applique les changements, le second ne fait rien (0 ligne touchée). La copie a été supprimée ensuite.
3. **Essai sur une base vide** (installation neuve) : migrations, puis remplissage lancé deux fois. Résultat : 8 sections officielles L1–M2, aucune trace de GCA. Base supprimée ensuite.
4. **Application sur la vraie base** avec `prisma migrate deploy`. Le schéma est à jour, avec 2 migrations appliquées.
5. **Sauvegarde après M1** : `educ_institut-apres-M1-20261219-192119.dump`.

### 10.3 Intégrité de la base (vérifiée après M1)

| Contrôle | Résultat |
|---|---|
| Identifiants des 10 sections | **Identiques** à la sauvegarde d'avant M1 |
| Tables modifiées par rapport à R0 (comparaison de l'empreinte de chaque table) | **Seulement** `Section` (intitulés, codes, `actif` de GCA), `Promotion` (`actif` des 5 promotions GCA), `JournalAudit` (+14 lignes) et `_prisma_migrations` (+1). Les 36 autres tables sont **inchangées**. |
| Nombre de lignes | Aucune ligne supprimée : 10 sections, 47 promotions, 2 établissements, 8 types de frais |
| Sections actives ISS/KIN | **8** (IAGE, GEOT, SCF, HSTE, RTM, STAT, ST, STD), chacune avec **L1, L2, L3, M1, M2** actives |
| Section GCA | `actif = false`, identifiant `8f3fafa8-…` et code `ISSKIN-GCA` conservés, 5 promotions conservées et désactivées |
| Promotions orphelines | 0 |
| Promotion active dans une section inactive | 0 |
| Journal | 8 × `SECTION_INTITULE_CODE_OFFICIELS` (ancien et nouveau intitulé et code), 1 × `SECTION_DESACTIVEE`, 5 × `PROMOTION_DESACTIVEE`, chacune avec son motif |
| Script de remplissage relancé deux fois sur la vraie base | Base **strictement identique** avant et après : rien n'est recréé ni réactivé |

### 10.4 Vérification des formulaires et espaces (navigateur réel, Edge)
- **Inscription étudiant** : 8 sections proposées, les officielles, dans l'ordre. Promotions L1 à M2.
- **Inscription enseignant** : 8 cases à cocher, les officielles.
- **Espace Section** : les 8 espaces affichent le bon intitulé et le bon code. Une adresse vers l'ancienne section GCA (`?s=gca`) ne donne accès à aucun espace GCA.
- **Connexion (démonstration)** : intitulés mis à jour.
- **Erreurs JavaScript** : aucune.

### 10.5 Tests et contrôles
- Tests automatiques : **7/7** réussis.
- Contrôle des types (TypeScript) : sans erreur.
- Analyse du code (ESLint) : sans erreur.
- Validation du schéma Prisma : valide.

### 10.6 Erreurs rencontrées
Aucune erreur d'exécution. Un seul faux écart est apparu pendant la vérification : la comparaison des identifiants signalait une différence, due uniquement aux fins de ligne Windows du fichier exporté. Une nouvelle comparaison sans tenir compte des fins de ligne confirme que les identifiants sont identiques.

### 10.7 Revenir en arrière si nécessaire
Restaurer `educ_institut-avant-M1-20261219-191631.dump` (`pg_restore --clean`) et revenir au commit `r0-sauvegarde-avant-reorientation`.

### 10.8 En attente
- Votre retour sur M1.
- L'autorisation d'un **commit Git local « M1 »**. Les fichiers sont modifiés mais **non commités** : le commit autorisé ne concernait que R0.
- L'autorisation de lancer **M2**.

## 11. Rapport du développement autonome (19/12/2026, soir)

Autorisation : « avancer de manière autonome sur l'ensemble du plan », avec les 8 conditions. Commits **locaux uniquement** (aucun envoi sur GitHub).

### 11.1 Réalisé et testé

| Lot | Contenu | Commit |
|---|---|---|
| M2 | Établissement unique ISS/KIN (DEMO-B supprimé après copie au journal) | ea58a7a |
| M3 + M4 | Tables des comptes, activation, e-mails, rattachements ; circuit des publications (table Publication complétée) | 399c83f |
| L2.1 | Bibliothèque serveur : demandes, décisions cloisonnées, code (HMAC, 30 min, 5 essais, renvois 60 s / 3 par h / 5 par j), mot de passe argon2id, renouvellement annuel, rappels J-30/J-7/J-0, expiration sans suppression, suivi | b67b995 |
| L2.2–L2.5 | Sessions, 4 espaces, pages publiques (connexion, inscriptions, suivi, activation, mot de passe, correction, renouvellement), écrans Section et Secrétariat, scripts et routes protégées | 3015c14 |
| L2.6–L2.7 | Circuit des publications (P1–P4), annonces générales, notifications réelles | 4ab4ddc |
| — | Site public : textes ISS/KIN, carte du Secrétariat | 8fc4a77 |
| R1 | Maquette `secretariat.html` ; Plateforme et Établissement archivées (pages conservées) | a0a5f4b |

**Tests** :
- 32 tests Vitest : règles, sécurité, circuit complet des comptes, file d'e-mails, publications. Ils tournent sur la base dédiée `educ_institut_test` ; `tests/setup.ts` refuse toute base dont le nom ne finit pas par `_test`.
- Parcours réels dans Edge contre le serveur branché sur la base de test : comptes **21/21**, publications **12/12**.
- `tsc` et `eslint` sans erreur ; textes FR/EN à parité (509 clés).

**Base réelle `educ_institut`** : inchangée depuis M4 (0 compte, 9 sections dont 8 actives, 45 promotions, identifiants intacts).

### 11.2 Commandes utiles

- `npm run compte:secretariat -- --email … --nom … --prenom …` : premier compte du Secrétariat. Le code part par e-mail ; il n'est jamais affiché.
- `npm run taches` : rappels, expirations, file d'e-mails, publications programmées. À lancer chaque jour, et la file toutes les 5 minutes (`-- --file`). Variante HTTP : `POST /api/taches` avec `Authorization: Bearer <CRON_SECRET>`.
- `npm run brevo:verifier` : vérifie la clé Brevo sans l'afficher.
- Webhook Brevo : `POST /api/brevo/evenements?cle=<BREVO_WEBHOOK_SECRET>`.

### 11.3 Blocages réels (intervention nécessaire)

1. **Brevo** : compte, domaine authentifié (SPF, DKIM, DMARC), clé API dans `.env`, adresse d'expédition. Tant que ce n'est pas fait, `EMAIL_TRANSPORT=fichier` : **aucun e-mail réel n'est envoyé**. Les messages sont écrits dans `.secrets/emails-dev/` et un bandeau le signale dans les tableaux de bord. L'envoi ne sera déclaré fonctionnel qu'après un véritable e-mail de test reçu (guide : docs/06 §G).
2. **Liste officielle des facultés** : aucune faculté créée ; la structure permet de les ajouter par une migration additive.
3. **Hébergement et tâche planifiée** : choisir où l'application tournera et qui appellera `/api/taches`.

### 11.4 Reste à faire (lots suivants)

- Mot de passe oublié (le modèle d'e-mail existe ; l'écran reste à faire).
- Délégués de section ; profils et paramètres.
- E-mail des annonces urgentes (P3, prévu plus tard).
- Lots L3 à L8 : cours, supports, exercices, notes, bordereaux.
