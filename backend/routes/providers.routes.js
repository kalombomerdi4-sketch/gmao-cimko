// =====================================================================
// Routes prestataires / sous-traitants + liaison aux OT
// =====================================================================
import express from "express";
import crypto from "node:crypto";
import { db, shape, audit, nowIso } from "../db.js";
import { authenticate, requireModule } from "../auth.js";
import { clean, str, int, oneOf, pick, date, bad, notFound, forbidden } from "../validate.js";

const router = express.Router();
router.use(authenticate, requireModule("prov"));

const SPECIALTIES = ["electrique", "mecanique", "levage", "generateurs", "instrumentation", "genie_civil", "autre"];
const STATUS = ["actif", "expire", "suspendu"];

db.exec(`CREATE TABLE IF NOT EXISTS provider_ots (
  providerId TEXT NOT NULL,
  otNumber TEXT NOT NULL,
  created_at TEXT,
  PRIMARY KEY (providerId, otNumber)
);`);

function withLinks(p) {
  const rows = db.prepare("SELECT otNumber FROM provider_ots WHERE providerId=?").all(p.id);
  return { ...p, linkedOts: rows.map((r) => r.otNumber) };
}

router.get("/", (req, res) => {
  const rows = db.prepare("SELECT * FROM providers ORDER BY name").all().map(shape.provider).map(withLinks);
  res.json(rows);
});

router.post("/", (req, res, next) => {
  try {
    if (!["gestionnaire", "manager", "deputy"].includes(req.user.role)) {
      throw forbidden("Gestion des prestataires réservée aux managers.");
    }
    const body = pick(req.body, ["name", "specialty", "phone", "email", "contractStart", "contractEnd", "contractStatus", "contractAmount", "rating", "documents", "notes"]);
    const id = "pv_" + crypto.randomBytes(8).toString("hex");
    const ts = nowIso();
    db.prepare(
      `INSERT INTO providers(id,name,specialty,phone,email,contractStart,contractEnd,contractStatus,
        contractAmount,rating,documents,notes,created_at,updated_at)
       VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
    ).run(
      id,
      str(body.name, { name: "nom", max: 120 }),
      oneOf(body.specialty || "autre", SPECIALTIES, "spécialité"),
      clean(body.phone).slice(0, 40),
      clean(body.email).slice(0, 160),
      body.contractStart ? date(body.contractStart, { name: "début de contrat" }) : null,
      body.contractEnd ? date(body.contractEnd, { name: "fin de contrat" }) : null,
      oneOf(body.contractStatus || "actif", STATUS, "statut du contrat"),
      clean(body.contractAmount).slice(0, 40),
      int(body.rating, { name: "note", min: 1, max: 5, fallback: 3 }),
      JSON.stringify(Array.isArray(body.documents) ? body.documents.slice(0, 20).map((d) => clean(d).slice(0, 120)) : []),
      clean(body.notes).slice(0, 800),
      ts, ts
    );
    audit({ actor: req.user, action: "provider_created", entity: "provider", entityId: id, detail: body.name, req });
    res.status(201).json(withLinks(shape.provider(db.prepare("SELECT * FROM providers WHERE id=?").get(id))));
  } catch (e) {
    next(e);
  }
});

router.put("/:id", (req, res, next) => {
  try {
    const row = db.prepare("SELECT * FROM providers WHERE id=?").get(req.params.id);
    if (!row) throw notFound("Prestataire introuvable.");
    if (!["gestionnaire", "manager", "deputy"].includes(req.user.role)) throw forbidden("Modification réservée aux managers.");
    const body = pick(req.body, ["name", "specialty", "phone", "email", "contractStart", "contractEnd", "contractStatus", "contractAmount", "rating", "documents", "notes"]);
    db.prepare(
      `UPDATE providers SET name=?,specialty=?,phone=?,email=?,contractStart=?,contractEnd=?,
        contractStatus=?,contractAmount=?,rating=?,documents=?,notes=?,updated_at=? WHERE id=?`
    ).run(
      body.name !== undefined ? str(body.name, { name: "nom", max: 120 }) : row.name,
      body.specialty !== undefined ? oneOf(body.specialty, SPECIALTIES, "spécialité") : row.specialty,
      body.phone !== undefined ? clean(body.phone).slice(0, 40) : row.phone,
      body.email !== undefined ? clean(body.email).slice(0, 160) : row.email,
      body.contractStart !== undefined ? (body.contractStart ? date(body.contractStart, { name: "début" }) : null) : row.contractStart,
      body.contractEnd !== undefined ? (body.contractEnd ? date(body.contractEnd, { name: "fin" }) : null) : row.contractEnd,
      body.contractStatus !== undefined ? oneOf(body.contractStatus, STATUS, "statut") : row.contractStatus,
      body.contractAmount !== undefined ? clean(body.contractAmount).slice(0, 40) : row.contractAmount,
      body.rating !== undefined ? int(body.rating, { name: "note", min: 1, max: 5 }) : row.rating,
      body.documents !== undefined
        ? JSON.stringify(Array.isArray(body.documents) ? body.documents.slice(0, 20).map((d) => clean(d).slice(0, 120)) : [])
        : row.documents,
      body.notes !== undefined ? clean(body.notes).slice(0, 800) : row.notes,
      nowIso(), row.id
    );
    audit({ actor: req.user, action: "provider_updated", entity: "provider", entityId: row.id, detail: row.name, req });
    res.json(withLinks(shape.provider(db.prepare("SELECT * FROM providers WHERE id=?").get(row.id))));
  } catch (e) {
    next(e);
  }
});

router.post("/:id/link-ot", (req, res, next) => {
  try {
    const row = db.prepare("SELECT * FROM providers WHERE id=?").get(req.params.id);
    if (!row) throw notFound("Prestataire introuvable.");
    const otNumber = str(req.body?.otNumber, { name: "numéro d'OT", max: 40 }).toUpperCase();
    const ot = db.prepare("SELECT number FROM ots WHERE number=?").get(otNumber);
    if (!ot) throw bad("Aucun OT ne porte ce numéro.");
    db.prepare("INSERT OR IGNORE INTO provider_ots(providerId,otNumber,created_at) VALUES(?,?,?)")
      .run(row.id, otNumber, nowIso());
    audit({ actor: req.user, action: "provider_ot_linked", entity: "provider", entityId: row.id, detail: otNumber, req });
    res.json(withLinks(shape.provider(db.prepare("SELECT * FROM providers WHERE id=?").get(row.id))));
  } catch (e) {
    next(e);
  }
});

router.delete("/:id/link-ot/:otNumber", (req, res, next) => {
  try {
    db.prepare("DELETE FROM provider_ots WHERE providerId=? AND otNumber=?").run(req.params.id, req.params.otNumber);
    audit({ actor: req.user, action: "provider_ot_unlinked", entity: "provider", entityId: req.params.id, detail: req.params.otNumber, req });
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

router.delete("/:id", (req, res, next) => {
  try {
    const row = db.prepare("SELECT * FROM providers WHERE id=?").get(req.params.id);
    if (!row) throw notFound("Prestataire introuvable.");
    if (req.user.role !== "gestionnaire") throw forbidden("Suppression réservée au gestionnaire.");
    db.prepare("DELETE FROM provider_ots WHERE providerId=?").run(row.id);
    db.prepare("DELETE FROM providers WHERE id=?").run(row.id);
    audit({ actor: req.user, action: "provider_deleted", entity: "provider", entityId: row.id, detail: row.name, req });
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

export default router;
