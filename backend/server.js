// =====================================================================
// GMAO CIMKO — serveur Express (Sécurité, API & Caméra autorisée)
// =====================================================================
import express from "express";
import helmet from "helmet";
import cors from "cors";
import compression from "compression";
import cookieParser from "cookie-parser";
import rateLimit from "express-rate-limit";
import crypto from "node:crypto";
import path from "node:path";
import fs from "node:fs";
import { config } from "./config.js";
import { db, seedIfEmpty, syncMasterCatalogInBackground } from "./db.js";

import authRoutes from "./routes/auth.routes.js";
import userRoutes from "./routes/users.routes.js";
import equipmentRoutes from "./routes/equipments.routes.js";
import otRoutes, { sendDailyOverdueReminders } from "./routes/ots.routes.js";
import partRoutes from "./routes/parts.routes.js";
import providerRoutes from "./routes/providers.routes.js";
import planRoutes from "./routes/plan.routes.js";
import statsRoutes from "./routes/stats.routes.js";
import notificationRoutes from "./routes/notifications.routes.js";
import directoryRoutes from "./routes/directory.routes.js";
import metaRoutes from "./routes/meta.routes.js";
import kpiRoutes from "./routes/kpis.routes.js";
import pmRoutes, { sendDailyPmReminders } from "./routes/pm.routes.js";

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
        // Toutes les bibliothèques sont servies localement (/assets/vendor) : aucun CDN de script.
        "script-src": ["'self'", "'unsafe-inline'", "'unsafe-eval'"],
        "style-src": ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
        "font-src": ["'self'", "https://fonts.gstatic.com", "data:"],
        "img-src": ["'self'", "data:", "blob:"],
        "connect-src": ["'self'"],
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

function isSameOrigin(origin, req) {
  if (!origin) return true;
  const hosts = [req.get("host"), req.get("x-forwarded-host")].filter(Boolean);
  const proto = (req.get("x-forwarded-proto") || req.protocol || "http").split(",")[0].trim();
  return hosts.some((host) => origin === `${proto}://${host}`);
}

// AUTORISATION EXPLICITE DE LA CAMÉRA POUR LE SCANNER QR CODE
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Permissions-Policy", "camera=(self), microphone=(), geolocation=()");
  next();
});

app.use((req, res, next) => {
  const origin = req.get("Origin");
  const allowed = !origin || config.corsOrigins.includes(origin) || isSameOrigin(origin, req);
  if (!allowed) return res.status(403).json({ error: "Origine non autorisée." });
  return cors({
    origin: origin || false,
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
    maxAge: 600,
  })(req, res, next);
});

app.use(compression({
  threshold: 1024,
  filter: (req, res) => {
    // Le bundle JSX est servi en « text/jsx » : on le compresse aussi.
    if (String(res.getHeader("Content-Type") || "").includes("text/jsx")) return true;
    return compression.filter(req, res);
  },
}));
app.use(express.json({ limit: config.maxBody }));
app.use(express.urlencoded({ extended: false, limit: config.maxBody }));
app.use(cookieParser());

/* --------------------------- Limitation de débit ---------------------- */
// Clé par utilisateur connecté (jeton) plutôt que par adresse IP : derrière le proxy
// Cloudflare/Render, plusieurs utilisateurs d'un même site partagent la même IP.
function rateLimitKey(req) {
  const auth = req.get("authorization") || "";
  if (auth.startsWith("Bearer ")) {
    return "u:" + crypto.createHash("sha256").update(auth.slice(7)).digest("hex").slice(0, 24);
  }
  return "ip:" + (req.ip || "inconnu");
}

const globalLimiter = rateLimit({
  windowMs: 60_000,
  max: (req) => ((req.get("authorization") || "").startsWith("Bearer ") ? 1200 : 600),
  keyGenerator: rateLimitKey,
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => req.path === "/health" || req.originalUrl === "/api/health",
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
app.use("/api/kpis", kpiRoutes);
app.use("/api/pm", pmRoutes);

/* ------------------------- Frontend + fallback SPA -------------------- */
const indexFile = path.join(config.frontendDir, "index.html");
if (fs.existsSync(indexFile)) {
  app.use(
    express.static(config.frontendDir, {
      index: "index.html",
      maxAge: config.isProd ? "1h" : 0,
      setHeaders(res, filePath) {
        if (filePath.endsWith("index.html") || filePath.endsWith("/sw.js") || filePath.endsWith("/app.jsx")) {
          res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
        }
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
  // Corps JSON malformé ou trop volumineux : erreur client explicite.
  if (err?.type === "entity.parse.failed") {
    return res.status(400).json({ error: "Corps de requête JSON invalide." });
  }
  if (err?.type === "entity.too.large") {
    return res.status(413).json({ error: "Requête trop volumineuse." });
  }
  const status = err.status || err.statusCode || 500;
  if (status >= 500) console.error("[erreur]", req.method, req.originalUrl, "→", err.message);
  // En production, aucun détail technique interne ne sort de l'API.
  const expose = status < 500 || !config.isProd;
  res.status(status).json({ error: expose && err.message ? err.message : "Erreur interne du serveur." });
});

/* ------------------------------- Démarrage ---------------------------- */
if (config.seedDemo && fs.existsSync(path.join(config.dataDir, "gmao.db"))) {
  const n = db.prepare("SELECT COUNT(*) AS n FROM users").get().n;
  if (n === 0) void seedIfEmpty().catch((error) => console.error("[seed] échec:", error.message));
}

const server = app.listen(config.port, config.host, () => {
  console.log(`GMAO CIMKO opérationnelle sur http://localhost:${config.port}`);
  sendDailyPmReminders();
  sendDailyOverdueReminders();
  if (config.syncMasterCatalog) {
    setTimeout(() => { void syncMasterCatalogInBackground(); }, 1000);
  }
});
const reminderInterval = setInterval(() => {
  sendDailyPmReminders();
  sendDailyOverdueReminders();
}, 60 * 60 * 1000);
reminderInterval.unref?.();

function shutdown(signal) {
  server.close(() => {
    try {
      db.close();
    } catch (e) {
      /* ignore */
    }
    process.exit(0);
  });
}
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));

export default app;
