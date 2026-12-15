// KPI mensuels et indicateurs préventifs calculés depuis les tâches réellement planifiées.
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
function optionalNumber(value, name, min, max) {
  if (value === "" || value === null || value === undefined) return null;
  return finiteNumber(value, name, min, max);
}
function monthlyRows() {
  const pm = new Map(db.prepare(`SELECT substr(date,1,7) AS month,COUNT(*) AS planned,
    SUM(CASE WHEN status='realise' THEN 1 ELSE 0 END) AS completed
    FROM plan_tasks WHERE type='preventif' GROUP BY substr(date,1,7)`).all()
    .map(row => [row.month, row]));
  const pmSheets = db.prepare(`SELECT substr(dueDate,1,7) AS month,COUNT(*) AS planned,
    SUM(CASE WHEN status='terminee' THEN 1 ELSE 0 END) AS completed
    FROM pm_sheets WHERE status<>'annulee' GROUP BY substr(dueDate,1,7)`).all();
  for (const row of pmSheets) pm.set(row.month,row);
  return db.prepare(`SELECT month,powerConsumption,powerConsumptionMW,powerFactor,spareConsumption,
    spareConsumptionPerClicker,clinkerProductionTonnes,plantAvailability,minorInjury,seriousInjury,fatality,notes,updatedBy,updatedAt
    FROM monthly_kpis ORDER BY month`).all().map(row => {
      const plan = pm.get(row.month) || { planned: 0, completed: 0 };
      return {
        ...row,
        spareCostPerClinker: Number(row.clinkerProductionTonnes) > 0
          ? Math.round(Number(row.spareConsumption || 0) / Number(row.clinkerProductionTonnes) * 10000) / 10000 : null,
        preventivePlanned: Number(plan.planned || 0),
        preventiveCompleted: Number(plan.completed || 0),
        preventivePMRate: Number(plan.planned || 0) > 0
          ? Math.round(Number(plan.completed || 0) / Number(plan.planned) * 10000) / 100 : null,
      };
    });
}

router.get("/monthly", (_req, res) => res.json(monthlyRows()));

router.put("/monthly/:month", (req, res, next) => {
  try {
    if (!WRITERS.includes(req.user.role) || !hasPerm(req.user, "kpi_edit")) throw forbidden("La saisie des KPI est réservée aux responsables autorisés.");
    const month = monthOrThrow(req.params.month);
    const body = req.body || {};
    const values = {
      // legacy kWh kept read-only for older rows; new reporting is explicitly in MW.
      powerConsumption: body.powerConsumption === undefined
        ? (db.prepare("SELECT powerConsumption FROM monthly_kpis WHERE month=?").get(month)?.powerConsumption ?? 0)
        : finiteNumber(body.powerConsumption, "Ancienne consommation électrique"),
      powerConsumptionMW: optionalNumber(body.powerConsumptionMW, "Power consumption (MW)", 0, 100_000),
      powerFactor: finiteNumber(body.powerFactor, "Facteur de puissance", 0, 1),
      spareConsumption: finiteNumber(body.spareConsumption, "Consommation totale de pièces (USD)"),
      spareConsumptionPerClicker: optionalNumber(body.spareConsumptionPerClicker, "Consommation pièces (USD/CLICKER)", 0, 100_000),
      clinkerProductionTonnes: finiteNumber(body.clinkerProductionTonnes, "Production clinker (tonnes)"),
      plantAvailability: optionalNumber(body.plantAvailability, "Disponibilité usine (%)", 0, 100),
      minorInjury: Math.round(finiteNumber(body.minorInjury, "Blessures mineures", 0, 1_000_000)),
      seriousInjury: Math.round(finiteNumber(body.seriousInjury, "Blessures graves", 0, 1_000_000)),
      fatality: Math.round(finiteNumber(body.fatality, "Décès", 0, 1_000_000)),
      notes: clean(body.notes).slice(0, 1000),
    };
    for (const [key, label] of [["minorInjury","Blessures mineures"],["seriousInjury","Blessures graves"],["fatality","Décès"]]) {
      const raw = body[key];
      if (raw !== "" && raw !== null && raw !== undefined && !Number.isInteger(Number(raw))) throw bad(`${label} doit être un nombre entier.`);
    }
    const updatedAt = nowIso();
    db.prepare(`INSERT INTO monthly_kpis(month,powerConsumption,powerConsumptionMW,powerFactor,spareConsumption,
      spareConsumptionPerClicker,clinkerProductionTonnes,plantAvailability,minorInjury,seriousInjury,fatality,notes,updatedBy,updatedAt)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(month) DO UPDATE SET powerConsumption=excluded.powerConsumption,
      powerConsumptionMW=excluded.powerConsumptionMW,powerFactor=excluded.powerFactor,
      spareConsumption=excluded.spareConsumption,spareConsumptionPerClicker=excluded.spareConsumptionPerClicker,
      clinkerProductionTonnes=excluded.clinkerProductionTonnes,
      plantAvailability=excluded.plantAvailability,minorInjury=excluded.minorInjury,
      seriousInjury=excluded.seriousInjury,fatality=excluded.fatality,notes=excluded.notes,
      updatedBy=excluded.updatedBy,updatedAt=excluded.updatedAt`)
      .run(month, values.powerConsumption, values.powerConsumptionMW, values.powerFactor, values.spareConsumption,
        values.spareConsumptionPerClicker, values.clinkerProductionTonnes, values.plantAvailability, values.minorInjury,
        values.seriousInjury, values.fatality, values.notes, req.user.id, updatedAt);
    audit({ actor: req.user, action: "monthly_kpis_upserted", entity: "monthly_kpis", entityId: month, detail: JSON.stringify(values), req });
    res.json(monthlyRows().find(row => row.month === month));
  } catch (error) { next(error); }
});

export default router;
