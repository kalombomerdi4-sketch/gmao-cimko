// =====================================================================
// Authentification : JWT d'accès court + refresh token rotatif en
// cookie httpOnly, verrouillage de compte, RBAC par module/permission.
// =====================================================================
import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import { config } from "./config.js";
import { db, shape, nowIso, newId } from "./db.js";
import { ROLE_MODULES, PERMISSION_MATRIX } from "./seed.js";
import { HttpError, forbidden, unauthorized } from "./validate.js";

const sha256 = (v) => crypto.createHash("sha256").update(String(v)).digest("hex");

/* ----------------------------- Access JWT ----------------------------- */

export function signAccess(user) {
  // La version de session doit TOUJOURS être celle de la base : sinon, après un
  // changement de mot de passe, tous les nouveaux jetons seraient refusés
  // (« Session invalidée, reconnectez-vous »).
  const ver =
    user.tokenVersion ??
    (db.prepare("SELECT token_version FROM users WHERE id=?").get(user.id)?.token_version || 0);
  return jwt.sign(
    {
      sub: user.id,
      role: user.role,
      dept: user.dept || null,
      nom: user.nom,
      ver,
      mods: ROLE_MODULES[user.role] || [],
      perms: PERMISSION_MATRIX[user.role] || [],
    },
    config.jwtSecret,
    {
      algorithm: "HS256",
      expiresIn: config.accessTtl,
      issuer: config.jwtIssuer,
      audience: config.jwtAudience,
    }
  );
}

export function verifyAccess(token) {
  return jwt.verify(token, config.jwtSecret, {
    algorithms: ["HS256"],
    issuer: config.jwtIssuer,
    audience: config.jwtAudience,
  });
}

/* --------------------------- Refresh tokens --------------------------- */

export function issueRefresh(userId, { req, family } = {}) {
  const raw = crypto.randomBytes(48).toString("base64url");
  const id = newId("rt");
  const fam = family || newId("fam");
  const expiresAt = new Date(Date.now() + config.refreshDays * 86400_000).toISOString();
  db.prepare(
    `INSERT INTO refresh_tokens(id,userId,tokenHash,family,expiresAt,ip,ua,created_at)
     VALUES(?,?,?,?,?,?,?,?)`
  ).run(
    id, userId, sha256(raw), fam, expiresAt,
    req?.ip || null, (req?.headers?.["user-agent"] || "").slice(0, 240), nowIso()
  );
  return { raw, id, family: fam, expiresAt };
}

export function rotateRefresh(rawToken, { req } = {}) {
  if (!rawToken) throw unauthorized("Session expirée. Veuillez vous reconnecter.");
  const row = db
    .prepare("SELECT * FROM refresh_tokens WHERE tokenHash=?")
    .get(sha256(rawToken));
  if (!row) throw unauthorized("Session invalide.");

  if (row.revokedAt) {
    // Réutilisation d'un token déjà tourné → on révoque toute la famille (vol probable)
    db.prepare("UPDATE refresh_tokens SET revokedAt=? WHERE family=? AND revokedAt IS NULL").run(nowIso(), row.family);
    throw unauthorized("Session révoquée pour raison de sécurité.");
  }
  if (row.expiresAt < nowIso()) throw unauthorized("Session expirée.");

  const userRow = db.prepare("SELECT * FROM users WHERE id=?").get(row.userId);
  if (!userRow || !userRow.actif) throw forbidden("Compte désactivé.");

  const next = issueRefresh(row.userId, { req, family: row.family });
  db.prepare("UPDATE refresh_tokens SET revokedAt=?, replacedBy=? WHERE id=?").run(nowIso(), next.id, row.id);

  const user = shape.user(userRow);
  return { user, accessToken: signAccess({ ...user, tokenVersion: userRow.token_version || 0 }), refresh: next };
}

export function revokeFamilyByRaw(rawToken) {
  if (!rawToken) return;
  const row = db.prepare("SELECT * FROM refresh_tokens WHERE tokenHash=?").get(sha256(rawToken));
  if (!row) return;
  db.prepare("UPDATE refresh_tokens SET revokedAt=? WHERE family=? AND revokedAt IS NULL").run(nowIso(), row.family);
}

export function revokeAllForUser(userId) {
  db.prepare("UPDATE refresh_tokens SET revokedAt=? WHERE userId=? AND revokedAt IS NULL").run(nowIso(), userId);
  db.prepare("UPDATE users SET token_version=token_version+1 WHERE id=?").run(userId);
}

export function listSessions(userId) {
  return db
    .prepare(
      `SELECT id,family,created_at,expiresAt,ip,ua FROM refresh_tokens
       WHERE userId=? AND revokedAt IS NULL AND expiresAt>? ORDER BY created_at DESC`
    )
    .all(userId, nowIso())
    .map((r) => ({ id: r.id, createdAt: r.created_at, expiresAt: r.expiresAt, ip: r.ip, userAgent: r.ua }));
}

export function revokeSession(userId, sessionId) {
  const info = db
    .prepare("UPDATE refresh_tokens SET revokedAt=? WHERE id=? AND userId=? AND revokedAt IS NULL")
    .run(nowIso(), sessionId, userId);
  return info.changes > 0;
}

export function setRefreshCookie(res, raw, expiresAt) {
  res.cookie(config.cookieName, raw, {
    httpOnly: true,
    secure: config.cookieSecure,
    sameSite: "strict",
    path: config.cookiePath,
    expires: new Date(expiresAt),
  });
}

export function clearRefreshCookie(res) {
  res.clearCookie(config.cookieName, { httpOnly: true, secure: config.cookieSecure, sameSite: "strict", path: config.cookiePath });
}

/* ----------------------------- Middlewares ---------------------------- */

export function authenticate(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return next(unauthorized("Jeton d'accès manquant."));
  let payload;
  try {
    payload = verifyAccess(token);
  } catch (e) {
    return next(new HttpError(401, e.name === "TokenExpiredError" ? "Jeton expiré." : "Jeton invalide.", { code: "token_invalid" }));
  }
  const row = db.prepare("SELECT * FROM users WHERE id=?").get(payload.sub);
  if (!row || !row.actif) return next(forbidden("Compte désactivé ou supprimé."));
  if ((row.token_version || 0) !== (payload.ver || 0)) {
    return next(new HttpError(401, "Session invalidée, reconnectez-vous.", { code: "token_stale" }));
  }
  req.user = shape.user(row);
  req.user.tokenVersion = row.token_version || 0;
  next();
}

export const hasModule = (user, mod) => (ROLE_MODULES[user?.role] || []).includes(mod);
export const hasPerm = (user, perm) => (PERMISSION_MATRIX[user?.role] || []).includes(perm);

export function requireModule(mod) {
  return (req, res, next) => {
    if (!hasModule(req.user, mod)) return next(forbidden(`Module « ${mod} » non autorisé pour votre rôle.`));
    next();
  };
}

export function requirePerm(perm) {
  return (req, res, next) => {
    if (!hasPerm(req.user, perm)) return next(forbidden("Action non autorisée pour votre rôle."));
    next();
  };
}

export function requireRoles(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user?.role)) return next(forbidden("Réservé aux profils : " + roles.join(", ")));
    next();
  };
}

/** Un manager ne peut agir que sur son propre département. */
export function assertDeptScope(user, dept) {
  if (!user) throw forbidden();
  if (user.role === "gestionnaire") return;
  if (user.dept && dept && user.dept !== dept) throw forbidden("Hors de votre département.");
}
