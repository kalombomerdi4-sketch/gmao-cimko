// =====================================================================
// Routes ordres de travail — workflow contrôlé, commentaires,
// rapport d'intervention (RCA), clôture signée, historique.
// =====================================================================
import express from "express";
import crypto from "node:crypto";
import { db, shape, audit, notify, notifyRole, nowIso } from "../db.js";
import { authenticate, requireModule, hasPerm } from "../auth.js";
import { clean, str, oneOf, pick, int, date, array, bad, conflict, notFound, forbidden } from "../validate.js";

const router = express.Router();
router.use(authenticate, requireModule("ot"));

const TYPES = ["preventif", "correctif", "urgent"];
const STATUS = ["cree", "planifie", "en_cours", "attente_pieces", "termine", "cloture"];
const PRIORITIES = ["normale", "haute", "critique"];
const FLOW = { cree: "planifie", planifie: "en_cours", en_cours: "attente_pieces", attente_pieces: "termine", termine: "cloture" };

/** Un technicien n'accède qu'à ses propres OT ; le reste du département sinon. */
function scopeFilter(user) {
  if (user.role === "gestionnaire") return { sql: "1=1", params: [] };
  if (user.role === "technicien") return { sql: "(technicianId=? OR dept=?)", params: [user.id, user.dept] };
  if (user.role === "ingenieur") return { sql: "1=1", params: [] };
  return { sql: "dept=?", params: [user.dept] };
}

function nextNumber(dept) {
  const prefix = dept === "mecanique" ? "OT-ME" : "OT-EL";
  const year = new Date().getFullYear();
  const like = `${prefix}-${year}-%`;
  const row = db
    .prepare("SELECT number FROM ots WHERE number LIKE ? ORDER BY number DESC LIMIT 1")
    .get(like);
  const last = row ? Number.parseInt(row.number.split("-").pop(), 10) || 0 : 0;
  return `${prefix}-${year}-${String(last + 1).padStart(4, "0")}`;
}

router.get("/", (req, res) => {
  const { status, type, dept, zone, mine } = req.query;
  const f = scopeFilter(req.user);
  const clauses = [f.sql];
  const params = [...f.params];
  if (status && STATUS.includes(String(status))) { clauses.push("status=?"); params.push(status); }
  if (type && TYPES.includes(String(type))) { clauses.push("type=?"); params.push(type); }
  if (dept && ["electrique", "mecanique"].includes(String(dept)) && req.user.role !== "technicien") {
    clauses.push("dept=?"); params.push(dept);
  }
  if (zone) { clauses.push("zoneCode=?"); params.push(clean(zone)); }
  if (mine === "1") { clauses.push("technicianId=?"); params.push(req.user.id); }
  const rows = db
    .prepare(`SELECT * FROM ots WHERE ${clauses.join(" AND ")} ORDER BY createdOn DESC, number DESC LIMIT 1000`)
    .all(...params);
  res.json(rows.map(shape.ot));
});

router.get("/:id", (req, res, next) => {
  try {
    const row = db.prepare("SELECT * FROM ots WHERE id=? OR number=?").get(req.params.id, req.params.id);
    if (!row) throw notFound("OT introuvable.");
    if (req.user.role !== "gestionnaire" && req.user.role !== "ingenieur" && row.dept !== req.user.dept) {
      throw forbidden("OT hors de votre département.");
    }
    res.json(shape.ot(row));
  } catch (e) {
    next(e);
  }
});

router.post("/", (req, res, next) => {
  try {
    const canCreate = ["gestionnaire", "manager", "deputy", "assistant", "superviseur", "ingenieur"].includes(req.user.role);
    if (!canCreate) throw forbidden("Votre rôle ne permet pas de créer un OT.");
    const body = pick(req.body, ["equipmentTag", "equipmentName", "dept", "zoneCode", "type", "priority", "description", "technicianId", "dueDate", "tasks"]);
    const type = oneOf(body.type || "preventif", TYPES, "type");
    if (type === "urgent" && !hasPerm(req.user, "ot_urgent")) {
      throw forbidden("Déclenchement d'OT urgent non autorisé pour votre rôle.");
    }
    const equip = db.prepare("SELECT * FROM equipments WHERE tag=? OR id=?").get(clean(body.equipmentTag), clean(body.equipmentTag));
    if (!equip) throw bad("Équipement introuvable : sélectionnez un tag valide.");

    const dept = equip.subdept;
    if (req.user.role !== "gestionnaire" && req.user.dept && req.user.dept !== dept) {
      throw forbidden("Cet équipement appartient à un autre département.");
    }
    const priority = oneOf(body.priority || "normale", PRIORITIES, "priorité");
    const description = str(body.description, { name: "description", max: 2000 });
    const dueDate = body.dueDate ? date(body.dueDate, { name: "échéance" }) : null;

    let technicianId = null;
    if (body.technicianId) {
      const tech = db.prepare("SELECT * FROM users WHERE id=? AND actif=1").get(clean(body.technicianId));
      if (!tech || tech.role !== "technicien") throw bad("Technicien invalide.");
      technicianId = tech.id;
    }
    const supervisor = db.prepare("SELECT * FROM users WHERE role='superviseur' AND dept=? AND actif=1").get(dept);

    const id = "ot_" + crypto.randomBytes(8).toString("hex");
    const number = nextNumber(dept);
    const createdOn = new Date().toISOString().slice(0, 10);
    const history = [{ at: nowIso(), by: req.user.nom, action: "Création de l'OT", status: "cree" }];
    const ts = nowIso();
    db.prepare(
      `INSERT INTO ots(id,number,equipmentTag,equipmentName,dept,zoneCode,type,status,priority,
        technicianId,superviseur,description,createdOn,dueDate,tasks,partsUsed,comments,history,createdBy,created_at,updated_at)
       VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
    ).run(
      id, number, equip.tag, equip.name, dept, String(equip.zoneId || "").replace(/^z/i, ""), type, "cree", priority,
      technicianId, supervisor?.nom || "", description, createdOn, dueDate,
      JSON.stringify(array(body.tasks, { max: 30 }).map((t) => clean(t).slice(0, 200)).filter(Boolean)),
      JSON.stringify([]), JSON.stringify([]), JSON.stringify(history), req.user.id, ts, ts
    );

    audit({ actor: req.user, action: "ot_created", entity: "ot", entityId: id, detail: `${number} · ${equip.tag} · ${type}`, req });
    if (technicianId) {
      notify({ userId: technicianId, title: `Nouvel OT ${number}`, body: `${equip.name} — ${description.slice(0, 120)}`, level: type === "urgent" ? "danger" : "info", otId: id });
    }
    if (type === "urgent") {
      notifyRole(["superviseur", "gestionnaire"], { title: `⚠ OT urgent ${number}`, body: `${equip.tag} — ${description.slice(0, 100)}`, level: "danger", otId: id });
    }
    res.status(201).json(shape.ot(db.prepare("SELECT * FROM ots WHERE id=?").get(id)));
  } catch (e) {
    if (String(e.message).includes("UNIQUE")) return next(conflict("Numéro d'OT déjà utilisé, réessayez."));
    next(e);
  }
});

router.put("/:id", (req, res, next) => {
  try {
    const row = db.prepare("SELECT * FROM ots WHERE id=?").get(req.params.id);
    if (!row) throw notFound("OT introuvable.");
    const ot = shape.ot(row);
    const isTech = row.technicianId === req.user.id;
    const canEditAll = ["gestionnaire", "manager", "deputy", "assistant", "superviseur"].includes(req.user.role);
    if (!canEditAll && !(isTech && req.user.role === "technicien")) {
      throw forbidden("Vous ne pouvez pas modifier cet OT.");
    }
    if (row.status === "cloture") throw bad("OT clôturé : plus aucune modification possible.");

    const body = pick(req.body, ["type", "priority", "description", "technicianId", "dueDate", "tasks", "status", "rca", "partsUsed", "superviseur"]);
    const history = [...ot.history];
    let status = row.status;

    if (body.status && body.status !== row.status) {
      const target = oneOf(body.status, STATUS, "statut");
      const allowed = target === "cloture" ? row.status === "termine" : FLOW[row.status] === target || ["cree", "planifie", "en_cours", "attente_pieces", "termine"].includes(target);
      if (!allowed) throw bad(`Transition ${row.status} → ${target} non autorisée par le workflow.`);
      if (target === "cloture" && !hasPerm(req.user, "plan_sign") && req.user.role !== "gestionnaire") {
        throw forbidden("Seul le gestionnaire (ou un manager habilité) peut clôturer un OT.");
      }
      if (target === "termine" && !hasPerm(req.user, "ot_execute") && !canEditAll) {
        throw forbidden("Exécution non autorisée pour votre rôle.");
      }
      status = target;
      history.push({ at: nowIso(), by: req.user.nom, action: `Statut : ${target}`, status: target });
    }

    let rcaSymptom = row.rcaSymptom, rcaCause = row.rcaCause, rcaRemedy = row.rcaRemedy;
    if (body.rca) {
      rcaSymptom = clean(body.rca.symptom).slice(0, 1500);
      rcaCause = clean(body.rca.cause).slice(0, 1500);
      rcaRemedy = clean(body.rca.remedy).slice(0, 1500);
    }

    let technicianId = row.technicianId;
    if (body.technicianId !== undefined) {
      if (!canEditAll) throw forbidden("Attribution réservée aux responsables.");
      if (!hasPerm(req.user, "ot_assign") && req.user.role !== "gestionnaire") {
        throw forbidden("Attribution d'OT non autorisée pour votre rôle.");
      }
      if (body.technicianId) {
        const tech = db.prepare("SELECT * FROM users WHERE id=? AND actif=1").get(clean(body.technicianId));
        if (!tech) throw bad("Technicien invalide.");
        technicianId = tech.id;
        history.push({ at: nowIso(), by: req.user.nom, action: `Attribué à ${tech.nom}`, status });
        notify({ userId: tech.id, title: `OT ${row.number} attribué`, body: row.description.slice(0, 120), level: "info", otId: row.id });
      } else {
        technicianId = null;
      }
    }

    const closing = status === "cloture";
    db.prepare(
      `UPDATE ots SET type=?,priority=?,description=?,technicianId=?,dueDate=?,tasks=?,partsUsed=?,
        status=?,rcaSymptom=?,rcaCause=?,rcaRemedy=?,history=?,closedAt=?,closedBy=?,updated_at=? WHERE id=?`
    ).run(
      body.type ? oneOf(body.type, TYPES, "type") : row.type,
      body.priority ? oneOf(body.priority, PRIORITIES, "priorité") : row.priority,
      body.description !== undefined ? str(body.description, { name: "description", max: 2000 }) : row.description,
      technicianId,
      body.dueDate !== undefined ? (body.dueDate ? date(body.dueDate, { name: "échéance" }) : null) : row.dueDate,
      body.tasks !== undefined
        ? JSON.stringify(array(body.tasks, { max: 30 }).map((t) => clean(t).slice(0, 200)).filter(Boolean))
        : row.tasks,
      body.partsUsed !== undefined ? JSON.stringify(array(body.partsUsed, { max: 30 })) : row.partsUsed,
      status, rcaSymptom, rcaCause, rcaRemedy,
      JSON.stringify(history.slice(-200)),
      closing ? nowIso() : row.closedAt,
      closing ? req.user.nom : row.closedBy,
      nowIso(), row.id
    );

    if (closing) {
      notifyRole(["gestionnaire", "manager"], { title: `OT ${row.number} clôturé`, body: `${row.equipmentTag} — rapport validé`, level: "success", otId: row.id });
    }
    audit({
      actor: req.user, action: "ot_updated", entity: "ot", entityId: row.id,
      detail: `${row.number} · statut ${status}`, req,
    });
    res.json(shape.ot(db.prepare("SELECT * FROM ots WHERE id=?").get(row.id)));
  } catch (e) {
    next(e);
  }
});

/** Étape suivante du workflow. */
router.post("/:id/advance", (req, res, next) => {
  try {
    const row = db.prepare("SELECT * FROM ots WHERE id=?").get(req.params.id);
    if (!row) throw notFound("OT introuvable.");
    const target = FLOW[row.status];
    if (!target) throw bad("OT déjà clôturé.");
    if (target === "cloture" && req.user.role !== "gestionnaire" && !hasPerm(req.user, "plan_sign")) {
      throw forbidden("Clôture réservée au gestionnaire de maintenance.");
    }
    const history = [...shape.ot(row).history, { at: nowIso(), by: req.user.nom, action: `Statut : ${target}`, status: target }];
    db.prepare("UPDATE ots SET status=?, history=?, updated_at=? WHERE id=?").run(target, JSON.stringify(history.slice(-200)), nowIso(), row.id);
    audit({ actor: req.user, action: "ot_advanced", entity: "ot", entityId: row.id, detail: `${row.number} → ${target}`, req });
    res.json(shape.ot(db.prepare("SELECT * FROM ots WHERE id=?").get(row.id)));
  } catch (e) {
    next(e);
  }
});

/** Commentaire / suivi d'intervention. */
router.post("/:id/comments", (req, res, next) => {
  try {
    const row = db.prepare("SELECT * FROM ots WHERE id=?").get(req.params.id);
    if (!row) throw notFound("OT introuvable.");
    if (req.user.role !== "gestionnaire" && row.dept !== req.user.dept) throw forbidden("OT hors de votre département.");
    const text = str(req.body?.text, { name: "commentaire", max: 1200 });
    const ot = shape.ot(row);
    const comments = [...ot.comments, { id: crypto.randomBytes(6).toString("hex"), by: req.user.nom, role: req.user.role, at: nowIso(), text }].slice(-200);
    db.prepare("UPDATE ots SET comments=?, updated_at=? WHERE id=?").run(JSON.stringify(comments), nowIso(), row.id);
    audit({ actor: req.user, action: "ot_comment", entity: "ot", entityId: row.id, detail: row.number, req });
    res.json(shape.ot(db.prepare("SELECT * FROM ots WHERE id=?").get(row.id)));
  } catch (e) {
    next(e);
  }
});

router.delete("/:id", (req, res, next) => {
  try {
    const row = db.prepare("SELECT * FROM ots WHERE id=?").get(req.params.id);
    if (!row) throw notFound("OT introuvable.");
    if (req.user.role !== "gestionnaire") throw forbidden("Suppression réservée au gestionnaire.");
    if (["en_cours", "termine", "cloture"].includes(row.status)) throw bad("Impossible de supprimer un OT engagé ou clôturé.");
    db.prepare("DELETE FROM ots WHERE id=?").run(row.id);
    audit({ actor: req.user, action: "ot_deleted", entity: "ot", entityId: row.id, detail: row.number, req });
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

export default router;
