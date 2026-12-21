# Mettre la GMAO en ligne depuis un PC avec Cloudflare Tunnel

Cette méthode fait tourner le serveur de la GMAO sur un ordinateur du bureau
(Windows ou Mac) et publie une adresse HTTPS publique grâce à Cloudflare Tunnel.
Rien n'est réécrit, rien n'est payant, et les données restent sur Turso.

Tant que cet ordinateur est allumé, connecté à Internet et que la fenêtre de
démarrage reste ouverte, la plateforme est accessible de partout (téléphone,
autre PC). S'il s'éteint, le site devient inaccessible.

## Ce qu'il faut

- Un ordinateur qui peut rester allumé au bureau (Windows 10/11 ou Mac).
- Node.js version LTS installé : https://nodejs.org (installation par défaut).
- Le dossier du projet (archive ZIP ou dépôt GitHub).

## Étapes

1. **Installer Node.js** sur l'ordinateur (une fois) depuis https://nodejs.org.
2. **Décompacter le projet** dans un dossier fixe, par exemple
   `Documents\GMAO-CIMKO`.
3. **Renseigner le fichier `.env`** : le script de démarrage le crée au premier
   lancement et l'ouvre. Il faut y coller trois valeurs depuis Render :
   tableau de bord → service `gmao-cimko` → onglet **Environment** :
   - `TURSO_DATABASE_URL`
   - `TURSO_AUTH_TOKEN`
   - `JWT_SECRET`

   Enregistrer, fermer le Bloc-notes, puis relancer le script.
4. **Lancer le script** :
   - Windows : double-clic sur `Demarrer-GMAO-Windows.bat`.
   - Mac : clic droit sur `Demarrer-GMAO-Mac.sh` → Ouvrir → Terminal
     (ou dans le Terminal : `bash Demarrer-GMAO-Mac.sh`).

   Au premier lancement, l'installation des composants prend quelques minutes
   puis Cloudflare Tunnel est téléchargé automatiquement. Les lancements
   suivants sont immédiats.
5. **Copier l'adresse** affichée dans la fenêtre, de la forme
   `https://quelque-chose.trycloudflare.com`, et l'ouvrir sur un téléphone pour
   vérifier que la page s'affiche et que la connexion fonctionne.

## Bon à savoir

- **Ne pas fermer** la fenêtre noire (serveur + tunnel) pendant l'utilisation.
  Pour arrêter la plateforme, fermer les deux fenêtres.
- **Empêcher la mise en veille** de l'ordinateur : Paramètres Windows →
  Système → Alimentation → Écran et veille → Mettre l'ordinateur en veille :
  « Jamais ». Sur Mac : Réglages → Écran de verrouillage → désactiver la veille.
- **L'adresse change** à chaque redémarrage du tunnel (sous-domaine aléatoire
  `trycloudflare.com`). Pour une adresse fixe et mémorisable (par exemple
  `gmao.cimko.com`), il faut un nom de domaine rattaché à Cloudflare ; c'est
  la seule partie payante (environ 10 $ par an pour un domaine).
- **Les données** (équipements, OT, plannings, comptes) sont sur Turso : rien
  n'est perdu si l'ordinateur s'éteint ou redémarre.
- **Sécurité** : la connexion reste identique (mots de passe, sessions,
  verrouillage des comptes) et passe en HTTPS chiffré de bout en bout. Laisser
  `HOST=127.0.0.1` dans `.env` pour que le serveur ne soit joignable que par
  le tunnel, pas par le réseau local.
