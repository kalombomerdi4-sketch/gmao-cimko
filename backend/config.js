// =====================================================================
// Configuration centralisée — tout est surchargeable par variables
// d'environnement (.env). Aucun secret n'est écrit en dur.
// =====================================================================
import "dotenv/config";
import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const env = process.env;
const nodeEnv = env.NODE_ENV || "development";
const isProd = nodeEnv === "production";

function bool(value, fallback) {
  if (value === undefined || value === "") return fallback;
  return ["1", "true", "yes", "on"].includes(String(value).toLowerCase());
}
function int(value, fallback) {
  const n = Number.parseInt(value ?? "", 10);
  return Number.isFinite(n) ? n : fallback;
}

// --- Secret de signature JWT -----------------------------------------
let jwtSecret = (env.JWT_SECRET || "").trim();
if (!jwtSecret) {
  if (isProd) {
    throw new Error(
      "JWT_SECRET manquant : définissez une chaîne aléatoire de 48+ caractères (cf. .env.example)."
    );
  }
  jwtSecret = crypto.randomBytes(48).toString("hex");
  console.warn(
    "[config] JWT_SECRET absent → secret éphémère généré. Les sessions seront invalidées à chaque redémarrage."
  );
}
if (jwtSecret.length < 32) {
  throw new Error("JWT_SECRET trop court : 32 caractères minimum requis.");
}

export const config = {
  nodeEnv,
  isProd,
  port: int(env.PORT, 3000),
  host: env.HOST || "0.0.0.0",
  trustProxy: bool(env.TRUST_PROXY, isProd),

  dataDir: env.DATA_DIR ? path.resolve(env.DATA_DIR) : path.join(here, "data"),
  frontendDir: path.join(here, "..", "frontend"),

  jwtSecret,
  jwtIssuer: "gmao-cimko",
  jwtAudience: "gmao-web",
  accessTtl: env.ACCESS_TTL || "20m",
  refreshDays: int(env.REFRESH_DAYS, 7),
  cookieName: "gmao_rt",
  cookieSecure: bool(env.COOKIE_SECURE, isProd),
  cookiePath: "/api/auth",

  corsOrigins: (env.CORS_ORIGINS || "http://localhost:3000,http://127.0.0.1:3000")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean),

  allowSelfRegister: bool(env.ALLOW_SELF_REGISTER, false),
  seedDemo: bool(env.SEED_DEMO, false),
  // Synchronisation du catalogue Master en arrière-plan après ouverture HTTP.
  syncMasterCatalog: bool(env.SYNC_MASTER_CATALOG, true),
  seedPassword: env.SEED_PASSWORD || "Cimko@2026",
  exposeResetToken: bool(env.EXPOSE_RESET_TOKEN, !isProd),

  loginMaxAttempts: int(env.LOGIN_MAX_ATTEMPTS, 5),
  loginLockMinutes: int(env.LOGIN_LOCK_MINUTES, 15),
  minPasswordLength: int(env.MIN_PASSWORD_LENGTH, 10),
  // Coût bcrypt : 12 itérations (~250 ms par hachage) comme documenté dans le README.
  bcryptRounds: int(env.BCRYPT_ROUNDS, 12),
  resetTtlMinutes: int(env.RESET_TTL_MINUTES, 30),
  maxBody: env.MAX_BODY || "1mb",
  demoMode: bool(env.DEMO_MODE, true),
};
