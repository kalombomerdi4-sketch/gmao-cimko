// =====================================================================
// Couche base de données — SQLite / Turso (libSQL), schéma versionné,
// migrations idempotentes et accès typés.
// =====================================================================
import { openDatabase } from "./sqlite.js";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { config } from "./config.js";
import { hashPassword } from "./password.js";
import {
  SEED_USERS,
  SEED_EQUIPMENTS,
  SEED_OTs,
  SEED_PARTS,
  SEED_PROVIDERS,
  ROLE_MODULES,
  PERMISSION_MATRIX,
} from "./seed.js";

fs.mkdirSync(config.dataDir, { recursive: true });

export const db = openDatabase(path.join(config.dataDir, "gmao.db"));
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");
db.pragma("busy_timeout = 5000");

export const nowIso = () => new Date().toISOString();
export const newId = (prefix = "x") => `${prefix}_${crypto.randomBytes(9).toString("hex")}`;

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  nom TEXT NOT NULL,
  matricule TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL,
  dept TEXT,
  actif INTEGER NOT NULL DEFAULT 1,
  phone TEXT DEFAULT '',
  zone TEXT DEFAULT '',
  avatar TEXT DEFAULT '',
  password_hash TEXT,
  must_change_password INTEGER NOT NULL DEFAULT 1,
  password_updated_at TEXT,
  failed_attempts INTEGER NOT NULL DEFAULT 0,
  locked_until TEXT,
  reset_token_hash TEXT,
  reset_expires TEXT,
  token_version INTEGER NOT NULL DEFAULT 0,
  last_login_at TEXT,
  last_login_ip TEXT,
  created_at TEXT,
  updated_at TEXT,
  created_by TEXT
);
CREATE TABLE IF NOT EXISTS equipments (
  id TEXT PRIMARY KEY,
  tag TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  subdept TEXT NOT NULL,
  zoneId TEXT NOT NULL,
  criticality TEXT DEFAULT 'moyen',
  status TEXT DEFAULT 'en_service',
  manufacturer TEXT DEFAULT '',
  serial TEXT DEFAULT '',
  installDate TEXT,
  location TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  created_at TEXT,
  updated_at TEXT
);
CREATE TABLE IF NOT EXISTS ots (
  id TEXT PRIMARY KEY,
  number TEXT NOT NULL UNIQUE,
  equipmentTag TEXT NOT NULL,
  equipmentName TEXT NOT NULL,
  dept TEXT NOT NULL,
  zoneCode TEXT NOT NULL,
  type TEXT NOT NULL,
  status TEXT NOT NULL,
  priority TEXT NOT NULL,
  technicianId TEXT,
  superviseur TEXT,
  description TEXT,
  createdOn TEXT NOT NULL,
  dueDate TEXT,
  tasks TEXT,
  partsUsed TEXT,
  rcaSymptom TEXT,
  rcaCause TEXT,
  rcaRemedy TEXT,
  comments TEXT,
  history TEXT,
  closedAt TEXT,
  closedBy TEXT,
  signature_tech TEXT,
  createdBy TEXT,
  created_at TEXT,
  updated_at TEXT
);
CREATE TABLE IF NOT EXISTS parts (
  id TEXT PRIMARY KEY,
  ref TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  zone TEXT NOT NULL,
  qty INTEGER NOT NULL DEFAULT 0,
  threshold INTEGER NOT NULL DEFAULT 0,
  supplier TEXT DEFAULT '',
  price REAL NOT NULL DEFAULT 0,
  leadTime INTEGER NOT NULL DEFAULT 14,
  location TEXT DEFAULT '',
  created_at TEXT,
  updated_at TEXT
);
CREATE TABLE IF NOT EXISTS part_movements (
  id TEXT PRIMARY KEY,
  partId TEXT NOT NULL REFERENCES parts(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  qty INTEGER NOT NULL,
  reason TEXT DEFAULT '',
  ot_number TEXT,
  actorId TEXT,
  actorNom TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS providers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  specialty TEXT,
  phone TEXT DEFAULT '',
  email TEXT DEFAULT '',
  contractStart TEXT,
  contractEnd TEXT,
  contractStatus TEXT DEFAULT 'actif',
  contractAmount TEXT,
  rating INTEGER DEFAULT 3,
  documents TEXT,
  notes TEXT DEFAULT '',
  created_at TEXT,
  updated_at TEXT
);
CREATE TABLE IF NOT EXISTS plan_tasks (
  id TEXT PRIMARY KEY,
  otId TEXT,
  date TEXT NOT NULL,
  zoneCode TEXT NOT NULL,
  type TEXT NOT NULL,
  technicianId TEXT,
  title TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'brouillon',
  notes TEXT DEFAULT '',
  createdBy TEXT,
  created_at TEXT
);
CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  userId TEXT,
  title TEXT NOT NULL,
  body TEXT DEFAULT '',
  level TEXT NOT NULL DEFAULT 'info',
  link TEXT,
  otId TEXT,
  readAt TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS audit_log (
  id TEXT PRIMARY KEY,
  ts TEXT NOT NULL,
  actorId TEXT,
  actorNom TEXT,
  action TEXT NOT NULL,
  entity TEXT NOT NULL,
  entityId TEXT,
  detail TEXT,
  ip TEXT,
  ua TEXT
);
CREATE TABLE IF NOT EXISTS app_metadata (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updatedAt TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS refresh_tokens (
  id TEXT PRIMARY KEY,
  userId TEXT NOT NULL,
  tokenHash TEXT NOT NULL UNIQUE,
  family TEXT NOT NULL,
  expiresAt TEXT NOT NULL,
  revokedAt TEXT,
  replacedBy TEXT,
  ip TEXT,
  ua TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS monthly_kpis (
  month TEXT PRIMARY KEY,
  powerConsumption REAL NOT NULL DEFAULT 0,
  powerConsumptionMW REAL,
  powerFactor REAL NOT NULL DEFAULT 0,
  spareConsumption REAL NOT NULL DEFAULT 0,
  spareConsumptionPerClicker REAL,
  clinkerProductionTonnes REAL NOT NULL DEFAULT 0,
  plantAvailability REAL,
  minorInjury INTEGER NOT NULL DEFAULT 0,
  seriousInjury INTEGER NOT NULL DEFAULT 0,
  fatality INTEGER NOT NULL DEFAULT 0,
  notes TEXT DEFAULT '',
  updatedBy TEXT,
  updatedAt TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS pm_sheets (
  id TEXT PRIMARY KEY,
  equipmentTag TEXT NOT NULL,
  areaCode TEXT NOT NULL,
  dept TEXT NOT NULL,
  dueDate TEXT NOT NULL,
  plannedDate TEXT,
  plannedSlotsJson TEXT NOT NULL DEFAULT '[]',
  frequency TEXT NOT NULL DEFAULT 'M',
  sourceSheet TEXT DEFAULT '',
  sourcePage INTEGER,
  checklistJson TEXT NOT NULL DEFAULT '[]',
  readingsJson TEXT NOT NULL DEFAULT '{}',
  remarks TEXT DEFAULT '',
  technicianId TEXT,
  supervisorId TEXT,
  status TEXT NOT NULL DEFAULT 'planifiee',
  technicianSignature TEXT,
  supervisorSignature TEXT,
  submittedAt TEXT,
  approvedBy TEXT,
  approvedAt TEXT,
  createdBy TEXT,
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL,
  reminderDate TEXT,
  UNIQUE(equipmentTag,dueDate)
);
CREATE INDEX IF NOT EXISTS idx_pm_due ON pm_sheets(dueDate,status);
CREATE TABLE IF NOT EXISTS pm_annual_plans (
  equipmentTag TEXT NOT NULL,
  year INTEGER NOT NULL,
  plannedDate TEXT NOT NULL,
  updatedBy TEXT,
  updatedAt TEXT NOT NULL,
  PRIMARY KEY(equipmentTag,year)
);
CREATE TABLE IF NOT EXISTS pm_planning_years (
  year INTEGER PRIMARY KEY,
  dataJson TEXT NOT NULL,
  updatedBy TEXT,
  updatedAt TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_pm_technician ON pm_sheets(technicianId,dueDate);
CREATE INDEX IF NOT EXISTS idx_ots_status ON ots(status);
CREATE INDEX IF NOT EXISTS idx_ots_equipment ON ots(equipmentTag);
CREATE INDEX IF NOT EXISTS idx_ots_created ON ots(createdOn);
CREATE INDEX IF NOT EXISTS idx_audit_ts ON audit_log(ts);
CREATE INDEX IF NOT EXISTS idx_notif_user ON notifications(userId, readAt);
CREATE INDEX IF NOT EXISTS idx_rt_user ON refresh_tokens(userId);
CREATE INDEX IF NOT EXISTS idx_mvt_part ON part_movements(partId);
`);

/* ------------------------------------------------------------------ */
/* Migrations : ajoute les colonnes manquantes sur une base existante  */
/* ------------------------------------------------------------------ */
function ensureColumns(table, columns) {
  const existing = new Set(
    db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name)
  );
  for (const [name, ddl] of Object.entries(columns)) {
    if (!existing.has(name)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${ddl}`);
  }
}

ensureColumns("users", {
  avatar: "TEXT DEFAULT ''",
  password_hash: "TEXT",
  must_change_password: "INTEGER NOT NULL DEFAULT 1",
  password_updated_at: "TEXT",
  failed_attempts: "INTEGER NOT NULL DEFAULT 0",
  locked_until: "TEXT",
  reset_token_hash: "TEXT",
  reset_expires: "TEXT",
  token_version: "INTEGER NOT NULL DEFAULT 0",
  last_login_at: "TEXT",
  last_login_ip: "TEXT",
  created_at: "TEXT",
  updated_at: "TEXT",
  created_by: "TEXT",
});
ensureColumns("equipments", {
  status: "TEXT DEFAULT 'en_service'",
  manufacturer: "TEXT DEFAULT ''",
  serial: "TEXT DEFAULT ''",
  installDate: "TEXT",
  location: "TEXT DEFAULT ''",
  notes: "TEXT DEFAULT ''",
  area: "TEXT DEFAULT ''",
  discipline: "TEXT DEFAULT ''",
  sourceTag: "TEXT DEFAULT ''",
  sourceSheets: "TEXT DEFAULT '[]'",
  pmChecklist: "TEXT DEFAULT '[]'",
  pmSchedule: "TEXT DEFAULT '[]'",
  created_at: "TEXT",
  updated_at: "TEXT",
});
ensureColumns("pm_sheets", {
  plannedDate: "TEXT",
  plannedSlotsJson: "TEXT NOT NULL DEFAULT '[]'",
});
ensureColumns("ots", {
  comments: "TEXT",
  history: "TEXT",
  closedAt: "TEXT",
  closedBy: "TEXT",
  signature_tech: "TEXT",
  createdBy: "TEXT",
  created_at: "TEXT",
  updated_at: "TEXT",
  // Workflow industriel en 7 étapes : signature superviseur, chronomètre,
  // réouverture, rapport « 5 Pourquoi » complet, consignation LOTO.
  signature_supervisor: "TEXT",
  signatureTechBy: "TEXT",
  signatureTechAt: "TEXT",
  signatureSupervisorBy: "TEXT",
  signatureSupervisorAt: "TEXT",
  deputyApprovedBy: "TEXT",
  deputyApprovedAt: "TEXT",
  supervisorApprovedBy: "TEXT",
  supervisorApprovedAt: "TEXT",
  reminderDate: "TEXT",
  workOrderJson: "TEXT",
  durationMinutes: "INTEGER NOT NULL DEFAULT 0",
  durationSeconds: "INTEGER NOT NULL DEFAULT 0",
  timerStartedAt: "TEXT",
  reopenedAt: "TEXT",
  rcaJson: "TEXT",
  reportImages: "TEXT",
  loto: "INTEGER NOT NULL DEFAULT 0",
});
db.exec("UPDATE ots SET durationSeconds=durationMinutes*60 WHERE durationSeconds=0 AND durationMinutes>0");
ensureColumns("plan_tasks", {
  dept: "TEXT DEFAULT ''",
  approvedBy: "TEXT",
  approvedAt: "TEXT",
  assignedBy: "TEXT",
  assignedAt: "TEXT",
  completedBy: "TEXT",
  completedAt: "TEXT",
  reminderDate: "TEXT",
});
db.exec(`UPDATE plan_tasks SET dept=(SELECT dept FROM ots WHERE ots.id=plan_tasks.otId) WHERE COALESCE(dept, '')='' AND otId IS NOT NULL`);
ensureColumns("parts", {
  location: "TEXT DEFAULT ''",
  created_at: "TEXT",
  updated_at: "TEXT",
});
ensureColumns("providers", {
  notes: "TEXT DEFAULT ''",
  created_at: "TEXT",
  updated_at: "TEXT",
});
ensureColumns("monthly_kpis", {
  powerConsumptionMW: "REAL",
  spareConsumptionPerClicker: "REAL",
  clinkerProductionTonnes: "REAL NOT NULL DEFAULT 0",
  plantAvailability: "REAL",
});

/* Anciens statuts d'OT → vocabulaire du workflow en 7 étapes (idempotent) */
const LEGACY_OT_STATUS = {
  cree: "demande",
  planifie: "planification",
  en_cours: "execution",
  termine: "controle",
};
function normalizeLegacyOtStatuses() {
  for (const [from, to] of Object.entries(LEGACY_OT_STATUS)) {
    db.prepare("UPDATE ots SET status=? WHERE status=?").run(to, from);
  }
}

/* ------------------------------------------------------------------ */
/* Helpers de (dé)sérialisation                                        */
/* ------------------------------------------------------------------ */
function jsonArray(value) {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function jsonObject(value) {
  if (!value) return null;
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export const shape = {
  user(row, { withSecrets = false } = {}) {
    if (!row) return null;
    const out = {
      id: row.id,
      nom: row.nom,
      matricule: row.matricule,
      email: row.email,
      role: row.role,
      dept: row.dept || null,
      actif: !!row.actif,
      phone: row.phone || "",
      zone: row.zone || "",
      avatar: row.avatar || "",
      mustChangePassword: !!row.must_change_password,
      locked: !!(row.locked_until && row.locked_until > nowIso()),
      lockedUntil: row.locked_until || null,
      lastLoginAt: row.last_login_at || null,
      passwordUpdatedAt: row.password_updated_at || null,
      createdAt: row.created_at || null,
      allowedModules: ROLE_MODULES[row.role] || [],
      permissions: PERMISSION_MATRIX[row.role] || [],
    };
    if (withSecrets) {
      out.passwordHash = row.password_hash;
      out.failedAttempts = row.failed_attempts || 0;
      out.tokenVersion = row.token_version || 0;
      out.resetTokenHash = row.reset_token_hash;
      out.resetExpires = row.reset_expires;
    }
    return out;
  },
  equipment(row) {
    return {
      id: row.id,
      tag: row.tag,
      name: row.name,
      subdept: row.subdept,
      zoneId: row.zoneId,
      criticality: row.criticality || "moyen",
      status: row.status || "en_service",
      manufacturer: row.manufacturer || "",
      serial: row.serial || "",
      installDate: row.installDate || null,
      location: row.location || "",
      notes: row.notes || "",
      area: row.area || `Area ${row.zoneId || "—"}`,
      discipline: row.discipline || row.subdept || "",
      sourceTag: row.sourceTag || row.tag,
      sourceSheets: jsonArray(row.sourceSheets),
      pmChecklist: jsonArray(row.pmChecklist),
      pmSchedule: jsonArray(row.pmSchedule),
      createdAt: row.created_at || null,
    };
  },
  ot(row) {
    if (!row) return null;
    let rca = jsonObject(row.rcaJson);
    if (!rca && (row.rcaSymptom || row.rcaCause || row.rcaRemedy)) {
      rca = { symptom: row.rcaSymptom || "", cause: row.rcaCause || "", remedy: row.rcaRemedy || "" };
    }
    // Only the assigned technician's browser renders the live clock from timerStartedAt;
    // every API report exposes persisted/paused time, never an active live duration.
    const baseDurationSeconds = Number(row.durationSeconds || (Number(row.durationMinutes || 0) * 60));
    const durationSeconds = baseDurationSeconds;
    return {
      id: row.id,
      number: row.number,
      equipmentTag: row.equipmentTag,
      equipmentName: row.equipmentName,
      createdBy: row.createdBy || null,
      dept: row.dept || "",
      zoneCode: row.zoneCode,
      type: row.type,
      status: LEGACY_OT_STATUS[row.status] || row.status,
      priority: row.priority,
      technicianId: row.technicianId || null,
      superviseur: row.superviseur || "",
      description: row.description || "",
      createdOn: row.createdOn,
      dueDate: row.dueDate || null,
      tasks: jsonArray(row.tasks),
      partsUsed: jsonArray(row.partsUsed),
      rca,
      images: jsonArray(row.reportImages),
      comments: jsonArray(row.comments),
      history: jsonArray(row.history),
      durationMinutes: Math.floor(durationSeconds / 60),
      durationSeconds,
      timerAccumulatedSeconds: baseDurationSeconds,
      timerStartedAt: row.timerStartedAt || null,
      loto: !!row.loto,
      signature_tech: row.signature_tech || null,
      signature_supervisor: row.signature_supervisor || null,
      signatureTechBy: row.signatureTechBy || null,
      signatureTechAt: row.signatureTechAt || null,
      signatureSupervisorBy: row.signatureSupervisorBy || null,
      signatureSupervisorAt: row.signatureSupervisorAt || null,
      deputyApprovedBy: row.deputyApprovedBy || null,
      deputyApprovedAt: row.deputyApprovedAt || null,
      supervisorApprovedBy: row.supervisorApprovedBy || null,
      supervisorApprovedAt: row.supervisorApprovedAt || null,
      closedAt: row.closedAt || null,
      closedBy: row.closedBy || null,
      reopenedAt: row.reopenedAt || null,
      workOrder: jsonObject(row.workOrderJson) || {},
    };
  },
  part(row) {
    return {
      id: row.id,
      ref: row.ref,
      name: row.name,
      category: row.category,
      zone: row.zone,
      qty: row.qty,
      threshold: row.threshold,
      supplier: row.supplier || "",
      price: row.price,
      leadTime: row.leadTime,
      location: row.location || "",
      value: Math.round(row.qty * row.price * 100) / 100,
      low: row.qty <= row.threshold,
      updatedAt: row.updated_at || null,
    };
  },
  provider(row) {
    return {
      id: row.id,
      name: row.name,
      specialty: row.specialty || "",
      phone: row.phone || "",
      email: row.email || "",
      contractStart: row.contractStart || null,
      contractEnd: row.contractEnd || null,
      contractStatus: row.contractStatus || "actif",
      contractAmount: row.contractAmount || "",
      rating: row.rating || 3,
      documents: jsonArray(row.documents),
      notes: row.notes || "",
      linkedOts: [],
    };
  },
  planTask(row) {
    return {
      id: row.id,
      otId: row.otId || null,
      date: row.date,
      zoneCode: row.zoneCode,
      dept: row.dept || "",
      type: row.type,
      approvedBy: row.approvedBy || null,
      approvedAt: row.approvedAt || null,
      assignedBy: row.assignedBy || null,
      assignedAt: row.assignedAt || null,
      completedBy: row.completedBy || null,
      completedAt: row.completedAt || null,
      technicianId: row.technicianId || null,
      title: row.title,
      status: row.status,
      notes: row.notes || "",
    };
  },
  notification(row) {
    return {
      id: row.id,
      title: row.title,
      body: row.body || "",
      level: row.level,
      link: row.link || null,
      otId: row.otId || null,
      read: !!row.readAt,
      createdAt: row.created_at,
    };
  },
};

/* ------------------------------------------------------------------ */
/* Audit + notifications                                               */
/* ------------------------------------------------------------------ */
export function audit({ actor, action, entity, entityId = null, detail = "", req = null }) {
  try {
    db.prepare(
      `INSERT INTO audit_log(id,ts,actorId,actorNom,action,entity,entityId,detail,ip,ua)
       VALUES(?,?,?,?,?,?,?,?,?,?)`
    ).run(
      newId("log"),
      nowIso(),
      actor?.id || null,
      actor?.nom || "système",
      action,
      entity,
      entityId,
      typeof detail === "string" ? detail.slice(0, 900) : JSON.stringify(detail).slice(0, 900),
      req?.ip || null,
      (req?.headers?.["user-agent"] || "").slice(0, 240)
    );
  } catch (e) {
    console.error("[audit] échec:", e.message);
  }
}

export function notify({ userId = null, title, body = "", level = "info", link = null, otId = null }) {
  try {
    db.prepare(
      `INSERT INTO notifications(id,userId,title,body,level,link,otId,created_at)
       VALUES(?,?,?,?,?,?,?,?)`
    ).run(newId("ntf"), userId, title, body, level, link, otId, nowIso());
  } catch (e) {
    console.error("[notify] échec:", e.message);
  }
}

export function notifyRole(roles, payload) {
  const list = Array.isArray(roles) ? roles : [roles];
  const placeholders = list.map(() => "?").join(",");
  const users = db
    .prepare(`SELECT id FROM users WHERE actif=1 AND role IN (${placeholders})`)
    .all(...list);
  for (const u of users) notify({ userId: u.id, ...payload });
}

/* ------------------------------------------------------------------ */
/* Seed initial                                                        */
/* ------------------------------------------------------------------ */
async function importMasterEquipmentCatalog({ force = false } = {}) {
  const catalogVersion = crypto.createHash("sha256").update(JSON.stringify(SEED_EQUIPMENTS)).digest("hex");
  const versionRow = db.prepare("SELECT value FROM app_metadata WHERE key=?").get("master_equipment_catalog_version");
  if (!force && versionRow?.value === catalogVersion) {
    console.log("[catalogue] Master déjà à jour.");
    return { skipped: true, count: SEED_EQUIPMENTS.length };
  }

  const ts = nowIso();
  const insert = db.prepare(`
    INSERT INTO equipments(
      id,tag,name,subdept,zoneId,criticality,status,manufacturer,serial,installDate,
      location,notes,area,discipline,sourceTag,sourceSheets,pmChecklist,pmSchedule,created_at,updated_at
    ) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(tag) DO UPDATE SET
      sourceTag=CASE WHEN COALESCE(equipments.sourceTag,'')='' THEN excluded.sourceTag ELSE equipments.sourceTag END,
      area=CASE WHEN COALESCE(equipments.area,'')='' OR equipments.area='Area '||equipments.zoneId THEN excluded.area ELSE equipments.area END,
      discipline=CASE WHEN COALESCE(equipments.discipline,'')='' THEN excluded.discipline ELSE equipments.discipline END,
      sourceSheets=CASE WHEN COALESCE(equipments.sourceSheets,'[]')='[]' THEN excluded.sourceSheets ELSE equipments.sourceSheets END,
      pmChecklist=CASE WHEN COALESCE(equipments.pmChecklist,'[]')='[]' THEN excluded.pmChecklist ELSE equipments.pmChecklist END,
      pmSchedule=CASE WHEN COALESCE(equipments.pmSchedule,'[]')='[]' THEN excluded.pmSchedule ELSE equipments.pmSchedule END
  `);
  // L'adaptateur libSQL/Turso en réplique embarquée autocommitte les écritures
  // locales; une transaction SQL explicite peut perdre son état avant COMMIT.
  // Les adaptateurs SQLite locaux gardent l'import atomique.
  const transactional = db.kind !== "turso";
  const selectCatalogRows=db.prepare("SELECT id,sourceSheets,pmChecklist,pmSchedule FROM equipments WHERE tag=?");
  const mergeCatalogRows=db.prepare("UPDATE equipments SET sourceSheets=?,pmChecklist=?,pmSchedule=?,updated_at=? WHERE tag=?");
  const saveVersion=db.prepare("INSERT INTO app_metadata(key,value,updatedAt) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updatedAt=excluded.updatedAt");
  const parseList=value=>{try{const parsed=JSON.parse(value||"[]");return Array.isArray(parsed)?parsed:null;}catch{return null;}};
  const mergeList=(current,incoming,keyOf)=>{
    if(!current||!Array.isArray(incoming))return current;
    const result=[...current],seen=new Set(current.map(keyOf));
    for(const item of incoming){const key=keyOf(item);if(!seen.has(key)){seen.add(key);result.push(item);}}
    return result;
  };
  const sourceKey=item=>`${item?.file||""}:${item?.page||""}`;
  const checklistKey=item=>typeof item==="string"?`text:${item.trim().toLowerCase()}`:`${item?.sourceSheet||""}:${item?.sourcePage||""}:${item?.task||item?.label||""}:${item?.checkType||""}`;
  const scheduleKey=item=>`${item?.sourceSheet||""}:${item?.sourcePage||""}:${item?.frequency||""}:${item?.checkType||""}:${item?.task||item?.label||""}:${item?.unit||""}`;
  if (transactional) db.exec("BEGIN IMMEDIATE");
  try {
    for (let index=0;index<SEED_EQUIPMENTS.length;index++) {
      const e=SEED_EQUIPMENTS[index];
      const id = `master_${crypto.createHash("sha1").update(e.tag).digest("hex").slice(0, 16)}`;
      insert.run(
        id, e.tag, e.name, e.subdept || "electrique", String(e.zoneId || "000"), e.criticality || "moyen",
        e.status || "en_service", e.manufacturer || "", e.serial || "", e.installDate || null,
        e.location || "", e.notes || "", e.area || `Area ${e.zoneId || "000"}`, e.discipline || e.subdept || "",
        e.sourceTag || e.tag, JSON.stringify(e.sourceSheets || []), JSON.stringify(e.pmChecklist || []),
        JSON.stringify(e.pmSchedule || []), ts, ts
      );
      const current=selectCatalogRows.get(e.tag);
      if(current){
        const sourceSheets=mergeList(e.sourceSheets||[],parseList(current.sourceSheets),sourceKey);
        const pmChecklist=mergeList(e.pmChecklist||[],parseList(current.pmChecklist),checklistKey);
        const pmSchedule=mergeList(e.pmSchedule||[],parseList(current.pmSchedule),scheduleKey);
        if(sourceSheets&&pmChecklist&&pmSchedule&&(
          JSON.stringify(sourceSheets)!==JSON.stringify(parseList(current.sourceSheets))||
          JSON.stringify(pmChecklist)!==JSON.stringify(parseList(current.pmChecklist))||
          JSON.stringify(pmSchedule)!==JSON.stringify(parseList(current.pmSchedule))
        ))mergeCatalogRows.run(JSON.stringify(sourceSheets),JSON.stringify(pmChecklist),JSON.stringify(pmSchedule),ts,e.tag);
      }
      if(!transactional&&(index+1)%100===0){
        console.log(`[catalogue] ${index+1}/${SEED_EQUIPMENTS.length} équipements chargés dans la réplique.`);
        await new Promise(resolve=>setImmediate(resolve));
      }
    }
    if (transactional) {
      saveVersion.run("master_equipment_catalog_version",catalogVersion,nowIso());
      db.exec("COMMIT");
    } else {
      // La réplique asynchrone persiste le lot sans bloquer les routes API.
      if (typeof db.syncAsync === "function") await db.syncAsync();
      saveVersion.run("master_equipment_catalog_version",catalogVersion,nowIso());
      if (typeof db.syncAsync === "function") await db.syncAsync();
    }
    console.log(`[catalogue] Master chargé et synchronisé : ${SEED_EQUIPMENTS.length} équipements.`);
    return { skipped: false, count: SEED_EQUIPMENTS.length };
  } catch (error) {
    if (transactional) {
      try { db.exec("ROLLBACK"); } catch (_) {}
    }
    throw error;
  }
}

export async function syncMasterCatalogInBackground(attempt = 1) {
  try {
    return await importMasterEquipmentCatalog();
  } catch (error) {
    console.error(`[catalogue] échec de synchronisation (tentative ${attempt}) :`, error.message);
    if (attempt < 6) {
      const delay = Math.min(30_000 * (2 ** (attempt - 1)), 300_000);
      const retry = setTimeout(() => { void syncMasterCatalogInBackground(attempt + 1); }, delay);
      retry.unref?.();
    }
    return { skipped: false, error: error.message, retrying: attempt < 6 };
  }
}

async function seedIfEmpty() {
  const count = db.prepare("SELECT COUNT(*) AS n FROM users").get().n;
  const force = process.argv.includes("--force");
  if (count > 0 && !force) return false;

  if (force) {
    for (const t of ["part_movements", "plan_tasks", "notifications", "audit_log", "refresh_tokens", "ots", "parts", "providers", "equipments", "users"]) {
      db.prepare(`DELETE FROM ${t}`).run();
    }
    await importMasterEquipmentCatalog({ force: true });
  }

  const insUser = db.prepare(
    `INSERT INTO users(id,nom,matricule,email,role,dept,actif,phone,zone,password_hash,
      must_change_password,password_updated_at,created_at,updated_at)
     VALUES(?,?,?,?,?,?,?,?,?,?,0,?,?,?)`
  );
  const pwdHash = hashPassword(config.seedPassword);
  const ts = nowIso();
  for (const u of SEED_USERS) {
    insUser.run(
      u.id, u.nom, u.matricule, u.email, u.role, u.dept, u.actif ? 1 : 0,
      u.phone || "", u.zone || "", pwdHash, ts, ts, ts
    );
  }

  const insEq = db.prepare(
    `INSERT OR IGNORE INTO equipments(id,tag,name,subdept,zoneId,criticality,status,created_at,updated_at)
     VALUES(?,?,?,?,?,?, 'en_service', ?, ?)`
  );
  for (const e of SEED_EQUIPMENTS) insEq.run(e.id, e.tag, e.name, e.subdept, e.zoneId, e.criticality, ts, ts);

  const insOt = db.prepare(
    `INSERT INTO ots(id,number,equipmentTag,equipmentName,dept,zoneCode,type,status,priority,
      technicianId,superviseur,description,createdOn,dueDate,tasks,partsUsed,
      rcaSymptom,rcaCause,rcaRemedy,comments,history,created_at,updated_at)
     VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
  );
  for (const o of SEED_OTs) {
    const history = [
      { at: `${o.createdOn}T08:00:00.000Z`, by: "système", action: "Création de l'OT", status: "demande" },
      { at: `${o.createdOn}T09:00:00.000Z`, by: "système", action: `Statut initial : ${o.status}`, status: o.status },
    ];
    insOt.run(
      o.id, o.number, o.equipmentTag, o.equipmentName, o.dept, o.zoneCode, o.type, o.status, o.priority,
      o.technicianId || null, o.superviseur || "", o.description || "", o.createdOn, o.dueDate || null,
      JSON.stringify(o.tasks || []), JSON.stringify(o.partsUsed || []),
      o.rca?.symptom || null, o.rca?.cause || null, o.rca?.remedy || null,
      JSON.stringify([]), JSON.stringify(history), ts, ts
    );
  }

  const insPart = db.prepare(
    `INSERT INTO parts(id,ref,name,category,zone,qty,threshold,supplier,price,leadTime,created_at,updated_at)
     VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`
  );
  for (const p of SEED_PARTS) {
    insPart.run(p.id, p.ref, p.name, p.category, p.zone, p.qty, p.threshold, p.supplier || "", p.price, p.leadTime, ts, ts);
  }

  const insProv = db.prepare(
    `INSERT INTO providers(id,name,specialty,phone,email,contractStart,contractEnd,contractStatus,
      contractAmount,rating,documents,created_at,updated_at)
     VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`
  );
  for (const p of SEED_PROVIDERS) {
    insProv.run(
      p.id, p.name, p.specialty, p.phone || "", p.email || "", p.contractStart, p.contractEnd,
      p.contractStatus, p.contractAmount, p.rating, JSON.stringify(p.documents || []), ts, ts
    );
  }

  audit({ actor: { nom: "système" }, action: "seed", entity: "database", detail: "Jeu de données initial inséré" });
  console.log(`[seed] base initialisée dans ${config.dataDir}`);
  return true;
}

// Le catalogue est synchronisé par le serveur après l'ouverture du port HTTP.
if (config.seedDemo) await seedIfEmpty();
normalizeLegacyOtStatuses();

export { seedIfEmpty };
