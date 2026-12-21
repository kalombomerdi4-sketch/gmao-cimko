# Manuel d'utilisation — GMAO CIMKO

Version de l'application : **2.5.0** — CIMKO Cimenterie Kongo (Nyumba Ya Akiba Cement Plant).
Ce manuel explique comment se connecter, ce que chaque profil peut faire, puis chaque module de la plateforme avec des simulations complètes pas à pas.

> Tous les noms, tags, dates et quantités utilisés dans les simulations sont des **exemples** : remplacez-les par vos données réelles.

---

## 1. Se connecter et premiers réflexes

### 1.1 Accès à la plateforme

1. Ouvrir l'adresse de la plateforme dans un navigateur récent (Chrome, Edge, Firefox, Safari).
2. Saisir son **matricule** (ex. `EL-0142`) ou son **email** dans le champ « Matricule ou email ».
3. Saisir le **mot de passe** puis cliquer sur **Se connecter**.
4. À la première connexion avec un mot de passe provisoire, l'application impose de **changer le mot de passe** (10 caractères minimum). Saisir l'ancien mot de passe, le nouveau deux fois, puis valider.
5. Choisir la langue **FR / EN** depuis le sélecteur de l'écran de connexion (ou dans l'en-tête de l'application une fois connecté). Toute l'interface, y compris les documents imprimables, suit la langue choisie.

Bon à savoir :

- Après plusieurs tentatives de connexion échouées, le compte est temporairement bloqué pendant quelques minutes (protection anti-essai de mot de passe).
- La session dure sans limite tant que l'onglet reste utile ; un jeton d'accès court est renouvelé automatiquement. Une déconnexion révoque la session.
- Les boutons, onglets et modules visibles dépendent du profil (§2) : un écran manquant est normal si le rôle n'y a pas droit.

### 1.2 Installer l'application (téléphone / PC)

- Bouton **Installer l'application** dans le menu latéral : sur Android/PC (Chrome/Edge) il ouvre l'invite d'installation ; sur iPhone/Safari, utiliser **Partager → Ajouter à l'écran d'accueil**.
- L'application fonctionne en mode **PWA** (icône sur l'écran d'accueil). Les données (`/api`) ne sont jamais mises en cache : elles nécessitent toujours la connexion au serveur. L'interface et les bibliothèques sont gardées en cache pour un démarrage plus rapide et un écran de secours hors connexion.

### 1.3 Choisir le format d'impression (A4, A3…)

Dans l'en-tête, à côté du sélecteur de langue, la liste **Format d'impression** s'applique à **tous les boutons d'impression** de la plateforme :

- **Format doc.** : le format d'origine de chaque document (plannings sources et fiches PM en A4 paysage, fiche Work Order et rapport CIMKO en A4 portrait) ;
- **A4 portrait**, **A4 paysage**, **A3 portrait**, **A3 paysage**, **Letter** : imposent le format papier du document, quel que soit le document imprimé.

Sur A3, le texte et les tableaux sont agrandis automatiquement (×1,35) pour rester bien lisibles une fois imprimés. Le choix est mémorisé dans votre navigateur ; dans la boîte d'impression, choisissez « Enregistrer au format PDF » pour un fichier, ou l'imprimante pour un tirage papier.

### 1.4 Notifications, langue et compte

- **Cloche** en haut à droite : ouvre le « Centre de notifications » (PM à valider, PM en retard, OT en retard, OT attribué, rapport validé…) ; bouton **Tout marquer lu** ; cliquer sur une notification ouvre l'enregistrement associé.
- **Sécurité** (entrée du menu utilisateur) : **Changer mon mot de passe**, liste des sessions actives, « Déconnexion ».
- **Déconnexion** : toujours se déconnecter quand on quitte un poste partagé.

---

## 2. Les profils utilisateurs et leurs droits

Sept profils existent. L'application n'affiche à chacun que les modules autorisés ; les actions d'écriture sont contrôlées aussi côté serveur.

| Profil | Modules visibles | Actions clés |
|---|---|---|
| **Gestionnaire de Maintenance** | Dashboard, OT, Planning, Charge, PM, Équipements, Stock, Prestataires, Rapports, Historique, Recommandations, Carte, Administration | Tous droits : planning (créer/modifier/approuver), OT (attribuer, urgent, exécuter), PM (générer/approuver/attribuer/valider), comptes, KPI, audit |
| **Manager** (dept) | Idem gestionnaire, périmètre de son département | Planning (créer/modifier/approuver), KPI, comptes de son département ; pas d'attribution OT ni d'exécution |
| **Deputy Manager** (dept) | Idem manager | Planning (créer/modifier), KPI, comptes de son département ; approuve les rapports PM |
| **Assistant Manager** (dept) | Dashboard, OT, Planning, Charge, PM, Équipements, Rapports, Historique, Recommandations, Carte | OT urgents, consultation des rapports et du planning ; pas de stock, pas de prestataires, pas d'administration |
| **Superviseur** (dept-zone) | Dashboard, OT, Planning, PM, Équipements, Stock, Rapports, Historique, Carte | Attribue les OT, déclenche un OT urgent, valide les rapports PM soumis par ses techniciens ; pas de charge ni de recommandations |
| **Technicien** (dept-zone) | OT, Maintenance préventive, Historique, Carte | Exécute et clôture les OT attribués, renseigne et signe les fiches PM assignées ; pas de Dashboard, Planning, Stock, Rapports |
| **Ingénieur** (transverse) | Dashboard, OT, PM, Équipements, Rapports, Historique, Recommandations | OT urgents, consultation transversale des rapports PM/OT ; pas de Planning, Stock, Prestataires, Administration, Carte |

Permissions détaillées : `plan_edit` (créer/modifier le planning), `plan_sign` (signature finale du planning), `ot_assign` (attribuer un OT), `ot_urgent` (OT urgent), `ot_execute` (exécuter/clôturer), `reports_view` (rapports), `reports_dept` (vue multi-département), `kpi_edit` (saisie KPI mensuels).

Le **périmètre département** s'applique partout : un rôle non transversal ne voit et ne modifie que les équipements, OT, PM et comptes de son département (électrique ou mécanique).

---

## 3. Visite guidée de l'interface

- **Menu latéral** (à gauche) : un bouton par module autorisé ; en bas, **Installer l'application**.
- **En-tête** : titre du module, sous-titre, sélecteur de langue (FR/EN), cloche de notifications, avatar/nom avec accès **Sécurité** et **Déconnexion**.
- **Barres d'outils** : recherche, filtres (zone, département, discipline, statut…), boutons d'action (Créer, Générer, Exporter, Imprimer…).
- **Listes et tableaux** : lignes cliquables pour ouvrir une fiche ou un tiroir latéral (Drawer) avec le détail et les actions.
- **Toasts** en bas d'écran : confirmations (vert) ou erreurs (rouge). Une erreur serveur s'affiche toujours en clair.

---

## 4. Les modules un par un

### 4.1 Dashboard (Supervision Industrielle de Maintenance)

Visible : gestionnaire, manager, deputy, assistant, superviseur, ingénieur.

- **Indicateurs** : disponibilité usine, OTs actifs, MTBF moyen, MTTR moyen, taux de panne, nombre d'OT en retard ; graphiques **Évolution MTBF / MTTR**, **Répartition des interventions**, **Pareto des causes de panne (80/20)**.
- **KPI mensuels** : tableau de saisie mensuelle (consommation électrique, facteur de puissance, consommation de pièces, production de clinker, disponibilité, préventifs planifiés/réalisés, sécurité, notes). Seuls les rôles dotés de `kpi_edit` (gestionnaire, manager, deputy) peuvent modifier et enregistrer ; les autres consultent.
- **Export Excel** : bouton d'export du classeur Dashboard (feuilles Dashboard + KPI Data).

### 4.2 Ordres de Travail (OT)

Visible : tous les rôles (chacun dans son périmètre).

- **Liste** : recherche texte + filtres par **statut** et par **type**. Compteurs en haut.
- **Nouvel ordre de travail** : bouton **Nouvel OT** ; renseigner le type (Préventif, Correctif, Curatif, Prédictif, Inspection, Calibration, Amélioration, Modification, Sécurité, Environnement, Projet, Urgent), la priorité (Normale, Haute, Critique), l'équipement concerné (liste ou **Scanner QR Code** avec la caméra), la description des travaux, le technicien et le superviseur éventuels, les tâches, les pièces.
- **Statuts du workflow (7 étapes)** : Demande → Validation → Planifié → Assigné → En exécution → Contrôle qualité → Clôturé. Statut particulier : **Attente pièces**.
- **Fiche OT (tiroir)** : fiche **Work Order** complète (sections du modèle CIMKO, temps début/fin, heures-homme, taux horaire, coûts main-d'œuvre et pièces, sécurité/LOTO), **minuteur d'intervention** (Démarrer / Pause), tâches cochables, pièces consommées (déduites du stock), **signature électronique** au doigt ou stylet, **5 Pourquoi** (symptôme, cause, remède), commentaires, historique, **rouvrir** un OT, **supprimer**.
- **Impression** : **Imprimer la fiche OT** (format Work Order CIMKO) depuis le tiroir ; le **rapport d'intervention CIMKO** s'imprime depuis le module Rapports ou le tiroir OT.
- **Règles utiles** : un OT de type **Urgent** demande la permission `ot_urgent` ; l'attribution à un technicien demande `ot_assign` ; l'exécution est réservée au **technicien assigné** ; l'avancement vers l'exécution exige les approbations requises (deputy et superviseur) ; la clôture synchronise la tâche de planning liée.

### 4.3 Planning

Visible : gestionnaire, manager, deputy, assistant, superviseur. Quatre onglets :

**a) Calendrier**
- Navigation mois précédent/suivant ; grille mensuelle des interventions (OT + PM annuelles planifiées sur le mois).
- Bouton **Planifier une maintenance** (si `plan_edit` ou gestionnaire) : crée un OT préventif et sa tâche de planning liée.
- Clic sur une intervention : détail, approbation du planning (`plan_sign`) et attribution du technicien (`ot_assign`).

**b) Diagramme de Gantt**
- Barres par intervention sur les jours du mois ; clic pour ouvrir le détail. Couleurs selon le statut de l'OT.

**c) Maintenance préventive annuelle**
- Choisir **l'année du plan** (champ numérique, 2000 à 2200) : le tableau liste tout le catalogue avec les 12 mois et la date prévue par équipement.
- Filtres : recherche (tag source, équipement, zone, discipline, tâches PM), **zones multiples** (Ctrl/Cmd-clic), **discipline** ; badge « planifiés / total ».
- Pour chaque équipement : case de sélection (ou **Sélectionner filtrés** / **Vider la sélection**) et champ **Date prévue** (date de l'année, éditable si `plan_edit`). La date enregistrée apparaît aussi dans le Calendrier et le Gantt du mois correspondant.
- Bouton **Imprimer la sélection** : document A4 « Plan annuel de maintenance préventive » avec les équipements sélectionnés et les 12 mois cochés.

**d) Plannings annuels sources**
- Cinq registres reproduits au format d'origine : **Calibration**, **Camps**, **DCS**, **Grid (Grille HT)**, **Instrumentation**.
- **Année** : champ numérique (2000-2200). Le planning s'affiche pour l'année demandée (titres et mois réécrits avec l'année) — l'année par défaut est l'année en cours.
- **Mois** : « Année complète » ou un mois précis. Sur les registres annuels (Calibration, Grid), le mois choisi filtre l'affichage sur ses 4 semaines et son bandeau d'impression ; sur les registres mensuels/trimestriels (DCS, Instrumentation, Camps), le modèle entier reste affiché et le mois choisi apparaît dans le titre imprimé.
- **Modifier le planning** (gestionnaire, manager, deputy) : cliquer sur une case de planning pour ajouter ou retirer la coche `√`, puis **Enregistrer** (badge « Personnalisé ») ou **Annuler**. **Réinitialiser** revient au modèle de base pour l'année affichée. L'enregistrement est conservé par année.
- **Imprimer / Enregistrer en PDF** : document A4 paysage identique au registre source, avec bandeau CIMKO, code, année et mois sélectionnés. Vous pouvez aussi générer automatiquement les **fiches PM mensuelles** d'un mois (AAAA-MM) dans le module Maintenance préventive (§4.4).

### 4.4 Maintenance préventive mensuelle

Visible : gestionnaire, manager, deputy, assistant, superviseur, technicien, ingénieur (chacun dans son périmètre).

- **Choix du mois** (champ mois, format AAAA-MM) : charge les fiches du mois sélectionné, y compris les mois futurs (ex. 2027-01) et passés.
- **Générer le mois** (gestionnaire, manager, deputy) : crée les fiches PM des équipements à partir des fréquences et des dates annuelles ; les brouillons existants sont actualisés sans doublons (le nombre de nouvelles lignes et de brouillons actualisés est affiché).
- **Exporter le classeur Excel** : exporte les lignes filtrées au format de registre source.
- **Filtres** : recherche équipement/tag/zone, zone mère, discipline ; compteur « lignes équipement ».
- **Tableau des registres** : Document source / formulaire, zone mère, échéance, nombre de lignes équipement, avancement (Brouillon, Planning approuvé, Soumise x/y, Approuvée / terminée) ; bouton **Ouvrir le registre**.
- **Registre PM (tiroir)** : fiches du même document source avec leur formulaire source (colonnes, légende, codes), cases à cocher, valeurs à saisir, remarques, signatures technicien et validation ; bouton **Imprimer la fiche ouverte / PDF**.
- **Workflow d'une fiche PM** :
  1. **Brouillon** (généré). Le responsable peut modifier la **date prévue** (jour du lundi au samedi, dans le mois) et approuver le planning → **Planning approuvé**.
  2. **Attribution** (`plan_edit`/gestionnaire) : choisir un **technicien** et un **superviseur actifs du même département** → **Attribuée** (le technicien est notifié).
  3. **En cours** : le technicien assigné démarre la fiche.
  4. **Soumise** : le technicien coche tous les contrôles, renseigne toutes les valeurs de mesure requises et appose sa **signature** ; le superviseur et les responsables sont notifiés.
  5. **Approuvée / terminée** : le superviseur désigné (ou gestionnaire/manager/deputy) appose sa signature de validation.
  6. **Annulée** : possible par un responsable tant que la fiche n'est pas déjà au statut Planning approuvé.
- Une fiche en brouillon peut être mise à jour (nouvelles tâches, valeurs conservées) en régénérant le mois.

### 4.5 Équipements

Visible : gestionnaire, manager, deputy, assistant, superviseur, ingénieur.

- Liste complète du parc (2 548 équipements au catalogue, 12 330 tâches PM) avec recherche (tag, désignation, area), filtre **zone**, filtre **discipline**.
- Bouton **Exporter** : export CSV des équipements filtrés (tag, attributs, tâches PM, pages sources).
- **Scanner QR Code** (caméra, nécessite HTTPS) : ouvre directement la fiche de la machine scannée.
- **Nouvel équipement** / modification : tag, désignation, département, zone, area, discipline, criticité, état opérationnel, constructeur, n° de série, notes, planning PM.
- Fiche équipement : statut machine modifiable, étiquette **QR Code** imprimable, historique et interventions associées.

### 4.6 Stock (Magasin & Pièces de rechange)

Visible : gestionnaire, manager, deputy, superviseur.

- Liste des pièces : référence constructeur, désignation, zone, quantité, seuil d'alerte, prix unitaire ; recherche texte.
- Indicateurs : total articles, **stock bas** (quantité ≤ seuil, badge rouge).
- **Nouvelle référence magasin** : réf., désignation, catégorie, zone, quantité, seuil, fournisseur, prix, emplacement.
- Tiroir article → **Entrée / Sortie** : enregistre un mouvement (entrée de réapprovisionnement ou sortie avec motif). Une sortie supérieure au stock disponible est refusée.
- Les pièces consommées sur un OT sont déduites du stock.

### 4.7 Prestataires

Visible : gestionnaire, manager, deputy.

- Cartes prestataires : nom, spécialité, statut du contrat (Actif, Expiré, Suspendu), nombre d'OT liés.
- **Nouveau prestataire** : nom, spécialité, téléphone, email, statut, montant, dates de contrat.
- Tiroir prestataire : contacter, **rattacher un OT** au contrat, retirer un lien, supprimer.

### 4.8 Rapports

Visible : gestionnaire, manager, deputy, assistant, superviseur, ingénieur.

- Liste des OT avec rapport/RCA/signature ou clôturés : numéro, équipement, symptôme, cause, remède, validation.
- Recherche (OT, équipement, cause) et filtre par statut.
- **Exporter les lignes filtrées** : fichier CSV.
- **Générer PDF CIMKO** : ouvre le rapport d'intervention imprimable (en-tête CIMKO, photos avant/après selon droits, signatures, 5 Pourquoi) ; possible d'ajouter des images avant/après pour le gestionnaire ou le technicien concerné.

### 4.9 Charge des techniciens

Visible : gestionnaire, manager, deputy, assistant.

- Une carte par technicien actif : département/zone, **OT ouverts**, **critiques**, **heures estimées / capacité 40 h par semaine**, pourcentage et barre de charge.
- Statut : **Surchargé** (rouge), **Équilibré** (orange), **Disponible** (vert). Bouton **Actualiser**.

### 4.10 Historique

Visible : tous les rôles (périmètre département).

- Liste des équipements avec nombre d'interventions ; bordure rouge et badge **Alerte récurrente** si au moins 3 interventions urgentes/correctives/curatives.
- Recherche, filtre département, plage de dates **Du / Au**.
- Clic sur un équipement : liste des interventions (numéro, date, description, statut).
- **Exporter les OT filtrés (Excel/HTML)** : registre d'historique au format NYA-PLN-FRM-003.00.

### 4.11 Recommandations

Visible : gestionnaire, manager, deputy, assistant, ingénieur.

- Détection automatique : cartes « Alerte Récurrente » dès que le nombre de pannes (urgent/correctif) d'un équipement atteint 2 ; description de la recommandation (révision préventive).
- Bouton **Planifier une maintenance** : ouvre le formulaire de planification pré-rempli pour cet équipement.

### 4.12 Carte (plan de l'usine)

Visible : tous les rôles (périmètre département).

- Regroupement par **zone mère** (code de centaines, ex. 100, 200, 300…) : carte = nombre d'équipements, nombre de sous-zones, badge **OT ouvert** si une intervention est en cours.
- Clic sur une zone : liste des sous-zones et des équipements ; clic sur un équipement : ouvre sa fiche dans Équipements.

### 4.13 Administration

Visible : gestionnaire, manager, deputy.

- Recherche (nom, matricule, email) et filtre département.
- **Nouveau compte** : nom, matricule, email, rôle, département, mot de passe (ou généré automatiquement). Un résumé affiche le mot de passe provisoire à communiquer à la personne (elle devra le changer à la première connexion).
- Actions par compte : modifier, **activer/désactiver**, **générer un mot de passe temporaire** (révoque ses sessions), supprimer.
- **Organigramme Départemental** : vue synthétique des équipes par département.

### 4.14 Sécurité du compte

Visible : tous.

- Changer le mot de passe (mot de passe actuel + nouveau ≥ 10 caractères + confirmation).
- Liste des sessions actives avec possibilité de révoquer une session ; déconnexion globale.

---

## 5. Simulations complètes

### Simulation A — Planifier et imprimer le planning Calibration 2027 (gestionnaire)

Objectif : préparer le registre annuel Calibration pour 2027, ajouter une intervention en mars, l'enregistrer, l'imprimer, puis revenir au modèle de base.

1. Se connecter avec un compte **gestionnaire** (ex. `EL-0142`).
2. Ouvrir **Planning** dans le menu latéral, puis l'onglet **Plannings annuels sources**.
3. Cliquer sur la pastille **Calibration**. Le bandeau affiche « CALIBRATION PLAN - 2026 » (année par défaut).
4. Dans le champ **Année du planning**, saisir `2027` : le titre devient **CALIBRATION PLAN - 2027** et les en-têtes de mois passent à January 2027 … December 2027.
5. Pour n'afficher que le mois de mars, choisir **Mars** dans la liste **Mois du planning** : le tableau ne montre plus que les 4 semaines de mars ; le bandeau indique « CALIBRATION PLAN - 2027 — March 2027 ».
6. Cliquer sur **Modifier le planning**. Cliquer sur une case vide de la ligne « BELT SCALE - 111BC210 » (colonne 1St W) : une coche `√` apparaît. (Cliquer sur une case cochée la retire.)
7. Cliquer sur **Enregistrer** : le message « Planning enregistré. » confirme et le badge **Personnalisé** apparaît. Le planning 2027 est mémorisé même après rechargement de la page.
8. Cliquer sur **Imprimer / Enregistrer en PDF** : dans la boîte d'impression du navigateur, choisir « Enregistrer au format PDF » pour obtenir le document A4 paysage avec bandeau CIMKO, code NYA-ELC-PLN-001, mois et année. Pour un tirage plus grand et plus lisible, sélectionner **A3 paysage** dans la liste **Format d'impression** de l'en-tête avant d'imprimer : la page passe en A3 et le texte est agrandi.
9. Pour revenir au modèle de base 2027 : cliquer sur **Réinitialiser**, confirmer ; le badge Personnalisé disparaît et les coches d'origine de 2026 sont reconduites.
10. Complément utile : dans **Planning → Maintenance préventive annuelle**, choisir l'année 2027, filtrer par discipline « Instrumentation » et zone 100, saisir une date prévue (ex. 2027-03-10) pour un équipement, puis cliquer sur **Imprimer la sélection** pour le plan annuel 2027. Dans **Maintenance préventive**, sélectionner le mois `2027-03` puis **Générer le mois** produit les fiches mensuelles de mars 2027 (dont Calibration) prêtes à imprimer.

### Simulation B — Cycle complet d'un OT urgent (manager → technicien → superviseur → clôture)

Objectif : traiter une panne électrique sur le convoyeur de calcaire.

1. **Création** — Se connecter comme **manager électrique** (ex. `EL-0089`). Ouvrir **Ordres de Travail** → **Nouvel OT**.
   - Type : **Urgent** (permission `ot_urgent` requise) ; Priorité : **Critique**.
   - Équipement : cliquer sur **Scanner QR Code** (ou chercher « 111BC210 » dans la liste, ex. BELT SCALE - 111BC210).
   - Description : « Arrêt du convoyeur, disjoncteur moteur déclenché — vérifier le démarreur et le câblage. »
   - Superviseur : ex. Kabongo Muya. Valider : l'OT est créé au statut **Demande**.
2. **Validation et planification** — Dans la fiche de l'OT, cliquer sur **Étape suivante** pour passer par **Validation** puis **Planifié** ; renseigner les champs du Work Order (temps, pièces si besoin).
3. **Attribution** — Le responsable (superviseur ou gestionnaire, permission `ot_assign`) choisit le **Technicien** (ex. Bakajika Ntambwe) → statut **Assigné** ; le technicien reçoit une notification.
4. **Exécution** — Se connecter comme **technicien**. Ouvrir l'OT dans **Ordres de Travail** : **Démarrer intervention** (le minuteur tourne), cocher les tâches, saisir les observations, ajouter une pièce consommée (ex. 1 contacteur, sortie de stock automatique).
5. **Contrôle et clôture** — Renseigner les **5 Pourquoi** (Symptôme : « disjoncteur déclenché » ; Cause : « contact de puissance oxydé » ; Remède : « contacteur remplacé, serrage vérifié »). Signer dans la zone **Signature électronique** puis passer au **Contrôle qualité**. Le superviseur désigné (ou un responsable habilité) approuve et signe : statut **Clôturé** ; la tâche de planning liée passe à Réalisé.
6. **Document** — Ouvrir **Rapports**, retrouver l'OT, cliquer sur **Générer PDF CIMKO** : le rapport d'intervention imprimable est prêt (imprimer ou enregistrer en PDF). On peut aussi imprimer la fiche **Work Order** depuis le tiroir OT.

### Simulation C — Campagne de maintenance préventive mensuelle (gestionnaire → technicien → superviseur)

Objectif : préparer et faire exécuter les PM de janvier 2027.

1. Se connecter **gestionnaire**. Ouvrir **Maintenance préventive**.
2. Dans le champ de mois, choisir `2027-01`. Au départ, le tableau est vide (« Aucun registre source pour ce mois. Générez le planning mensuel. »).
3. Cliquer sur **Générer le mois** : le message indique le nombre de nouvelles lignes créées et de brouillons actualisés ; les fiches apparaissent regroupées par document source.
4. Trier avec les filtres (ex. zone mère 100, discipline « Instrumentation »). Ouvrir un registre (ex. le formulaire Instrumentation de la zone 100) et vérifier les lignes, les colonnes et la légende.
5. Pour une fiche en **Brouillon** : ajuster la **date prévue** (ex. lundi 11 janvier 2027) — la contrainte est jour du lundi au samedi dans le mois — puis cliquer sur **Approuver** (planning approuvé).
6. Cliquer sur l'action d'**attribution** de la fiche (ou depuis le registre) : sélectionner un **technicien** et un **superviseur du même département** (ex. technicien Bakajika Ntambwe, superviseur Kabongo Muya) → statut **Attribuée**.
7. Se connecter comme **technicien** : ouvrir **Maintenance préventive**, retrouver la fiche attribuée. Cliquer sur la fiche, **démarrer** l'exécution, cocher chaque contrôle, saisir les valeurs requises (température, vibration, courant, etc.), ajouter les remarques, signer, puis **Soumettre** : la fiche passe en **Soumise** (le superviseur est notifié).
8. Se connecter comme **superviseur** : ouvrir la notification ou le registre, contrôler la fiche, signer la validation → statut **Approuvée / terminée**.
9. Imprimer : dans le tiroir du registre, bouton **Imprimer la fiche ouverte / PDF** ; ou depuis l'en-tête du module, **Exporter le classeur Excel** pour le mois généré.

### Simulation D — Pièces de rechange et alerte de stock (superviseur / gestionnaire)

Objectif : constater une rupture, réapprovisionner puis consommer sur un OT.

1. Se connecter **superviseur** ou **gestionnaire** ; ouvrir **Stock**.
2. Repérer un article au badge rouge **Stock bas** (ex. référence `CT-63A`, seuil 2, quantité 2).
3. Cliquer sur l'article → **Entrée / Sortie** → type **entrée**, quantité `10`, motif « Réapprovisionnement ». Valider : la quantité passe à 12, le badge rouge disparaît.
4. Une sortie de quantité supérieure au stock est refusée avec un message clair.
5. Sur un OT (module Ordres de Travail), ajouter la pièce consommée : la sortie est enregistrée et le stock se met à jour.

### Simulation E — Comptes et nouveau technicien (gestionnaire / manager)

1. Se connecter **gestionnaire** ; ouvrir **Administration** → **Nouveau compte**.
2. Saisir : Nom `Kabila Mwamba`, Matricule `EL-0999`, Email `k.mwamba@cimko.cd`, Rôle `technicien`, Département `electrique`, mot de passe (ou laisser vide pour un mot de passe généré).
3. Enregistrer : le résumé affiche le mot de passe provisoire à remettre à la personne (elle devra le changer à la première connexion).
4. La personne se connecte : seuls les modules **Ordres de Travail, Maintenance préventive, Historique, Carte** et **Sécurité** sont visibles.
5. En cas d'oubli : bouton **générer un mot de passe temporaire** sur la ligne du compte — les sessions en cours sont révoquées et le nouveau mot de passe est affiché.
6. Désactiver un compte le retire des listes d'attribution sans le supprimer ; le supprimer efface l'accès définitivement.

---

## 6. Dépannage et bonnes pratiques

- **« Trop de requêtes. Réessayez dans une minute. »** : la limite anti-surcharge de l'API a été atteinte pour votre compte ; attendre une minute. La limite est propre à chaque utilisateur connecté.
- **« Données non chargées : … (HTTP 401) »** : la session a expiré ; se déconnecter puis se reconnecter.
- **« Serveur injoignable »** : l'hébergement est momentanément indisponible (ou hors ligne) ; réessayer plus tard, prévenir le gestionnaire si cela dure.
- **Impression** : tous les documents s'impriment via la boîte de dialogue du navigateur ; choisir « Enregistrer au format PDF » pour un PDF. Le format papier se choisit dans l'en-tête (**Format d'impression** : Format doc., A4 portrait/paysage, A3 portrait/paysage, Letter) ; l'option A3 agrandit le texte (×1,35). Par défaut : **A4 paysage** pour les plannings sources et fiches PM, **A4 portrait** pour la fiche Work Order et le rapport CIMKO.
- **Scanner QR** : la caméra exige une connexion HTTPS ; sur ordinateur sans caméra, utiliser la recherche par tag.
- **Langue** : le choix FR/EN change toute l'interface et les documents imprimables ; les données (tags, noms) restent telles qu'elles ont été saisies.
- **Droits** : une action refusée (« Action non autorisée pour votre rôle ») est un contrôle de sécurité normal ; demander si besoin à un responsable dont le rôle dispose du droit.
- **Sécurité** : ne jamais partager son mot de passe ; se déconnecter après usage sur un poste partagé ; changer immédiatement un mot de passe provisoire.

---

## 7. Annexes

### 7.1 Statuts

- **OT** : Demande, Validation, Planifié, Assigné, En exécution, Contrôle qualité, Clôturé ; Attente pièces.
- **Fiche PM** : Brouillon, Planning approuvé, Attribuée, En cours, Soumise, Approuvée / terminée, Annulée.
- **Planning (tâches)** : Brouillon, Approuvé, Attribué, Réalisé.

### 7.2 Fréquences PM (registre maître)

`D` journalier, `W` hebdomadaire, `F` bimensuel (quinzaine), `M` mensuel, `3M` trimestriel, `6M` semestriel, `Y` annuel, `2Y` biennal, `3Y` triennal.

### 7.3 Plannings sources annuels

- **Calibration** — `Calibration-Planning.pdf`, `NYA-ELC-PLN-001`, plan trimestriel : 12 mois × 4 semaines.
- **Camps** — `camps.pdf`, plan trimestriel des camps et bureaux : modèle sur 3 mois (semaines × jours).
- **DCS** — `DCS-planning.pdf`, modèle mensuel (4 semaines × 6 jours).
- **Grid** — `grid.pdf`, plan annuel trimestriel de la grille HT : 12 mois × 4 semaines.
- **Instrumentation** — `instrument-planning.pdf`, modèle mensuel (4 semaines × 6 jours).

Chaque registre s'affiche pour l'année et le mois choisis, s'édite (gestionnaire, manager, deputy) et s'imprime en A4 paysage à l'identique du document source.
