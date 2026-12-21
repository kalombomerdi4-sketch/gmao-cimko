# GMAO CIMKO — v2.1

Application de **Gestion de Maintenance Assistée par Ordinateur** pour la cimenterie CIMKO.
Cette version transforme le prototype en application **réellement utilisable** : authentification
forte, sessions révocables, contrôle d'accès par rôle, validation stricte des entrées, traçabilité
complète et modules métier complets.

---

## 1. Ce qui a été ajouté par rapport au prototype

### Authentification & sécurité

| Point | Avant | Maintenant |
|---|---|---|
| Stockage des mots de passe | texte clair en base | **bcrypt** (coût 12), jamais renvoyé par l'API |
| Session | aucun jeton, `user` en état React | **JWT d'accès 20 min** + **refresh token rotatif 7 j** en cookie `httpOnly`/`SameSite=Strict` |
| Déconnexion | perte de l'état local seulement | **révocation serveur** de la famille de jetons |
| Vol de jeton | indétectable | **détection de réutilisation** → révocation de toute la famille |
| Tentatives de connexion | illimitées | **verrouillage 15 min après 5 échecs** + rate-limit 20 req/15 min |
| Inscription | n'importe qui choisissait son rôle (dont gestionnaire) | **désactivée par défaut** ; si activée → compte technicien **inactif** en attente de validation admin |
| Autorisation | filtrage de menus côté frontend uniquement | **contrôle serveur** sur chaque route (`requireModule`, `requirePerm`, `requireRoles`), périmètre département pour les managers |
| Validation des entrées | aucune (mass-assignment possible) | liste blanche de champs, bornes de longueur, enums, dates ISO, échappement LIKE |
| En-têtes HTTP | aucun | **helmet** (CSP, HSTS, nosniff, DENY frame) + `Permissions-Policy` + `Referrer-Policy` |
| CORS | `origin: *` | liste blanche `CORS_ORIGINS` appliquée à l'API ; les origines non configurées reçoivent une réponse 403 |
| CSRF | — | cookie de refresh `SameSite=Strict`; les requêtes API avec une origine non configurée sont rejetées |
| Rate limiting | — | global 300 req/min, écritures 90/min, connexion 20/15 min |
| Journal d'audit | — | table `audit_log` : connexions, échecs, CRUD, mouvements de stock, clôtures d'OT |
| Secrets | aucun | `.env` + `.env.example`, **refus de démarrer en production sans `JWT_SECRET`** |
| Mot de passe oublié | — | jeton à usage unique, haché en base, expiration 30 min, invalidation de toutes les sessions |
| Sessions multiples | — | liste des appareils connectés, révocation individuelle |
| Mots de passe partagés | `demo1234` pour tous | mot de passe de démo unique (`Cimko@2026`) + **mot de passe temporaire aléatoire** généré à la création d'un compte |

### Fonctionnalités métier ajoutées

- **OT enrichis** : numérotation séquentielle réelle (`OT-EL-2026-0001`), workflow **contrôlé serveur**
  (une transition illégale est refusée), commentaires horodatés, historique complet des changements,
  clôture signée (qui/quand), échéances, alerte de retard.
- **Stock** : table de mouvements dédiée (`part_movements`), motif obligatoire, blocage si stock
  insuffisant, valorisation, alertes de seuil, endpoint `/api/parts/alerts`.
- **Planning** : circuit **Brouillon → Approuvé → Attribué → Réalisé** avec permissions distinctes
  (édition / approbation / attribution). Les tâches sont liées à leur OT ; l'approbation et
  l'attribution sont affichées dans le planning, et la clôture de l'OT clôture la tâche associée.
- **Rapports d'intervention** : le technicien complète l'analyse et les signatures dans l'OT ;
  les données, les signatures et jusqu'à deux photos compressées sont conservées sur l'OT.
  Les utilisateurs dotés du droit `reports_view` consultent le même rapport depuis le registre
  Rapports et peuvent l'imprimer ou l'enregistrer en PDF depuis le navigateur.
- **Synchronisation** : après une modification, le registre et les rapports lisent le même OT
  persisté. Les autres sessions se synchronisent au retour sur la fenêtre et toutes les 30 secondes.
- **Notifications** : centre de notifications persistant (affectation d'OT, OT urgent, clôture,
  stock bas), compteur de non-lues, marquage lu.
- **Analytique calculée serveur** (`/api/stats/*`) : MTTR, MTBF, taux du parc actuellement en service,
  taux de préventif,
  Pareto des causes, répartition par zone/département, charge par technicien, détection de pannes
  récurrentes, recommandations générées (préventifs en retard, récurrences, équipements critiques
  sans PM).
- **Prestataires** : liaison OT réelle (table `provider_ots`) au lieu d'un tableau JSON dans la fiche.
- **Équipements** : état (`en_service`/`arret`/`maintenance`/`hors_service`), fabricant, numéro de
  série, date d'installation, localisation, notes ; suppression bloquée si des OT existent.
- **Compte utilisateur** : page « Sécurité » (changement de mot de passe, sessions actives, journal
  d'audit pour le gestionnaire).
- **Erreurs** : handler global, messages en français, aucun détail technique exposé en production,
  arrêt propre du serveur (SIGTERM/SIGINT).

---

## 2. Stack

- **Backend** : Node.js ≥ 18.18, Express 4, better-sqlite3 (repli automatique sur `node:sqlite`),
  bcryptjs, jsonwebtoken, helmet, express-rate-limit, cookie-parser, dotenv.
- **Frontend** : React 18 + Recharts + Lucide, servis directement en JSX via Babel standalone
  (**aucun build, aucune étape de compilation**).
- **Base** : SQLite en fichier, mode WAL, migrations idempotentes (les anciennes bases sont
  complétées automatiquement par `ALTER TABLE`).

---

## 3. Installation locale

```bash
unzip gmao-cimko-fullstack.zip && cd gmao-cimko-fullstack
cp backend/.env.example .env      # puis éditer .env
npm install
npm start
```

Le jeu d'exemples est désactivé par défaut. Configurez les variables `BOOTSTRAP_ADMIN_*` dans
`.env` pour créer votre premier gestionnaire ; utilisez `SEED_DEMO=true` uniquement si vous
souhaitez présenter les comptes et données de démonstration décrits ci-dessous.
Ouvrir **http://localhost:3000**.

### Comptes de démonstration (mot de passe : `Cimko@2026`)

Les données de démonstration sont **désactivées par défaut**. Pour créer volontairement les
comptes et exemples ci-dessous, définissez `SEED_DEMO=true` avant le premier démarrage.

| Matricule | Email | Rôle |
|---|---|---|
| EL-0142 | k.mbuyi@cimko.cd | Gestionnaire de maintenance (accès total) |
| EL-0089 | t.kabeya@cimko.cd | Manager — Électrique |
| ME-0071 | m.ilunga@cimko.cd | Manager — Mécanique |
| EL-0177 | i.ditu@cimko.cd | Ingénieur — Électrique |
| EL-0201 | b.ntambwe@cimko.cd | Technicien — Électrique |
| ME-0188 | m.tshite@cimko.cd | Technicien — Mécanique |

> Ces comptes n'existent que si `SEED_DEMO=true`. **Mettez `SEED_DEMO=false` et changez les mots
> de passe avant toute mise en production réelle.**

---

## 4. Variables d'environnement

Voir `backend/.env.example`. Les essentielles :

```bash
NODE_ENV=production
PORT=3000
JWT_SECRET=<48+ caractères aléatoires>   # node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
COOKIE_SECURE=true                       # obligatoire derrière HTTPS
DATA_DIR=/data                           # SQLite locale ou réplique Turso embarquée
CORS_ORIGINS=https://votre-domaine
SEED_DEMO=false
ALLOW_SELF_REGISTER=false

# Pour Turso (si absent, le backend sélectionne SQLite locale) :
TURSO_DATABASE_URL=libsql://<base>-<organisation>.turso.io
TURSO_AUTH_TOKEN=<jeton privé de la base>
TURSO_SYNC_SECONDS=300
```

Le backend ne choisit Turso que si `TURSO_DATABASE_URL` et `TURSO_AUTH_TOKEN` sont présents.
En production Render, `TURSO_REQUIRED=true` fait échouer le démarrage si ces deux variables manquent,
au lieu de basculer silencieusement vers SQLite locale. Il ouvre une réplique dans
`DATA_DIR/turso-replica.db`, synchronise au démarrage et selon `TURSO_SYNC_SECONDS` (300 secondes
par défaut). Hors de ce mode obligatoire, les données vont dans `gmao.db` localement : en production
sans disque persistant, elles peuvent disparaître au redémarrage.
Le serveur de prévisualisation et les tests de cette branche utilisent une base temporaire locale;
ils ne prouvent donc pas que la configuration Render/Turso est active. Vérifier les variables et les
journaux du service déployé avant de considérer les données distantes comme confirmées.

---

## 5. Déploiement pas à pas (Render — offre gratuite, adapté à Node + SQLite)

1. Pousser le projet sur un dépôt GitHub privé.
2. Sur [render.com](https://render.com) → **New → Web Service** → connecter le dépôt.
3. Renseigner :
   - **Runtime** : Node
   - **Build Command** : `npm install`
   - **Start Command** : `npm start`
   - **Health Check Path** : `/api/health`
4. Onglet **Environment** : ajouter `NODE_ENV=production`, `JWT_SECRET`, `COOKIE_SECURE=true`,
   `DATA_DIR=/data`, `CORS_ORIGINS=https://<votre-service>.onrender.com`, `SEED_DEMO=true`
   (premier démarrage uniquement, puis `false`).
5. **Disks** → *Add Disk* : mount path `/data`, 1 Go. **Sans ce disque, la base SQLite est effacée
   à chaque redéploiement.**
6. Deploy → l'application est servie sur `https://<votre-service>.onrender.com`. Le domaine public doit
   figurer exactement dans `CORS_ORIGINS`; ajoutez chaque origine du frontend séparée par une virgule
   si le frontend et l'API sont hébergés séparément. N'ajoutez pas de joker (`*`).

### Alternatives équivalentes

- **Railway** : `New Project → Deploy from GitHub`, ajouter un *Volume* monté sur `/data`,
  variables d'environnement identiques.
- **Fly.io** : voir la section dédiée ci-dessous (`fly.toml` fourni, service toujours allumé).
- **VPS (Nginx + systemd)** :
  ```bash
  # /etc/systemd/system/gmao.service
  [Service]
  WorkingDirectory=/opt/gmao
  EnvironmentFile=/opt/gmao/.env
  ExecStart=/usr/bin/node backend/server.js
  Restart=always
  User=gmao
  ```
  puis proxy Nginx `proxy_pass http://127.0.0.1:3000;` avec certificat Let's Encrypt.
  Mettre `TRUST_PROXY=true` et `COOKIE_SECURE=true`.

### Déploiement Fly.io (sans mise en veille)

Fly.io ne met pas le service en veille : la machine tourne en permanence et le HTTPS est inclus.
Le plan gratuit donne un crédit de 5 $ par mois (carte bancaire demandée pour l'activer, aucun
débit tant que l'usage reste sous ce crédit). Une machine `shared-cpu-1x` de 512 Mo coûte
3,69 $/mois en région États-Unis (`iad`), ce qui tient dans le crédit avec le trafic de l'application.

1. Créer un compte sur [fly.io](https://fly.io) et ajouter une carte bancaire dans **Billing**.
2. Installer `flyctl` puis se connecter : `fly auth login` (ou créer un jeton dans
   **Account → Access Tokens** pour un déploiement automatisé).
3. Définir les secrets (repris de l'onglet Environment de Render) :
   ```bash
   fly secrets set --app gmao-cimko-drc \
     TURSO_DATABASE_URL=... TURSO_AUTH_TOKEN=... JWT_SECRET=...
   ```
4. Déployer depuis la racine du dépôt (le `fly.toml` fourni configure la machine, le port 3000,
   le contrôle de santé `/api/health` et l'arrêt automatique désactivé) :
   ```bash
   fly deploy --app gmao-cimko-drc
   ```
5. L'application est servie sur `https://gmao-cimko-drc.fly.dev`. Si le nom d'application
   `gmao-cimko-drc` est déjà pris, choisir un autre nom et reporter ce nom dans `fly.toml`
   (`app`, `CORS_ORIGINS`) avant de déployer.

Les données restent sur Turso (`TURSO_REQUIRED=true`) : aucun volume Fly n'est nécessaire.
La variable `DATA_DIR=/data` ne sert que de cache local éphémère à la réplique Turso.

### Déploiement depuis un PC avec Cloudflare Tunnel (sans domaine, sans carte)

Le serveur tourne sur un ordinateur toujours allumé (Windows ou Mac) et Cloudflare Tunnel
lui donne une adresse HTTPS publique `https://<aléatoire>.trycloudflare.com`, sans compte ni
carte bancaire. Les données restent sur Turso. Fichiers fournis à la racine du dépôt :

- `Demarrer-GMAO-Windows.bat` et `Demarrer-GMAO-Mac.sh` : installent les composants, créent
  `.env` depuis `.env.exemple`, lancent le serveur et le tunnel ;
- `.env.exemple` : modèle prêt pour ce mode (`NODE_ENV=production`, `HOST=127.0.0.1`,
  `TURSO_REQUIRED=true`) — y recopier `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN` et `JWT_SECRET` ;
- `GUIDE-CLOUDFLARE-TUNNEL.md` : procédure complète et bon à savoir.

L'adresse `trycloudflare.com` change à chaque redémarrage du tunnel ; une adresse fixe demande
un nom de domaine rattaché à Cloudflare. Vérifié de bout en bout (installation propre, tunnel,
connexion et cookie de session `Secure`).

### Liste de contrôle avant mise en production

- [ ] `JWT_SECRET` unique et aléatoire (≥ 48 caractères)
- [ ] `NODE_ENV=production` et `COOKIE_SECURE=true` (HTTPS)
- [ ] `SEED_DEMO=false` après le premier démarrage, **et mots de passe de démo modifiés**
- [ ] `ALLOW_SELF_REGISTER=false`
- [ ] `DATA_DIR` sur un volume persistant, avec sauvegarde (`cp gmao.db backup/`)
- [ ] Un compte gestionnaire nominatif créé, comptes de démo désactivés
- [ ] Branchement d'un envoi d'email pour `/api/auth/forgot-password` (sinon
      `EXPOSE_RESET_TOKEN=false` en production : la route répond sans divulguer de jeton)

---

## 6. API — surface complète

Toutes les routes `/api/*` (sauf `health`, `meta`, `auth/login`, `auth/register`,
`auth/forgot-password`, `auth/reset-password`) exigent `Authorization: Bearer <accessToken>`.

| Méthode | Route | Rôle requis |
|---|---|---|
| GET | `/api/health`, `/api/meta` | public |
| POST | `/api/auth/login` \| `/register` \| `/refresh` \| `/logout` | public / cookie |
| GET | `/api/auth/me`, `/api/auth/sessions` | authentifié |
| POST | `/api/auth/change-password`, `/api/auth/forgot-password`, `/api/auth/reset-password` | — |
| DELETE | `/api/auth/sessions/:id` | authentifié |
| GET/POST/PUT/DELETE | `/api/users[/:id]` | gestionnaire, manager, deputy |
| POST | `/api/users/:id/reset-password` | gestionnaire, manager, deputy |
| GET/POST/PUT/DELETE | `/api/equipments[/:id]` | lecture : authentifié — écriture : responsables |
| GET/POST/PUT/DELETE | `/api/ots[/:id]` + `/advance` + `/comments` | module `ot` |
| GET/POST/PUT/DELETE | `/api/parts[/:id]` + `/movement` + `/alerts` | module `stock` |
| GET/POST/PUT/DELETE | `/api/providers[/:id]` + `/link-ot` | module `prov` |
| GET/POST/PUT/DELETE | `/api/plan[/:id]` + `/:id/status` | module `plan` |
| GET | `/api/stats/dashboard\|reports\|recurring\|recommendations\|workload\|map\|audit` | authentifié (audit : gestionnaire) |
| GET/POST | `/api/notifications` + `/read-all` + `/:id/read` | authentifié |
| GET | `/api/directory` | authentifié (annuaire allégé, sans email/téléphone) |

---

## 7. Structure du projet

```
gmao-cimko-fullstack/
├── backend/
│   ├── server.js              # Express : sécurité, routes, erreurs, arrêt propre
│   ├── config.js              # configuration + garde-fous (JWT_SECRET obligatoire en prod)
│   ├── db.js                  # schéma, migrations idempotentes, seed, audit, notifications
│   ├── sqlite.js              # adaptateur better-sqlite3 / node:sqlite
│   ├── auth.js                # JWT, refresh rotatif, RBAC, cookies
│   ├── password.js            # bcrypt + politique de mot de passe
│   ├── validate.js            # validation, HttpError, nettoyage
│   ├── seed.js                # rôles, permissions, 13 comptes, 200 équipements, OT, stock
│   ├── seed-cli.js            # npm run seed (réinitialisation --force)
│   ├── .env.example
│   └── routes/                # auth, users, equipments, ots, parts, providers, plan,
│                              # stats, notifications, directory, meta
├── frontend/
│   ├── index.html
│   └── app.jsx                # 12 modules + sécurité compte + notifications
├── test/smoke.mjs             # test de fumée automatisé (auth, RBAC, CRUD)
├── package.json
└── README.md
```

### Exécuter les tests de fumée

Lancez l'application sur une base temporaire dédiée, puis fournissez au test les identifiants
du compte gestionnaire de cette base :

```bash
SMOKE_ADMIN_EMAIL=admin-test@example.com \
SMOKE_ADMIN_PASSWORD='<mot-de-passe-temporaire>' \
BASE_URL=http://127.0.0.1:3000 \
npm test
```

Le test crée un technicien, un équipement, une pièce, un prestataire et des OT. Ne le lancez pas
sur une base ou un environnement de présentation contenant des données à conserver.

---

## 8. Limites connues (à traiter pour une montée en charge)

- **Envoi d'email non inclus** : `forgot-password` génère le jeton mais ne l'envoie pas. Brancher
  Nodemailer / Resend / Brevo (5 lignes dans `routes/auth.routes.js`).
- **SQLite mono-instance** : parfait jusqu'à quelques dizaines d'utilisateurs simultanés ; au-delà,
  migrer vers PostgreSQL (le SQL employé est quasi standard).
- **Frontend transpilé à l'exécution** (Babel standalone) : pratique et sans build, mais ~1 s de
  démarrage. Pour de la performance pure, précompiler `app.jsx` avec Babel CLI et servir le `.js`.
- **Sauvegardes** : non automatisées. Planifier `sqlite3 gmao.db ".backup"` ou une copie du volume.
- **Tests** : un test de fumée (`npm test`) couvre les flux critiques ; pas encore de couverture
  unitaire exhaustive.

---

## 10. Parc de référence CIMKO, formulaires OT et synchronisation

### Workflow et responsabilités

- Une demande d'OT peut être créée par un technicien ou un responsable; elle démarre en **Demande**.
- Le planning démarre obligatoirement en **Brouillon**. Un profil doté de `plan_sign` (ou le gestionnaire) l'approuve; `ot_assign` attribue ensuite le technicien. L'approbation / l'attribution depuis le planning synchronisent l'étape et le technicien de l'OT lié; une clôture signée de l'OT fait passer la tâche planifiée à **Réalisé**.
- Seul le technicien affecté peut ajouter sa signature d'exécution et compléter son rapport. Le responsable de maintenance habilité ou le superviseur nommé sur l'OT approuve avec une seconde signature. Deux comptes différents sont requis. Les signatures, les étapes, les acteurs et les dates sont conservés dans l'OT et l'audit.
- Le Work Order et le rapport d'intervention sont deux documents distincts, reliés au même OT mais avec leurs formulaires et boutons d'impression séparés. Les champs Work Order sont enregistrés automatiquement dans le dossier de l'OT; le rapport d'intervention garde ses photos, son analyse 5 Pourquoi et ses signatures.
- Le chronomètre est persisté côté serveur par horodatage et continue même si l'écran est fermé. Il s'arrête à la pause, à l'attente de pièces ou à la soumission au contrôle. Les heures-homme sont calculées depuis le temps réel et l'effectif déclaré. Le coût de main-d'œuvre exige un taux horaire réel saisi dans le Work Order; le coût des pièces vient des sorties de stock. Aucun taux forfaitaire ni durée fictive ne sont ajoutés.
- Les KPI mensuels (électricité, facteur de puissance, consommation des pièces, blessures et décès) sont stockés dans `monthly_kpis`, avec saisie réservée aux profils autorisés `kpi_edit`. L'export Dashboard produit un classeur `.xlsx` avec les graphiques intégrés comme images dans une disposition à deux colonnes et une feuille de données mensuelles.
- Le service worker vérifie les nouveaux fichiers à chaque lancement et recharge l'application lorsqu'une nouvelle version devient active. L'installation reste faite depuis le navigateur (Chrome/Edge, Android ou « Ajouter à l'écran d'accueil » sur iOS).
- Les données du rapport et les signatures sont conservées dans la base persistante. Chaque bouton d'impression cible uniquement son document; pour conserver un fichier PDF hors de l'application, choisir **Enregistrer en PDF** dans la boîte de dialogue du navigateur.
- L'accès rapport suit `reports_view` et le périmètre de département. Un technicien ne voit que les OT qu'il a créés ou qui lui sont attribués. Les équipements, le planning et les exports de registre sont filtrés par département quand le rôle n'est pas transversal.

### Parc initial et sources importées

Le fichier `backend/data/master-equipment.json` contient le catalogue consolidé : les 1 421 équipements extraits des feuilles PDF d'origine et le maître PM de janvier 2026 (`New Master PM and Areas Wise - Records - On January 2026.xlsx`, feuille « 951 Area »), soit **2 548 équipements et 12 330 tâches PM** avec leurs fréquences (D, W, F, M, 3M, 6M, Y, 2Y, 3Y). L'import idempotent tourne à chaque démarrage et ajoute les équipements et tâches absents; il ne remplace pas les champs déjà modifiés par un utilisateur. Pour les équipements existants, chaque nouvelle tâche conserve la feuille et la page source d'origine (les 9 PDF restent dans `frontend/assets/source-registers/`).

Les cinq plannings sources fournis (Calibration, Camps, DCS, Grid, Instrumentation) sont stockés dans `backend/data/pm-planning-2026.json` et servis par `GET /api/pm/planning?year=AAAA` : le modèle de base est décliné pour toute année (titres et mois réécrits), et le module Planning (vue « Plannings annuels sources ») permet de choisir l'année et un mois, de modifier les coches de planning, d'enregistrer un planning personnalisé par année (`PUT /api/pm/planning`, `DELETE` pour réinitialiser, table `pm_planning_years`) et d'imprimer/PDF à l'identique du document source. Les créneaux mensuels de `backend/data/pm-plan-slots.json` sont recalés sur ces PDF (correspondances exactes de tags uniquement). La génération des fiches PM mensuelles (`POST /api/pm/generate`) accepte n'importe quel mois `AAAA-MM`. Le manuel utilisateur complet se trouve dans `MANUEL-UTILISATION.md`.

Pour les fiches mensuelles, les documents imprimables reprennent les en-têtes, codes, légendes et signatures des registres sources; chaque bouton d'impression cible son document et la boîte de dialogue du navigateur permet « Enregistrer en PDF ». Le sélecteur **Format d'impression** de l'en-tête impose la taille papier de tous les documents : Format doc. (taille d'origine), A4 portrait/paysage, A3 portrait/paysage (avec texte agrandi ×1,35) ou Letter.

### Work Order / impression

La fiche Work Order reprend les six sections et les champs du modèle joint `Work Order Format.pdf`, avec le logo CIMKO et les champs alimentation/tags, demande, symptômes, ressources, pièces, sécurité, exécution, temps, statut équipement et signatures. Le chronomètre alimente automatiquement les heures de début/fin, la durée et les heures-homme. Le formulaire s'enregistre automatiquement dans `workOrderJson` avec l'OT. La main-d'œuvre est calculée à partir du taux horaire et de l'effectif saisis; les pièces consommées sont calculées depuis le registre de stock. Le rapport d'intervention reste un autre document et s'imprime depuis le module Rapports ou son bouton séparé dans le tiroir OT.

Le tableau de bord comprend un formulaire mensuel pour Power Consumption, Power Factor, Spare Consumption et les événements de sécurité. Les graphiques proviennent uniquement des mois saisis. Les valeurs sont accessibles via `GET /api/kpis/monthly` et modifiables par les rôles disposant de `kpi_edit` via `PUT /api/kpis/monthly/:month`.

### Exports

- **Équipements** : recherche + filtre Area/code + discipline, export CSV filtré des tags, attributs, tâches PM et pages sources.
- **Historique / registre** : recherche + département + plage de dates, export des seuls OT correspondant au filtre.
- **Rapports** : recherche + statut, export CSV du résultat et impression distincte du rapport d'intervention.
- **Dashboard** : export `.xlsx` avec les graphiques visuels intégrés en images à deux colonnes et les valeurs KPI mensuelles dans une feuille séparée.

Une fois le code déployé, créer une sauvegarde de la base (`gmao.db`) avant la première ouverture si la base existante contient déjà des données de production. Puis vérifier le compteur du parc, les codes importés et les équipements dont la source était un PDF image. Les tags restent uniques au niveau SQLite; les QR contiennent un identifiant stable et le tag, et la bibliothèque QR / caméra est servie localement (pas de serveur QR tiers).
