// =====================================================================
// Routes planning — circuit Brouillon → Approuvé → Attribué → Réalisé
// =====================================================================
import express from "express";
import crypto from "node:crypto";
import { db, shape, audit, notify, nowIso } from "../db.js";
import { authenticate, requireModule, hasPerm } from "../auth.js";
import { clean, str, oneOf, pick, date, int, notFound, bad, forbidden } from "../validate.js";

const router = express.Router();
router.use(authenticate, requireModule("plan"));

const STATUS = ["brouillon", "approuve", "attribue", "realise"];
const TYPES = [
  "preventif", "correctif", "curatif", "predictif", "inspection", "calibration",
  "amelioration", "modification", "securite", "environnement", "projet", "urgent",
];

router.get("/", (req, res) => {
  const rows = db.prepare("SELECT * FROM plan_tasks ORDER BY date, zoneCode").all();
  res.json(rows.map(shape.planTask));
});

router.post("/", (req, res, next) => {
  try {
    if (!hasPerm(req.user, "plan_edit") && req.user.role !== "gestionnaire") {
      throw forbidden("Création au planning non autorisée pour votre rôle.");
    }
    const body = pick(req.body, ["date", "zoneCode", "type", "technicianId", "title", "notes", "otId", "status"]);
    const day = date(body.date, { name: "date" });
    const zone = str(body.zoneCode || "100", { name: "zone", max: 12 }).replace(/^z/i, "");
    const type = oneOf(body.type || "preventif", TYPES, "type");
    const title = str(body.title, { name: "intitulé", max: 160 });
    const technicianId = body.technicianId ? clean(body.technicianId) : null;
    const linkedOt = body.otId ? db.prepare("SELECT * FROM ots WHERE id=?").get(clean(body.otId)) : null;
    if (body.otId && !linkedOt) throw bad("OT lié introuvable.");
    if (linkedOt && req.user.role !== "gestionnaire" && linkedOt.dept !== req.user.dept) {
      throw forbidden("OT hors de votre département.");
    }
    if (technicianId) {
      const t = db.prepare("SELECT * FROM users WHERE id=? AND actif=1").get(technicianId);
      if (!t || t.role !== "technicien") throw bad("Technicien invalide.");
      const expectedDept = linkedOt?.dept || req.user.dept;
      if (expectedDept && t.dept !== expectedDept) throw bad("Le technicien doit appartenir au département de l'OT.");
    }
    // Une tâche est créée directement « approuvée » seulement par un responsable habilité à signer le planning.
    const canApprove = hasPerm(req.user, "plan_sign") || req.user.role === "gestionnaire";
    const status = clean(body.status) === "approuve" && canApprove ? "approuve" : "brouillon";
    const id = "pl_" + crypto.randomBytes(8).toString("hex");
    db.prepare(
      `INSERT INTO plan_tasks(id,otId,date,zoneCode,type,technicianId,title,status,notes,createdBy,created_at)
       VALUES(?,?,?,?,?,?,?,?,?,?,?)`
    ).run(id, body.otId ? clean(body.otId) : null, day, zone, type, technicianId, title, status, clean(body.notes).slice(0, 500), req.user.id, nowIso());
    audit({ actor: req.user, action: "plan_created", entity: "plan", entityId: id, detail: `${day} ${zone} ${title}`, req });
    res.status(201).json(shape.planTask(db.prepare("SELECT * FROM plan_tasks WHERE id=?").get(id)));
  } catch (e) {
    next(e);
  }
});

router.put("/:id", (req, res, next) => {
  try {
    const row = db.prepare("SELECT * FROM plan_tasks WHERE id=?").get(req.params.id);
    if (!row) throw notFound("Tâche de planning introuvable.");
    if (!hasPerm(req.user, "plan_edit") && req.user.role !== "gestionnaire") throw forbidden("Modification non autorisée.");
    const body = pick(req.body, ["date", "zoneCode", "type", "technicianId", "title", "notes"]);
    db.prepare("UPDATE plan_tasks SET date=?,zoneCode=?,type=?,technicianId=?,title=?,notes=? WHERE id=?").run(
      body.date ? date(body.date, { name: "date" }) : row.date,
      body.zoneCode ? str(body.zoneCode, { name: "zone", max: 12 }).replace(/^z/i, "") : row.zoneCode,
      body.type ? oneOf(body.type, TYPES, "type") : row.type,
      body.technicianId !== undefined ? (clean(body.technicianId) || null) : row.technicianId,
      body.title ? str(body.title, { name: "intitulé", max: 160 }) : row.title,
      body.notes !== undefined ? clean(body.notes).slice(0, 500) : row.notes,
      row.id
    );
    audit({ actor: req.user, action: "plan_updated", entity: "plan", entityId: row.id, req });
    res.json(shape.planTask(db.prepare("SELECT * FROM plan_tasks WHERE id=?").get(row.id)));
  } catch (e) {
    next(e);
  }
});

router.post("/:id/status", (req, res, next) => {
  try {
    const row = db.prepare("SELECT * FROM plan_tasks WHERE id=?").get(req.params.id);
    if (!row) throw notFound("Tâche de planning introuvable.");
    const target = oneOf(req.body?.status, STATUS, "statut");
    const flow = { brouillon: "approuve", approuve: "attribue", attribue: "realise" };
    if (flow[row.status] !== target) throw bad(`Transition ${row.status} → ${target} non autorisée.`);
    if (target === "approuve" && !hasPerm(req.user, "plan_sign") && req.user.role !== "gestionnaire") {
      throw forbidden("Approbation réservée au gestionnaire / manager.");
    }
    if (target === "attribue" && !hasPerm(req.user, "ot_assign") && req.user.role !== "gestionnaire") {
      throw forbidden("Attribution non autorisée pour votre rôle.");
    }
    if (target === "attribue" && !row.technicianId) {
      throw bad("Attribuez un technicien avant d'engager cette tâche.");
    }
    if (target === "realise" && row.otId) {
      const ot = db.prepare("SELECT status FROM ots WHERE id=?").get(row.otId);
      if (ot?.status !== "cloture") throw bad("La tâche ne peut être réalisée qu'après la clôture de son OT.");
    }
    db.prepare("UPDATE plan_tasks SET status=? WHERE id=?").run(target, row.id);
    if (target === "attribue" && row.technicianId) {
      notify({ userId: row.technicianId, title: "Tâche planifiée attribuée", body: `${row.date} · zone ${row.zoneCode} · ${row.title}`, level: "info", link: "plan" });
    }
    audit({ actor: req.user, action: "plan_status", entity: "plan", entityId: row.id, detail: `${row.status} → ${target}`, req });
    res.json(shape.planTask(db.prepare("SELECT * FROM plan_tasks WHERE id=?").get(row.id)));
  } catch (e) {
    next(e);
  }
});

router.delete("/:id", (req, res, next) => {
  try {
    const row = db.prepare("SELECT * FROM plan_tasks WHERE id=?").get(req.params.id);
    if (!row) throw notFound("Tâche de planning introuvable.");
    if (row.status !== "brouillon" && req.user.role !== "gestionnaire") {
      throw forbidden("Seul le gestionnaire peut annuler une tâche engagée.");
    }
    db.prepare("DELETE FROM plan_tasks WHERE id=?").run(row.id);
    audit({ actor: req.user, action: "plan_deleted", entity: "plan", entityId: row.id, req });
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

export default router;
