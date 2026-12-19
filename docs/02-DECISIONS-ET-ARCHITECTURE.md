# EDUC_INSTITUT — Décisions validées et architecture mise à jour

**Destinataire :** Groupe KEDO
**Date :** 8 décembre 2026
**Complète :** [01-RAPPORT-PHASE-1.md](01-RAPPORT-PHASE-1.md). En cas de divergence, **ce document prévaut**.

---

## 1. Décisions du Groupe KEDO (8 décembre 2026)

| # | Décision | Conséquence technique |
|---|---|---|
| D1 | Le rôle **Administrateur plateforme** est réservé au Groupe KEDO. Il crée les établissements et leur premier administrateur. | Nouveau rôle `PLATEFORME` et un espace dédié, minimal (§2). |
| D2 | Un **administrateur principal** par établissement pour le lancement, qui pourra **déléguer** certaines responsabilités. | Modèle « admin principal + délégués à permissions » (§3). |
| D4 | Les matières déclarées par l'enseignant sont des **demandes**. | Table `DemandeAffectation`. Seule la section crée les `AffectationEnseignant` définitives. |
| D5 | « Soumis » et « En attente » sont fusionnés. **La validation rend la note visible automatiquement.** | Statuts : `BROUILLON` → `EN_ATTENTE_VALIDATION` → `A_CORRIGER` / `VALIDEE`. Le statut « Publié » du cahier des charges est confondu avec « Validé » (affiché « Validée — visible par les étudiants »). |
| D6 | Les résultats d'exercices et d'interrogations sont **distincts** des notes officielles. | Deux domaines séparés : `Tentative` (résultats pédagogiques) et `FeuilleNotes` / `Note` (notes officielles). Aucun transfert automatique entre eux. |
| D7 | Connexion par **e-mail**. Le matricule reste l'identifiant académique. | E-mail unique sur la plateforme. Matricule unique **par établissement**, modifiable par la section. |
| D14 | PostgreSQL sera installé localement, **mais pas avant la validation de l'architecture**. | Aucune installation réalisée à ce stade. |
| Technique | **Next.js + PostgreSQL** validés. Le projet sera déplacé hors de OneDrive. | Le déplacement se fera au démarrage du lot L1 (voir §6). |
| Précision | L'administrateur plateforme **n'a pas accès** aux données académiques confidentielles. | Cloisonnement imposé par les politiques et la base de données (§2). |

---

## 2. Rôle Administrateur plateforme (Groupe KEDO)

### Ce qu'il peut faire
- Créer, modifier, suspendre ou réactiver un **établissement** : nom, sigle, ville, pays, statut.
- Créer le **premier administrateur principal** d'un établissement, puis le remplacer en cas de départ ou de compte perdu.
- Consulter un **état technique** de la plateforme : liste des établissements, leur statut, la date de création. Les compteurs agrégés restent à valider (D23).
- Consulter le journal d'audit **de ses propres actions** (niveau plateforme).

### Ce qu'il ne peut pas faire
Les étudiants, les enseignants, les notes, les supports, les activités, les publications internes, les profils et le journal d'audit d'un établissement lui restent inaccessibles.

### Comment c'est garanti
- Le compte `PLATEFORME` n'est **rattaché à aucun établissement** (`etablissement_id` nul).
- Chaque requête vers une donnée académique exige un `etablissement_id` issu de la session. Pour ce rôle, cette valeur n'existe pas, donc l'accès est refusé par construction.
- La sécurité au niveau des lignes (RLS) de PostgreSQL refuse en plus toute lecture des tables académiques si aucun établissement n'est défini dans le contexte de la session.
- Un test automatisé vérifie que le rôle `PLATEFORME` reçoit une erreur 403 sur toutes les routes académiques.
- Ses actions (création d'établissement, création d'un administrateur) sont journalisées.

---

## 3. Administration de l'établissement : principal et délégués (D2)

| Type de compte | Création | Droits |
|---|---|---|
| **Administrateur principal** | Par la plateforme (KEDO) | Tous les droits de la section sur **son** établissement, plus la gestion des délégués. |
| **Délégué de section** | Par l'administrateur principal | Uniquement les **groupes de permissions** qui lui sont attribués. |

Groupes de permissions **proposés** pour la délégation :

| Groupe | Contenu |
|---|---|
| `COMPTES` | Examiner, valider, refuser et suspendre les comptes. Modifier les profils. |
| `REFERENTIEL` | Gérer les sections, promotions, matières, cours et affectations. |
| `SUPPORTS` | Publier et organiser les supports de cours. |
| `PUBLICATIONS` | Publier communiqués, annonces, affiches et images. Gérer les autorisations de publication des enseignants. |
| `NOTES` | Examiner, valider ou renvoyer les feuilles de notes. |
| *Réservé au principal* | Gérer les délégués, supprimer définitivement un compte, consulter tout le journal d'audit. |

En base, les rôles de section sont `SECTION_PRINCIPAL` et `SECTION_DELEGUE`. La table `PermissionDelegue (utilisateur_id, groupe)` enregistre les groupes attribués. Chaque contrôle d'accès vérifie le **groupe**, et pas seulement le rôle.

---

## 4. Circuit des notes officielles (D5)

```
BROUILLON ──soumettre──▶ EN ATTENTE DE VALIDATION ──valider──▶ VALIDÉE (visible par les étudiants concernés)
    ▲                               │
    └────────── À CORRIGER ◀──renvoyer (commentaire obligatoire)
```

- L'enseignant ne peut modifier une feuille qu'au statut `BROUILLON` ou `A_CORRIGER`.
- Seul un compte section disposant du groupe `NOTES` peut valider ou renvoyer une feuille. **Un enseignant ne le peut jamais.**
- À la validation, une notification est envoyée à chaque étudiant concerné. La feuille ne peut plus être modifiée. Une correction ultérieure exige une procédure de rectification, à définir (D25).
- L'historique est immuable : qui, quand, de quel statut à quel statut, avec quel commentaire.

## 5. Résultats pédagogiques et notes officielles (D6)

| | Résultats d'activités | Notes officielles |
|---|---|---|
| Origine | Exercices et interrogations (correction automatique ou manuelle) | Saisie de l'enseignant dans une feuille de notes |
| Validation section | Non | **Oui, toujours** |
| Visibilité pour l'étudiant | Selon la règle de l'enseignant | Seulement à l'état `VALIDEE` |
| Où l'étudiant les voit | « Exercices » et « Progression » | « Mes notes » |
| Libellé à l'écran | « Résultat », « Score » | « Note officielle » |

Les deux ne sont jamais mélangés à l'écran ni dans les calculs.

---

## 6. Déplacement du projet hors de OneDrive

- **Lot L0 (maquettes) :** des fichiers HTML statiques, sans `node_modules`. Ils restent dans le dossier actuel pour que vous puissiez les ouvrir facilement.
- **Début du lot L1 :** création de `C:\dev\educ-institut` (chemin à confirmer), initialisation git, puis **copie** des maquettes, de la documentation et des ressources. Le dossier OneDrive actuel ne sera ni vidé ni supprimé sans votre accord.

---

## 7. Mises à jour du modèle de données

- `Utilisateur.role` prend les valeurs `PLATEFORME | SECTION_PRINCIPAL | SECTION_DELEGUE | ENSEIGNANT | ETUDIANT`.
- `Utilisateur.etablissement_id` est **nul uniquement** pour `PLATEFORME`. Une contrainte en base l'impose.
- Nouvelle table `PermissionDelegue (utilisateur_id, groupe)`.
- `FeuilleNotes.statut` prend les valeurs `BROUILLON | EN_ATTENTE_VALIDATION | A_CORRIGER | VALIDEE`.
- `ProfilEtudiant.matricule` est unique sur le couple (`etablissement_id`, `matricule`), lorsqu'il est renseigné.
- `JournalAudit.etablissement_id` est nul pour les actions de niveau plateforme.

---

## 8. Décisions encore ouvertes

Points restants du rapport 01 (non bloquants pour L0) : **D8** (critères des réponses courtes), **D9** (règles des interrogations), **D10** (barème), **D11** (PDF / IA), **D12** (e-mail / SMS), **D13** (pièces jointes des enseignants), **D15** (logo), **D16** (photos), **D17** (page Établissements), **D18** (suppression de compte), **D19** (tableau de bord étudiant), **D20** (fonctions déduites).

Nouveaux points issus des décisions du 8 décembre :

| # | Question | Proposition |
|---|---|---|
| D21 | Les groupes de permissions du §3 conviennent-ils ? Un délégué peut-il recevoir `NOTES` ? | Oui, le découpage proposé. `NOTES` peut être délégué. |
| D22 | Un **enseignant** peut-il aussi être délégué de section ? | **Non**, pour éviter qu'un enseignant valide ses propres notes. Les délégués sont des comptes administratifs distincts. |
| D23 | L'administrateur plateforme voit-il les **effectifs agrégés** de chaque établissement (nombre d'étudiants, d'enseignants) ? | Oui, uniquement des chiffres agrégés, sans aucun nom ni aucune donnée individuelle. |
| D24 | Accès d'assistance : la plateforme peut-elle consulter un établissement pour l'aider (support) ? | **Non** dans le prototype. Plus tard, éventuellement, sur autorisation explicite et temporaire de l'admin principal, avec journalisation. |
| D25 | Comment corriger une note **déjà validée** ? | Procédure de rectification : l'enseignant demande, la section valide, avec un historique conservé. |

> Les points D21 à D25 ont été tranchés par le Groupe KEDO : voir §9.

---

## 9. Décisions D21 à D25 (Groupe KEDO)

| # | Décision | Conséquence technique |
|---|---|---|
| D21 | Les groupes de droits proposés au §3 sont validés, **avec des permissions limitées**. | Un délégué ne reçoit que les groupes cochés par l'administrateur principal. Par défaut, il n'en a aucun. Les actions réservées au principal restent non délégables. |
| D22 | Un **enseignant peut être délégué** si la section lui attribue officiellement ce rôle. | Un même compte peut cumuler le rôle `ENSEIGNANT` et des groupes de délégation. L'attribution est journalisée. Voir la règle de séparation ci-dessous. |
| D23 | La plateforme voit les **effectifs globaux** de chaque établissement, sans données personnelles ni notes individuelles. | Seule une requête de comptage est exposée (étudiants, enseignants, promotions actifs). Aucun identifiant individuel n'est renvoyé. |
| D24 | Accès d'assistance possible **avec autorisation préalable** et **historique obligatoire**. | Nouvelle entité `AccesAssistance` (détails ci-dessous). |
| D25 | Une note validée ne se corrige qu'**avec l'autorisation de la section**. L'ancienne note est conservée. La note corrigée repasse en validation. | Nouveau circuit de rectification avec versions des notes (détails ci-dessous). |

### 9.1 Règle de séparation des tâches (D22)

Le cahier des charges impose que **« les enseignants ne doivent pas pouvoir valider eux-mêmes les notes officielles »**. Pour respecter cette règle avec D22 :

- un enseignant-délégué qui possède le groupe `NOTES` **ne peut ni valider, ni renvoyer, ni autoriser la rectification** d'une feuille portant sur **ses propres cours** ;
- ces feuilles sont traitées par l'administrateur principal ou par un autre délégué ;
- ce contrôle est fait côté serveur et couvert par un test automatisé.

*À confirmer par le Groupe KEDO (D26).*

### 9.2 Accès d'assistance (D24)

1. L'administrateur plateforme crée une **demande d'accès** : motif, périmètre (modules concernés), durée demandée.
2. L'**administrateur principal** de l'établissement l'accepte ou la refuse. Il peut la révoquer à tout moment.
3. L'accès est **temporaire**. Il expire automatiquement à la fin de la durée accordée.
4. **Chaque action** réalisée pendant l'accès est journalisée et **visible par l'établissement** dans son journal d'audit.

Proposition de réglage par défaut (D27) : accès **en lecture seule**, **24 h maximum**, sans téléchargement des fichiers.

### 9.3 Rectification d'une note validée (D25)

```
VALIDÉE ──demande (enseignant ou section, motif obligatoire)──▶ RECTIFICATION DEMANDÉE
RECTIFICATION DEMANDÉE ──section autorise──▶ EN RECTIFICATION (modifiable par l'enseignant)
RECTIFICATION DEMANDÉE ──section refuse───▶ VALIDÉE (inchangée)
EN RECTIFICATION ──enseignant soumet──▶ EN ATTENTE DE VALIDATION ──▶ VALIDÉE (nouvelle version) / À CORRIGER
```

- Chaque note est **versionnée** dans une table `NoteVersion (note_id, valeur, version, auteur, date, motif)`. L'ancienne valeur n'est jamais écrasée.
- L'historique de la feuille conserve la demande, l'autorisation, la modification et la nouvelle validation.
- Les étudiants concernés sont notifiés lorsque la nouvelle version est validée.

Point à trancher (D28) : **que voit l'étudiant pendant la rectification ?**
Proposition : il continue de voir l'**ancienne note validée**, accompagnée de la mention « en cours de rectification ». La nouvelle note ne s'affiche qu'après sa validation.

### 9.4 Mises à jour du modèle de données

- `FeuilleNotes.statut` ajoute les valeurs `RECTIFICATION_DEMANDEE | EN_RECTIFICATION`.
- Nouvelles tables :
  - `NoteVersion` ;
  - `DemandeRectification (feuille_id, demandeur_id, motif, statut, decideur_id, date)` ;
  - `AccesAssistance (etablissement_id, demandeur_id, motif, perimetre, lecture_seule, debut, fin, statut, approuve_par, revoque_le)`.
- `PermissionDelegue` peut désormais concerner un compte `ENSEIGNANT`.

### 9.5 Décisions D26 à D28 (validées par le Groupe KEDO)

| # | Décision |
|---|---|
| D26 | **Validée.** Un enseignant-délégué ne peut ni valider, ni renvoyer, ni autoriser la rectification des notes de **ses propres cours**. Ces opérations reviennent à l'administrateur principal ou à un autre délégué autorisé. Le contrôle est fait côté serveur et couvert par un test. |
| D27 | **Validée.** L'accès d'assistance est en lecture seule, limité à 24 h maximum, sans téléchargement de fichiers, avec une traçabilité obligatoire. |
| D28 | **Validée.** Pendant une rectification, l'étudiant voit l'ancienne note validée avec la mention « En cours de rectification ». La nouvelle note n'est visible qu'après validation par la section. |

Points encore ouverts, non bloquants : D8 à D13, D15 à D18, D20.

---

## 10. Validation du lot L0

**8 décembre 2026 : les maquettes du lot L0 (`maquettes/`) sont validées par le Groupe KEDO.** Elles servent désormais de référence visuelle pour le développement. Toute modification ultérieure de leur apparence sera signalée et soumise à validation.

---

## 11. Évolution du cahier des charges (sections autonomes et bordereaux)

Les décisions D29 à D39 du 8 décembre 2026 sont consignées dans [04-EVOLUTION-SECTIONS-ET-BORDEREAUX.md](04-EVOLUTION-SECTIONS-ET-BORDEREAUX.md). **Elles remplacent la décision D2** (« administrateur principal » pour tout l'établissement), au profit de deux niveaux : administrateur d'établissement et responsables de section. Les décisions D21, D22, D25 et D26 s'appliquent désormais à l'intérieur de chaque section.
