// =====================================================================
// GMAO CIMKO — serveur Express (API sécurisée + frontend statique)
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
        // L'interface est servie en JSX transformé côté navigateur (Babel)
        "script-src": ["'self'", "'unsafe-inline'", "'unsafe-eval'", "https://unpkg.com", "https://cdn.jsdelivr.net"],
        "style-src": ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
        "font-src": ["'self'", "https://fonts.gstatic.com", "data:"],
        "img-src": ["'self'", "data:", "blob:"],
        "connect-src": ["'self'"],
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

app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Permissions-Policy", "geolocation=(), microphone=(), camera=()");
  next();
});

app.use(
  cors({
    origin(origin, cb) {
      if (!origin) return cb(null, true); // même origine / clients natifs
      if (config.corsOrigins.includes(origin)) return cb(null, true);
      return cb(new HttpError(403, "Origine non autorisée par la politique CORS."));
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
  max: config.isProd ? 300 : 3000,
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => req.path === "/api/health",
  message: { error: "Trop de requêtes. Réessayez dans une minute." },
});
app.use("/api", globalLimiter);

const writeLimiter = rateLimit({
  windowMs: 60_000,
  max: config.isProd ? 90 : 900,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Trop d'écritures en peu de temps. Patientez un instant." },
});

/* ------------------------------ Protection CSRF ----------------------- */
/**
 * Défense en profondeur : le jeton d'accès vit en mémoire (jamais en cookie),
 * et le cookie de refresh est SameSite=Strict. On exige malgré tout, pour
 * toute méthode mutante authentifiée par cookie, une origine de confiance.
 */
function csrfGuard(req, res, next) {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
  const origin = req.headers.origin || req.headers.referer || "";
  if (!origin) return next(); // clients API sans navigateur : protégés par Bearer
  const allowed = [...config.corsOrigins, `http://localhost:${config.port}`, `http://127.0.0.1:${config.port}`];
  try {
    const originHost = new URL(origin).origin;
    if (allowed.includes(originHost) || originHost === `${req.protocol}://${req.headers.host}`) return next();
  } catch {
    /* URL invalide */
  }
  return next(new HttpError(403, "Requête bloquée par la protection CSRF (origine inattendue)."));
}
app.use("/api", csrfGuard);

/* -------------------------------- Routes ------------------------------ */
app.use("/api", metaRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/users", writeLimiter, userRoutes);
app.use("/api/equipments", writeLimiter, equipmentRoutes);
app.use("/api/ots", writeLimiter, otRoutes);
app.use("/api/parts", writeLimiter, partRoutes);
app.use("/api/providers", writeLimiter, providerRoutes);
app.use("/api/plan", writeLimiter, planRoutes);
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
    res.status(503).type("text/plain").send("Frontend introuvable : dossier ../frontend manquant.")
  );
}

/* ---------------------------- Gestion d'erreurs ----------------------- */
app.use((req, res) => {
  if (req.path.startsWith("/api/")) return res.status(404).json({ error: "Point d'entrée API inconnu." });
  res.status(404).type("text/plain").send("Introuvable");
});

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  const status = err.status || err.statusCode || 500;
  if (status >= 500) console.error("[erreur]", req.method, req.originalUrl, "→", err.message, err.stack?.split("\n")[1] || "");
  const payload = {
    error: err.expose || status < 500 ? err.message : "Erreur interne du serveur.",
  };
  if (err.code) payload.code = err.code;
  res.status(status).json(payload);
});

/* ------------------------------- Démarrage ---------------------------- */
if (config.seedDemo && fs.existsSync(path.join(config.dataDir, "gmao.db"))) {
  const n = db.prepare("SELECT COUNT(*) AS n FROM users").get().n;
  if (n === 0) seedIfEmpty();
}

const server = app.listen(config.port, config.host, () => {
  const users = db.prepare("SELECT COUNT(*) AS n FROM users").get().n;
  console.log("─".repeat(64));
  console.log(`  GMAO CIMKO v2.0 — ${config.nodeEnv}`);
  console.log(`  http://localhost:${config.port}`);
  console.log(`  Base : ${config.dataDir}/gmao.db · ${users} comptes`);
  console.log(`  Moteur SQLite : ${db.kind || "better-sqlite3"}`);
  if (config.seedDemo) console.log(`  Comptes de démo · mot de passe : ${config.seedPassword}`);
  console.log("─".repeat(64));
});

function shutdown(signal) {
  console.log(`\n[${signal}] arrêt propre…`);
  server.close(() => {
    try {
      db.close();
    } catch {
      /* ignore */
    }
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 8000).unref();
}
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
process.on("unhandledRejection", (e) => console.error("[promesse rejetée]", e));

export default app;
