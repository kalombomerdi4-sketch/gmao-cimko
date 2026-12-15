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
  const rows = ["gestionnaire", "ingenieur"].includes(req.user.role)
    ? db.prepare("SELECT * FROM plan_tasks ORDER BY date, zoneCode").all()
    : db.prepare("SELECT * FROM plan_tasks WHERE dept=? ORDER BY date, zoneCode").all(req.user.dept || "");
  res.json(rows.map(shape.planTask));
});

router.post("/", (req, res, next) => {
  try {
    if (!hasPerm(req.user, "plan_edit") && req.user.role !== "gestionnaire") {
      throw forbidden("Création au planning non autorisée pour votre rôle.");
    }
    const body = pick(req.body, ["date", "zoneCode", "type", "title", "notes", "otId", "status"]);
    const day = date(body.date, { name: "date" });
    const zone = str(body.zoneCode || "100", { name: "zone", max: 12 }).replace(/^z/i, "");
    const type = oneOf(body.type || "preventif", TYPES, "type");
    const title = str(body.title, { name: "intitulé", max: 160 });
    const linkedOt = body.otId ? db.prepare("SELECT * FROM ots WHERE id=?").get(clean(body.otId)) : null;
    if (body.otId && !linkedOt) throw bad("OT lié introuvable.");
    if (linkedOt && req.user.role !== "gestionnaire" && linkedOt.dept !== req.user.dept) {
      throw forbidden("OT hors de votre département.");
    }
    // Toute tâche commence en brouillon : l'approbation doit laisser une trace nominative.
    const status = "brouillon";
    const id = "pl_" + crypto.randomBytes(8).toString("hex");
    db.prepare(
      `INSERT INTO plan_tasks(id,otId,date,zoneCode,dept,type,technicianId,title,status,notes,createdBy,created_at)
       VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`
    ).run(id, body.otId ? clean(body.otId) : null, day, zone, linkedOt?.dept || req.user.dept || "", type, null, title, status, clean(body.notes).slice(0, 500), req.user.id, nowIso());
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
    if (req.user.role !== "gestionnaire" && req.user.role !== "ingenieur" && row.dept !== req.user.dept) throw forbidden("Tâche hors de votre département.");
    if (!hasPerm(req.user, "plan_edit") && req.user.role !== "gestionnaire") throw forbidden("Modification non autorisée.");
    const body = pick(req.body, ["date", "zoneCode", "type", "title", "notes"]);
    if (row.status !== "brouillon") throw bad("Une tâche approuvée ou attribuée est verrouillée; annulez-la puis créez une nouvelle version.");
    db.prepare("UPDATE plan_tasks SET date=?,zoneCode=?,type=?,title=?,notes=? WHERE id=?").run(
      body.date ? date(body.date, { name: "date" }) : row.date,
      body.zoneCode ? str(body.zoneCode, { name: "zone", max: 12 }).replace(/^z/i, "") : row.zoneCode,
      body.type ? oneOf(body.type, TYPES, "type") : row.type,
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
    if (req.user.role !== "gestionnaire" && req.user.role !== "ingenieur" && row.dept !== req.user.dept) throw forbidden("Tâche hors de votre département.");
    const target = oneOf(req.body?.status, STATUS, "statut");
    const requestedTechnicianId = target === "attribue" ? clean(req.body?.technicianId) : "";
    const flow = { brouillon: "approuve", approuve: "attribue", attribue: "realise" };
    if (flow[row.status] !== target) throw bad(`Transition ${row.status} → ${target} non autorisée.`);
    if (target === "approuve" && !hasPerm(req.user, "plan_sign") && req.user.role !== "gestionnaire") {
      throw forbidden("Approbation réservée au gestionnaire / manager.");
    }
    if (target === "attribue" && !hasPerm(req.user, "ot_assign") && req.user.role !== "gestionnaire") {
      throw forbidden("Attribution non autorisée pour votre rôle.");
    }
    if (target === "attribue") {
      if (!requestedTechnicianId) throw bad("Sélectionnez un technicien au moment de confirmer l'attribution.");
      const tech = db.prepare("SELECT * FROM users WHERE id=? AND actif=1 AND role='technicien'").get(requestedTechnicianId);
      if (!tech || (row.dept && tech.dept !== row.dept)) throw bad("Le technicien doit être actif et appartenir au département de la tâche.");
    }
    if (target === "realise") {
      const canComplete = req.user.role === "gestionnaire" ||
        (req.user.role === "technicien" && row.technicianId === req.user.id && hasPerm(req.user, "ot_execute"));
      if (!canComplete) throw forbidden("Seul le technicien attribué ou un responsable peut confirmer la réalisation.");
      if (row.otId) {
        const ot = db.prepare("SELECT status FROM ots WHERE id=?").get(row.otId);
        if (ot?.status !== "cloture") throw bad("La tâche ne peut être réalisée qu'après la clôture de son OT.");
      }
    }
    let linkedOt = null;
    if (row.otId && target === "approuve") {
      linkedOt = db.prepare("SELECT * FROM ots WHERE id=?").get(row.otId);
      if (!linkedOt) throw bad("L'OT lié n'existe plus.");
      if (!["demande", "validation", "planification"].includes(linkedOt.status)) throw bad(`L'OT lié est déjà à l'étape ${linkedOt.status}; l'approbation de planning ne peut pas le faire reculer.`);
      if (linkedOt.status === "demande") {
        const history = [...shape.ot(linkedOt).history, { at: nowIso(), by: req.user.nom, action: "Demande validée depuis le planning", status: "validation" }];
        db.prepare("UPDATE ots SET status='validation',history=?,updated_at=? WHERE id=?").run(JSON.stringify(history.slice(-200)), nowIso(), linkedOt.id);
        audit({ actor: req.user, action: "ot_validated_from_plan", entity: "ot", entityId: linkedOt.id, detail: linkedOt.number, req });
      }
    }
    if (row.otId && target === "attribue") {
      linkedOt = db.prepare("SELECT * FROM ots WHERE id=?").get(row.otId);
      if (!linkedOt) throw bad("L'OT lié n'existe plus.");
      if (!["validation", "planification", "assignation"].includes(linkedOt.status)) throw bad(`L'OT doit être validé/planifié avant attribution (étape actuelle : ${linkedOt.status}).`);
      const history = [...shape.ot(linkedOt).history, { at: nowIso(), by: req.user.nom, action: `Attribué via le planning à ${db.prepare("SELECT nom FROM users WHERE id=?").get(requestedTechnicianId)?.nom || "un technicien"}`, status: "assignation" }];
      db.prepare("UPDATE ots SET status='assignation',technicianId=?,history=?,updated_at=? WHERE id=?").run(requestedTechnicianId, JSON.stringify(history.slice(-200)), nowIso(), linkedOt.id);
      audit({ actor: req.user, action: "ot_assigned_from_plan", entity: "ot", entityId: linkedOt.id, detail: linkedOt.number, req });
    }
    const stamp = nowIso();
    db.prepare(`UPDATE plan_tasks SET status=?,technicianId=CASE WHEN ?='attribue' THEN ? ELSE technicianId END,
      approvedBy=CASE WHEN ?='approuve' THEN ? ELSE approvedBy END,
      approvedAt=CASE WHEN ?='approuve' THEN ? ELSE approvedAt END,
      assignedBy=CASE WHEN ?='attribue' THEN ? ELSE assignedBy END,
      assignedAt=CASE WHEN ?='attribue' THEN ? ELSE assignedAt END,
      completedBy=CASE WHEN ?='realise' THEN ? ELSE completedBy END,
      completedAt=CASE WHEN ?='realise' THEN ? ELSE completedAt END
      WHERE id=?`).run(target,target,requestedTechnicianId,target,req.user.id,target,stamp,target,req.user.id,target,stamp,target,req.user.id,target,stamp,row.id);
    if (target === "attribue" && requestedTechnicianId) {
      notify({ userId: requestedTechnicianId, title: `OT / tâche ${row.otId ? "attribué" : "planifiée"}`, body: `${row.date} · zone ${row.zoneCode} · ${row.title}`, level: "info", link: "plan", otId: row.otId });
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
    if (req.user.role !== "gestionnaire" && req.user.role !== "ingenieur" && row.dept !== req.user.dept) throw forbidden("Tâche hors de votre département.");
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
