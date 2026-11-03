# ---------------------------------------------------------------------
# GMAO CIMKO — image de production
# ---------------------------------------------------------------------
FROM node:20-bookworm-slim AS base
ENV NODE_ENV=production
WORKDIR /app

# Outils de compilation pour better-sqlite3
RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 make g++ ca-certificates && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json* ./
RUN npm install --omit=dev && npm cache clean --force

COPY backend ./backend
COPY frontend ./frontend

RUN mkdir -p /data && chown -R node:node /data /app
USER node
ENV DATA_DIR=/data PORT=3000 COOKIE_SECURE=true
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "backend/server.js"]
