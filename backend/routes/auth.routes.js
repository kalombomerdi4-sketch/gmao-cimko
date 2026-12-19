// =====================================================================
// Routes d'authentification et de sécurité du compte
// =====================================================================
import express from "express";
import rateLimit from "express-rate-limit";
import crypto from "node:crypto";
import { config } from "../config.js";
import { db, shape, audit, nowIso } from "../db.js";
import {
  signAccess, issueRefresh, rotateRefresh, revokeFamilyByRaw, revokeAllForUser,
  setRefreshCookie, clearRefreshCookie, listSessions, revokeSession, authenticate,
} from "../auth.js";
import { hashPasswordAsync, verifyPassword, passwordIssues, hashPassword } from "../password.js";
import { clean, email as vEmail, str, oneOf, bad, unauthorized, forbidden, notFound, HttpError } from "../validate.js";

const router = express.Router();
const sha256 = (v) => crypto.createHash("sha256").update(String(v)).digest("hex");

const loginLimiter = rateLimit({
  windowMs: config.loginLockMinutes * 60_000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Trop de tentatives de connexion. Réessayez dans quelques minutes." },
});

function publicUser(row) {
  const u = shape.user(row);
  return u;
}

/** Compare un mot de passe même si le compte n'existe pas (anti timing). */
const DUMMY_HASH = hashPassword("mot-de-passe-factice-anti-timing");

async function loginHandler(req, res, next) {
  try {
    const identifier = clean(req.body?.identifier || req.body?.matricule || req.body?.email).toLowerCase();
    const password = String(req.body?.password ?? "");
    if (!identifier || !password) throw bad("Matricule/email et mot de passe requis.");
    if (password.length > 200) throw bad("Mot de passe trop long.");

    const row = db
      .prepare("SELECT * FROM users WHERE LOWER(matricule)=? OR LOWER(email)=?")
      .get(identifier, identifier);

    if (!row) {
      verifyPassword(password, DUMMY_HASH);
      audit({ action: "login_failed", entity: "auth", detail: `Identifiant inconnu : ${identifier}`, req });
      throw unauthorized("Identifiants incorrects.");
    }

    if (row.locked_until && row.locked_until > nowIso()) {
      const mins = Math.max(1, Math.ceil((Date.parse(row.locked_until) - Date.now()) / 60_000));
      throw new HttpError(423, `Compte verrouillé. Nouvelle tentative possible dans ${mins} min.`);
    }

    if (!row.actif) {
      audit({ actor: shape.user(row), action: "login_disabled", entity: "auth", req });
      throw forbidden("Ce compte est désactivé. Contactez un administrateur.");
    }

    if (!verifyPassword(password, row.password_hash)) {
      const attempts = (row.failed_attempts || 0) + 1;
      const lock = attempts >= config.loginMaxAttempts
        ? new Date(Date.now() + config.loginLockMinutes * 60_000).toISOString()
        : row.locked_until;
      db.prepare("UPDATE users SET failed_attempts=?, locked_until=? WHERE id=?").run(attempts, lock, row.id);
      audit({
        action: "login_failed",
        entity: "auth",
        entityId: row.id,
        detail: `Mot de passe erroné (tentative ${attempts}/${config.loginMaxAttempts})`,
        req,
      });
      if (lock && lock > nowIso()) {
        throw new HttpError(423, `Compte verrouillé ${config.loginLockMinutes} minutes après ${config.loginMaxAttempts} échecs.`);
      }
      throw unauthorized(`Identifiants incorrects. ${Math.max(0, config.loginMaxAttempts - attempts)} tentative(s) restante(s).`);
    }

    db.prepare(
      "UPDATE users SET failed_attempts=0, locked_until=NULL, last_login_at=?, last_login_ip=? WHERE id=?"
    ).run(nowIso(), req.ip || null, row.id);
    db.prepare("DELETE FROM refresh_tokens WHERE userId=? AND (expiresAt<? OR revokedAt IS NOT NULL)").run(row.id, nowIso());

    const user = publicUser(db.prepare("SELECT * FROM users WHERE id=?").get(row.id));
    const accessToken = signAccess(user);
    const refresh = issueRefresh(row.id, { req });
    setRefreshCookie(res, refresh.raw, refresh.expiresAt);

    audit({ actor: user, action: "login", entity: "auth", entityId: user.id, detail: "Connexion réussie", req });
    res.json({ user, accessToken, expiresIn: config.accessTtl, refreshExpiresAt: refresh.expiresAt });
  } catch (e) {
    next(e);
  }
}

router.post("/login", loginLimiter, loginHandler);
router.post("/register", async (req, res, next) => {
  try {
    if (!config.allowSelfRegister) {
      throw forbidden("L'auto-inscription est désactivée. Demandez la création de votre compte à un administrateur.");
    }
    const nom = str(req.body?.nom, { name: "nom", max: 120 });
    const matricule = str(req.body?.matricule, { name: "matricule", max: 24 }).toUpperCase();
    const email = vEmail(req.body?.email);
    const password = String(req.body?.password ?? "");
    const issues = passwordIssues(password, { email, matricule });
    if (issues.length) throw bad("Mot de passe trop faible : " + issues.join(", ") + ".");
    // Un nouvel inscrit n'a aucun privilège : rôle technicien, validation admin requise
    const dept = oneOf(clean(req.body?.dept) || "electrique", ["electrique", "mecanique"], "département");
    const id = "u_" + crypto.randomBytes(8).toString("hex");
    db.prepare(
      `INSERT INTO users(id,nom,matricule,email,role,dept,actif,password_hash,must_change_password,created_at,updated_at)
       VALUES(?,?,?,?,'technicien',?,0,?,0,?,?)`
    ).run(id, nom, matricule, email, dept, await hashPasswordAsync(password), nowIso(), nowIso());
    audit({ action: "register_request", entity: "user", entityId: id, detail: `${nom} <${email}>`, req });
    res.status(201).json({ ok: true, message: "Demande enregistrée. Un administrateur doit activer votre compte." });
  } catch (e) {
    if (String(e.message).includes("UNIQUE")) return next(new HttpError(409, "Ce matricule ou cet email est déjà utilisé."));
    next(e);
  }
});

router.post("/refresh", (req, res, next) => {
  try {
    const raw = req.cookies?.[config.cookieName];
    if (!raw) throw unauthorized("Aucune session active.");
    const { user, accessToken, refresh } = rotateRefresh(raw, { req });
    setRefreshCookie(res, refresh.raw, refresh.expiresAt);
    res.json({ user, accessToken, expiresIn: config.accessTtl });
  } catch (e) {
    clearRefreshCookie(res);
    next(e);
  }
});

router.post("/logout", (req, res) => {
  revokeFamilyByRaw(req.cookies?.[config.cookieName]);
  clearRefreshCookie(res);
  audit({ action: "logout", entity: "auth", req });
  res.json({ ok: true });
});

router.get("/me", authenticate, (req, res) => res.json({ user: req.user }));

/** Mise à jour de sa propre photo de profil (badge / rapports). */
router.put("/me", authenticate, (req, res, next) => {
  try {
    if (req.body?.avatar === undefined) throw bad("Photo de profil manquante.");
    const avatar = String(req.body.avatar || "");
    if (avatar && (!/^data:image\/(png|jpeg|webp);base64,/i.test(avatar) || avatar.length > 300_000)) {
      throw bad("Photo de profil invalide (image JPEG/PNG/WebP de 300 Ko maximum).");
    }
    db.prepare("UPDATE users SET avatar=?, updated_at=? WHERE id=?").run(avatar, nowIso(), req.user.id);
    audit({ actor: req.user, action: "profile_avatar_updated", entity: "user", entityId: req.user.id, req });
    res.json({ user: shape.user(db.prepare("SELECT * FROM users WHERE id=?").get(req.user.id)) });
  } catch (e) {
    next(e);
  }
});

router.post("/change-password", authenticate, async (req, res, next) => {
  try {
    const current = String(req.body?.currentPassword ?? "");
    const next_ = String(req.body?.newPassword ?? "");
    const row = db.prepare("SELECT * FROM users WHERE id=?").get(req.user.id);
    if (!verifyPassword(current, row.password_hash)) throw unauthorized("Mot de passe actuel incorrect.");
    if (current === next_) throw bad("Le nouveau mot de passe doit être différent de l'actuel.");
    const issues = passwordIssues(next_, { email: row.email, matricule: row.matricule });
    if (issues.length) throw bad("Mot de passe trop faible : " + issues.join(", ") + ".");
    const hash = await hashPasswordAsync(next_);
    db.prepare("UPDATE users SET password_hash=?, password_updated_at=?, must_change_password=0 WHERE id=?")
      .run(hash, nowIso(), req.user.id);
    revokeAllForUser(req.user.id);
    audit({ actor: req.user, action: "password_changed", entity: "user", entityId: req.user.id, req });
    res.json({ ok: true, message: "Mot de passe mis à jour. Reconnectez-vous sur vos autres appareils." });
  } catch (e) {
    next(e);
  }
});

router.post("/forgot-password", loginLimiter, async (req, res, next) => {
  try {
    const identifier = clean(req.body?.identifier).toLowerCase();
    const row = identifier
      ? db.prepare("SELECT * FROM users WHERE LOWER(email)=? OR LOWER(matricule)=?").get(identifier, identifier)
      : null;
    const generic = { ok: true, message: "Si un compte correspond, un lien de réinitialisation a été généré." };
    if (!row || !row.actif) return res.json(generic);

    const raw = crypto.randomBytes(32).toString("base64url");
    const expires = new Date(Date.now() + config.resetTtlMinutes * 60_000).toISOString();
    db.prepare("UPDATE users SET reset_token_hash=?, reset_expires=? WHERE id=?").run(sha256(raw), expires, row.id);
    audit({ action: "password_reset_requested", entity: "user", entityId: row.id, req });
    // En production : envoyer `raw` par email (SMTP / service transactionnel).
    res.json(config.exposeResetToken ? { ...generic, resetToken: raw, expiresAt: expires } : generic);
  } catch (e) {
    next(e);
  }
});

router.post("/reset-password", loginLimiter, async (req, res, next) => {
  try {
    const token = clean(req.body?.token);
    const password = String(req.body?.newPassword ?? "");
    if (!token) throw bad("Jeton de réinitialisation manquant.");
    const row = db.prepare("SELECT * FROM users WHERE reset_token_hash=?").get(sha256(token));
    if (!row || !row.reset_expires || row.reset_expires < nowIso()) {
      throw bad("Lien de réinitialisation invalide ou expiré.");
    }
    const issues = passwordIssues(password, { email: row.email, matricule: row.matricule });
    if (issues.length) throw bad("Mot de passe trop faible : " + issues.join(", ") + ".");
    // Ne réactive jamais un compte désactivé par un administrateur.
    db.prepare(
      `UPDATE users SET password_hash=?, password_updated_at=?, must_change_password=0,
       reset_token_hash=NULL, reset_expires=NULL, failed_attempts=0, locked_until=NULL WHERE id=?`
    ).run(await hashPasswordAsync(password), nowIso(), row.id);
    revokeAllForUser(row.id);
    audit({ actor: shape.user(row), action: "password_reset", entity: "user", entityId: row.id, req });
    res.json({ ok: true, message: "Mot de passe réinitialisé. Vous pouvez vous connecter." });
  } catch (e) {
    next(e);
  }
});

router.get("/sessions", authenticate, (req, res) => {
  res.json(listSessions(req.user.id));
});

router.delete("/sessions/:id", authenticate, (req, res, next) => {
  try {
    const ok = revokeSession(req.user.id, req.params.id);
    if (!ok) throw notFound("Session introuvable.");
    audit({ actor: req.user, action: "session_revoked", entity: "auth", entityId: req.params.id, req });
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

export default router;
