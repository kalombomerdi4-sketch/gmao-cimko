@echo off
setlocal
cd /d "%~dp0"
title GMAO CIMKO - Demarrage

where node >nul 2>nul
if errorlevel 1 goto nonode

if not exist ".env" goto creer_env
if not exist "node_modules" goto installer
if not exist "cloudflared.exe" goto telecharger
goto demarrer

:nonode
echo.
echo Node.js n'est pas installe.
echo Telechargez-le sur https://nodejs.org (version LTS), installez-le, puis relancez ce fichier.
echo.
pause
exit /b 1

:creer_env
if not exist ".env.exemple" goto sans_modele
copy ".env.exemple" ".env" >nul
echo.
echo Le fichier .env vient d'etre cree et va s'ouvrir dans le Bloc-notes.
echo Remplacez les trois valeurs demandees par celles de Render :
echo service gmao-cimko, onglet Environment (TURSO_DATABASE_URL, TURSO_AUTH_TOKEN, JWT_SECRET).
echo Enregistrez, fermez le Bloc-notes, puis relancez ce fichier.
echo.
notepad ".env"
pause
exit /b 0

:sans_modele
echo Le fichier .env.exemple est introuvable. Replacez-le a cote de ce fichier.
pause
exit /b 1

:installer
echo.
echo Installation des composants, une seule fois (quelques minutes)...
call npm ci --omit=dev --ignore-scripts
if errorlevel 1 goto echec_install

:telecharger
if not exist "cloudflared.exe" (
  echo.
  echo Telechargement de Cloudflare Tunnel...
  curl -L --fail -o "cloudflared.exe" "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe"
  if errorlevel 1 goto echec_cloudflare
)

:demarrer
echo.
echo Demarrage du serveur GMAO...
start "GMAO CIMKO - Serveur" cmd /k "node --import ./backend/bootstrap.js backend/server.js"
timeout /t 5 /nobreak >nul
echo.
echo Ouverture du tunnel Cloudflare...
echo Copiez l'adresse https://...trycloudflare.com qui s'affiche ci-dessous.
echo Laissez cette fenetre ouverte tant que la plateforme est utilisee.
echo.
cloudflared.exe tunnel --no-autoupdate --url http://localhost:3000
pause
exit /b 0

:echec_install
echo.
echo L'installation des composants a echoue. Verifiez la connexion Internet (et l'acces a https://registry.npmjs.org), puis relancez ce fichier.
pause
exit /b 1

:echec_cloudflare
echo.
echo Le telechargement de Cloudflare Tunnel a echoue. Verifiez la connexion Internet, puis relancez ce fichier.
pause
exit /b 1
