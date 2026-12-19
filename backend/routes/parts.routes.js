// =====================================================================
// Routes stock / pièces détachées — mouvements tracés et alertes seuil
// =====================================================================
import express from "express";
import crypto from "node:crypto";
import { db, shape, audit, notifyRole, nowIso } from "../db.js";
import { authenticate, requireModule } from "../auth.js";
import { clean, str, int, num, oneOf, pick, bad, conflict, notFound, forbidden } from "../validate.js";

const router = express.Router();
router.use(authenticate, requireModule("stock"));

const CATEGORIES = ["roulements", "courroies", "joints", "filtres", "electrique", "instrumentation", "lubrifiants", "mecanique", "visserie", "autre"];

function attachMovements(parts) {
  const rows = db.prepare("SELECT * FROM part_movements ORDER BY created_at DESC LIMIT 800").all();
  const byPart = new Map();
  for (const m of rows) {
    if (!byPart.has(m.partId)) byPart.set(m.partId, []);
    byPart.get(m.partId).push({
      id: m.id, date: (m.created_at || "").slice(0, 10), at: m.created_at,
      type: m.type, qty: m.qty, reason: m.reason || "",
      otNumber: m.ot_number || null, by: m.actorNom || "—",
    });
  }
  return parts.map((p) => ({ ...p, movements: byPart.get(p.id) || [] }));
}

router.get("/", (req, res) => {
  const parts = db.prepare("SELECT * FROM parts ORDER BY ref").all().map(shape.part);
  res.json(attachMovements(parts));
});

router.get("/alerts", (req, res) => {
  const low = db
    .prepare("SELECT * FROM parts WHERE qty <= threshold ORDER BY (threshold - qty) DESC")
    .all()
    .map(shape.part);
  res.json({ count: low.length, parts: low });
});

router.get("/:id", (req, res, next) => {
  try {
    const row = db.prepare("SELECT * FROM parts WHERE id=? OR ref=?").get(req.params.id, req.params.id);
    if (!row) throw notFound("Pièce introuvable.");
    const [part] = attachMovements([shape.part(row)]);
    res.json(part);
  } catch (e) {
    next(e);
  }
});

router.post("/", (req, res, next) => {
  try {
    if (!["gestionnaire", "manager", "deputy", "superviseur"].includes(req.user.role)) {
      throw forbidden("Création de référence réservée aux responsables et au magasinier.");
    }
    const body = pick(req.body, ["ref", "name", "category", "zone", "qty", "threshold", "supplier", "price", "leadTime", "location"]);
    const ref = str(body.ref, { name: "référence", max: 40 }).toUpperCase();
    const name = str(body.name, { name: "désignation", max: 160 });
    const category = oneOf(body.category || "autre", CATEGORIES, "catégorie");
    const zone = str(body.zone || "100", { name: "zone", max: 12 });
    const qty = int(body.qty, { name: "quantité", min: 0, max: 1_000_000, fallback: 0 });
    const threshold = int(body.threshold, { name: "seuil", min: 0, max: 1_000_000, fallback: 0 });
    const price = num(body.price, { name: "prix", min: 0, max: 10_000_000, fallback: 0 });
    const leadTime = int(body.leadTime, { name: "délai", min: 0, max: 365, fallback: 14 });

    const id = "pt_" + crypto.randomBytes(8).toString("hex");
    const ts = nowIso();
    db.prepare(
      `INSERT INTO parts(id,ref,name,category,zone,qty,threshold,supplier,price,leadTime,location,created_at,updated_at)
       VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`
    ).run(id, ref, name, category, zone, qty, threshold, clean(body.supplier).slice(0, 80), price, leadTime, clean(body.location).slice(0, 80), ts, ts);
    if (qty > 0) {
      db.prepare(
        `INSERT INTO part_movements(id,partId,type,qty,reason,actorId,actorNom,created_at) VALUES(?,?,?,?,?,?,?,?)`
      ).run("mv_" + crypto.randomBytes(8).toString("hex"), id, "entree", qty, "Stock initial", req.user.id, req.user.nom, ts);
    }
    audit({ actor: req.user, action: "part_created", entity: "part", entityId: id, detail: `${ref} — ${name}`, req });
    const [part] = attachMovements([shape.part(db.prepare("SELECT * FROM parts WHERE id=?").get(id))]);
    res.status(201).json(part);
  } catch (e) {
    if (String(e.message).includes("UNIQUE")) return next(conflict("Cette référence existe déjà."));
    next(e);
  }
});

router.put("/:id", (req, res, next) => {
  try {
    const row = db.prepare("SELECT * FROM parts WHERE id=?").get(req.params.id);
    if (!row) throw notFound("Pièce introuvable.");
    const body = pick(req.body, ["ref", "name", "category", "zone", "threshold", "supplier", "price", "leadTime", "location"]);
    db.prepare(
      `UPDATE parts SET ref=?,name=?,category=?,zone=?,threshold=?,supplier=?,price=?,leadTime=?,location=?,updated_at=? WHERE id=?`
    ).run(
      body.ref !== undefined ? str(body.ref, { name: "référence", max: 40 }).toUpperCase() : row.ref,
      body.name !== undefined ? str(body.name, { name: "désignation", max: 160 }) : row.name,
      body.category !== undefined ? oneOf(body.category, CATEGORIES, "catégorie") : row.category,
      body.zone !== undefined ? str(body.zone, { name: "zone", max: 12 }) : row.zone,
      body.threshold !== undefined ? int(body.threshold, { name: "seuil", min: 0, max: 1_000_000 }) : row.threshold,
      body.supplier !== undefined ? clean(body.supplier).slice(0, 80) : row.supplier,
      body.price !== undefined ? num(body.price, { name: "prix", min: 0, max: 10_000_000 }) : row.price,
      body.leadTime !== undefined ? int(body.leadTime, { name: "délai", min: 0, max: 365 }) : row.leadTime,
      body.location !== undefined ? clean(body.location).slice(0, 80) : row.location,
      nowIso(), row.id
    );
    audit({ actor: req.user, action: "part_updated", entity: "part", entityId: row.id, detail: row.ref, req });
    const [part] = attachMovements([shape.part(db.prepare("SELECT * FROM parts WHERE id=?").get(row.id))]);
    res.json(part);
  } catch (e) {
    if (String(e.message).includes("UNIQUE")) return next(conflict("Cette référence existe déjà."));
    next(e);
  }
});

router.post("/:id/movement", (req, res, next) => {
  try {
    const row = db.prepare("SELECT * FROM parts WHERE id=?").get(req.params.id);
    if (!row) throw notFound("Pièce introuvable.");
    const type = oneOf(req.body?.type, ["entree", "sortie", "ajustement"], "type de mouvement");
    const qty = int(req.body?.qty, { name: "quantité", min: 1, max: 100_000 });
    const reason = clean(req.body?.reason).slice(0, 240) || (type === "entree" ? "Réapprovisionnement" : "Sortie atelier");
    const otNumber = clean(req.body?.otNumber).slice(0, 40) || null;

    // Mise à jour atomique : deux sorties simultanées ne peuvent pas rendre le stock négatif.
    const ts = nowIso();
    if (type === "entree") {
      db.prepare("UPDATE parts SET qty=qty+?, updated_at=? WHERE id=?").run(qty, ts, row.id);
    } else if (type === "sortie") {
      const result = db.prepare("UPDATE parts SET qty=qty-?, updated_at=? WHERE id=? AND qty>=?").run(qty, ts, row.id, qty);
      if (!result.changes) throw bad(`Stock insuffisant : ${row.qty} disponible(s), ${qty} demandé(s).`);
    } else {
      db.prepare("UPDATE parts SET qty=?, updated_at=? WHERE id=?").run(qty, ts, row.id);
    }
    const newQty = db.prepare("SELECT qty FROM parts WHERE id=?").get(row.id).qty;
    db.prepare(
      `INSERT INTO part_movements(id,partId,type,qty,reason,ot_number,actorId,actorNom,created_at)
       VALUES(?,?,?,?,?,?,?,?,?)`
    ).run("mv_" + crypto.randomBytes(8).toString("hex"), row.id, type, qty, reason, otNumber, req.user.id, req.user.nom, ts);

    if (newQty <= row.threshold) {
      notifyRole(["gestionnaire", "manager", "superviseur"], {
        title: `Stock bas : ${row.ref}`,
        body: `${row.name} — ${newQty} en stock (seuil ${row.threshold})`,
        level: "warning",
        link: "stock",
      });
    }
    audit({
      actor: req.user, action: `stock_${type}`, entity: "part", entityId: row.id,
      detail: `${row.ref} · ${type} ${qty} → ${newQty} (${reason})`, req,
    });
    const [part] = attachMovements([shape.part(db.prepare("SELECT * FROM parts WHERE id=?").get(row.id))]);
    res.json(part);
  } catch (e) {
    next(e);
  }
});

router.delete("/:id", (req, res, next) => {
  try {
    const row = db.prepare("SELECT * FROM parts WHERE id=?").get(req.params.id);
    if (!row) throw notFound("Pièce introuvable.");
    if (req.user.role !== "gestionnaire") throw forbidden("Suppression réservée au gestionnaire.");
    if (row.qty > 0) throw bad("Impossible de supprimer une référence avec du stock : sortez-la d'abord.");
    db.prepare("DELETE FROM parts WHERE id=?").run(row.id);
    audit({ actor: req.user, action: "part_deleted", entity: "part", entityId: row.id, detail: row.ref, req });
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

export default router;
