// =====================================================================
// Routes analytiques — KPIs calculés côté serveur (MTBF, MTTR,
// disponibilité), Pareto des causes, charge, récurrences, recommandations.
// =====================================================================
import express from "express";
import { db, shape } from "../db.js";
import { authenticate } from "../auth.js";

const router = express.Router();
router.use(authenticate);

const dayMs = 86_400_000;
const daysAgo = (n) => new Date(Date.now() - n * dayMs).toISOString().slice(0, 10);

function scopedOts(user, { dept } = {}) {
  let rows = db.prepare("SELECT * FROM ots ORDER BY createdOn DESC").all().map(shape.ot);
  if (user.role === "gestionnaire" || user.role === "ingenieur") {
    if (dept && ["electrique", "mecanique"].includes(dept)) rows = rows.filter((o) => o.dept === dept);
  } else if (user.role === "technicien") {
    rows = rows.filter((o) => o.dept === user.dept);
  } else {
    rows = rows.filter((o) => o.dept === user.dept);
  }
  return rows;
}

/* ------------------------------- Dashboard ------------------------------- */
router.get("/dashboard", (req, res) => {
  const period = Math.min(365, Math.max(7, Number(req.query.days) || 90));
  const ots = scopedOts(req.user, { dept: req.query.dept });
  const equipments = db.prepare("SELECT * FROM equipments").all().map(shape.equipment);

  const from = daysAgo(period);
  const windowOts = ots.filter((o) => o.createdOn >= from);
  const closed = windowOts.filter((o) => o.status === "cloture" || o.status === "termine");
  const corrective = windowOts.filter((o) => o.type !== "preventif");
  const preventive = windowOts.filter((o) => o.type === "preventif");
  const open = ots.filter((o) => !["cloture"].includes(o.status));
  const overdue = open.filter((o) => o.dueDate && o.dueDate < new Date().toISOString().slice(0, 10));

  // MTTR : durée moyenne de réparation des OT correctifs clôturés
  const durations = closed
    .filter((o) => o.closedAt)
    .map((o) => (Date.parse(o.closedAt) - Date.parse(`${o.createdOn}T08:00:00Z`)) / 3_600_000)
    .filter((h) => Number.isFinite(h) && h > 0 && h < 24 * 90);
  const mttrHours = durations.length ? durations.reduce((a, b) => a + b, 0) / durations.length : 0;

  // MTBF : période / nombre de pannes (OT correctifs + urgents)
  const failures = corrective.length;
  const mtbfHours = failures > 0 ? (period * 24) / failures : period * 24;

  // Disponibilité théorique
  const totalHours = Math.max(1, equipments.length * period * 24);
  const downtime = durations.reduce((a, b) => a + b, 0);
  const availability = Math.max(0, Math.min(100, ((totalHours - downtime) / totalHours) * 100));

  const byZone = {};
  for (const o of windowOts) {
    byZone[o.zoneCode] = byZone[o.zoneCode] || { zone: o.zoneCode, total: 0, correctif: 0, preventif: 0, urgent: 0 };
    byZone[o.zoneCode].total++;
    byZone[o.zoneCode][o.type] = (byZone[o.zoneCode][o.type] || 0) + 1;
  }

  const paretoMap = new Map();
  for (const o of closed) {
    const cause = (o.rca?.cause || "Cause non renseignée").slice(0, 60);
    paretoMap.set(cause, (paretoMap.get(cause) || 0) + 1);
  }
  const pareto = [...paretoMap.entries()]
    .map(([cause, count]) => ({ cause, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  const monthly = {};
  for (const o of windowOts) {
    const m = (o.createdOn || "").slice(0, 7);
    if (!m) continue;
    monthly[m] = monthly[m] || { month: m, preventif: 0, correctif: 0, urgent: 0, total: 0 };
    monthly[m][o.type] = (monthly[m][o.type] || 0) + 1;
    monthly[m].total++;
  }

  const byDept = {};
  for (const o of windowOts) {
    byDept[o.dept] = byDept[o.dept] || { dept: o.dept, total: 0, mttr: 0, closed: 0 };
    byDept[o.dept].total++;
    if (closed.find((c) => c.id === o.id)) byDept[o.dept].closed++;
  }

  res.json({
    generatedAt: new Date().toISOString(),
    period,
    kpis: {
      totalOts: windowOts.length,
      openOts: open.length,
      overdueOts: overdue.length,
      closedOts: closed.length,
      preventiveRatio: windowOts.length ? Math.round((preventive.length / windowOts.length) * 100) : 0,
      mttrHours: Math.round(mttrHours * 10) / 10,
      mtbfHours: Math.round(mtbfHours * 10) / 10,
      availability: Math.round(availability * 10) / 10,
      equipments: equipments.length,
      criticalEquipments: equipments.filter((e) => e.criticality === "critique").length,
      failures,
    },
    byZone: Object.values(byZone).sort((a, b) => a.zone.localeCompare(b.zone)),
    byDept: Object.values(byDept),
    monthly: Object.values(monthly).sort((a, b) => a.month.localeCompare(b.month)),
    pareto,
  });
});

/* ------------------------------- Rapports -------------------------------- */
router.get("/reports", (req, res) => {
  const days = Math.min(365, Math.max(7, Number(req.query.days) || 30));
  const from = daysAgo(days);
  const ots = scopedOts(req.user, { dept: req.query.dept }).filter((o) => o.createdOn >= from);
  const users = db.prepare("SELECT * FROM users").all().map((u) => shape.user(u));

  const byStatus = {};
  const byType = {};
  const byTechnician = {};
  for (const o of ots) {
    byStatus[o.status] = (byStatus[o.status] || 0) + 1;
    byType[o.type] = (byType[o.type] || 0) + 1;
    if (o.technicianId) {
      byTechnician[o.technicianId] = byTechnician[o.technicianId] || { id: o.technicianId, total: 0, closed: 0 };
      byTechnician[o.technicianId].total++;
      if (o.status === "cloture" || o.status === "termine") byTechnician[o.technicianId].closed++;
    }
  }
  res.json({
    from, to: new Date().toISOString().slice(0, 10), days,
    total: ots.length,
    byStatus, byType,
    technicians: Object.values(byTechnician).map((t) => ({ ...t, nom: users.find((u) => u.id === t.id)?.nom || "—" })),
    ots,
  });
});

/* ------------------------- Historique / récurrences ---------------------- */
router.get("/history/:tag", (req, res) => {
  const rows = db.prepare("SELECT * FROM ots WHERE equipmentTag=? ORDER BY createdOn DESC").all(req.params.tag).map(shape.ot);
  res.json(rows);
});

router.get("/recurring", (req, res) => {
  const minCount = Math.max(2, Number(req.query.min) || 2);
  const days = Math.max(7, Number(req.query.days) || 30);
  const from = daysAgo(days);
  const rows = db.prepare("SELECT * FROM ots WHERE createdOn >= ?").all(from).map(shape.ot);
  const grouped = new Map();
  for (const o of rows) {
    if (o.type === "preventif") continue;
    const g = grouped.get(o.equipmentTag) || { tag: o.equipmentTag, name: o.equipmentName, count: 0, last: o.createdOn, ots: [] };
    g.count++;
    if (o.createdOn > g.last) g.last = o.createdOn;
    g.ots.push({ number: o.number, createdOn: o.createdOn, cause: o.rca?.cause || null, type: o.type });
    grouped.set(o.equipmentTag, g);
  }
  const recurring = [...grouped.values()].filter((g) => g.count >= minCount).sort((a, b) => b.count - a.count);
  res.json({ windowDays: days, threshold: minCount, recurring });
});

/* ----------------------------- Recommandations --------------------------- */
router.get("/recommendations", (req, res) => {
  const ots = db.prepare("SELECT * FROM ots ORDER BY createdOn DESC").all().map(shape.ot);
  const equipments = db.prepare("SELECT * FROM equipments").all().map(shape.equipment);
  const today = new Date().toISOString().slice(0, 10);
  const out = [];

  // 1) Préventifs en retard ou à échéance proche
  for (const o of ots) {
    if (o.type !== "preventif") continue;
    if (["cloture", "termine"].includes(o.status)) continue;
    if (o.dueDate && o.dueDate <= today) {
      out.push({
        id: `late-${o.id}`, source: "preventif", priority: "haute", equipmentTag: o.equipmentTag,
        title: `Préventif en retard : ${o.equipmentName}`,
        detail: `OT ${o.number} échéance ${o.dueDate} — statut ${o.status}`,
        action: "Reprogrammer ou exécuter l'OT",
      });
    }
  }

  // 2) Pannes récurrentes (>= 2 correctifs sur 60 jours)
  const from = daysAgo(60);
  const grouped = new Map();
  for (const o of ots.filter((x) => x.createdOn >= from && x.type !== "preventif")) {
    grouped.set(o.equipmentTag, (grouped.get(o.equipmentTag) || 0) + 1);
  }
  for (const [tag, count] of grouped) {
    if (count < 2) continue;
    const eq = equipments.find((e) => e.tag === tag);
    out.push({
      id: `rec-${tag}`, source: "recurrence", priority: count >= 3 ? "critique" : "haute",
      equipmentTag: tag, title: `Panne récurrente : ${eq?.name || tag}`,
      detail: `${count} interventions correctives en 60 jours — analyse causale recommandée.`,
      action: "Lancer une analyse RCA et envisager un plan préventif dédié",
    });
  }

  // 3) Équipements critiques sans préventif récent
  for (const e of equipments.filter((x) => x.criticality === "critique")) {
    const lastPm = ots.find((o) => o.equipmentTag === e.tag && o.type === "preventif");
    if (!lastPm || lastPm.createdOn < daysAgo(90)) {
      out.push({
        id: `pm-${e.tag}`, source: "ingenieur", priority: "moyenne", equipmentTag: e.tag,
        title: `Aucun préventif récent : ${e.name}`,
        detail: `Équipement critique ${e.tag} — dernier préventif : ${lastPm?.createdOn || "aucun"}.`,
        action: "Créer un plan préventif trimestriel",
      });
    }
  }

  const order = { critique: 0, haute: 1, moyenne: 2, basse: 3 };
  out.sort((a, b) => (order[a.priority] ?? 9) - (order[b.priority] ?? 9));
  res.json({ count: out.length, recommendations: out.slice(0, 60) });
});

/* ------------------------------- Charge --------------------------------- */
router.get("/workload", (req, res) => {
  const techs = db.prepare("SELECT * FROM users WHERE role='technicien' AND actif=1").all().map((u) => shape.user(u));
  const ots = db.prepare("SELECT * FROM ots WHERE status NOT IN ('cloture')").all().map(shape.ot);
  const load = techs.map((t) => {
    const mine = ots.filter((o) => o.technicianId === t.id);
    const critical = mine.filter((o) => o.priority === "critique").length;
    const hours = mine.reduce((a, o) => a + (o.type === "urgent" ? 8 : o.type === "correctif" ? 5 : 3), 0);
    const capacity = 40;
    return {
      id: t.id, nom: t.nom, dept: t.dept, zone: t.zone,
      openOts: mine.length, critical, hours,
      capacity, percent: Math.min(150, Math.round((hours / capacity) * 100)),
      state: hours > capacity ? "overload" : hours >= capacity * 0.6 ? "normal" : "under",
    };
  }).sort((a, b) => b.percent - a.percent);
  res.json(load);
});

/* -------------------------------- Carte --------------------------------- */
router.get("/map", (req, res) => {
  const equipments = db.prepare("SELECT * FROM equipments").all().map(shape.equipment);
  const ots = db.prepare("SELECT * FROM ots WHERE status NOT IN ('cloture','termine')").all().map(shape.ot);
  const zones = {};
  for (const e of equipments) {
    zones[e.zoneId] = zones[e.zoneId] || { zone: e.zoneId, equipments: 0, critical: 0, openOts: 0 };
    zones[e.zoneId].equipments++;
    if (e.criticality === "critique") zones[e.zoneId].critical++;
  }
  for (const o of ots) if (zones[o.zoneCode]) zones[o.zoneCode].openOts++;
  res.json(Object.values(zones).sort((a, b) => a.zone.localeCompare(b.zone)));
});

/* ------------------------------- Journal -------------------------------- */
router.get("/audit", (req, res) => {
  if (req.user.role !== "gestionnaire") return res.status(403).json({ error: "Journal d'audit réservé au gestionnaire." });
  const limit = Math.min(500, Math.max(10, Number(req.query.limit) || 120));
  const rows = db.prepare("SELECT * FROM audit_log ORDER BY ts DESC LIMIT ?").all(limit);
  res.json(rows.map((r) => ({
    id: r.id, ts: r.ts, actor: r.actorNom || "système", action: r.action,
    entity: r.entity, entityId: r.entityId, detail: r.detail, ip: r.ip,
  })));
});

export default router;
