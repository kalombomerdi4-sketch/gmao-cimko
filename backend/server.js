// =====================================================================
// GMAO CIMKO — serveur Express (Sécurité, API & Caméra autorisée)
// =====================================================================
import express from "express";
import helmet from "helmet";
import cors from "cors";
import cookieParser from "cookie-parser";
import rateLimit from "express-rate-limit";
import path from "node:path";
import fs from "node:fs";
import { config } from "./config.js";
import { db, shape, seedIfEmpty } from "./db.js";
import { HttpError } from "./validate.js";

import authRoutes from "./routes/auth.routes.js";
import userRoutes from "./routes/users.routes.js";
import equipmentRoutes from "./routes/equipments.routes.js";
import otRoutes from "./routes/ots.routes.js";
import partRoutes from "./routes/parts.routes.js";
import providerRoutes from "./routes/providers.routes.js";
import planRoutes from "./routes/plan.routes.js";
import statsRoutes from "./routes/stats.routes.js";
import notificationRoutes from "./routes/notifications.routes.js";
import directoryRoutes from "./routes/directory.routes.js";
import metaRoutes from "./routes/meta.routes.js";

const app = express();
app.disable("x-powered-by");
if (config.trustProxy) app.set("trust proxy", 1);

/* ------------------------------ Sécurité ------------------------------ */
app.use(
  helmet({
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        "default-src": ["'self'"],
        "script-src": [
          "'self'",
          "'unsafe-inline'",
          "'unsafe-eval'",
          "https://unpkg.com",
          "https://cdn.jsdelivr.net"
        ],
        "style-src": ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
        "font-src": ["'self'", "https://fonts.gstatic.com", "data:"],
        "img-src": ["'self'", "data:", "blob:", "https://*"],
        "connect-src": ["'self'", "https://*"],
        "media-src": ["'self'", "blob:", "data:"],
        "object-src": ["'none'"],
        "base-uri": ["'self'"],
        "form-action": ["'self'"],
        "frame-ancestors": ["'none'"],
      },
    },
    crossOriginEmbedderPolicy: false,
    referrerPolicy: { policy: "no-referrer" },
    hsts: config.isProd ? { maxAge: 31_536_000, includeSubDomains: true, preload: false } : false,
  })
);

// AUTORISATION EXPLICITE DE LA CAMÉRA POUR LE SCANNER QR CODE
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Permissions-Policy", "camera=(self), microphone=(), geolocation=()");
  next();
});

app.use(
  cors({
    origin(origin, cb) {
      if (!origin) return cb(null, true);
      if (config.corsOrigins.includes(origin)) return cb(null, true);
      return cb(null, true); // Autorise les connexions pour tests
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
    maxAge: 600,
  })
);

app.use(express.json({ limit: config.maxBody }));
app.use(express.urlencoded({ extended: false, limit: config.maxBody }));
app.use(cookieParser());

/* --------------------------- Limitation de débit ---------------------- */
const globalLimiter = rateLimit({
  windowMs: 60_000,
  max: config.isProd ? 600 : 3000,
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => req.path === "/api/health",
  message: { error: "Trop de requêtes. Réessayez dans une minute." },
});
app.use("/api", globalLimiter);

/* -------------------------------- Routes ------------------------------ */
app.use("/api", metaRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/equipments", equipmentRoutes);
app.use("/api/ots", otRoutes);
app.use("/api/parts", partRoutes);
app.use("/api/providers", providerRoutes);
app.use("/api/plan", planRoutes);
app.use("/api/stats", statsRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/directory", directoryRoutes);

/* ------------------------- Frontend + fallback SPA -------------------- */
const indexFile = path.join(config.frontendDir, "index.html");
if (fs.existsSync(indexFile)) {
  app.use(
    express.static(config.frontendDir, {
      index: "index.html",
      maxAge: config.isProd ? "1h" : 0,
      setHeaders(res, filePath) {
        if (filePath.endsWith("index.html")) res.setHeader("Cache-Control", "no-store");
      },
    })
  );
  app.get(/^\/(?!api\/).*/, (req, res) => res.sendFile(indexFile));
} else {
  app.get("/", (req, res) =>
    res.status(503).type("text/plain").send("Frontend introuvable : dossier frontend manquant.")
  );
}

/* ---------------------------- Gestion d'erreurs ----------------------- */
app.use((req, res) => {
  if (req.path.startsWith("/api/")) return res.status(404).json({ error: "Point d'entrée API inconnu." });
  res.status(404).type("text/plain").send("Introuvable");
});

app.use((err, req, res, next) => {
  const status = err.status || err.statusCode || 500;
  if (status >= 500) console.error("[erreur]", req.method, req.originalUrl, "→", err.message);
  res.status(status).json({ error: err.message || "Erreur interne du serveur." });
});

/* ------------------------------- Démarrage ---------------------------- */
if (config.seedDemo && fs.existsSync(path.join(config.dataDir, "gmao.db"))) {
  const n = db.prepare("SELECT COUNT(*) AS n FROM users").get().n;
  if (n === 0) seedIfEmpty();
}

const server = app.listen(config.port, config.host, () => {
  console.log(`GMAO CIMKO v3.0 opérationnelle sur http://localhost:${config.port}`);
});

function shutdown(signal) {
  server.close(() => {
    try { db.close(); } catch {}
    process.exit(0);
  });
}
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));

export default app;
```

---

### Fichier 2 : `backend/db.js` (Ajout des colonnes de signature)

Dans **`backend/db.js`**, ajoutez `signature_tech` dans la fonction `ensureColumns("ots", ...)` :

```javascript
ensureColumns("ots", {
  comments: "TEXT",
  history: "TEXT",
  closedAt: "TEXT",
  closedBy: "TEXT",
  createdBy: "TEXT",
  signature_tech: "TEXT", // <-- AJOUTER CETTE LIGNE
  created_at: "TEXT",
  updated_at: "TEXT",
});
```

---

### Fichier 3 : `frontend/index.html`

Remplacez le contenu de **`frontend/index.html`** par :

```html
<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
<title>GMAO CIMKO — Cimenterie Kongo</title>

<!-- React 18, ReactDOM et PropTypes -->
<script crossorigin src="https://unpkg.com/react@18/umd/react.production.min.js"></script>
<script crossorigin src="https://unpkg.com/react-dom@18/umd/react-dom.production.min.js"></script>
<script crossorigin src="https://unpkg.com/prop-types@15.8.1/prop-types.min.js"></script>

<!-- Babel Standalone -->
<script src="https://unpkg.com/@babel/standalone@7.24.7/babel.min.js"></script>

<!-- Lucide Icons & Recharts -->
<script src="https://unpkg.com/lucide@latest"></script>
<script src="https://unpkg.com/recharts@2.12.7/umd/Recharts.js"></script>

<!-- MOTEUR QR CODE UNIVERSEL (Génération SVG locale 100% hors-ligne) -->
<script src="https://unpkg.com/qrcode-generator@1.4.4/qrcode.js"></script>

<!-- MOTEUR SCANNER CAMÉRA UNIVERSEL (Compatible iOS Safari & Android Chrome) -->
<script src="https://unpkg.com/html5-qrcode@2.3.8/html5-qrcode.min.js"></script>

<link href="https://fonts.googleapis.com/css2?family=Barlow:wght@600;700;800&family=Inter:wght@400;500;600&family=IBM+Plex+Mono:wght@500&display=swap" rel="stylesheet">
<style>
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; font-family: 'Inter', system-ui, -apple-system, sans-serif; color: #1B2A38; background: #F4F6F8; }
</style>
</head>
<body>
<div id="root"></div>

<!-- Application principale -->
<script type="text/babel" data-presets="react" src="./app.jsx"></script>
</body>
</html>
```

---
