#!/usr/bin/env bash
# Démarrage de la GMAO CIMKO depuis ce Mac (ou ce Linux) avec Cloudflare Tunnel.
set -euo pipefail
cd "$(dirname "$0")"

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js n'est pas installé. Téléchargez-le sur https://nodejs.org (version LTS), puis relancez ce fichier."
  exit 1
fi

if [ ! -f .env ]; then
  cp .env.exemple .env
  echo "Le fichier .env vient d'être créé. Remplacez les trois valeurs demandées par celles de Render"
  echo "(service gmao-cimko, onglet Environment : TURSO_DATABASE_URL, TURSO_AUTH_TOKEN, JWT_SECRET),"
  echo "enregistrez, puis relancez ce fichier."
  open -e .env 2>/dev/null || "${EDITOR:-nano}" .env
  exit 0
fi

if [ ! -d node_modules ]; then
  echo "Installation des composants, une seule fois (quelques minutes)..."
  npm ci --omit=dev --ignore-scripts
fi

if [ ! -x ./cloudflared ]; then
  echo "Téléchargement de Cloudflare Tunnel..."
  case "$(uname -m)" in
    arm64) URL="https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-darwin-arm64.tgz" ;;
    *) URL="https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-darwin-amd64.tgz" ;;
  esac
  curl -L --fail -o cloudflared.tgz "$URL"
  tar -xzf cloudflared.tgz cloudflared
  rm -f cloudflared.tgz
  chmod +x cloudflared
fi

echo "Démarrage du serveur GMAO..."
node --import ./backend/bootstrap.js backend/server.js &
SERVER_PID=$!
sleep 4
echo "Ouverture du tunnel Cloudflare. Copiez l'adresse https://...trycloudflare.com qui s'affiche ci-dessous."
echo "Laissez cette fenêtre ouverte tant que la plateforme est utilisée."
./cloudflared tunnel --no-autoupdate --url http://localhost:3000
kill "$SERVER_PID" 2>/dev/null || true
