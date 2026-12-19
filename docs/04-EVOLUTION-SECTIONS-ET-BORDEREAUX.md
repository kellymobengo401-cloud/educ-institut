# EDUC_INSTITUT — Évolution du cahier des charges : sections autonomes et bordereaux

**Destinataire :** Groupe KEDO
**Date :** 8 décembre 2026
**Statut :** **validé par le Groupe KEDO le 8 décembre 2026** (voir §12). Ces exigences font partie intégrante du cahier des charges officiel.
**Complète :** [01-RAPPORT-PHASE-1.md](01-RAPPORT-PHASE-1.md) et [02-DECISIONS-ET-ARCHITECTURE.md](02-DECISIONS-ET-ARCHITECTURE.md). Une fois validé, ce document prévaut sur eux pour les points qu'il traite.

---

## 1. Nouvelles exigences intégrées au cahier des charges

| # | Exigence | Résumé |
|---|---|---|
| E1 | Bordereaux de paiement | Chaque étudiant conserve dans son compte ses bordereaux : photo prise au téléphone ou document importé. Chaque bordereau porte un type de frais, une année académique et une date. La section consulte et vérifie ceux de ses étudiants. Un dépôt ne vaut pas validation du paiement. |
| E2 | Organisation configurable | Chaque établissement crée ses propres sections, et chaque section ses propres promotions (L1, L2, L3, M1, M2…). |
| E3 | Validation par section | Chaque section valide ses propres étudiants et enseignants, et gère ses cours, promotions, notes et informations. |
| E4 | Sections indépendantes | Le Groupe KEDO crée les établissements. L'établissement crée ses sections. Chaque section a son identifiant unique, ses accès propres, et **aucun accès** aux données d'une autre section. |

### Rappel de cohérence avec les contraintes existantes

- **Contrainte 1, « aucun système de paiement » :** le module de bordereaux est un **classeur de justificatifs**. Il n'y a ni paiement en ligne, ni montant encaissé, ni lien avec une banque. La contrainte reste respectée.
- **Contrainte 2, « accès non conditionné par un paiement » :** l'état d'un bordereau (déposé, vérifié, non conforme) **ne bloque jamais** l'accès aux cours, supports ou notes. Je le propose comme règle explicite (D35).

---

## 2. Nouvelle hiérarchie

```
EDUC_INSTITUT (plateforme)  ─── Administrateur plateforme (Groupe KEDO)
 └─ Établissement (ex. ISS/KIN) ─── Administrateur d'établissement
     └─ Section (ex. Statistique, code ISSKIN-STAT) ─── Responsable de section (+ délégués)
         ├─ Promotions (L1, L2, L3, M1, M2…)
         ├─ Enseignants rattachés à la section
         ├─ Étudiants (une section, une promotion)
         └─ Cours, supports, activités, notes, bordereaux, publications de section
```

### 2.1 Rôles révisés

| Rôle | Créé par | Responsabilités | Données confidentielles accessibles |
|---|---|---|---|
| **Administrateur plateforme** (KEDO) | — | Crée les établissements et leur administrateur d'établissement | Aucune (D1, D23, D24, D27 inchangés) |
| **Administrateur d'établissement** *(nouveau ; remplace « l'administrateur principal » de D2)* | La plateforme | Crée et organise les sections, leurs codes et leurs responsables ; configure les années académiques, les modèles de promotions et les types de frais ; publie les communiqués valables pour tout l'établissement | **À décider (D30).** Proposition : chiffres agrégés uniquement |
| **Responsable de section** | L'administrateur d'établissement | Tout le périmètre « Section » du cahier des charges, **limité à sa section** : comptes, promotions, matières, supports, notes, publications, bordereaux | Sa section uniquement |
| **Délégué de section** | Le responsable de section | Groupes de droits délégués (D21), y compris un enseignant de la section (D22, D26) | Sa section, selon ses groupes |
| **Enseignant** | Inscription, validée par la section | Ses cours affectés **dans sa ou ses sections** | Ses cours |
| **Étudiant** | Inscription, validée par la section | Sa promotion, ses notes, **ses bordereaux** | Ses propres données |

**Conséquence sur D2.** L'« administrateur principal de l'établissement » qui gérait tout disparaît au profit de deux niveaux :
- l'administrateur d'établissement, pour la structure ;
- les responsables de section, pour la gestion académique.

Les décisions D21, D22, D25 et D26 (délégués, rectifications, séparation des tâches) s'appliquent désormais **à l'intérieur de chaque section**.

### 2.2 Identifiants des sections (E4)

- Chaque section reçoit un **code unique**, par exemple `ISSKIN-STAT`. Il apparaît dans l'espace de gestion, les exports et le journal d'audit.
- L'accès à l'espace de gestion d'une section se fait par des **comptes nominatifs** : chaque responsable ou délégué a son propre compte et se connecte avec son adresse e-mail (D7).
- **Je déconseille un compte unique partagé par section**, de type « identifiant de section + mot de passe commun ». Avec un tel compte, on ne peut plus savoir **qui** a validé une note ou un compte, ce qui contredit l'exigence de journalisation. Un compte partagé ne peut pas non plus être retiré à une seule personne. **Décision D31.**

---

## 3. Cloisonnement à deux niveaux

| Niveau | Règle | Garantie technique |
|---|---|---|
| Établissement | Aucune donnée d'un établissement n'est visible depuis un autre | `etablissement_id` sur toutes les tables, pris dans la session, filtre de la base (RLS) |
| **Section** *(nouveau)* | Aucune donnée confidentielle d'une section n'est visible depuis une autre section | `section_id` sur toutes les tables propres à une section ; session portant le **périmètre de section** ; politiques serveur et RLS sur le couple (`etablissement_id`, `section_id`) |

**Données propres à une section** : étudiants, enseignants (par rattachement), promotions, matières, cours, supports, activités, résultats, feuilles de notes, bordereaux, publications de section, journal d'audit de section.

**Données d'établissement** : liste des sections, années académiques, types de frais, communiqués adressés à tout l'établissement.

**Tests automatiques** : en plus des accès croisés entre deux établissements, on vérifiera les accès croisés **entre deux sections d'un même établissement**, sur chaque module.

---

## 4. Organisation configurable : sections et promotions (E2)

L'administrateur d'établissement peut :

- **créer, renommer, désactiver** une section (nom, code unique, responsable) ;
- définir un **modèle de promotions**, que chaque section peut reprendre puis adapter, par exemple L1 à L3 seulement ;
- gérer les **années académiques**.

Le responsable de section peut, dans sa section :

- **créer, modifier, désactiver** une promotion ;
- associer les matières aux promotions et affecter les enseignants.

### Configuration initiale proposée pour l'ISS/KIN (à confirmer, D37)

| Section | Code proposé |
|---|---|
| Informatique appliquée à la gestion d'entreprise | ISSKIN-IAGE |
| Gestion des entreprises | ISSKIN-GE |
| Sciences commerciales | ISSKIN-SC |
| Hygiène, sécurité au travail et environnement | ISSKIN-HSE |
| Réseau technique de maintenance | ISSKIN-RTM |
| Statistique | ISSKIN-STAT |
| Gestion commerciale et administrative | ISSKIN-GCA |
| Sciences de transport | ISSKIN-ST |
| Sciences techniques documentaires | ISSKIN-STD |

Promotions de départ pour chaque section : L1, L2, L3, M1, M2. Chaque section pourra les ajuster.

---

## 5. Inscriptions et validation par section (E3)

| Profil | Choix à l'inscription | Demande transmise à | Validée par |
|---|---|---|---|
| Étudiant | Établissement → **section** → **promotion** (seules les sections et promotions actives sont proposées) | La section choisie | Le responsable de cette section (ou un délégué ayant le groupe `COMPTES`) |
| Enseignant | Établissement → **section(s)** → matières et promotions demandées | La ou les sections choisies | Chaque section valide **son** rattachement et **ses** affectations (D32) |

Un compte validé par une section ne donne accès qu'aux données de cette section.

---

## 6. Module « Bordereaux » (E1)

### 6.1 Côté étudiant : « Mes bordereaux »

- **Photographier** le bordereau avec l'appareil photo du téléphone (Android et iOS), ou **importer** une photo ou un PDF depuis l'appareil.
- Renseigner le **type de frais**, l'**année académique** et la **date de paiement**, plus les champs facultatifs à décider (D33).
- Retrouver ses bordereaux classés par année académique et par type, les **consulter** à l'écran et les **télécharger** à tout moment. C'est la « nouvelle copie numérique » en cas de perte du bordereau physique (D36).
- Suivre l'état de vérification de chaque bordereau.
- **Remplacer** un bordereau tant qu'il n'est pas vérifié, par exemple si la photo est floue. Une fois vérifié, il ne peut plus être modifié ni supprimé par l'étudiant.

**Adaptation au réseau** : avant envoi, les photos sont **redimensionnées et compressées** sur le téléphone, à environ 300–600 Ko, tout en restant lisibles. Taille maximale : à définir, 10 Mo proposés.

### 6.2 Côté section : « Bordereaux »

- Liste des bordereaux **de ses étudiants uniquement**, avec des filtres par promotion, type de frais, année et état.
- Consultation du justificatif, puis décision :
  - **Vérifié** : le justificatif est conforme ;
  - **Non conforme** : un motif est obligatoire, et l'étudiant est notifié pour qu'il dépose un nouveau justificatif.
- Toutes les décisions sont journalisées.

### 6.3 États d'un bordereau

```
DÉPOSÉ (en attente de vérification) ──▶ VÉRIFIÉ
            │
            └──▶ NON CONFORME (motif) ──nouveau dépôt──▶ DÉPOSÉ
```

« Vérifié » signifie que **le justificatif a été contrôlé par la section**. La plateforme n'enregistre aucun paiement (contrainte 1). Aucun état ne restreint l'accès aux études (D35).

### 6.4 Confidentialité

- Les bordereaux sont des **documents financiers personnels**. Ils sont visibles uniquement par l'étudiant concerné et par les comptes de **sa section** qui disposent du nouveau groupe de délégation `BORDEREAUX`.
- **Aucun accès** pour l'administrateur plateforme. Pour l'administrateur d'établissement : décision D30.
- Les fichiers sont stockés hors de l'espace public et téléchargés par une route qui contrôle les droits, comme les supports de cours.

### 6.5 Types de frais

La liste est **configurable par établissement**, par exemple : frais académiques, frais d'enrôlement, frais de stage, autres frais. Le type « Autres » est accompagné d'un libellé libre.

---

## 7. Impact sur les interfaces

L'identité visuelle et la présentation des maquettes validées sont **conservées**. Seuls les menus, les listes et quelques écrans évoluent.

| Espace | Évolutions |
|---|---|
| Plateforme | Crée l'établissement et son **administrateur d'établissement**. Le reste est inchangé. |
| **Établissement** *(nouvel espace)* | Tableau de bord avec les chiffres par section ; **Sections** (création, code, responsable, activation) ; modèles de promotions ; années académiques ; types de frais ; communiqués d'établissement. |
| Section | Le titre affiche la section, par exemple « Section Statistique · ISS/KIN ». Toutes les listes sont limitées à la section. Nouveau menu **Bordereaux** ; **Promotions** devient gérable par la section. |
| Enseignant | Les cours sont regroupés par section si l'enseignant en a plusieurs (D32). |
| Étudiant | Nouveau menu **Mes bordereaux**, avec la prise de photo sur mobile. Le profil affiche section et promotion. |
| Inscriptions | Les listes reprennent les vraies sections de l'ISS/KIN et les promotions L1 à M2. L'enseignant choisit sa ou ses sections. |

**Maquettes complémentaires proposées (L0-bis)**, à réaliser **après validation de ce document** et dans le même style :

1. Espace Établissement : tableau de bord et gestion des sections.
2. Création d'une section avec son responsable.
3. Étudiant : « Mes bordereaux », version mobile avec prise de photo.
4. Section : vérification des bordereaux.
5. Mise à jour des formulaires d'inscription et du tableau de bord Section, limité à une section.

---

## 8. Mises à jour du modèle de données

- `Section` : ajout de `code` (unique sur la plateforme), `actif` et `responsable_id`.
- `Promotion` : rattachée à une `Section`, avec un `ordre` pour le tri (L1 < L2 < …) ; `ModelePromotion` est défini au niveau de l'établissement.
- **`section_id`** est ajouté sur toutes les tables propres à une section : Matiere, Cours, Support, Activite, FeuilleNotes, Publication de section, JournalAudit.
- `Utilisateur.role` prend les valeurs `PLATEFORME | ADMIN_ETABLISSEMENT | SECTION_RESPONSABLE | SECTION_DELEGUE | ENSEIGNANT | ETUDIANT`.
- `RattachementSection (utilisateur_id, section_id, statut)` : le rattachement d'un enseignant à une section, validé par celle-ci (D32).
- `ProfilEtudiant` : `section_id` et `promotion_id` (obligatoires).
- **Nouveau** `TypeFrais (etablissement_id, libelle, actif)`.
- **Nouveau** `Bordereau (id, etablissement_id, section_id, etudiant_id, type_frais_id, libelle_autre?, annee_academique_id, date_paiement, fichier_id, statut, motif?, verifie_par?, verifie_le?, depose_le)` et son historique.
- `PermissionDelegue` : ajout du groupe `BORDEREAUX`.

---

## 9. Impact sur le plan de développement

| Lot | Changement |
|---|---|
| L0-bis *(nouveau)* | Maquettes complémentaires (§7), soumises à validation |
| L1 Socle | Inchangé sur le fond. Le modèle de données intègre dès le départ les sections et les bordereaux. |
| L2 Comptes | Ajout de l'administrateur d'établissement, des comptes de section et du cloisonnement par section |
| L3 Référentiel | Gestion des sections par l'établissement et des promotions par la section |
| **L4-bis Bordereaux** *(nouveau)* | Dépôt (photo ou fichier), consultation, téléchargement, vérification par la section |
| L4 à L9 | Inchangés, mais chaque écran est limité à la section |

---

## 10. Décisions à prendre

| # | Question | Proposition |
|---|---|---|
| **D29** | Créer le rôle **Administrateur d'établissement**, chargé des sections et de leurs responsables, en remplacement de l'administrateur principal de D2 ? | Oui |
| **D30** | L'administrateur d'établissement voit-il les **données confidentielles** des sections (étudiants, notes, bordereaux) ? | **Non** : uniquement des chiffres agrégés par section, comme la plateforme |
| **D31** | Accès des sections : **comptes nominatifs** (un par personne, connexion par e-mail) ou un **compte partagé** par section ? | Comptes nominatifs, avec le code unique de la section comme repère (§2.2) |
| **D32** | Un enseignant peut-il être rattaché à **plusieurs sections** ? | Oui : un seul compte, chaque section validant son propre rattachement et ses affectations |
| **D33** | Champs d'un bordereau en plus du type, de l'année et de la date : **montant**, **référence** ou numéro du bordereau, **banque** ? | Référence (facultative). Montant et banque à votre choix. |
| **D34** | Qui définit la liste des **types de frais** ? | L'administrateur d'établissement, avec la liste de départ du §6.5 |
| **D35** | L'état d'un bordereau ne bloque **jamais** l'accès aux cours, supports et notes ? | Oui (contrainte 2) |
| **D36** | « Nouvelle copie numérique » : le téléchargement du document original suffit-il, ou faut-il aussi une **attestation PDF de dépôt** générée par la plateforme ? | Téléchargement de l'original au départ. L'attestation serait une fonction supplémentaire à valider séparément. |
| **D37** | Les 9 sections et codes du §4 sont-ils corrects ? Toutes ont-elles L1 à M2 ? | À confirmer par l'ISS/KIN |
| **D38** | Qui publie les communiqués concernant **tout l'établissement**, comme la rentrée académique ? | L'administrateur d'établissement. Chaque section publie pour sa propre section. |
| **D39** | **Passage de promotion** en fin d'année (L1 vers L2) et **changement de section** d'un étudiant : qui s'en charge ? | Passage de promotion par la section. Changement de section avec l'accord des deux sections, journalisé. Fonction à planifier après le prototype. |

---

## 11. État technique au moment du gel

Le lot L1 avait démarré après la validation des maquettes. Il est **gelé** depuis la réception de ces nouvelles exigences.

| Élément | État |
|---|---|
| Dossier `C:\dev\educ-institut` | Créé, dépôt git initialisé (aucun commit). Le dossier OneDrive est **intact**. |
| Ossature Next.js 16 | Créée ; une partie des dépendances est installée. L'installation des outils de développement (Prisma, Vitest) a **échoué** à cause du réseau. |
| Fichiers écrits | Configuration, styles repris des maquettes, fichiers de traduction FR/EN, configuration de navigation |
| PostgreSQL | **Non installé** : deux tentatives interrompues par des coupures réseau. Un fichier partiel de 18 Mo se trouve dans `C:\dev\_installeurs` et peut être supprimé. |
| Mot de passe PostgreSQL | Généré dans `C:\dev\educ-institut\.secrets\`, exclu de git, encore inutilisé |

Rien de tout cela n'est irréversible. Ces éléments seront adaptés, notamment la navigation et le modèle de données, une fois ce document validé.

---

## 12. Décisions validées par le Groupe KEDO (8 décembre 2026)

| # | Décision |
|---|---|
| D29 | **Validée.** Création du rôle **Administrateur d'établissement**, chargé des sections, de leurs responsables, des années académiques, des types de frais et des communiqués d'établissement. |
| D30 | **Validée.** L'administrateur d'établissement consulte **uniquement des statistiques globales** de son établissement, sans accès aux dossiers confidentiels des sections (étudiants, enseignants, notes, bordereaux). |
| D31 | **Validée.** **Un compte personnel par utilisateur**, sans compte partagé, pour garantir la traçabilité des validations et des actions. Chaque section garde un code unique servant de repère. |
| D32 | **Validée.** Un enseignant peut appartenir à **plusieurs sections avec un seul compte**. Chaque section valide **individuellement** son rattachement et ses affectations. |
| D33 | **Validée.** Un bordereau comporte le type de frais, l'année académique et la date de paiement (obligatoires), ainsi qu'une **référence facultative**. |
| D34 | **Validée.** L'**administrateur d'établissement** définit les types de frais. |
| D35 | **Validée.** L'état d'un bordereau **ne bloque jamais** l'accès de l'étudiant à son compte. Le dépôt d'un bordereau **ne constitue pas** une validation du paiement. |
| D36 | **Validée.** Première version : **téléchargement du document original**. L'attestation PDF sera étudiée ultérieurement. |
| D37 | **Validée comme base de travail.** Les 9 sections et les promotions L1 à M2 sont retenues ; leur liste définitive et leurs codes **restent à confirmer avec l'ISS/KIN**. |
| D38 | **Validée.** L'administrateur d'établissement publie les communiqués destinés à **tout l'établissement**. Chaque section gère ses propres communications. |
| D39 | **Validée.** Chaque section gère le **passage de ses étudiants** en promotion supérieure. Un **changement de section** exige l'accord de la section de départ **et** de la section d'accueil. |

**Prochaine étape :** maquettes complémentaires L0-bis, à valider avant toute reprise du lot L1.

---

## 13. Point nouveau soulevé par la mise à jour des maquettes

| # | Question | Proposition |
|---|---|---|
| **D40** | **Accès d'assistance (D24, D27)** : les données confidentielles appartiennent désormais aux sections, et l'administrateur d'établissement n'y a pas accès (D30). Qui autorise un accès d'assistance ? | La **section concernée** autorise l'accès à ses données. L'**administrateur d'établissement** autorise seulement l'accès à la configuration de l'établissement (sections, types de frais, années). Les règles de D27 restent inchangées : lecture seule, 24 h maximum, sans téléchargement, avec traçabilité. |

---

## 14. Compléments du Groupe KEDO (8 décembre 2026) et mise à jour des maquettes

### 14.1 Précisions validées

| # | Précision | Traduction dans les maquettes et la conception |
|---|---|---|
| P1 | **Code de section généré automatiquement.** Le responsable reçoit une invitation et utilise son compte personnel. | Le code est calculé par le système (préfixe de l'établissement + initiales, suffixe numérique en cas de doublon), **non modifiable à la main** et unique sur toute la plateforme. |
| P2 | **Remplacement d'un bordereau non conforme : l'ancien document est conservé** avec les informations de vérification. | Chaque bordereau a un **historique de versions** : fichier d'origine, dates, état, motif, auteur et date de la vérification. Aucune version n'est supprimée. L'étudiant et la section voient les versions précédentes. |
| P3 | **Chaque section dispose de son propre espace indépendant**, avec les mêmes fonctionnalités. | Une seule conception de l'espace Section, instanciée pour chaque section : nom, code, menus et données de la section connectée uniquement. La maquette Section peut s'ouvrir pour n'importe quelle section. |
| E5 | **Photo prise à travers EDUC_INSTITUT**, conservée dans l'espace de l'étudiant, **lecture automatique des informations de paiement**, **conservation en PDF**. | Caméra intégrée à l'application (cadre de visée, reprise de la photo) ; lecture automatique qui pré-remplit le type, la date et la référence, **toujours vérifiés par l'étudiant** ; copie PDF téléchargeable (photo + informations du bordereau). L'import d'un fichier reste possible. |

### 14.2 Modèle de données

- **Nouvelle table `BordereauVersion`** (bordereau_id, numéro de version, fichier_id, date de paiement, référence, état, motif, vérifié par, vérifié le, déposé le). Le `Bordereau` pointe vers sa version courante. Aucune suppression physique.
- `Bordereau` ajoute `champs_lus` (les informations lues automatiquement, conservées pour la traçabilité) et `source` (`CAMERA_APPLI`, `IMPORT`).

### 14.3 Points à décider

| # | Question | Proposition |
|---|---|---|
| D40 | Qui autorise un accès d'assistance (voir §13) ? | La section concernée pour ses données ; l'administrateur d'établissement pour la seule configuration |
| **D41** | La « copie PDF » demandée est un **PDF de la photo**, accompagné des informations du bordereau. Ce n'est pas l'**attestation officielle** reportée par D36. Est-ce bien ce que vous souhaitez ? | Oui : copie PDF dès la première version ; l'attestation officielle reste à étudier plus tard |
| **D42** | Quelles informations lues sur le bordereau faut-il **conserver** ? La lecture peut repérer date, référence, montant, bénéficiaire, déposant et banque. | Conserver **date et référence** (validées par D33). Ajouter le **montant** et la **banque** seulement si vous le décidez. Le bénéficiaire et le déposant servent uniquement d'aide à la vérification. |
| **D43** | **Où se fait la lecture automatique ?** (a) sur le téléphone de l'étudiant ; (b) sur le serveur d'EDUC_INSTITUT avec un logiciel libre de lecture de texte ; (c) par un service d'intelligence artificielle externe. | **(b) serveur EDUC_INSTITUT** : fonctionne sur les téléphones modestes, aucun envoi à un tiers, sans coût par lecture. (a) impose un téléchargement d'environ 5 Mo et reste lent sur les anciens téléphones. (c) est plus précis sur les photos difficiles, mais coûte à l'usage et envoie un document financier à un tiers. |

**Limite à connaître** : la lecture automatique est une **aide**. Sur un bordereau réel (écriture manuscrite, cachet, photo sombre ou floue), certaines informations peuvent être mal lues ou absentes. L'étudiant vérifie toujours les champs avant d'enregistrer, et la vérification par la section reste inchangée.

### 14.4 Décisions D40 à D43 validées par le Groupe KEDO

| # | Décision |
|---|---|
| D40 | **Validée.** La **section** autorise les accès d'assistance portant sur ses données académiques. L'**administrateur d'établissement** autorise ceux qui portent sur la configuration de l'établissement. Règles de D27 inchangées. |
| D41 | **Validée.** Le PDF est une **copie numérique du bordereau original**, pas une attestation officielle. L'attestation pourra être développée ultérieurement. |
| D42 | **Validée.** Informations conservées : **date de paiement** (obligatoire), **référence**, **montant** et **nom de la banque**, ces trois derniers facultatifs et enregistrés lorsqu'ils figurent sur le bordereau. |
| D43 | **Validée.** La lecture automatique est faite **sur le serveur EDUC_INSTITUT avec un logiciel libre**, sans transmission des documents à un service tiers. Les informations extraites restent **modifiables**. L'étudiant les vérifie avant l'enregistrement, et la section les vérifie lors du contrôle du justificatif. |

**Règle confirmée :** la lecture automatique est une **assistance**. Elle ne constitue **jamais** une validation automatique du paiement.

Conséquence sur le modèle de données : la table `Bordereau` (et `BordereauVersion`) ajoute `montant` et `banque` (facultatifs). Le champ `champs_lus` garde la trace de ce qui a été lu automatiquement, et `champs_modifies` la trace de ce que l'étudiant a corrigé.

---

## 15. Validation définitive des maquettes

**8 décembre 2026 : le Groupe KEDO valide définitivement les maquettes L0 et L0-bis** (`C:\dev\educ-institut\maquettes`), qui intègrent les décisions D1 à D43 et les précisions P1 à P3 et E5. Elles constituent la référence visuelle et fonctionnelle du développement. Toute modification ultérieure de leur apparence ou de leur comportement sera signalée et soumise à validation.
