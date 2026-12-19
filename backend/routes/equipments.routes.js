// =====================================================================
// Routes équipements (parc machine)
// =====================================================================
import express from "express";
import crypto from "node:crypto";
import { db, shape, audit, nowIso } from "../db.js";
import { authenticate, requireModule, requireRoles, hasPerm } from "../auth.js";
import { clean, str, oneOf, pick, id as vId, date, bad, conflict, notFound, forbidden } from "../validate.js";

const router = express.Router();
router.use(authenticate); // lecture ouverte à tout utilisateur authentifié ; écritures contrôlées ci-dessous

const CRIT = ["critique", "moyen", "faible"];
const STATUS = ["en_service", "arret", "maintenance", "hors_service"];
function normalizePmList(value, name) {
  if (value === undefined) return null;
  if (!Array.isArray(value) || value.length > 300) throw bad(`${name} doit être une liste valide (300 éléments maximum).`);
  return value.map((item, index) => {
    const source = typeof item === "string" ? { task:item } : item;
    const task = clean(source?.task || source?.label).slice(0,500);
    if (!task) throw bad(`${name}[${index}] doit contenir une description.`);
    return { task, checkType:clean(source?.checkType || "C").slice(0,12), frequency:clean(source?.frequency || "M").slice(0,12), unit:clean(source?.unit).slice(0,30), instruction:clean(source?.instruction).slice(0,500), sourceSheet:clean(source?.sourceSheet).slice(0,160), sourcePage:Number(source?.sourcePage || 0) || null };
  });
}
function assertEquipmentScope(user, row) {
  if (["gestionnaire", "ingenieur"].includes(user.role)) return;
  if (user.dept && row.subdept !== user.dept) throw forbidden("Équipement hors de votre département.");
}

router.get("/", (req, res) => {
  const rows = ["gestionnaire", "ingenieur"].includes(req.user.role)
    ? db.prepare("SELECT * FROM equipments ORDER BY zoneId, tag").all()
    : db.prepare("SELECT * FROM equipments WHERE subdept=? ORDER BY zoneId, tag").all(req.user.dept || "");
  res.json(rows.map(shape.equipment));
});

router.get("/:id", (req, res, next) => {
  try {
    const row = db.prepare("SELECT * FROM equipments WHERE id=? OR tag=?").get(req.params.id, req.params.id);
    if (!row) throw notFound("Équipement introuvable.");
    assertEquipmentScope(req.user, row);
    const ots = db.prepare("SELECT * FROM ots WHERE equipmentTag=? ORDER BY createdOn DESC").all(row.tag).map(shape.ot);
    res.json({ equipment: shape.equipment(row), ots });
  } catch (e) {
    next(e);
  }
});

router.post("/", (req, res, next) => {
  try {
    if (!hasPerm(req.user, "ot_urgent") && req.user.role !== "gestionnaire") {
      throw forbidden("Création d'équipement réservée aux responsables de maintenance.");
    }
    const body = pick(req.body, ["tag", "name", "subdept", "zoneId", "criticality", "status", "manufacturer", "serial", "installDate", "location", "notes", "area", "discipline", "pmSchedule", "pmChecklist"]);
    const tag = str(body.tag, { name: "tag", max: 40 }).toUpperCase();
    const name = str(body.name, { name: "désignation", max: 160 });
    const subdept = oneOf(body.subdept, ["electrique", "mecanique"], "département");
    const zone = str(body.zoneId, { name: "zone", max: 12 }).replace(/^z/i, "");
    const criticality = oneOf(body.criticality, CRIT, "criticité");
    const status = oneOf(body.status, STATUS, "état");
    const install = body.installDate ? date(body.installDate, { name: "date d'installation" }) : null;
    const pmSchedule = normalizePmList(body.pmSchedule, "Programme PM");
    const pmChecklist = normalizePmList(body.pmChecklist, "Checklist PM");

    const newId = "e_" + crypto.randomBytes(8).toString("hex");
    const ts = nowIso();
    db.prepare(
      `INSERT INTO equipments(id,tag,name,subdept,zoneId,criticality,status,manufacturer,serial,installDate,location,notes,area,discipline,pmSchedule,pmChecklist,created_at,updated_at)
       VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
    ).run(
      newId, tag, name, subdept, zone, criticality, status,
      clean(body.manufacturer).slice(0, 80), clean(body.serial).slice(0, 60),
      install, clean(body.location).slice(0, 120), clean(body.notes).slice(0, 800),
      clean(body.area).slice(0, 120) || `Area ${zone}`, clean(body.discipline).slice(0, 40) || subdept,
      JSON.stringify(pmSchedule || []), JSON.stringify(pmChecklist || []), ts, ts
    );
    audit({ actor: req.user, action: "equipment_created", entity: "equipment", entityId: newId, detail: `${tag} — ${name}`, req });
    res.status(201).json(shape.equipment(db.prepare("SELECT * FROM equipments WHERE id=?").get(newId)));
  } catch (e) {
    if (String(e.message).includes("UNIQUE")) return next(conflict("Ce tag existe déjà."));
    next(e);
  }
});

router.put("/:id", (req, res, next) => {
  try {
    const row = db.prepare("SELECT * FROM equipments WHERE id=?").get(req.params.id);
    if (!row) throw notFound("Équipement introuvable.");
    assertEquipmentScope(req.user, row);
    if (!["gestionnaire", "manager", "deputy", "superviseur", "ingenieur"].includes(req.user.role)) {
      throw forbidden("Modification réservée aux responsables.");
    }
    const body = pick(req.body, ["tag", "name", "subdept", "zoneId", "criticality", "status", "manufacturer", "serial", "installDate", "location", "notes", "area", "discipline", "pmSchedule", "pmChecklist"]);
    const tag = body.tag !== undefined ? str(body.tag, { name: "tag", max: 40 }).toUpperCase() : row.tag;
    const name = body.name !== undefined ? str(body.name, { name: "désignation", max: 160 }) : row.name;
    const subdept = body.subdept !== undefined ? oneOf(body.subdept, ["electrique", "mecanique"], "département") : row.subdept;
    const zone = body.zoneId !== undefined ? str(body.zoneId, { name: "zone", max: 12 }).replace(/^z/i, "") : row.zoneId;
    const criticality = body.criticality !== undefined ? oneOf(body.criticality, CRIT, "criticité") : row.criticality;
    const status = body.status !== undefined ? oneOf(body.status, STATUS, "état") : row.status;
    const install = body.installDate !== undefined
      ? (body.installDate ? date(body.installDate, { name: "date d'installation" }) : null)
      : row.installDate;
    const pmSchedule = normalizePmList(body.pmSchedule, "Programme PM");
    const pmChecklist = normalizePmList(body.pmChecklist, "Checklist PM");

    db.prepare(
      `UPDATE equipments SET tag=?,name=?,subdept=?,zoneId=?,criticality=?,status=?,manufacturer=?,serial=?,installDate=?,location=?,notes=?,area=?,discipline=?,pmSchedule=?,pmChecklist=?,updated_at=? WHERE id=?`
    ).run(
      tag, name, subdept, zone, criticality, status,
      clean(body.manufacturer ?? row.manufacturer).slice(0, 80),
      clean(body.serial ?? row.serial).slice(0, 60),
      install,
      clean(body.location ?? row.location).slice(0, 120),
      clean(body.notes ?? row.notes).slice(0, 800),
      clean(body.area ?? row.area).slice(0, 120) || `Area ${zone}`,
      clean(body.discipline ?? row.discipline).slice(0, 40) || subdept,
      JSON.stringify(pmSchedule || JSON.parse(row.pmSchedule || "[]")), JSON.stringify(pmChecklist || JSON.parse(row.pmChecklist || "[]")),
      nowIso(), row.id
    );
    if (tag !== row.tag) {
      db.prepare("UPDATE ots SET equipmentTag=? WHERE equipmentTag=?").run(tag, row.tag);
      db.prepare("UPDATE pm_sheets SET equipmentTag=?, updatedAt=? WHERE equipmentTag=?").run(tag, nowIso(), row.tag);
    }
    audit({ actor: req.user, action: "equipment_updated", entity: "equipment", entityId: row.id, detail: tag, req });
    res.json(shape.equipment(db.prepare("SELECT * FROM equipments WHERE id=?").get(row.id)));
  } catch (e) {
    if (String(e.message).includes("UNIQUE")) return next(conflict("Ce tag existe déjà."));
    next(e);
  }
});

router.delete("/:id", (req, res, next) => {
  try {
    const row = db.prepare("SELECT * FROM equipments WHERE id=?").get(req.params.id);
    if (!row) throw notFound("Équipement introuvable.");
    assertEquipmentScope(req.user, row);
    if (req.user.role !== "gestionnaire") throw forbidden("Suppression réservée au gestionnaire de maintenance.");
    const linked = db.prepare("SELECT COUNT(*) AS n FROM ots WHERE equipmentTag=?").get(row.tag).n;
    if (linked > 0) throw bad(`Impossible : ${linked} OT sont rattachés à cet équipement. Archivez-les d'abord.`);
    db.prepare("DELETE FROM equipments WHERE id=?").run(row.id);
    audit({ actor: req.user, action: "equipment_deleted", entity: "equipment", entityId: row.id, detail: row.tag, req });
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

export default router;
