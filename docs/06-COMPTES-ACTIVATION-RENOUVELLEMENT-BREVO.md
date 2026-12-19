# 06 — Comptes : activation par code, renouvellement annuel, rattachements multiples, Brevo

Date : 19/12/2026 · Statut : **phases A et B faites ; décisions Q1–Q8 reçues (§E) ; constat des sections présenté (§F) ; en attente de validation finale avant tout changement de code ou de base**.
Aucune modification du code, de la base ou des données n'a été faite.

Ce document complète [05-REORIENTATION-ISSKIN.md](05-REORIENTATION-ISSKIN.md). Il en devient le **lot L2 (Comptes et accès)**.

---

## A. ANALYSE DE L'EXISTANT

### A.1 Ce qui existe

| Point demandé (§10) | Constat |
|---|---|
| 1. Authentification | **Aucune encore codée.** Les pages `/connexion` et `/inscription/*` sont des écrans d'attente. Rien à défaire. |
| 2. Tables utilisateurs | `Utilisateur` (e-mail unique, `motDePasseHash` facultatif, `statut`), `Session` (jeton stocké sous forme de condensé), `JetonReinitialisation`, `Invitation`, `ProfilEtudiant` (une section et une promotion), `ProfilEnseignant`. |
| 3. Rôles | Enum `Role` : PLATEFORME, ADMIN_ETABLISSEMENT, SECTION_RESPONSABLE, SECTION_DELEGUE, ENSEIGNANT, ETUDIANT. Les deux premiers disparaissent (doc 05). Il faut ajouter le **Secrétariat académique**. |
| 4. Formulaires d'inscription | Maquettes seulement (`inscription-etudiant.html`, `inscription-enseignant.html`). Il n'y a ni sélection multiple de sections, ni suivi de demande, ni saisie de code. |
| 5. Enseignants ↔ sections | `RattachementSection` : une ligne par (utilisateur, section), avec un statut et une décision. **La structure est la bonne** pour les rattachements multiples, mais il manque la durée de validité et l'historique. |
| 6. Étudiants ↔ sections | `ProfilEtudiant.sectionId` : une seule section, ce qui est conforme au §8. Il manque l'échéance annuelle. |
| 7. Brevo | Rien. Aucune clé, aucun code d'envoi. |
| 8. Migrations | Une seule migration (`l1_socle`). La base ne contient que des données de démonstration et **aucun compte utilisateur**. |

### A.2 Écarts entre la demande et le projet actuel

| Écart | Détail |
|---|---|
| Statuts de compte | `StatutCompte` n'a que 4 valeurs (EN_ATTENTE, ACTIF, REFUSE, SUSPENDU). Il manque : en vérification, correction demandée, approuvé en attente d'activation, expiré. |
| Code d'activation | Aucune table. L'actuel `Invitation` envoie un lien, pas un code, et il n'a ni compteur d'essais ni invalidation. |
| Échéance annuelle | Aucun champ de date de validité, aucun rappel, aucune tâche automatique. |
| Envois d'e-mails | Aucune file d'envoi, aucun suivi d'état. |
| Facultés | **Aucune table « Faculté ».** Le seed contient **9 sections** (IAGE, GE, SC, HSE, RTM, STAT, GCA, ST, STD), alors que vos instructions parlent de **8 facultés et 8 sections**. La liste officielle est à fournir (question Q1). |
| Secrétariat académique | Pas encore dans le projet. Vos instructions le présentent comme un espace à part entière, qui valide les publications. Il sera ajouté au modèle et aux maquettes. |
| Bordereaux | Vos instructions confirment la bibliothèque personnelle de bordereaux, ce qui répond à la question Q1 du doc 05. La décision D43 (lecture automatique sur notre serveur, par un logiciel libre, sans service tiers) reste appliquée, sauf avis contraire. |

---

## B. CONCEPTION TECHNIQUE

### B.1 Cycle de vie d'une demande

```
 Inscription  ──►  EN_ATTENTE  ──►  EN_VERIFICATION  ──►  APPROUVEE ──► (code envoyé) ──► code vérifié ──► mot de passe créé ──► ACTIF
                       │                 │   │                                  │
                       │                 │   └──► CORRECTION_DEMANDEE ──► (l'utilisateur corrige) ──► EN_ATTENTE
                       │                 └──────► REJETEE (motif obligatoire, e-mail)
                       │
 ACTIF ──(J-30, J-7 : rappels)──► RENOUVELLEMENT_DEMANDE ──► (même circuit de vérification) ──► nouveau code ──► ACTIF (nouvelle période)
   │
   └──(échéance dépassée)──► EXPIREE : accès suspendu, données conservées, renouvellement possible
```

« Code envoyé » et « Code expiré », que l'utilisateur voit sur son écran de suivi, se **déduisent** du code et de l'e-mail associés. Ce ne sont pas des statuts stockés à part.

### B.2 Où se trouve l'autorisation d'accès : le rattachement

Le point clé de la conception est le suivant : **l'autorisation d'accès est portée par le rattachement à une section, pas par le compte.**

- **Un seul compte par personne** (`Utilisateur`). Il ne porte que l'identité, l'e-mail et le mot de passe. Il n'est jamais recréé.
- **Une autorisation par section** (`RattachementSection`). Chacune a son propre statut, sa date de validation et son échéance (`valideJusquau`).
  - **Étudiant** : exactement **un** rattachement, sa section principale. Une contrainte en base interdit d'en avoir un second.
  - **Enseignant** : **un rattachement par section choisie**, chacun validé et renouvelé indépendamment (§7.3 et §7.5).
- **Règle d'accès**, vérifiée côté serveur à chaque requête :
  - l'étudiant entre dans son espace si son rattachement principal est ACTIF et non échu ;
  - l'enseignant entre dans son espace s'il a **au moins un** rattachement ACTIF et non échu. Il n'y voit **que** les sections, cours et promotions de ses rattachements actifs. Un rattachement refusé ou échu dans une section ne retire rien aux autres.
- **Historique** (`DecisionRattachement`, nouvelle table) : chaque décision (inscription, renouvellement, approbation, rejet, correction demandée, avec motif, auteur, date et période accordée) est conservée. Elle est aussi inscrite au `JournalAudit`.

Exemple de votre §7.3 : l'enseignant choisit Informatique, Gestion et Statistique. Trois rattachements sont créés, et chaque section ne voit que le sien dans sa file. Dès que **la première** section approuve, le code d'activation part. Les approbations suivantes n'envoient pas de nouveau code : elles ajoutent la section à son espace et lui envoient un e-mail de confirmation.

### B.3 Codes d'activation

| Règle (§3) | Mise en œuvre proposée |
|---|---|
| Unique, temporaire | 6 chiffres tirés au hasard par le générateur cryptographique du serveur. Validité **30 min** (décision Q7), réglable (`ACTIVATION_CODE_TTL_MINUTES`). |
| Pas en clair dans la base | Seule une **empreinte HMAC-SHA256** est stockée, calculée avec une clé secrète du serveur (`CODE_HMAC_SECRET`). Même avec une copie de la base, on ne peut pas retrouver le code. |
| Une seule utilisation | Le champ `utiliseLe` est renseigné dans la même transaction que la vérification. Un second usage est refusé. |
| Ancien code invalidé | La génération d'un code invalide tous les codes encore ouverts du même compte. Une contrainte en base garantit **un seul code actif par compte**. |
| Contre le devinage | **5 essais maximum par code** : le code est ensuite invalidé et il faut en redemander un. S'ajoute une limite par adresse IP et par compte. La comparaison se fait en temps constant. Le message est le même quel que soit le motif du refus, pour ne rien révéler. |
| Renvoi limité | « Recevoir un nouveau code » : attente de 60 s entre deux demandes, **3 par heure** et **5 par jour** au maximum (réglables). Ce n'est possible que si l'approbation de la Section est toujours valable. |
| Lié au bon compte | Le code se saisit avec l'adresse e-mail. Il n'est vérifié que pour ce compte, dont le rattachement doit être approuvé. |
| Code ≠ mot de passe | Un code correct ne connecte **pas** l'utilisateur. Il donne seulement un **jeton de création de mot de passe**, valable 10 min et à usage unique (cookie protégé, empreinte en base), qui ouvre la page « Créer mon mot de passe ». |

**Mot de passe.** Il doit faire au moins 10 caractères, être différent de l'e-mail et du nom, et ne pas figurer dans une liste des mots de passe les plus courants. Il est stocké avec **Argon2id**. Le compte devient ACTIF, et l'utilisateur est connecté, uniquement après la création du mot de passe.

### B.4 Suivi de la demande sans accès à l'espace (§5)

- Après l'envoi du formulaire, l'écran affiche un **numéro de demande**, par exemple `DEM-2026-004812`. Un **accusé de réception** est aussi envoyé par e-mail.
- La page publique « Suivre ma demande » demande le numéro **et** l'adresse e-mail. Elle affiche alors l'état : envoyée, en attente, en vérification, approuvée, rejetée avec son motif, correction demandée, code envoyé, code expiré, compte activé. Pour un enseignant, l'état est affiché **section par section**.
- **Correction demandée** : l'e-mail contient un lien personnel (valable 7 jours) vers le formulaire pré-rempli. Seule la personne qui a accès à la boîte e-mail peut donc modifier la demande.

### B.5 Renouvellement annuel (§6)

- **Échéance** : 12 mois après l'activation, ou après le dernier renouvellement, pour chaque rattachement (`RENEWAL_PERIOD_MONTHS=12`). Il existe une variante possible, voir la question Q4.
- **Rappels** : J-30, J-7 et J-0, réglables (`RENEWAL_REMINDER_DAYS=30,7,0`). Chaque rappel n'est envoyé **qu'une fois**, grâce à une table de suivi des rappels envoyés à clé unique.
- **Demande de renouvellement** : le bouton est disponible dans l'espace personnel dès J-30. Après l'échéance, l'utilisateur se connecte avec son mot de passe et n'accède **qu'à** la page de renouvellement. Il confirme ou met à jour ses informations, puis la demande repart dans la file de sa ou ses sections.
- **Après approbation** :
  - si l'accès de la personne est suspendu (étudiant échu, ou enseignant sans aucun autre rattachement actif), un **nouveau code** est envoyé. L'utilisateur le vérifie puis **confirme son mot de passe actuel ou en choisit un nouveau** ;
  - si l'enseignant a encore une autre section active, la section renouvelée est simplement réactivée et un e-mail de confirmation est envoyé, sans code (à valider, question Q5).
- **À l'échéance** : le rattachement passe à EXPIREE et les sessions concernées sont fermées. **Rien n'est supprimé** : notes, matricule, inscriptions, documents, bordereaux et historiques restent intacts. Le même compte est réutilisé, aucun nouvel utilisateur n'est créé.

### B.6 Intégration Brevo

**Principe : une file d'envoi en base (« outbox »).** L'application n'envoie jamais un e-mail « en direct et sans trace » :

1. L'événement métier (par exemple « Section approuve ») et l'inscription de l'e-mail dans la table `EnvoiEmail` se font dans **la même transaction**. Il ne peut donc pas y avoir d'approbation sans e-mail prévu, ni d'e-mail sans approbation.
2. Juste après, le serveur appelle l'API Brevo `POST https://api.brevo.com/v3/smtp/email`, avec la clé dans l'en-tête `api-key` et l'appel fait **depuis le serveur uniquement**.
3. Si la réponse est **201** avec un `messageId`, l'état devient **ACCEPTE**. Cela veut dire que Brevo a accepté le message, pas encore qu'il est arrivé.
4. Les **événements Brevo** (webhook) font passer l'état à **DELIVRE**, ou à **ECHEC** en cas d'adresse invalide, de rejet définitif ou de blocage.
5. En cas d'erreur réseau, de limite de débit (429) ou d'erreur 5xx, l'état devient **A_REESSAYER**, avec des nouvelles tentatives espacées (1 min, 5 min, 30 min, 2 h), 5 au maximum, puis **ECHEC**. Les erreurs 400, 401 et 402 (adresse incorrecte, clé invalide, crédits épuisés) passent directement en **ECHEC**, avec un motif lisible.

États : `EN_ATTENTE` → `ACCEPTE` → `DELIVRE`, ou `A_REESSAYER` → `ECHEC`.

**Ne pas envoyer plusieurs codes différents de façon incontrôlée (§4.4).** Une nouvelle tentative **renvoie le même code**, tant qu'il est valide. Pour que ce soit possible sans le garder en clair, le code est conservé **chiffré** (AES-256-GCM, clé `EMAIL_PAYLOAD_KEY`) dans la file d'envoi. Ce contenu chiffré est **effacé** dès que l'envoi aboutit ou que le code expire. Chaque envoi porte aussi une clé d'unicité, ce qui évite qu'un double clic ou un double traitement produise deux e-mails.

**Côté Section :**
- un tableau « Envois en échec » montre le destinataire, le type d'e-mail, le motif et le nombre d'essais ;
- après correction de l'adresse, le bouton **Renvoyer** relance l'envoi ;
- si le code a expiré entre-temps, un nouveau code est généré et l'ancien est invalidé ;
- chaque action est inscrite au journal.

**Tâches automatiques**, sans intervention quotidienne :
- relance des envois à réessayer, chaque minute ;
- rappels de renouvellement et passage des rattachements échus à EXPIREE, une fois par jour.

Elles sont exposées par une route serveur protégée par un secret (`CRON_SECRET`). Elles sont déclenchées par le Planificateur de tâches Windows en développement et par le planificateur de l'hébergeur en production. Chaque tâche peut être relancée sans effet de bord : relancer deux fois ne renvoie rien en double.

**Modèles d'e-mails.**
- Ils sont écrits dans le projet (HTML et version texte), en FR et en EN selon la langue de l'utilisateur, aux couleurs EDUC_INSTITUT (bleu marine, bleu, blanc), avec le logo et la signature « L'équipe EDUC_INSTITUT — ISS/KIN ».
- Ils sont versionnés avec le code, donc il n'y a rien à configurer dans le tableau de bord Brevo.
- Le code et les données personnelles ne figurent jamais dans l'objet du message ni dans les journaux.
- Ordre de réalisation :
  1. activation (votre texte du §4.5) ;
  2. accusé de réception ;
  3. rejet avec motif ;
  4. correction demandée ;
  5. rattachement approuvé (enseignant, sections suivantes) ;
  6. rappels de renouvellement (J-30, J-7, J-0) ;
  7. renouvellement confirmé.

**Sécurité de la clé.**
- La clé Brevo n'existe que dans `.env` sur le serveur. Ce fichier est déjà exclu de Git.
- Le module d'envoi est marqué `server-only`, ce qui fait échouer la compilation si on l'importe côté navigateur.
- La clé n'est jamais renvoyée dans une réponse ni écrite dans un journal.
- Le webhook est protégé par un secret.

**Développement et production.**

| | Développement | Production |
|---|---|---|
| Fichier | `.env` (votre PC) | variables de l'hébergeur |
| Clé Brevo | clé dédiée « EDUC dev » | clé dédiée « EDUC prod » (distincte, révocable séparément) |
| Envoi | réel, uniquement vers vos adresses de test | réel |
| Accusés de livraison | le webhook ne peut pas joindre `localhost`, donc lecture des événements par l'API Brevo pour les tests | webhook Brevo vers `https://<domaine>/api/brevo/evenements` |
| Tests automatiques | mode `EMAIL_TRANSPORT=memoire`, **clairement signalé** : il n'envoie rien et sert seulement aux tests unitaires. Il n'est jamais présenté comme un envoi réel. | interdit (l'application refuse de démarrer) |

**Variables d'environnement** (documentées dans `.env.example`, sans aucune valeur réelle) :

```
APP_URL=http://localhost:3100
BREVO_API_KEY=                 # à coller par vous, jamais dans le chat ni dans Git
BREVO_SENDER_EMAIL=            # expéditeur vérifié dans Brevo
BREVO_SENDER_NAME=EDUC_INSTITUT — ISS/KIN
BREVO_WEBHOOK_SECRET=
EMAIL_TRANSPORT=brevo          # brevo | memoire (tests automatiques uniquement)
CODE_HMAC_SECRET=              # généré automatiquement (32 octets aléatoires)
EMAIL_PAYLOAD_KEY=             # généré automatiquement (32 octets aléatoires)
CRON_SECRET=                   # généré automatiquement
ACTIVATION_CODE_TTL_MINUTES=30
ACTIVATION_CODE_MAX_ATTEMPTS=5
RENEWAL_PERIOD_MONTHS=12
RENEWAL_REMINDER_DAYS=30,7,0
```

**Configuration Brevo, de votre côté (guide détaillé fourni au moment du développement) :**
1. Créer le compte Brevo.
2. **Authentifier un nom de domaine** (enregistrements DNS SPF, DKIM et DMARC). C'est indispensable pour que les e-mails arrivent en boîte de réception chez Gmail et Outlook, et pas en spam. Une adresse d'expéditeur `@gmail.com` serait refusée par ces fournisseurs (question Q2).
3. Créer une clé API par environnement.
4. En production, déclarer le webhook transactionnel.
5. Vérifier le quota de l'offre choisie : l'offre gratuite limite le nombre d'envois par jour, ce qui peut être juste en période d'inscriptions.

### B.7 Tableaux de bord (§9)

- **Section**, pour son périmètre seulement :
  - demandes en attente, en vérification et à corriger ;
  - comptes approuvés et rejetés ;
  - codes envoyés et expirés ;
  - e-mails en attente et en échec ;
  - échéances à 30 jours ;
  - renouvellements en attente ;
  - enseignants rattachés.
- **Secrétariat académique** : les mêmes indicateurs pour tout l'ISS/KIN, éventuellement par faculté, selon ses autorisations.
- Les chiffres sont calculés côté serveur, à partir du périmètre de la session. Un filtre envoyé par le navigateur ne peut pas l'élargir.

### B.8 Modifications du modèle de données (s'ajoutent au doc 05)

| Table / champ | Changement |
|---|---|
| `Faculte` | **Nouvelle** (8 lignes). `Section.faculteId` est ajouté. |
| `Role` | Ajout de `SECRETARIAT_ACADEMIQUE`. Retrait de PLATEFORME et ADMIN_ETABLISSEMENT (doc 05). |
| `StatutCompte` | Remplacé par : `DEMANDE`, `ACTIF`, `SUSPENDU`, `ARCHIVE`. L'activation dépend du mot de passe, l'accès dépend des rattachements. |
| `Utilisateur` | Ajout de `numeroDemande` (unique), `faculteId` (affichage), `activeLe`. |
| `RattachementSection` | Statut détaillé (EN_ATTENTE, EN_VERIFICATION, CORRECTION_DEMANDEE, APPROUVE, ACTIF, REJETE, EXPIRE, RENOUVELLEMENT_DEMANDE, SUSPENDU), plus `principal` (étudiant), `valideDepuis`, `valideJusquau`, `motif`. Index sur l'échéance. |
| `DecisionRattachement` | **Nouvelle** : historique des décisions et des périodes accordées. |
| `CodeActivation` | **Nouvelle** : `codeHmac`, `objet` (ACTIVATION / RENOUVELLEMENT), `expireLe`, `utiliseLe`, `invalideLe`, `essais`. Un seul code actif par compte. |
| `JetonMotDePasse` | Remplace `Invitation` : jeton de 10 min après le code, aussi utilisé pour « mot de passe oublié ». |
| `EnvoiEmail` | **Nouvelle** (file d'envoi) : modèle, langue, destinataire, contenu chiffré, statut, essais, prochain essai, `brevoMessageId`, dernière erreur, clé d'unicité. |
| `EvenementEmail` | **Nouvelle** : événements Brevo reçus (livré, rejet, blocage…). |
| `RappelEnvoye` | **Nouvelle** : clé unique (rattachement, échéance, palier J-30/J-7/J-0). |
| `LimiteTentative` | **Nouvelle** : compteurs anti-abus (essais de code, renvois, connexions) par IP et par compte, stockés dans PostgreSQL, donc sans service supplémentaire. |

Ces changements entrent dans **la même nouvelle migration initiale** que la réorientation (doc 05, étape R2). La base actuelle ne contient aucun compte. Elle est sauvegardée (`pg_dump`) avant toute réinitialisation.

### B.9 Logiciels à installer (accord explicite requis)

| Paquet | Usage | Remarque |
|---|---|---|
| `@node-rs/argon2` | Hachage des mots de passe (Argon2id) | Livré précompilé pour Windows : aucune compilation |
| `zod` | Validation des formulaires côté serveur | Léger |

**Pas de SDK Brevo** : l'API est appelée avec `fetch`, déjà intégré à Node, ce qui fait une dépendance de moins. Rien d'autre à installer, ni Redis ni service supplémentaire.

---

## C. PLAN DE DÉVELOPPEMENT ET DE TESTS

Ce plan s'insère dans le plan du doc 05 : **R0 sauvegarde → R1 maquettes → R2 modèle de données → R3 socle → L2 (ce document)**.

**Maquettes R1, écrans à ajouter :**
- inscription enseignant avec choix multiple des sections ;
- inscription étudiant avec faculté, section et promotion ;
- « Suivre ma demande » ;
- « Activer mon compte » (saisie du code) ;
- « Créer mon mot de passe » ;
- « Renouveler mon accès » ;
- file des demandes de la Section, avec les boutons approuver, rejeter et demander une correction ;
- « Envois en échec » ;
- tableaux de bord de la Section et du Secrétariat ;
- aperçu de l'e-mail d'activation en FR et en EN.

| Sous-lot | Contenu | Tests (phase E) |
|---|---|---|
| **L2.1** | Inscription étudiant et enseignant, numéro de demande, accusé de réception, suivi | Tests automatiques : validations, une seule section pour l'étudiant, plusieurs pour l'enseignant, aucun accès avant activation |
| **L2.2** | File de la Section : vérifier, approuver, rejeter, demander une correction, journal | Chaque section ne voit que ses demandes ; refus dans une section sans effet sur les autres |
| **L2.3** | Codes : génération, empreinte, expiration, essais, renvoi, jeton de mot de passe, création du mot de passe, connexion | Code correct, faux, expiré, déjà utilisé, 6ᵉ essai, renvoi trop rapproché, ancien code invalidé, code ≠ mot de passe |
| **L2.4** | Brevo : file d'envoi, appel API, nouvelles tentatives, événements, écran « Envois en échec », modèles FR/EN | **Envoi réel** vers une boîte Gmail et une boîte Outlook de test ; adresse inexistante ; clé invalide ; coupure réseau simulée ; pas de double envoi |
| **L2.5** | Rattachements multiples : approbations indépendantes, espace enseignant limité aux sections actives | Votre scénario du §7.3 : Informatique et Gestion approuvent, Statistique refuse, l'accès est limité aux deux premières |
| **L2.6** | Renouvellement : échéances, rappels, expiration, demande, nouveau code, réactivation | Dates simulées : rappels J-30, J-7, J-0 envoyés une seule fois ; expiration ; données intactes ; enseignant renouvelé dans une section mais pas dans une autre |
| **L2.7** | Tableaux de bord Section et Secrétariat | Chiffres limités au périmètre |

Une fonctionnalité n'est déclarée terminée qu'après son test réel. Les résultats sont consignés dans un rapport de recette. **Je n'annoncerai pas que l'envoi fonctionne avant d'avoir vu un e-mail arriver réellement dans une boîte de test.**

---

## D. QUESTIONS À TRANCHER (phase C)

- **Q1. Facultés et sections.** Merci de fournir la liste officielle des **8 facultés et 8 sections** et le lien entre elles. Le projet contient aujourd'hui 9 sections : IAGE, GE, SC, HSE, RTM, STAT, GCA, ST, STD.
- **Q2. Nom de domaine pour l'expéditeur.** L'ISS/KIN ou Groupe KEDO dispose-t-il d'un domaine (par exemple `iss-kin.cd`) dont vous pouvez modifier les DNS ? C'est nécessaire pour authentifier l'expéditeur Brevo.
- **Q3. Compte Brevo.** Qui crée le compte Brevo, et avec quelle offre ? La clé doit être collée **par vous** dans `.env`, pas envoyée dans la conversation.
- **Q4. Base de l'échéance annuelle.** Deux possibilités :
  - (a) **12 mois glissants** à partir de l'activation, comme dans votre texte ;
  - (b) une **date commune** alignée sur l'année académique (par exemple le 31 octobre pour tout le monde), plus simple à gérer pour les sections, mais qui concentre les renouvellements sur une même période.
- **Q5. Renouvellement d'un enseignant encore actif dans une autre section.** Je propose de réactiver directement la section renouvelée, sans nouveau code, puisque son compte est toujours ouvert. Le code n'est envoyé que si son accès était entièrement suspendu. Êtes-vous d'accord ?
- **Q6. Création directe de comptes par la Section.** Est-elle maintenue en plus de l'inscription en ligne ? Si oui, l'utilisateur reçoit lui aussi un code par Brevo pour créer son mot de passe.
- **Q7. Durée du code.** 15 minutes, 5 essais, 3 renvois par heure : ces valeurs vous conviennent-elles ? Avec des connexions lentes, **30 minutes** peut être plus confortable.
- **Q8. Installations.** Autorisez-vous l'installation de `@node-rs/argon2` et `zod` au moment du lot L2 ?

---

## E. DÉCISIONS REÇUES (19/12/2026)

| # | Décision | Conséquence technique |
|---|---|---|
| Q1 | La structure officielle est de 8 facultés et 8 sections. Vérifier l'existant avant toute modification, sans rien supprimer ni renommer sans constat préalable. | Constat au §F. **Aucune section n'est modifiée** en attendant votre confirmation. |
| Q2 | Un domaine professionnel sera prévu, avec accompagnement technique. | Guide au §G, étapes 2 et 3. |
| Q3 | Vous créez le compte Brevo et vous saisissez la clé directement dans `.env`. | Guide au §G. Je ne lis jamais la clé et ne l'affiche jamais : je vérifie seulement qu'elle est présente et que Brevo l'accepte (appel `GET /v3/account`, qui ne renvoie pas la clé). |
| Q4 | Échéance individuelle : 12 mois après l'activation de chaque compte. | `RENEWAL_PERIOD_MONTHS=12`, calculé rattachement par rattachement. |
| Q5 | Chaque rattachement d'enseignant est renouvelé indépendamment, sans nouveau code général à chaque section. | Le renouvellement d'une section réactive ce rattachement et envoie un e-mail de confirmation, **sans code**. Un code n'est envoyé que si l'accès de la personne était **entièrement** suspendu, c'est-à-dire si plus aucun rattachement n'est actif. |
| Q6 | La Section peut créer une demande de compte, sans contourner la sécurité. | Voir le détail ci-dessous. |
| Q7 | Code valable 30 minutes. | `ACTIVATION_CODE_TTL_MINUTES=30`. Les 5 essais et les 3 renvois par heure ne changent pas. |
| Q8 | Installation autorisée d'Argon2 et de zod. | Paquets `@node-rs/argon2`, la version d'Argon2 livrée précompilée pour Windows, et `zod`. Installation au début du lot L2, et seulement après votre validation finale. |

**Détail de la création d'une demande par la Section (Q6) :**
- La demande est enregistrée avec l'origine « créée par la Section X », l'auteur et la date.
- Le rattachement à la section X est approuvé par cette même création, qui est inscrite au journal.
- L'utilisateur reçoit ensuite le **même** e-mail avec son code. Il vérifie lui-même le code et crée lui-même son mot de passe.
- La Section ne voit jamais le code et ne choisit jamais le mot de passe.
- Pour un enseignant, les autres sections qu'il demande valident chacune leur propre rattachement.

---

## F. CONSTAT SUR LES SECTIONS

### F.1 Ce qui existe aujourd'hui (vérifié le 19/12/2026)

**Origine de la liste.** Elle vient du cahier des charges que vous avez transmis le 08/12/2026 (§2 « Organisation des établissements en sections et promotions »). Il indiquait : « L'établissement ISS/KIN peut comporter plusieurs sections, **notamment** : », suivi de **9 intitulés**.

**Décision D37.** Elle a été validée « comme base de travail ; liste définitive et codes **à confirmer avec l'ISS/KIN** » (doc 04 §12).

**Facultés.** Aucune faculté n'apparaît dans le projet : ni dans les documents, ni dans les maquettes, ni dans la base.

| # | Intitulé dans le projet | Code actuel | Promotions | Présent dans |
|---|---|---|---|---|
| 1 | Informatique appliquée à la gestion d'entreprise | ISSKIN-IAGE | L1, L2, L3, M1, M2 | cahier du 08/12, doc 04, maquettes, seed, base |
| 2 | Gestion des entreprises | ISSKIN-GE | L1–M2 | idem |
| 3 | Sciences commerciales | ISSKIN-SC | L1–M2 | idem |
| 4 | Hygiène, sécurité au travail et environnement | ISSKIN-HSE | L1–M2 | idem |
| 5 | Réseau technique de maintenance | ISSKIN-RTM | L1–M2 | idem |
| 6 | Statistique | ISSKIN-STAT | L1–M2 | idem |
| 7 | Gestion commerciale et administrative | ISSKIN-GCA | L1–M2 | idem |
| 8 | Sciences de transport | ISSKIN-ST | L1–M2 | idem |
| 9 | Sciences techniques documentaires | ISSKIN-STD | L1–M2 | idem |
| — | Section générale (TEST), établissement fictif DEMO-B | DEMOB-SG | L1, L2 | seed et base uniquement (test du multi-établissements) |

**Données rattachées à ces sections : aucune.** Il y a 0 utilisateur, 0 étudiant, 0 note et 0 bordereau. Les sections et promotions ne sont que des données de configuration.

### F.2 Démarche proposée

1. **Vous nous transmettez la structure officielle** à l'aide du tableau du §F.3 :
   - les 8 facultés ;
   - les 8 sections, avec leur faculté de rattachement ;
   - l'intitulé exact et le sigle de chaque section ;
   - les promotions de chaque section, si elles ne vont pas toutes de L1 à M2.
2. **Je présente le rapprochement** entre les 9 intitulés actuels et votre liste, sous la forme d'un tableau « avant → après » où chaque ligne est marquée **conservée**, **renommée**, **fusionnée** ou **retirée**. Vous validez ce tableau ligne par ligne.
3. **Application**, seulement après cette validation, dans la nouvelle migration initiale (doc 05, étape R2), précédée d'une sauvegarde `pg_dump` :
   - une section **retirée** est **désactivée** (`actif = false`) et non effacée. Elle disparaît des formulaires mais reste dans l'historique. C'est la règle que j'appliquerai aussi plus tard, quand de vraies données existeront ;
   - une section **renommée** garde son identifiant interne. Le changement est inscrit au journal ;
   - une **faculté** est une nouvelle table. Chaque section y est rattachée.
4. **Deux points qui ne concernent pas les 9 sections**, mais qui découlent de la réorientation déjà présentée (doc 05) et attendent la même validation :
   - la section de test `DEMOB-SG` disparaît avec l'établissement fictif ;
   - le préfixe `ISSKIN-` des codes devient inutile. Les codes deviendraient `IAGE`, `GE`, etc., ou les sigles officiels que vous fournirez.

### F.3 Tableau à remplir par l'ISS/KIN

| Faculté (intitulé officiel) | Section (intitulé officiel) | Sigle | Promotions | Correspond à la section actuelle n° |
|---|---|---|---|---|
| | | | | |
| *(8 lignes)* | | | | |

Si l'une des 9 sections actuelles n'a pas de correspondance (par exemple parce qu'elle est en réalité une filière ou une option d'une autre section), indiquez-le simplement. Elle sera traitée comme une **option** de la section concernée ou **désactivée**, selon votre choix.

---

## G. ACCOMPAGNEMENT : DOMAINE ET BREVO, ÉTAPE PAR ÉTAPE

Je vous guiderai à chaque étape au moment voulu. Aucune étape ne demande de me communiquer un mot de passe ou une clé.

| Étape | Qui | Action | Vérification |
|---|---|---|---|
| 1 | Vous | Choisir et acheter le domaine (par exemple `educ-institut.cd` ou un sous-domaine de l'ISS/KIN), chez un registraire qui donne accès à la **zone DNS** | Vous avez accès à l'écran de gestion DNS |
| 2 | Vous | Créer le compte Brevo (offre gratuite pour commencer) avec une adresse de l'équipe | Connexion au tableau de bord Brevo |
| 3 | Vous, avec mon guide | Dans Brevo, ajouter et **authentifier le domaine**. Brevo affiche des enregistrements DNS (code Brevo, DKIM, et un DMARC si vous n'en avez pas) à copier chez le registraire. Je vous explique chaque ligne | Brevo indique le domaine comme « authentifié ». Je vérifie aussi les enregistrements publics depuis ici (`nslookup`), sans accès à vos comptes |
| 4 | Vous | Créer l'expéditeur `no-reply@<domaine>` (ou `contact@`), nom « EDUC_INSTITUT — ISS/KIN » | Expéditeur vérifié dans Brevo |
| 5 | Vous | Créer une **clé API « EDUC dev »** et la coller dans `C:\dev\educ-institut\.env` sur la ligne `BREVO_API_KEY=` | Je lance une commande qui répond seulement « clé présente » ou « clé acceptée » ou « clé refusée », sans jamais afficher la clé |
| 6 | Moi | Premier **envoi réel** vers une adresse de test que vous choisissez | Vous me confirmez la réception, et je vérifie l'arrivée en boîte de réception et non en spam, chez Gmail puis Outlook |
| 7 | Vous, plus tard | Production : seconde clé « EDUC prod » dans les variables de l'hébergeur, déclaration du webhook Brevo avec l'URL que je fournirai | Test de bout en bout en production |

Tant que les étapes 1 à 5 ne sont pas faites, je peux développer et tester l'application avec le transport `memoire` (tests automatiques seulement). Je n'annoncerai l'envoi d'e-mails comme fonctionnel qu'après l'étape 6.
