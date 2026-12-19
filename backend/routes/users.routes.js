// =====================================================================
// Routes utilisateurs (admin) — création, modification, activation,
// réinitialisation de mot de passe, suppression protégée.
// =====================================================================
import express from "express";
import crypto from "node:crypto";
import { db, shape, audit, nowIso } from "../db.js";
import { authenticate, requireModule, requireRoles, revokeAllForUser } from "../auth.js";
import { hashPasswordAsync, passwordIssues } from "../password.js";
import { clean, str, email as vEmail, oneOf, pick, bad, conflict, notFound, forbidden, HttpError } from "../validate.js";
import { ROLES } from "../seed.js";

const router = express.Router();
router.use(authenticate, requireModule("admin"), requireRoles("gestionnaire", "manager", "deputy"));

const ROLE_IDS = ROLES.map((r) => r.id);
const ROLE_LEVEL = Object.fromEntries(ROLES.map((r) => [r.id, r.level]));

/** Un manager ne gère que son département et jamais les comptes de niveau >= au sien. */
function assertCanManage(actor, target) {
  if (actor.role === "gestionnaire") return;
  if (!target.dept || target.dept !== actor.dept) {
    throw forbidden("Vous ne pouvez gérer que les comptes de votre département.");
  }
  if ((ROLE_LEVEL[target.role] ?? 99) <= (ROLE_LEVEL[actor.role] ?? 99)) {
    throw forbidden("Vous ne pouvez pas modifier un compte de même niveau ou supérieur.");
  }
}

/** Rôles qu'un acteur peut attribuer : hiérarchie stricte, le gestionnaire peut tout. */
function assertCanAssignRole(actor, role) {
  if (actor.role === "gestionnaire") return;
  if ((ROLE_LEVEL[role] ?? 99) <= (ROLE_LEVEL[actor.role] ?? 99)) {
    throw forbidden("Vous ne pouvez pas attribuer un rôle de même niveau ou supérieur au vôtre.");
  }
}

router.get("/", (req, res) => {
  let rows = db.prepare("SELECT * FROM users ORDER BY nom").all();
  if (req.user.role !== "gestionnaire") rows = rows.filter((u) => u.dept === req.user.dept);
  res.json(rows.map((r) => shape.user(r)));
});

router.post("/", async (req, res, next) => {
  try {
    const body = pick(req.body, ["nom", "matricule", "email", "role", "dept", "actif", "phone", "zone", "password"]);
    const nom = str(body.nom, { name: "nom", max: 120 });
    const matricule = str(body.matricule, { name: "matricule", max: 24 }).toUpperCase();
    const mail = vEmail(body.email);
    const role = oneOf(body.role, ROLE_IDS, "rôle");
    assertCanAssignRole(req.user, role);
    const dept = role === "gestionnaire" ? null : oneOf(body.dept || "electrique", ["electrique", "mecanique"], "département");
    if (req.user.role !== "gestionnaire" && dept !== req.user.dept) throw forbidden("Département hors de votre périmètre.");
    const actif = body.actif === undefined ? true : !!body.actif;

    // Mot de passe : fourni ou généré aléatoirement (jamais un mot de passe partagé)
    let plain = String(body.password || "");
    let generated = false;
    if (!plain) {
      plain = crypto.randomBytes(9).toString("base64url") + "aA1!";
      generated = true;
    }
    const issues = passwordIssues(plain, { email: mail, matricule });
    if (issues.length) throw bad("Mot de passe trop faible : " + issues.join(", ") + ".");

    const id = "u_" + crypto.randomBytes(8).toString("hex");
    const ts = nowIso();
    db.prepare(
      `INSERT INTO users(id,nom,matricule,email,role,dept,actif,phone,zone,password_hash,
        must_change_password,created_at,updated_at,created_by)
       VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
    ).run(
      id, nom, matricule, mail, role, dept, actif ? 1 : 0,
      clean(body.phone).slice(0, 40), clean(body.zone).slice(0, 80),
      await hashPasswordAsync(plain), 1, ts, ts, req.user.id
    );
    audit({ actor: req.user, action: "user_created", entity: "user", entityId: id, detail: `${nom} (${role})`, req });
    const user = shape.user(db.prepare("SELECT * FROM users WHERE id=?").get(id));
    res.status(201).json({ ...user, temporaryPassword: generated ? plain : undefined });
  } catch (e) {
    if (String(e.message).includes("UNIQUE")) return next(conflict("Ce matricule ou cet email est déjà utilisé."));
    next(e);
  }
});

router.put("/:id", (req, res, next) => {
  try {
    const row = db.prepare("SELECT * FROM users WHERE id=?").get(req.params.id);
    if (!row) throw notFound("Utilisateur introuvable.");
    const target = shape.user(row);
    assertCanManage(req.user, target);

    const body = pick(req.body, ["nom", "matricule", "email", "role", "dept", "actif", "phone", "zone"]);
    const nom = body.nom !== undefined ? str(body.nom, { name: "nom", max: 120 }) : row.nom;
    const matricule = body.matricule !== undefined ? str(body.matricule, { name: "matricule", max: 24 }).toUpperCase() : row.matricule;
    const mail = body.email !== undefined ? vEmail(body.email) : row.email;
    const role = body.role !== undefined ? oneOf(body.role, ROLE_IDS, "rôle") : row.role;
    if (role !== row.role) assertCanAssignRole(req.user, role);
    if (role !== row.role) {
      // Anti auto-déclassement du dernier gestionnaire
      const admins = db.prepare("SELECT COUNT(*) AS n FROM users WHERE role='gestionnaire' AND actif=1").get().n;
      if (row.role === "gestionnaire" && admins <= 1) throw bad("Impossible : il doit rester au moins un gestionnaire actif.");
    }
    const dept = role === "gestionnaire" ? null : oneOf(body.dept ?? row.dept ?? "electrique", ["electrique", "mecanique"], "département");
    if (req.user.role !== "gestionnaire" && dept !== req.user.dept) throw forbidden("Département hors de votre périmètre.");
    const actif = body.actif === undefined ? !!row.actif : !!body.actif;
    if (!actif && row.id === req.user.id) throw bad("Vous ne pouvez pas désactiver votre propre compte.");

    db.prepare(
      `UPDATE users SET nom=?,matricule=?,email=?,role=?,dept=?,actif=?,phone=?,zone=?,updated_at=? WHERE id=?`
    ).run(
      nom, matricule, mail, role, dept, actif ? 1 : 0,
      clean(body.phone ?? row.phone).slice(0, 40), clean(body.zone ?? row.zone).slice(0, 80),
      nowIso(), row.id
    );

    if (!actif || role !== row.role) revokeAllForUser(row.id);
    audit({
      actor: req.user, action: "user_updated", entity: "user", entityId: row.id,
      detail: `${nom} · rôle ${role} · actif ${actif}`, req,
    });
    res.json(shape.user(db.prepare("SELECT * FROM users WHERE id=?").get(row.id)));
  } catch (e) {
    if (String(e.message).includes("UNIQUE")) return next(conflict("Ce matricule ou cet email est déjà utilisé."));
    next(e);
  }
});

/** Réinitialisation du mot de passe par un administrateur. */
router.post("/:id/reset-password", async (req, res, next) => {
  try {
    const row = db.prepare("SELECT * FROM users WHERE id=?").get(req.params.id);
    if (!row) throw notFound("Utilisateur introuvable.");
    assertCanManage(req.user, shape.user(row));
    const plain = crypto.randomBytes(9).toString("base64url") + "aA1!";
    db.prepare(
      `UPDATE users SET password_hash=?, password_updated_at=?, must_change_password=1,
       failed_attempts=0, locked_until=NULL WHERE id=?`
    ).run(await hashPasswordAsync(plain), nowIso(), row.id);
    revokeAllForUser(row.id);
    audit({ actor: req.user, action: "user_password_reset", entity: "user", entityId: row.id, req });
    res.json({ ok: true, temporaryPassword: plain, mustChangePassword: true });
  } catch (e) {
    next(e);
  }
});

router.delete("/:id", (req, res, next) => {
  try {
    const row = db.prepare("SELECT * FROM users WHERE id=?").get(req.params.id);
    if (!row) throw notFound("Utilisateur introuvable.");
    if (row.id === req.user.id) throw bad("Suppression de votre propre compte impossible.");
    assertCanManage(req.user, shape.user(row));
    if (row.role === "gestionnaire") {
      const admins = db.prepare("SELECT COUNT(*) AS n FROM users WHERE role='gestionnaire' AND actif=1").get().n;
      if (admins <= 1) throw bad("Impossible : il doit rester au moins un gestionnaire actif.");
    }
    // Suppression logique : on conserve la traçabilité des OT signés
    db.prepare("UPDATE users SET actif=0, email=?, matricule=?, token_version=token_version+1 WHERE id=?")
      .run(`supprime+${row.email}`, `${row.matricule}-DEL-${Date.now()}`, row.id);
    revokeAllForUser(row.id);
    audit({ actor: req.user, action: "user_deleted", entity: "user", entityId: row.id, detail: row.nom, req });
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

export default router;
