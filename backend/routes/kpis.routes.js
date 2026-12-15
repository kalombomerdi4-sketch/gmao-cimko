// KPI mensuels saisis par les responsables, persistés dans la base commune Turso/SQLite.
import express from "express";
import { db, audit, nowIso } from "../db.js";
import { authenticate, hasPerm, requireModule } from "../auth.js";
import { clean, forbidden, bad } from "../validate.js";

const router = express.Router();
router.use(authenticate, requireModule("dash"));
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const WRITERS = ["gestionnaire", "manager", "deputy"];

function monthOrThrow(value) {
  const month = String(value || "");
  if (!MONTH.test(month)) throw bad("Le mois doit être au format AAAA-MM.");
  return month;
}
function finiteNumber(value, name, min = 0, max = 1_000_000_000) {
  if (value === "" || value === null || value === undefined) return 0;
  const n = Number(value);
  if (!Number.isFinite(n) || n < min || n > max) throw bad(`${name} doit être compris entre ${min} et ${max}.`);
  return Math.round(n * 100) / 100;
}
function wholeCount(value, name) {
  const n = finiteNumber(value, name, 0, 1_000_000);
  if (!Number.isInteger(n)) throw bad(`${name} doit être un nombre entier.`);
  return n;
}

router.get("/monthly", (_req, res) => {
  res.json(db.prepare("SELECT month,powerConsumption,powerFactor,spareConsumption,minorInjury,seriousInjury,fatality,notes,updatedBy,updatedAt FROM monthly_kpis ORDER BY month").all());
});

router.put("/monthly/:month", (req, res, next) => {
  try {
    if (!WRITERS.includes(req.user.role) || !hasPerm(req.user, "kpi_edit")) throw forbidden("La saisie des KPI est réservée aux responsables autorisés.");
    const month = monthOrThrow(req.params.month);
    const body = req.body || {};
    const values = {
      powerConsumption: finiteNumber(body.powerConsumption, "Consommation électrique"),
      powerFactor: finiteNumber(body.powerFactor, "Facteur de puissance", 0, 1),
      spareConsumption: finiteNumber(body.spareConsumption, "Consommation de pièces"),
      minorInjury: wholeCount(body.minorInjury, "Blessures mineures"),
      seriousInjury: wholeCount(body.seriousInjury, "Blessures graves"),
      fatality: wholeCount(body.fatality, "Décès"),
      notes: clean(body.notes).slice(0, 1000),
    };
    const updatedAt = nowIso();
    db.prepare(`INSERT INTO monthly_kpis(month,powerConsumption,powerFactor,spareConsumption,minorInjury,seriousInjury,fatality,notes,updatedBy,updatedAt)
      VALUES(?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(month) DO UPDATE SET powerConsumption=excluded.powerConsumption,powerFactor=excluded.powerFactor,
      spareConsumption=excluded.spareConsumption,minorInjury=excluded.minorInjury,seriousInjury=excluded.seriousInjury,
      fatality=excluded.fatality,notes=excluded.notes,updatedBy=excluded.updatedBy,updatedAt=excluded.updatedAt`)
      .run(month, values.powerConsumption, values.powerFactor, values.spareConsumption, values.minorInjury,
        values.seriousInjury, values.fatality, values.notes, req.user.id, updatedAt);
    audit({ actor: req.user, action: "monthly_kpis_upserted", entity: "monthly_kpis", entityId: month, detail: JSON.stringify(values), req });
    res.json(db.prepare("SELECT month,powerConsumption,powerFactor,spareConsumption,minorInjury,seriousInjury,fatality,notes,updatedBy,updatedAt FROM monthly_kpis WHERE month=?").get(month));
  } catch (error) { next(error); }
});

export default router;
