# EDUC_INSTITUT — Rapport de phase 1 (cadrage)

**Destinataire :** Groupe KEDO (NTUMBA KINGOLO Donat, MOBENGO G'BAMA Kelly)
**Date :** 8 décembre 2026
**Statut :** en attente d'approbation. Aucune dépendance installée, aucun code produit.

---

## 1. Audit de l'existant

| Élément | Constat |
|---|---|
| Dossier projet | Contient uniquement 2 images : le logo (`…16.18.16.jpeg`) et la maquette (`…16.18.17.jpeg`). Pas de code, pas de dépôt git. |
| Node.js / npm / pnpm | Installés (Node 24.14, npm 11.9, pnpm 11.22). |
| Git | Installé (2.54), mais le dossier n'est pas un dépôt. |
| Base de données | Aucune (ni PostgreSQL, ni MySQL). |
| Docker / PHP | Absents. |
| Python | Non fonctionnel (alias Windows Store). |
| Emplacement | Dossier synchronisé par **OneDrive** : risque de conflits avec `node_modules` et les fichiers de build (voir risques). |

**Logo :** JPEG sur fond blanc, sans transparence et sans version vectorielle. Il fonctionne sur un en-tête blanc, mais pas sur la barre latérale bleu marine de la maquette.

**Maquette :** quatre écrans de référence. Il n'y a **pas d'écran pour le tableau de bord étudiant**, ni pour les formulaires. Ces écrans seront déduits du même style.

---

## 2. Compréhension du projet

EDUC_INSTITUT est une plateforme web **SaaS multiétablissements** de gestion académique, portée par le Groupe KEDO. L'ISS/KIN est le premier établissement pilote. Chaque établissement est un environnement isolé, avec ses utilisateurs, ses sections, ses promotions, ses matières, ses supports, ses notes et ses publications.

Trois espaces :

- **Section :** l'administration de l'établissement. Elle valide les comptes, gère le référentiel académique, valide les notes et publie les communiqués officiels.
- **Enseignant :** publie les supports, crée les exercices et les interrogations, et saisit puis soumet les notes.
- **Étudiant :** consulte les supports, fait les exercices, consulte ses notes validées et ses communiqués.

Les principes qui structurent le projet :

- validation humaine à deux niveaux : les comptes par la section, les notes par la section ;
- isolation stricte entre établissements ;
- contrôle des droits côté serveur ;
- interface bilingue FR/EN ;
- conception responsive ;
- aucun paiement.

---

## 3. Modules identifiés

| # | Module | Contenu |
|---|---|---|
| M0 | Socle | Projet, design system (couleurs, typographie, composants), i18n, mises en page, base de données |
| M1 | Multiétablissements | Établissements, contexte « tenant », isolation des données |
| M2 | Authentification | Inscriptions étudiant et enseignant, connexion, sessions, récupération du compte |
| M3 | Comptes et validation | Statuts En attente / Actif / Refusé / Suspendu, décisions de la section, suppression contrôlée |
| M4 | Référentiel académique | Sections/facultés, promotions, années académiques, semestres, matières, affectations |
| M5 | Supports de cours | Téléversement, stockage sécurisé, organisation, téléchargement autorisé |
| M6 | Exercices et interrogations | Éditeur de questions (5 types), disponibilité, durée, passation |
| M7 | Correction | Correction automatique (QCM, V/F, réponse courte) et manuelle |
| M8 | Notes | Circuit Brouillon → Soumis → À corriger / Validé → Publié, avec historique |
| M9 | Publications | Communiqués, annonces, affiches et images (section), autorisations des enseignants |
| M10 | Notifications | Centre de notifications, lu / non lu |
| M11 | Tableaux de bord et progression | Statistiques réelles par espace, progression de l'étudiant |
| M12 | Journal d'audit | Traçabilité des actions administratives |
| M13 | Site public | Accueil, À propos, Fonctionnalités, Établissements, Contact, Choix du profil |
| M14 | Génération de questions depuis un PDF | **Optionnel, à valider** (voir décisions D11) |

---

## 4. Parcours utilisateurs

### 4.1 Étudiant
1. Accueil → « Créer un compte » → Choix du profil → **Espace Étudiant**.
2. Formulaire : établissement, **puis** section (filtrée), **puis** promotion (filtrée), identité, e-mail, téléphone, matricule (facultatif), mot de passe.
3. Le compte passe au statut **En attente**. À la connexion, l'étudiant voit un écran « Compte en attente de validation » et aucun accès protégé.
4. La section valide le compte. L'étudiant reçoit une notification (et un e-mail, si cette option est retenue).
5. L'étudiant accède à son tableau de bord : cours, supports, exercices, notes validées, communiqués, progression.
6. Il fait un exercice : il ouvre l'activité, répond, soumet, puis voit le résultat selon les règles fixées par l'enseignant.

### 4.2 Enseignant
1. Choix du profil → **Espace Enseignant** → formulaire dédié (fonction académique, section, matières et promotions demandées).
2. Le compte passe au statut **En attente**. La section valide le compte **et confirme les affectations**.
3. L'enseignant accède à son tableau de bord : cours affectés, supports, exercices, interrogations, notes.
4. Il publie un support : il choisit un cours affecté, téléverse le fichier et ajoute une description. Les étudiants de la promotion sont notifiés.
5. Il crée une activité : il rédige les questions, les réponses attendues et le barème, fixe la durée et les dates, prévisualise, puis publie.
6. Il gère les notes : il saisit un brouillon, le soumet et la section est notifiée. Si la feuille revient « À corriger », il la corrige et la soumet de nouveau.

### 4.3 Section
1. Le premier compte est créé par le Groupe KEDO. Il n'existe aucune inscription publique pour ce rôle.
2. Le tableau de bord affiche les effectifs, les demandes en attente, l'activité récente et les notes à valider.
3. Les demandes d'inscription se traitent depuis une liste : examen du dossier, puis Valider / Refuser avec un motif.
4. Le référentiel se gère par écran : promotions, matières, affectations des enseignants.
5. Les notes se valident feuille par feuille : la section examine la feuille, puis la valide (les étudiants sont notifiés) ou la renvoie avec un commentaire.
6. Les publications se font depuis un écran dédié : communiqué, annonce ou affiche, avec un ciblage établissement / section / promotion.

### 4.4 Plateforme (Groupe KEDO)
Création d'un établissement et de son premier administrateur de section. **Ce rôle reste à confirmer** (décision D1).

---

## 5. Architecture technique proposée

### 5.1 Pile recommandée

| Couche | Choix | Justification |
|---|---|---|
| Application | **Next.js (App Router) + TypeScript** | Node est déjà présent. Un seul langage du front au back. Le rendu serveur et les contrôles d'accès se font côté serveur. Les pages publiques sont bien référencées et rapides sur des connexions lentes. |
| UI | **Tailwind CSS + composants maison inspirés de shadcn/ui** + icônes Lucide | Permet de reproduire fidèlement la maquette, avec des composants accessibles et cohérents. |
| Base de données | **PostgreSQL** | Relationnel et robuste. Offre la sécurité au niveau des lignes (RLS), utile pour l'isolation multiétablissements. |
| Accès aux données | **Prisma ORM** | Schéma typé, migrations versionnées, jeux de données de démonstration (seed). |
| Authentification | Sessions serveur en base, cookie `HttpOnly` / `Secure` / `SameSite`, hachage **Argon2id** | Pas de jeton stocké dans le navigateur. Une session peut être révoquée à la suspension du compte. |
| Validation | **Zod** (schémas partagés entre formulaires et serveur) | Une seule source de vérité pour les règles de saisie. |
| i18n | **next-intl** avec des fichiers `messages/fr.json` et `messages/en.json`, et la langue dans l'URL (`/fr/…`, `/en/…`) | Traduction centralisée. La langue est enregistrée dans le profil de l'utilisateur et dans un cookie. |
| Fichiers | Prototype : disque local **hors du dossier public**. Production : stockage objet compatible S3 (MinIO, Cloudflare R2, etc.) | Les téléchargements passent toujours par une route qui vérifie les droits. Aucun lien public direct. |
| E-mails | Service SMTP (à choisir), avec un adaptateur remplaçable | Nécessaire pour la récupération du mot de passe et les notifications par e-mail. |
| Tests | **Vitest** (unitaires et services) + **Playwright** (parcours complets, mobile et bureau) | Couvre les règles de gestion, les permissions et l'isolation. |

**Alternative écartée pour le prototype :** une API séparée (NestJS ou Laravel) avec un front React. C'est plus lourd à maintenir pour une petite équipe, et PHP n'est pas installé. Le découpage en couches proposé (§5.2) permet d'extraire une API plus tard si une application mobile native est demandée.

**Limites du choix :**
- Next.js évolue vite et demande de la rigueur sur la séparation client / serveur.
- La RLS PostgreSQL ajoute de la complexité. Je propose de l'activer en défense en profondeur, en complément du filtrage applicatif.

### 5.2 Couches (séparation des responsabilités)

```
Interface (pages, composants)       → aucune logique métier
Actions serveur / routes API        → authentification, validation Zod, appel d'un service
Services métier (domain)            → règles de gestion et transitions de statut
Politiques (policies)               → « qui peut faire quoi » : fonctions pures et testées
Dépôts (repositories)               → accès Prisma, filtre établissement systématique
Infrastructure                      → stockage de fichiers, e-mail, journal d'audit
```

### 5.3 Isolation multiétablissements

- Modèle **base partagée, schéma partagé** : chaque table métier porte un `etablissement_id`.
- L'`etablissement_id` est **toujours lu depuis la session**, jamais depuis le formulaire ou l'URL. Seule exception : le choix de l'établissement à l'inscription, contrôlé contre la liste des établissements actifs.
- Tous les dépôts imposent ce filtre. Des tests automatiques tentent des accès croisés entre deux établissements de test.
- La RLS PostgreSQL sert de seconde barrière.
- Les fichiers sont rangés par établissement : `etablissements/{id}/supports/...`.

### 5.4 Sécurité

- Mots de passe en Argon2id.
- Limitation des tentatives de connexion.
- Jetons de réinitialisation à usage unique, avec expiration.
- Sessions invalidées à la suspension, au refus ou au changement de mot de passe.
- Protection CSRF, et en-têtes de sécurité (CSP, HSTS, etc.).
- Téléversements contrôlés : liste blanche d'extensions **et** de types MIME réels, taille maximale, noms de fichiers régénérés, aucune exécution, téléchargement en `Content-Disposition: attachment`.
- Journal d'audit pour toute action de la section : validation, refus, suspension, modification, suppression, décision sur les notes.
- Suppression « douce » (archivage ou anonymisation). Les notes validées et l'historique sont conservés.
- Les secrets restent dans des variables d'environnement serveur, jamais dans le code client.
- Sauvegardes : `pg_dump` quotidien chiffré et sauvegarde du stockage des fichiers, avec une procédure de restauration testée.

---

## 6. Modèle de données (proposition)

### 6.1 Entités principales

| Entité | Champs clés | Remarques |
|---|---|---|
| `Etablissement` | id, nom, sigle, ville, pays, statut, logo? | ISS/KIN = premier enregistrement |
| `Section` | id, etablissement_id, nom, code | Section ou faculté |
| `AnneeAcademique` | id, etablissement_id, libelle (2026-2027), active | |
| `Promotion` | id, etablissement_id, section_id, libelle (L1, L2…), actif | Désactivable |
| `Matiere` | id, etablissement_id, section_id, intitule, code, credits? | |
| `Cours` | id, etablissement_id, matiere_id, promotion_id, annee_id, semestre | Une matière enseignée dans une promotion pour une année et un semestre |
| `AffectationEnseignant` | cours_id, enseignant_id | Une affectation n'existe qu'une fois confirmée par la section |
| `Utilisateur` | id, etablissement_id?, role, statut, email (unique), telephone, nom, postnom, prenom, mot_de_passe_hash, langue, motif_statut, supprime_le? | Rôles : PLATEFORME, SECTION, ENSEIGNANT, ETUDIANT |
| `ProfilEtudiant` | utilisateur_id, matricule? (unique par établissement), section_id, promotion_id | |
| `ProfilEnseignant` | utilisateur_id, fonction_academique, section_id, peut_publier_communiques | |
| `DemandeAffectation` | enseignant_id, matiere_id, promotion_id, statut | Ce que l'enseignant déclare à l'inscription, à confirmer par la section |
| `Session`, `JetonReinitialisation` | | Authentification |
| `Fichier` | id, etablissement_id, cle_stockage, nom_original, mime, taille, empreinte_sha256, televerse_par | |
| `Support` | id, etablissement_id, cours_id, titre, description, fichier_id, auteur_id, publie_le, supprime_le? | |
| `Activite` | id, etablissement_id, cours_id, type (EXERCICE / INTERROGATION), titre, description, duree_min?, ouvre_le, ferme_le, regle_resultats, statut (BROUILLON / PUBLIEE / CLOTUREE), support_source_id? | |
| `Question` | id, activite_id, type (QCM / VRAI_FAUX / COURTE / DEVELOPPEE / MANUELLE), enonce, points, ordre | |
| `ChoixReponse` | id, question_id, libelle, correct | QCM et vrai/faux |
| `ReponseAcceptee` | id, question_id, valeur, sensible_casse | Réponse courte |
| `Tentative` | id, activite_id, etudiant_id, debut, soumise_le, score_auto, score_final, statut_correction | |
| `ReponseEtudiant` | tentative_id, question_id, contenu, points_auto?, points_manuels?, corrige_par? | |
| `FeuilleNotes` | id, etablissement_id, cours_id, libelle_evaluation, bareme_max, statut, enseignant_id | Statuts : §8 |
| `Note` | feuille_id, etudiant_id, valeur, observation | |
| `HistoriqueFeuilleNotes` | feuille_id, de_statut, vers_statut, acteur_id, commentaire, date | Historique immuable |
| `Publication` | id, etablissement_id, type (COMMUNIQUE / ANNONCE / AFFICHE / AVIS), titre, contenu, auteur_id, cible (ETABLISSEMENT / SECTION / PROMOTION), cible_id?, publie_le | |
| `PublicationImage` | publication_id, fichier_id | **Section uniquement** |
| `Notification` | id, utilisateur_id, type, cle_message_i18n, parametres_json, lien, lu_le? | Traduite à l'affichage |
| `JournalAudit` | id, etablissement_id, acteur_id, action, entite, entite_id, avant_json, apres_json, ip, date | Ajout seulement, jamais de modification |

### 6.2 Relations principales

```
Etablissement 1─n Section 1─n Promotion 1─n ProfilEtudiant
Etablissement 1─n Matiere ─┐
Promotion ─────────────────┼─ Cours (+ AnneeAcademique, semestre) ─n AffectationEnseignant n─ Enseignant
                           │
Cours 1─n Support          Cours 1─n Activite 1─n Question 1─n ChoixReponse / ReponseAcceptee
Activite 1─n Tentative 1─n ReponseEtudiant
Cours 1─n FeuilleNotes 1─n Note n─1 Etudiant ; FeuilleNotes 1─n HistoriqueFeuilleNotes
Etablissement 1─n Publication ; Utilisateur 1─n Notification ; Etablissement 1─n JournalAudit
```

---

## 7. Rôles et permissions

| Action | Plateforme* | Section | Enseignant | Étudiant |
|---|:-:|:-:|:-:|:-:|
| Créer un établissement et son premier admin section | ✅ | — | — | — |
| Valider / refuser / suspendre / réactiver un compte | — | ✅ (son étab.) | — | — |
| Modifier les infos d'un étudiant ou d'un enseignant | — | ✅ | son profil (champs limités) | son profil (champs limités) |
| Supprimer un compte (procédure contrôlée) | — | ✅ | — | — |
| Gérer sections, promotions, matières, cours, affectations | — | ✅ | — | — |
| Publier un support | — | ✅ | ✅ (ses cours) | — |
| Consulter et télécharger un support | — | ✅ | ✅ (ses cours) | ✅ (sa promotion) |
| Créer un exercice ou une interrogation | — | ❌ | ✅ (ses cours) | — |
| Répondre à une activité | — | — | — | ✅ (sa promotion) |
| Corriger manuellement | — | — | ✅ (ses activités) | — |
| Saisir et soumettre des notes | — | — | ✅ (ses cours) | — |
| Valider ou renvoyer une feuille de notes | — | ✅ | ❌ | — |
| Voir les notes validées | — | ✅ | ✅ (ses cours) | ✅ **les siennes uniquement** |
| Publier un communiqué | — | ✅ | si autorisé, **sans image** | — |
| Publier une image ou une affiche | — | ✅ **seul** | ❌ | ❌ |
| Autoriser un enseignant à publier | — | ✅ | — | — |
| Consulter le journal d'audit | ✅ | ✅ (son étab.) | — | — |

\* Rôle à confirmer (D1). Un compte au statut autre qu'**Actif** n'a accès à aucune fonction protégée. Toutes ces vérifications se font **côté serveur**, dans la couche « politiques ».

---

## 8. Circuit des notes (proposition à valider)

```
BROUILLON ──soumettre──▶ SOUMIS / EN ATTENTE DE VALIDATION ──valider──▶ VALIDÉ ──publier──▶ PUBLIÉ (visible étudiants)
     ▲                              │
     └──────── À CORRIGER ◀─renvoyer (commentaire obligatoire)
```

- L'enseignant ne peut modifier une feuille qu'au statut BROUILLON ou À CORRIGER.
- Chaque transition est enregistrée dans `HistoriqueFeuilleNotes` et dans le journal d'audit, et déclenche une notification.
- La requête « notes de l'étudiant » ne lit **que** les feuilles au statut PUBLIÉ, et uniquement pour l'étudiant connecté.

---

## 9. Structure de dossiers proposée

```
educ-institut/
├─ prisma/
│  ├─ schema.prisma
│  ├─ migrations/
│  └─ seed/                     # données de DÉMO clairement marquées [TEST]
├─ messages/
│  ├─ fr.json
│  └─ en.json
├─ public/brand/                # logo (emblème seul), photos des profils
├─ src/
│  ├─ app/[locale]/
│  │  ├─ (public)/              # accueil, a-propos, fonctionnalites, etablissements, contact
│  │  ├─ (auth)/                # profils, inscription/etudiant, inscription/enseignant, connexion, mot-de-passe-oublie, en-attente
│  │  ├─ section/               # tableau-de-bord, demandes, etudiants, enseignants, promotions, matieres, supports, notes, publications, audit, parametres
│  │  ├─ enseignant/            # tableau-de-bord, cours, supports, activites, corrections, notes, communiques, parametres
│  │  ├─ etudiant/              # tableau-de-bord, cours, activites, notes, progression, communiques, parametres
│  │  └─ notifications/
│  ├─ app/api/fichiers/[id]/    # téléchargement contrôlé
│  ├─ components/
│  │  ├─ ui/                    # boutons, cartes, tableaux, formulaires, badges de statut
│  │  ├─ layout/                # en-tête public, barre latérale, menu mobile, sélecteur FR/EN
│  │  └─ features/              # composants propres à chaque module
│  ├─ server/
│  │  ├─ auth/                  # sessions, hachage, garde des routes
│  │  ├─ tenancy/               # contexte établissement
│  │  ├─ policies/              # matrice des permissions
│  │  ├─ modules/
│  │  │  ├─ accounts/  academic/  supports/  activities/  grading/
│  │  │  ├─ publications/  notifications/  dashboards/  audit/
│  │  │  └─ (chacun : service.ts, repository.ts, schemas.ts, *.test.ts)
│  │  └─ infra/                 # storage/, mail/, db.ts
│  ├─ lib/                      # utilitaires partagés
│  └─ i18n/                     # configuration next-intl
├─ storage/                     # fichiers téléversés (prototype, hors public, ignoré par git)
├─ tests/e2e/                   # Playwright
├─ docs/                        # rapports, documentation de présentation
└─ .env.example                 # sans aucun secret
```

---

## 10. Plan de développement

Chaque lot se termine par des tests puis une démonstration, et attend votre validation avant le lot suivant.

| Lot | Contenu | Critères d'acceptation | Tests |
|---|---|---|---|
| **L0 — Maquettes** (phase 4) | Écrans clés en HTML statique fidèle à la maquette : accueil, profils, inscription, connexion, 3 tableaux de bord, vue mobile | Validation visuelle par le Groupe KEDO | Revue sur bureau et mobile |
| **L1 — Socle** | Projet Next.js, design system, i18n FR/EN, mises en page (en-tête, barre latérale, menu mobile), PostgreSQL + Prisma, seed ISS/KIN | Sélecteur FR/EN fonctionnel et mémorisé, rendu conforme à la maquette | Tests de rendu, lint, types |
| **L2 — Authentification et comptes** | Inscriptions étudiant et enseignant, connexion, écran « en attente », validation / refus / suspension par la section, récupération du mot de passe, audit | Un compte en attente n'accède à rien. Une suspension coupe la session. | Unitaires (politiques) + E2E (parcours) |
| **L3 — Référentiel académique** | Sections, années, promotions, matières, cours, affectations, gestion des étudiants et enseignants | Les listes déroulantes d'inscription sont filtrées. Un enseignant ne voit que ses cours. | Tests d'isolation entre 2 établissements |
| **L4 — Supports** | Téléversement, liste, recherche, filtres, téléchargement contrôlé | Un étudiant d'une autre promotion ou d'un autre établissement reçoit une erreur 403 | Tests d'accès aux fichiers |
| **L5 — Activités et correction** | Éditeur de questions (5 types), passation, minuteur, correction automatique et manuelle, résultats | Les scores automatiques sont exacts. Le barème est respecté. | Tests unitaires du moteur de correction |
| **L6 — Notes** | Feuilles de notes, circuit complet, historique | Aucune note non publiée n'est visible par un étudiant | Tests des transitions et des fuites de données |
| **L7 — Publications et notifications** | Communiqués, affiches (section), autorisations des enseignants, centre de notifications | Un enseignant non autorisé reçoit une erreur 403. Une image publiée par un enseignant est refusée. | Unitaires + E2E |
| **L8 — Tableaux de bord et progression** | Statistiques réelles, progression de l'étudiant | Chiffres calculés depuis la base de données | Tests des agrégats |
| **L9 — Recette et prototype** | Comptes de démo, données [TEST], recette complète (§ phase 7), documentation de présentation pour l'ISS/KIN | Tous les scénarios de la phase 7 réussissent | Campagne Playwright bureau et mobile |
| **L10 — Option PDF** | Propositions de questions depuis un PDF (si D11 est validée) | Aucune publication sans validation de l'enseignant | — |

---

## 11. Risques techniques

| Risque | Impact | Mesure proposée |
|---|---|---|
| Fuite de données entre établissements | Critique | Filtre imposé dans les dépôts, RLS, tests d'accès croisés automatisés |
| Dossier projet dans **OneDrive** | Lenteur, fichiers verrouillés, conflits de synchronisation | Déplacer le code dans un dossier hors OneDrive (ex. `C:\dev\educ-institut`), versionné avec git |
| Absence de PostgreSQL en local | Bloque le développement | Installer PostgreSQL 16 ou Docker (décision D14) |
| Connexion Internet lente ou instable (Kinshasa) | Mauvaise expérience, échecs de téléversement | Pages légères, images optimisées, limites de taille, reprise des téléversements volumineux |
| Interrogations en ligne : fraude, coupure réseau | Intégrité des évaluations | Minuteur côté serveur, sauvegarde automatique des réponses, règles à définir (D9) |
| Envoi d'e-mails (fournisseur SMTP) | Récupération du compte impossible sans e-mail | Choisir un fournisseur (D12). Repli : réinitialisation par la section. |
| Génération de questions depuis un PDF | Coût d'une API d'IA externe, confidentialité, PDF scannés illisibles | Module optionnel et désactivable, toujours validé par l'enseignant (D11) |
| Logo en JPEG sans transparence | Rendu dégradé sur fond bleu marine | Obtenir le fichier source (SVG ou PNG transparent) (D15) |
| Droits sur les photographies | Risque juridique | Banque d'images sous licence ou séance photo avec consentement (D16) |
| Volume des fichiers | Coût de stockage | Quotas par établissement, stockage objet en production |

---

## 12. Contradictions, ambiguïtés et décisions à prendre

| # | Point | Constat | Proposition (à valider) |
|---|---|---|---|
| **D1** | Rôle « Plateforme » (Groupe KEDO) | Le cahier des charges dit que KEDO crée le premier admin et parle d'une « autorisation centrale », mais ne définit pas de 4ᵉ espace. | Créer un rôle **Administrateur plateforme** minimal (établissements + premier admin), sans tableau de bord complet. |
| **D2** | Que représente « la Section » ? | L'espace Section administre **l'établissement**, mais les formulaires mentionnent aussi « Section ou faculté » comme subdivision. À l'ISS/KIN, y a-t-il un seul admin pour tout l'institut, ou un admin par section ? | Admin rattaché à l'établissement entier pour le prototype. Le modèle permet d'ajouter plus tard un rattachement par section. |
| **D3** | Plusieurs comptes section | Un admin section peut-il créer d'autres admins pour son établissement ? | Oui, uniquement par un admin section existant, avec journalisation. |
| **D4** | Matières déclarées par l'enseignant | Le formulaire demande les matières et promotions, mais la règle dit « uniquement celles qui lui sont **attribuées** ». | La déclaration n'est qu'une **demande**. La section confirme les affectations lors de la validation du compte. |
| **D5** | Statuts des notes | « Soumis » et « En attente de validation » semblent identiques. « Validé » et « Publié » : la publication est-elle automatique après validation ? Le §X.8 suggère que oui. | Fusionner Soumis et En attente. Publication **automatique** à la validation, sauf si vous voulez une publication groupée séparée. |
| **D6** | Résultats d'exercices et notes officielles | « Aucune note non validée visible », mais les exercices affichent un résultat selon les règles de l'enseignant. | Distinguer les **résultats formatifs** (exercices, visibles selon l'enseignant) des **notes officielles** (feuilles validées par la section). Une interrogation peut alimenter une feuille de notes, mais seulement par le circuit de validation. |
| **D7** | Identifiant de connexion | Pour l'enseignant, « identifiants de connexion » : un nom d'utilisateur ou l'e-mail ? Pour l'étudiant, le matricule peut-il servir d'identifiant ? | Connexion par **e-mail** pour tous. Matricule facultatif, unique par établissement. |
| **D8** | Correction des réponses courtes | Les « critères » ne sont pas définis. | Liste de réponses acceptées, insensible à la casse et aux accents (option par question). |
| **D9** | Règles des interrogations | Une seule tentative ? Que faire en cas de coupure ? Mélange des questions ? Affichage du corrigé ? | Une tentative, minuteur serveur, soumission automatique à l'expiration, affichage du corrigé paramétrable. |
| **D10** | Barème et système de notation | Notes sur 20 ? Crédits, moyennes, délibérations ? | Notes sur un **maximum paramétrable** par feuille. **Pas** de calcul de moyennes ni de délibérations (non demandé). |
| **D11** | Questions générées depuis un PDF | Nécessite un service d'IA (coût, Internet, envoi du contenu à un tiers). | Livrer en **option après le prototype** (L10), avec votre accord sur le fournisseur. |
| **D12** | Canal des notifications | In-app seulement, ou aussi e-mail ou SMS ? La récupération du compte exige au minimum l'e-mail. | In-app + e-mail (récupération et décisions de compte). Pas de SMS au prototype. |
| **D13** | Images dans les communiqués d'enseignants | Les images sont réservées à la section. Un enseignant autorisé peut-il joindre un document (PDF) à un communiqué ? | Texte seul pour les enseignants, plus des pièces jointes non-image si vous l'acceptez. |
| **D14** | Environnement local et hébergement | PostgreSQL absent. Hébergeur, nom de domaine et budget serveur non définis. | Installer PostgreSQL localement. Hébergement à décider avant le lot L9 (VPS, ou PaaS + base gérée). |
| **D15** | Fichier du logo | JPEG uniquement. | Fournir le **fichier source** (SVG ou PNG transparent). À défaut, je détoure le fond blanc **sans modifier la forme**. |
| **D16** | Photographies | Le cahier des charges exige des photos réalistes, sans en préciser la source. | Photos de banques d'images libres de droits (Unsplash/Pexels) pour le prototype, puis photos réelles de l'ISS/KIN avec consentement. |
| **D17** | Page « Établissements » publique | Liste publique de tous les établissements partenaires ? | Liste publique (nom, sigle, ville), sans aucune donnée interne. |
| **D18** | Suppression d'un compte | « Procédure contrôlée », non détaillée. | Double confirmation + motif. Compte archivé (anonymisé si demandé), notes et historique conservés. |
| **D19** | Tableau de bord étudiant | Absent de la maquette. | Je le conçois dans le même style et vous le soumets au lot L0. |
| **D20** | Fonctions ajoutées par moi | Écran « compte en attente », réinitialisation du mot de passe, pages « Mot de passe oublié », journal d'audit consultable. | Ce sont des conséquences directes du cahier des charges. Je les signale pour approbation explicite. |

---

## 13. Prochaine étape

Je ne commence rien avant votre **approbation explicite**. Il me faut :

1. Vos réponses aux décisions **D1 à D20**, au minimum D1, D2, D4, D5, D6, D7, D14 et D15, qui bloquent le lot L1.
2. Votre validation de la pile technique (§5).
3. Votre accord pour déplacer le code hors de OneDrive.

Je produirai ensuite le **lot L0 : maquettes HTML des écrans clés**, à soumettre à votre validation avant tout développement fonctionnel.
