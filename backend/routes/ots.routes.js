// =====================================================================
// Routes ordres de travail — workflow industriel en 7 étapes, checklist
// opératoire, analyse « 5 Pourquoi », double signature, chronomètre,
// coûts pièces, réouverture, commentaires et historique.
// =====================================================================
import express from "express";
import crypto from "node:crypto";
import { db, shape, audit, notify, notifyRole, nowIso } from "../db.js";
import { authenticate, requireModule, hasPerm } from "../auth.js";
import { clean, str, oneOf, pick, int, date, isDate, array, bad, conflict, notFound, forbidden } from "../validate.js";

const router = express.Router();
router.use(authenticate, requireModule("ot"));

/* ----------------------------- Vocabulaire ----------------------------- */

const TYPES = [
  "preventif", "correctif", "curatif", "predictif", "inspection", "calibration",
  "amelioration", "modification", "securite", "environnement", "projet", "urgent",
];
const SEQUENCE = ["demande", "validation", "planification", "assignation", "execution", "controle", "cloture"];
const STATUS = [...SEQUENCE, "attente_pieces"];
const LEGACY_STATUS = { cree: "demande", planifie: "planification", en_cours: "execution", termine: "controle" };
const PRIORITIES = ["normale", "haute", "critique"];
const PHASES = ["avant", "pendant", "apres"];
const MANAGERS = ["gestionnaire", "manager", "deputy", "assistant", "superviseur"];
const STAGE_LABEL = {
  demande: "Demande", validation: "Validation", planification: "Planification",
  assignation: "Assignation", execution: "Exécution", controle: "Contrôle qualité",
  attente_pieces: "Attente pièces", cloture: "Clôture",
};

const normStatus = (v) => {
  const s = clean(v);
  return LEGACY_STATUS[s] || s;
};
const nextOf = (status) => {
  const i = SEQUENCE.indexOf(status);
  return i >= 0 && i < SEQUENCE.length - 1 ? SEQUENCE[i + 1] : null;
};

/* ------------------------------ Périmètre ------------------------------ */

/** Un technicien n'accède qu'à ses propres OT ; le reste du département sinon. */
function scopeFilter(user) {
  if (user.role === "gestionnaire") return { sql: "1=1", params: [] };
  if (user.role === "technicien") return { sql: "(technicianId=? OR dept=?)", params: [user.id, user.dept] };
  if (user.role === "ingenieur") return { sql: "1=1", params: [] };
  return { sql: "dept=?", params: [user.dept] };
}

function assertDeptAccess(user, row) {
  if (user.role === "gestionnaire" || user.role === "ingenieur") return;
  if (user.dept && row.dept !== user.dept) throw forbidden("OT hors de votre département.");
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

function notifyDeptManagers(dept, payload) {
  const users = db
    .prepare("SELECT id FROM users WHERE actif=1 AND dept=? AND role IN ('manager','deputy','assistant','superviseur')")
    .all(dept);
  for (const u of users) notify({ userId: u.id, ...payload });
}

/* --------------------------- Nettoyage des champs ----------------------- */

/** Checklist : accepte du texte simple ou des objets {phase,label,checked}. */
function normTasks(value) {
  return array(value, { max: 40, name: "tâches" })
    .map((t) => {
      if (typeof t === "string") return { phase: "pendant", label: clean(t).slice(0, 200), checked: false };
      if (t && typeof t === "object") {
        return {
          phase: PHASES.includes(t.phase) ? t.phase : "pendant",
          label: clean(t.label).slice(0, 200),
          checked: !!t.checked,
        };
      }
      return { phase: "pendant", label: "", checked: false };
    })
    .filter((t) => t.label);
}

const safeNum = (v) => (Number.isFinite(Number(v)) ? Math.max(0, Number(v)) : 0);

/** Pièces consommées sur l'OT (rattachées au coût). */
function normParts(value) {
  return array(value, { max: 60, name: "pièces" }).map((p) => {
    const qty = safeNum(p?.qty);
    const unitPrice = safeNum(p?.unitPrice);
    return {
      ref: clean(p?.ref).slice(0, 40),
      name: clean(p?.name).slice(0, 160),
      qty,
      unitPrice,
      totalPrice: p?.totalPrice !== undefined ? safeNum(p.totalPrice) : Math.round(qty * unitPrice * 100) / 100,
    };
  });
}

/** Rapport technique : 5 Pourquoi + cause + remède (+ symptôme éventuel). */
function normRca(value) {
  if (!value || typeof value !== "object") return null;
  const out = {};
  for (const k of ["symptom", "why1", "why2", "why3", "why4", "why5", "cause", "remedy"]) {
    out[k] = clean(value[k]).slice(0, 600);
  }
  if (!out.cause) out.cause = out.why5 || out.why1;
  return Object.values(out).some(Boolean) ? out : null;
}

function normSignature(value, name) {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;
  const v = String(value);
  if (!v.startsWith("data:image/") || v.length > 400_000) throw bad(`Signature « ${name} » invalide ou trop volumineuse.`);
  return v;
}

function normImages(value) {
  return array(value, { max: 2, name: "photos du rapport" }).map((image) => {
    const data = String(image || "");
    if (!data.startsWith("data:image/") || data.length > 400_000) {
      throw bad("Chaque photo doit être une image valide de 400 Ko maximum.");
    }
    return data;
  });
}

/* ----------------------------- Règles de workflow ----------------------- */

/**
 * Vérifie qu'un changement d'étape est autorisé pour cet utilisateur.
 * Retourne "reopen" si c'est une réouverture, sinon "step".
 */
function assertTransition(row, target, user, signatures) {
  const from = row.status;
  const isManager = MANAGERS.includes(user.role);
  const isAssignedTech = user.role === "technicien" && row.technicianId === user.id;
  const canExecute = isManager || (isAssignedTech && hasPerm(user, "ot_execute"));

  if (from === "cloture") {
    if (target !== "execution") throw bad("OT clôturé : seule la réouverture (retour à l'exécution) est possible.");
    if (!isManager) throw forbidden("La réouverture d'un OT est réservée aux responsables.");
    return "reopen";
  }

  if ((from === "execution" && target === "attente_pieces") || (from === "attente_pieces" && target === "execution")) {
    if (!canExecute) throw forbidden("Changement d'étape non autorisé pour votre rôle.");
    return "step";
  }

  const expected = from === "attente_pieces" ? "execution" : nextOf(from);
  if (target !== expected) {
    throw bad(
      `Transition « ${STAGE_LABEL[from] || from} » → « ${STAGE_LABEL[target] || target} » non autorisée : ` +
        `l'étape suivante attendue est « ${STAGE_LABEL[expected] || "aucune"} ».`
    );
  }

  if (target === "cloture") {
    if (user.role !== "gestionnaire" && !hasPerm(user, "plan_sign")) {
      throw forbidden("Seul le gestionnaire (ou un manager habilité) peut clôturer un OT.");
    }
    if (!signatures.supervisor) {
      throw bad("La signature du superviseur est obligatoire pour clôturer l'OT.");
    }
    return "step";
  }

  // assignation → exécution et exécution → contrôle : le technicien assigné peut avancer
  if (target === "execution" || target === "controle") {
    if (!canExecute) throw forbidden("Seul le technicien assigné ou un responsable peut faire avancer l'exécution.");
    return "step";
  }

  // demande → validation → planification → assignation : responsables uniquement
  if (!isManager) throw forbidden("Cette étape est réservée aux responsables de maintenance.");
  return "step";
}

/* -------------------------------- Lecture ------------------------------- */

router.get("/", (req, res) => {
  const { status, type, dept, zone, mine } = req.query;
  const f = scopeFilter(req.user);
  const clauses = [f.sql];
  const params = [...f.params];
  if (status && STATUS.includes(normStatus(status))) { clauses.push("status=?"); params.push(normStatus(status)); }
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
    assertDeptAccess(req.user, row);
    res.json(shape.ot(row));
  } catch (e) {
    next(e);
  }
});

/* -------------------------------- Création ------------------------------ */

router.post("/", (req, res, next) => {
  try {
    const isManager = MANAGERS.includes(req.user.role);
    const canCreate = isManager || ["ingenieur", "technicien"].includes(req.user.role);
    if (!canCreate) throw forbidden("Votre rôle ne permet pas de créer un OT.");

    const body = pick(req.body, [
      "equipmentTag", "tag", "equipmentName", "dept", "zoneCode", "type", "priority", "description",
      "technicianId", "superviseur", "dueDate", "tasks", "status", "createdOn",
    ]);
    const type = oneOf(body.type || "correctif", TYPES, "type");
    if (type === "urgent" && !hasPerm(req.user, "ot_urgent")) {
      throw forbidden("Déclenchement d'OT urgent non autorisé pour votre rôle.");
    }
    const tag = clean(body.equipmentTag || body.tag);
    const equip = db.prepare("SELECT * FROM equipments WHERE tag=? OR id=?").get(tag, tag);
    if (!equip) throw bad("Équipement introuvable : sélectionnez un tag valide.");

    const dept = equip.subdept;
    if (req.user.role !== "gestionnaire" && req.user.dept && req.user.dept !== dept) {
      throw forbidden("Cet équipement appartient à un autre département.");
    }
    const priority = oneOf(body.priority || "normale", PRIORITIES, "priorité");
    const description = str(body.description, { name: "description", max: 2000 });
    const dueDate = body.dueDate ? date(body.dueDate, { name: "échéance" }) : null;

    // Un technicien ne peut déposer qu'une demande ; un responsable peut planifier directement.
    const requested = normStatus(body.status);
    const status = isManager && requested === "planification" ? "planification" : "demande";
    const createdOn = isManager && isDate(body.createdOn) ? clean(body.createdOn) : new Date().toISOString().slice(0, 10);

    let technicianId = null;
    if (body.technicianId) {
      if (!isManager) throw forbidden("L'attribution d'un technicien est réservée aux responsables.");
      const tech = db.prepare("SELECT * FROM users WHERE id=? AND actif=1").get(clean(body.technicianId));
      if (!tech || tech.role !== "technicien") throw bad("Technicien invalide.");
      technicianId = tech.id;
    }
    const supervisor = db.prepare("SELECT * FROM users WHERE role='superviseur' AND dept=? AND actif=1").get(dept);

    const id = "ot_" + crypto.randomBytes(8).toString("hex");
    const number = nextNumber(dept);
    const history = [{ at: nowIso(), by: req.user.nom, action: "Création de l'OT", status }];
    const ts = nowIso();
    db.prepare(
      `INSERT INTO ots(id,number,equipmentTag,equipmentName,dept,zoneCode,type,status,priority,
        technicianId,superviseur,description,createdOn,dueDate,tasks,partsUsed,comments,history,createdBy,created_at,updated_at)
       VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
    ).run(
      id, number, equip.tag, equip.name, dept, String(equip.zoneId || "").replace(/^z/i, ""), type, status, priority,
      technicianId, supervisor?.nom || clean(body.superviseur).slice(0, 80), description, createdOn, dueDate,
      JSON.stringify(normTasks(body.tasks)),
      JSON.stringify([]), JSON.stringify([]), JSON.stringify(history), req.user.id, ts, ts
    );

    audit({ actor: req.user, action: "ot_created", entity: "ot", entityId: id, detail: `${number} · ${equip.tag} · ${type}`, req });
    if (technicianId) {
      notify({ userId: technicianId, title: `Nouvel OT ${number}`, body: `${equip.name} — ${description.slice(0, 120)}`, level: type === "urgent" ? "danger" : "info", otId: id });
    }
    if (!isManager) {
      notifyDeptManagers(dept, { title: `Nouvelle demande ${number}`, body: `${equip.tag} — ${description.slice(0, 100)}`, level: "info", otId: id });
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

router.put("/:id/report-images", (req, res, next) => {
  try {
    const row = db.prepare("SELECT * FROM ots WHERE id=?").get(req.params.id);
    if (!row) throw notFound("OT introuvable.");
    assertDeptAccess(req.user, row);
    const isManager = MANAGERS.includes(req.user.role);
    const isAssignedTech = req.user.role === "technicien" && row.technicianId === req.user.id;
    if (!isManager && !isAssignedTech) throw forbidden("Seul le technicien assigné ou un responsable peut joindre des photos.");
    const images = normImages(req.body?.images);
    db.prepare("UPDATE ots SET reportImages=?,updated_at=? WHERE id=?")
      .run(JSON.stringify(images), nowIso(), row.id);
    audit({ actor: req.user, action: "ot_report_images_updated", entity: "ot", entityId: row.id, detail: row.number, req });
    res.json(shape.ot(db.prepare("SELECT * FROM ots WHERE id=?").get(row.id)));
  } catch (e) {
    next(e);
  }
});

/* ------------------------------- Modification --------------------------- */

router.put("/:id", (req, res, next) => {
  try {
    const row = db.prepare("SELECT * FROM ots WHERE id=?").get(req.params.id);
    if (!row) throw notFound("OT introuvable.");
    assertDeptAccess(req.user, row);

    const ot = shape.ot(row);
    const isManager = MANAGERS.includes(req.user.role);
    const isAssignedTech = req.user.role === "technicien" && row.technicianId === req.user.id;
    if (!isManager && !isAssignedTech) throw forbidden("Vous ne pouvez pas modifier cet OT.");

    const body = pick(req.body, [
      "type", "priority", "description", "technicianId", "superviseur", "dueDate", "tasks", "status",
      "rca", "partsUsed", "durationMinutes", "signature_tech", "signature_supervisor", "loto",
    ]);
    const targetStatus = body.status !== undefined ? normStatus(body.status) : row.status;
    if (targetStatus !== row.status && !STATUS.includes(targetStatus)) {
      throw bad(`Statut « ${targetStatus} » invalide. Valeurs acceptées : ${STATUS.join(", ")}.`);
    }
    if (row.status === "cloture" && targetStatus === "cloture") throw bad("OT clôturé : plus aucune modification possible.");

    // Champs réservés aux responsables : modifiables seulement s'ils changent réellement.
    const sameOrNull = (a, b) => (clean(a) || null) === (clean(b) || null);
    const restrictedChanged =
      (body.type !== undefined && clean(body.type) !== row.type) ||
      (body.priority !== undefined && clean(body.priority) !== row.priority) ||
      (body.description !== undefined && clean(body.description) !== clean(row.description)) ||
      (body.dueDate !== undefined && !sameOrNull(body.dueDate, row.dueDate)) ||
      (body.superviseur !== undefined && clean(body.superviseur) !== clean(row.superviseur)) ||
      (body.technicianId !== undefined && !sameOrNull(body.technicianId, row.technicianId));
    if (restrictedChanged && !isManager) {
      throw forbidden("Type, priorité, description, échéance et attribution sont réservés aux responsables.");
    }

    const history = [...ot.history];
    const ts = nowIso();

    // Signatures
    const sigTech = normSignature(body.signature_tech, "technicien");
    const sigSup = normSignature(body.signature_supervisor, "superviseur");
    let signatureTech = sigTech !== undefined ? sigTech : row.signature_tech;
    let signatureSupervisor = sigSup !== undefined ? sigSup : row.signature_supervisor;

    // Changement d'étape
    let status = row.status;
    let closedAt = row.closedAt;
    let closedBy = row.closedBy;
    let reopenedAt = row.reopenedAt;
    let closing = false;
    if (targetStatus !== row.status) {
      const kind = assertTransition(row, targetStatus, req.user, { supervisor: signatureSupervisor });
      status = targetStatus;
      if (kind === "reopen") {
        reopenedAt = ts;
        closedAt = null;
        closedBy = null;
        signatureTech = null;
        signatureSupervisor = null;
        history.push({ at: ts, by: req.user.nom, action: "Réouverture de l'OT (retour à l'exécution)", status });
      } else {
        history.push({ at: ts, by: req.user.nom, action: `Étape : ${STAGE_LABEL[status] || status}`, status });
        if (status === "cloture") {
          closing = true;
          closedAt = ts;
          closedBy = req.user.nom;
        }
      }
    }

    // Attribution
    let technicianId = row.technicianId;
    if (body.technicianId !== undefined && !sameOrNull(body.technicianId, row.technicianId)) {
      if (!hasPerm(req.user, "ot_assign") && req.user.role !== "gestionnaire") {
        throw forbidden("Attribution d'OT non autorisée pour votre rôle.");
      }
      if (clean(body.technicianId)) {
        const tech = db.prepare("SELECT * FROM users WHERE id=? AND actif=1").get(clean(body.technicianId));
        if (!tech || tech.role !== "technicien") throw bad("Technicien invalide.");
        technicianId = tech.id;
        history.push({ at: ts, by: req.user.nom, action: `Attribué à ${tech.nom}`, status });
        notify({ userId: tech.id, title: `OT ${row.number} attribué`, body: (row.description || "").slice(0, 120), level: "info", otId: row.id });
      } else {
        technicianId = null;
        history.push({ at: ts, by: req.user.nom, action: "Attribution retirée", status });
      }
    }

    // Rapport 5 Pourquoi
    let rcaJson = row.rcaJson;
    let rcaSymptom = row.rcaSymptom;
    let rcaCause = row.rcaCause;
    let rcaRemedy = row.rcaRemedy;
    const rca = body.rca ? normRca(body.rca) : null;
    if (rca && JSON.stringify(rca) !== JSON.stringify(ot.rca)) {
      rcaJson = JSON.stringify(rca);
      rcaSymptom = rca.symptom || rcaSymptom;
      rcaCause = rca.cause;
      rcaRemedy = rca.remedy;
      history.push({ at: ts, by: req.user.nom, action: "Rapport 5 Pourquoi enregistré", status });
    }

    const newTasks = body.tasks !== undefined ? normTasks(body.tasks) : null;
    const newParts = body.partsUsed !== undefined ? normParts(body.partsUsed) : null;

    db.prepare(
      `UPDATE ots SET type=?,priority=?,description=?,technicianId=?,superviseur=?,dueDate=?,tasks=?,partsUsed=?,
        status=?,rcaSymptom=?,rcaCause=?,rcaRemedy=?,rcaJson=?,history=?,durationMinutes=?,loto=?,
        signature_tech=?,signature_supervisor=?,closedAt=?,closedBy=?,reopenedAt=?,updated_at=? WHERE id=?`
    ).run(
      body.type !== undefined ? oneOf(body.type, TYPES, "type") : row.type,
      body.priority !== undefined ? oneOf(body.priority, PRIORITIES, "priorité") : row.priority,
      body.description !== undefined ? str(body.description, { name: "description", max: 2000 }) : row.description,
      technicianId,
      body.superviseur !== undefined ? clean(body.superviseur).slice(0, 80) : row.superviseur,
      body.dueDate !== undefined ? (body.dueDate ? date(body.dueDate, { name: "échéance" }) : null) : row.dueDate,
      newTasks ? JSON.stringify(newTasks) : row.tasks,
      newParts ? JSON.stringify(newParts) : row.partsUsed,
      status, rcaSymptom, rcaCause, rcaRemedy, rcaJson,
      JSON.stringify(history.slice(-200)),
      body.durationMinutes !== undefined
        ? int(body.durationMinutes, { name: "durée", min: 0, max: 1_000_000, fallback: row.durationMinutes || 0 })
        : row.durationMinutes || 0,
      body.loto !== undefined ? (body.loto ? 1 : 0) : row.loto || 0,
      signatureTech, signatureSupervisor, closedAt, closedBy, reopenedAt, ts, row.id
    );

    if (technicianId !== row.technicianId) {
      db.prepare("UPDATE plan_tasks SET technicianId=? WHERE otId=?").run(technicianId, row.id);
    }
    if (closing) {
      db.prepare("UPDATE plan_tasks SET status='realise' WHERE otId=? AND status='attribue'").run(row.id);
    }

    if (status !== row.status) {
      if (status === "validation") {
        notifyDeptManagers(row.dept, { title: `OT ${row.number} à valider`, body: `${row.equipmentTag} — étape Validation`, level: "info", otId: row.id });
      }
      if (status === "controle") {
        notifyDeptManagers(row.dept, { title: `OT ${row.number} à contrôler`, body: `${row.equipmentTag} — contrôle qualité demandé`, level: "info", otId: row.id });
      }
      if (status === "assignation" && technicianId) {
        notify({ userId: technicianId, title: `OT ${row.number} assigné`, body: `${row.equipmentTag}`, level: "info", otId: row.id });
      }
    }
    if (closing) {
      notifyRole(["gestionnaire", "manager"], { title: `OT ${row.number} clôturé`, body: `${row.equipmentTag} — rapport validé`, level: "success", otId: row.id });
    }
    audit({
      actor: req.user, action: "ot_updated", entity: "ot", entityId: row.id,
      detail: `${row.number} · étape ${status}`, req,
    });
    res.json(shape.ot(db.prepare("SELECT * FROM ots WHERE id=?").get(row.id)));
  } catch (e) {
    next(e);
  }
});

/** Étape suivante du workflow (même règles que la modification de statut). */
router.post("/:id/advance", (req, res, next) => {
  try {
    const row = db.prepare("SELECT * FROM ots WHERE id=?").get(req.params.id);
    if (!row) throw notFound("OT introuvable.");
    assertDeptAccess(req.user, row);
    const target = row.status === "attente_pieces" ? "execution" : nextOf(row.status);
    if (!target) throw bad("OT déjà clôturé.");
    assertTransition(row, target, req.user, { supervisor: row.signature_supervisor });
    const history = [...shape.ot(row).history, { at: nowIso(), by: req.user.nom, action: `Étape : ${STAGE_LABEL[target] || target}`, status: target }];
    const closing = target === "cloture";
    db.prepare("UPDATE ots SET status=?, history=?, closedAt=?, closedBy=?, updated_at=? WHERE id=?").run(
      target, JSON.stringify(history.slice(-200)), closing ? nowIso() : row.closedAt, closing ? req.user.nom : row.closedBy, nowIso(), row.id
    );
    if (closing) {
      db.prepare("UPDATE plan_tasks SET status='realise' WHERE otId=? AND status='attribue'").run(row.id);
    }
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
    if (["execution", "controle", "attente_pieces", "cloture"].includes(row.status)) {
      throw bad("Impossible de supprimer un OT engagé ou clôturé.");
    }
    db.prepare("DELETE FROM ots WHERE id=?").run(row.id);
    audit({ actor: req.user, action: "ot_deleted", entity: "ot", entityId: row.id, detail: row.number, req });
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

export default router;
