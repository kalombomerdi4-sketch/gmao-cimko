// Fiches PM mensuelles et rappels quotidiens par équipement.
import express from "express";
import crypto from "node:crypto";
import fs from "node:fs";
import { db, shape, audit, notify, nowIso } from "../db.js";
import { authenticate, requireModule, hasModule, hasPerm } from "../auth.js";
import { clean, bad, forbidden, notFound, oneOf, date } from "../validate.js";

const router = express.Router();
router.use(authenticate, (req,res,next)=>{
  if(req.path.startsWith("/annual")&&hasModule(req.user,"plan"))return next();
  return requireModule("ot")(req,res,next);
});
const MANAGERS = ["gestionnaire", "manager", "deputy", "assistant"];
const isManager = user => MANAGERS.includes(user.role);
const today = () => new Date().toISOString().slice(0, 10);
const PM_PLAN_SLOTS = JSON.parse(fs.readFileSync(new URL("../data/pm-plan-slots.json", import.meta.url), "utf8"));
const PM_PLANNING_BASE = JSON.parse(fs.readFileSync(new URL("../data/pm-planning-2026.json", import.meta.url), "utf8"));
const BASE_PLANNING_YEAR = Number(PM_PLANNING_BASE.year || 2026);
function parsePlanningYear(value, fallback = null) {
  if (value === undefined || value === null || String(value).trim() === "") return fallback;
  const text = String(value).trim();
  if (!/^\d{4}$/.test(text)) throw bad("Année attendue au format AAAA.");
  const year = Number(text);
  if (year < 2000 || year > 2200) throw bad("Année de planification invalide (2000 à 2200).");
  return year;
}

// Réécrit les libellés de l'année (titres, en-têtes de mois) et garde la même trame de planning.
function adaptPlanningYear(base, year) {
  const target = String(year);
  const rewrite = value => typeof value === "string" ? value.replace(/\b(19|20)\d{2}\b/g, target) : value;
  const copy = JSON.parse(JSON.stringify(base));
  copy.year = Number(target);
  for (const sheet of copy.sheets || []) {
    sheet.year = Number(target);
    sheet.title = rewrite(sheet.title);
    sheet.subtitle = rewrite(sheet.subtitle);
    sheet.code = rewrite(sheet.code);
    sheet.headerRows = (sheet.headerRows || []).map(row => row.map(rewrite));
    sheet.rows = (sheet.rows || []).map(row => ({ ...row, cells: (row.cells || []).map(rewrite) }));
  }
  return copy;
}

function sanitizePlanningSheets(sheets) {
  if (!Array.isArray(sheets) || !sheets.length) throw bad("Feuilles de planning manquantes.");
  if (sheets.length > 12) throw bad("Trop de feuilles de planning.");
  return sheets.map(sheet => {
    if (!sheet || typeof sheet !== "object") throw bad("Feuille de planning invalide.");
    const id = clean(sheet.id).slice(0, 40);
    if (!id) throw bad("Identifiant de feuille manquant.");
    const text = (value, max) => typeof value === "string" ? value.slice(0, max) : "";
    const headerRows = Array.isArray(sheet.headerRows) ? sheet.headerRows.slice(0, 8).map(row => (Array.isArray(row) ? row.slice(0, 160).map(cell => text(cell, 160)) : [])) : [];
    const rows = Array.isArray(sheet.rows) ? sheet.rows.slice(0, 400).map(row => ({
      group: !!row?.group,
      cells: Array.isArray(row?.cells) ? row.cells.slice(0, 160).map(cell => text(cell, 160)) : [],
    })) : [];
    return {
      id,
      year: Number(sheet.year) || null,
      file: text(sheet.file, 160),
      title: text(sheet.title, 200),
      subtitle: text(sheet.subtitle, 200),
      code: text(sheet.code, 120),
      plant: text(sheet.plant, 160),
      width: Math.max(1, Math.min(200, Number(sheet.width) || Math.max(1, ...rows.map(row => row.cells.length), ...headerRows.map(row => row.length)))),
      tickStart: Math.max(0, Math.min(200, Number(sheet.tickStart) || 0)),
      tickCount: Math.max(0, Math.min(200, Number(sheet.tickCount) || 0)),
      headerRows,
      rows,
    };
  });
}
const normalizeTag = value => String(value || "").replace(/[^A-Z0-9]/gi, "").toUpperCase();
function plannedSlotsFor(asset) {
  const slots = new Set(PM_PLAN_SLOTS.monthlyTags?.[asset.tag] || PM_PLAN_SLOTS.monthlyTags?.[asset.sourceTag] || []);
  const sourceTag = normalizeTag(asset.sourceTag || asset.tag);
  for (const entry of PM_PLAN_SLOTS.monthlyPrefixes || []) {
    if (entry.discipline && entry.discipline !== asset.discipline) continue;
    if (sourceTag.startsWith(normalizeTag(entry.prefix))) entry.slots?.forEach(slot => slots.add(Number(slot)));
  }
  return [...slots].filter(slot => Number.isInteger(slot) && slot >= 0 && slot < 24).sort((a,b)=>a-b);
}
function dateForPlanSlot(month, slot) {
  const [year, monthNumber] = month.split("-").map(Number);
  const maxDay = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  const week = Math.floor(slot / 6), weekday = slot % 6;
  const firstDay = week * 7 + 1;
  const lastDay = Math.min(maxDay, week === 3 ? maxDay : firstDay + 6);
  for (let day = firstDay; day <= lastDay; day++) {
    const calendarDay = new Date(Date.UTC(year, monthNumber - 1, day)).getUTCDay();
    if (calendarDay === weekday + 1) return `${month}-${String(day).padStart(2,"0")}`;
  }
  return null;
}
function planSlotForDate(value) {
  const day = Number(String(value).slice(8,10));
  const weekday = new Date(`${value}T00:00:00Z`).getUTCDay();
  if (!Number.isInteger(day) || day < 1 || weekday === 0) return null;
  return Math.min(3, Math.floor((day - 1) / 7)) * 6 + weekday - 1;
}
const shapeSheet = row => ({
  ...row,
  checklist: (() => { try { return JSON.parse(row.checklistJson || "[]"); } catch { return []; } })(),
  readings: (() => { try { return JSON.parse(row.readingsJson || "{}"); } catch { return {}; } })(),
  plannedSlots: (() => { try { const value=JSON.parse(row.plannedSlotsJson || "[]"); return Array.isArray(value)?value.filter(slot=>Number.isInteger(slot)&&slot>=0&&slot<24):[]; } catch { return []; } })(),
});
function visibleTo(user, row) {
  if (user.role === "gestionnaire" || user.role === "ingenieur") return true;
  if (user.role === "technicien") return row.technicianId === user.id;
  return row.dept === (user.dept || "");
}
function requireManager(user) {
  if (!isManager(user) || (!hasPerm(user, "plan_edit") && user.role !== "gestionnaire")) throw forbidden("Action de planning PM réservée aux responsables autorisés.");
}
function frequencyDueInMonth(frequency, month) {
  const value=String(frequency||"M").toUpperCase();
  const number=Number(String(month).slice(5,7));
  const cadence=value==="3M"?3:value==="6M"?6:value==="Y"?12:value==="2Y"?24:value==="3Y"?36:1;
  return cadence===1 || (number>0 && number%Math.min(cadence,12)===0);
}

// Idempotent: each sheet produces one notification per assigned person per day.
export function sendDailyPmReminders() {
  const current = today();
  const rows = db.prepare(`SELECT * FROM pm_sheets WHERE COALESCE(plannedDate,dueDate)<=? AND status NOT IN ('terminee','annulee') AND COALESCE(reminderDate,'')<>?`).all(current, current);
  for (const row of rows) {
    const plannedDate=row.plannedDate||row.dueDate;
    const title = `PM en retard · ${row.equipmentTag}`;
    const body = `Fiche prévue le ${plannedDate} — ${row.status === "soumise" ? "validation hiérarchique requise" : "action requise"}.`;
    if (row.technicianId) notify({ userId: row.technicianId, title, body, level: "danger", link: `/pm/${row.id}` });
    if (row.supervisorId && row.supervisorId !== row.technicianId) notify({ userId: row.supervisorId, title, body, level: "warning", link: `/pm/${row.id}` });
    db.prepare("UPDATE pm_sheets SET reminderDate=?,updatedAt=? WHERE id=?").run(current, nowIso(), row.id);
  }
  return rows.length;
}

function readPlanningForYear(year) {
  const stored = db.prepare("SELECT dataJson FROM pm_planning_years WHERE year=?").get(year);
  if (stored) {
    try {
      const data = JSON.parse(stored.dataJson);
      return { ...data, year, customized: true };
    } catch { /* données de personnalisation illisibles : on reprend la base */ }
  }
  return { ...adaptPlanningYear(PM_PLANNING_BASE, year), customized: false };
}

router.get("/planning", (req, res, next) => {
  try {
    const year = parsePlanningYear(req.query.year, BASE_PLANNING_YEAR);
    res.json(readPlanningForYear(year));
  } catch (error) { next(error); }
});

// Enregistre le planning annuel personnalisé (cases cochées, techniciens, etc.) pour une année.
router.put("/planning", (req, res, next) => {
  try {
    requireManager(req.user);
    const year = parsePlanningYear(req.body?.year ?? req.query.year, BASE_PLANNING_YEAR);
    const sheets = sanitizePlanningSheets(req.body?.sheets).map(sheet => ({ ...sheet, year }));
    const sourceFiles = Array.isArray(req.body?.sourceFiles)
      ? req.body.sourceFiles.slice(0, 20).map(value => String(value).slice(0, 160))
      : (PM_PLANNING_BASE.sourceFiles || []);
    const payload = { year, sourceFiles, sheets };
    db.prepare(`INSERT INTO pm_planning_years(year,dataJson,updatedBy,updatedAt) VALUES(?,?,?,?)
      ON CONFLICT(year) DO UPDATE SET dataJson=excluded.dataJson,updatedBy=excluded.updatedBy,updatedAt=excluded.updatedAt`)
      .run(year, JSON.stringify(payload), req.user.id, nowIso());
    audit({ actor: req.user, action: "pm_planning_year_saved", entity: "pm_planning_year", entityId: String(year), detail: `${sheets.length} feuilles`, req });
    res.json({ ...payload, customized: true });
  } catch (error) { next(error); }
});

// Revient au planning de base (copie de l'année source) pour une année donnée.
router.delete("/planning", (req, res, next) => {
  try {
    requireManager(req.user);
    const year = parsePlanningYear(req.query.year);
    if (year === null) throw bad("Année requise.");
    db.prepare("DELETE FROM pm_planning_years WHERE year=?").run(year);
    audit({ actor: req.user, action: "pm_planning_year_reset", entity: "pm_planning_year", entityId: String(year), req });
    res.json(readPlanningForYear(year));
  } catch (error) { next(error); }
});

router.get("/annual", (req, res, next) => {
  try {
    const yearText=String(req.query.year||new Date().getUTCFullYear());
    if(!/^\d{4}$/.test(yearText))throw bad("Année attendue au format AAAA.");
    const year=Number(yearText);
    const plans=new Map(db.prepare("SELECT equipmentTag,plannedDate FROM pm_annual_plans WHERE year=?").all(year).map(row=>[row.equipmentTag,row.plannedDate]));
    const rows=db.prepare("SELECT * FROM equipments ORDER BY zoneId,tag").all().map(shape.equipment)
      .filter(asset=>req.user.role==="gestionnaire"||req.user.role==="ingenieur"||asset.subdept===(req.user.dept||""))
      .map(asset=>{
        const schedule=(asset.pmSchedule||[]).map(item=>({...item,task:String(item?.task||item?.label||"")})).filter(item=>item.task.trim());
        const fallback=(asset.pmChecklist||[]).map(item=>typeof item==="string"?{task:item,frequency:"M"}:{...item,task:String(item?.task||item?.label||"")}).filter(item=>item.task.trim());
        const tasks=schedule.length?schedule:fallback;
        const exactZone=String(asset.zoneId||"").replace(/^z/i,"");
        const numericZone=Number.parseInt(exactZone,10);
        const areaCode=Number.isFinite(numericZone)?String(Math.floor(numericZone/100)*100).padStart(3,"0"):exactZone;
        const source=tasks[0]||{};
        return {equipmentTag:asset.tag,sourceTag:asset.sourceTag||asset.tag,equipmentName:asset.name,areaCode,zoneId:exactZone,area:asset.area||"",dept:asset.subdept||"",discipline:asset.discipline||asset.subdept||"",sourceSheet:source.sourceSheet||(asset.sourceSheets||[])[0]?.file||"",sourcePage:source.sourcePage||(asset.sourceSheets||[])[0]?.page||null,tasks,hasPmTasks:tasks.length>0,plannedDate:plans.get(asset.tag)||""};
      });
    res.json({year,items:rows});
  } catch(error) { next(error); }
});

router.put("/annual/:equipmentTag/schedule", (req, res, next) => {
  try {
    requireManager(req.user);
    const equipmentTag=clean(req.params.equipmentTag).slice(0,40);
    const year=Number(req.body?.year);
    if(!Number.isInteger(year)||year<2000||year>2200)throw bad("Année de planification invalide.");
    const plannedDate=date(req.body?.plannedDate,{name:"date prévue"});
    if(!plannedDate.startsWith(`${year}-`))throw bad("La date doit rester dans l'année sélectionnée.");
    const asset=db.prepare("SELECT * FROM equipments WHERE tag=?").get(equipmentTag);
    if(!asset)throw notFound("Équipement introuvable.");
    db.prepare(`INSERT INTO pm_annual_plans(equipmentTag,year,plannedDate,updatedBy,updatedAt) VALUES(?,?,?,?,?)
      ON CONFLICT(equipmentTag,year) DO UPDATE SET plannedDate=excluded.plannedDate,updatedBy=excluded.updatedBy,updatedAt=excluded.updatedAt`).run(equipmentTag,year,plannedDate,req.user.id,nowIso());
    audit({actor:req.user,action:"pm_annual_schedule_updated",entity:"pm_annual_plan",entityId:`${equipmentTag}:${year}`,detail:plannedDate,req});
    res.json({equipmentTag,year,plannedDate});
  } catch(error) { next(error); }
});

router.get("/", (req, res) => {
  sendDailyPmReminders();
  const { month, equipmentTag, areaCode, status } = req.query;
  const rows = db.prepare("SELECT * FROM pm_sheets ORDER BY dueDate DESC,equipmentTag").all()
    .filter(row => visibleTo(req.user, row))
    .filter(row => !month || row.dueDate.startsWith(String(month)))
    .filter(row => !equipmentTag || row.equipmentTag === String(equipmentTag))
    .filter(row => !areaCode || row.areaCode === String(areaCode))
    .filter(row => !status || row.status === String(status));
  res.json(rows.map(shapeSheet));
});

// Generate the month's equipment-specific sheets from the source register's PM schedule.
router.post("/generate", (req, res, next) => {
  try {
    requireManager(req.user);
    const month = String(req.body?.month || "");
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw bad("Mois attendu au format AAAA-MM.");
    const annualPlans=new Map(db.prepare("SELECT equipmentTag,plannedDate FROM pm_annual_plans WHERE year=?").all(Number(month.slice(0,4))).map(row=>[row.equipmentTag,row.plannedDate]));
    const assets = db.prepare("SELECT * FROM equipments ORDER BY tag").all().map(shape.equipment);
    const insert = db.prepare(`INSERT OR IGNORE INTO pm_sheets(id,equipmentTag,areaCode,dept,dueDate,plannedDate,plannedSlotsJson,frequency,sourceSheet,sourcePage,checklistJson,readingsJson,remarks,technicianId,supervisorId,status,createdBy,createdAt,updatedAt)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,'{}','',NULL,NULL,'brouillon',?,?,?)`);
    let created = 0, refreshed = 0;
    const selectDraft=db.prepare("SELECT areaCode,dept,frequency,sourceSheet,sourcePage,checklistJson,plannedDate,plannedSlotsJson FROM pm_sheets WHERE equipmentTag=? AND dueDate=? AND status='brouillon'");
    const refreshDraft=db.prepare("UPDATE pm_sheets SET areaCode=?,dept=?,frequency=?,sourceSheet=?,sourcePage=?,checklistJson=?,plannedDate=COALESCE(plannedDate,?),plannedSlotsJson=CASE WHEN COALESCE(plannedSlotsJson,'[]')='[]' THEN ? ELSE plannedSlotsJson END,updatedAt=? WHERE equipmentTag=? AND dueDate=? AND status='brouillon'");
    for (const asset of assets) {
        if (req.user.role !== "gestionnaire" && asset.subdept && asset.subdept !== req.user.dept) continue;
        const annualPlannedDate=annualPlans.get(asset.tag)||"";
        const annualPlannedThisMonth=annualPlannedDate.startsWith(`${month}-`);
        const schedule = (asset.pmSchedule || []).filter(task => {
          if (annualPlannedThisMonth) return true;
          const frequency=String(task.frequency||"M").toUpperCase();
          if(frequency==="Y"&&annualPlannedDate)return false;
          return frequencyDueInMonth(frequency,month);
        });
        const sourceDoc = (asset.sourceSheets || [])[0] || {};
        const fallback = (asset.pmChecklist || []).map(item => ({
          ...(typeof item === "string" ? { task:item, checkType:"R", frequency:"M" } : item),
          sourceSheet:item?.sourceSheet || sourceDoc.file || "",
          sourcePage:item?.sourcePage || sourceDoc.page || null,
        }));
        let source = (asset.pmSchedule||[]).length ? schedule : fallback;
        if (!source.length) continue;
        // The electrical source registers have four distinct vibration columns.
        // Split the generic vibration point so each bearing reading is recorded separately.
        const sourceName=source.map(item=>item.sourceSheet||"").join(" ")+" "+String(sourceDoc.file||"");
        if (/ELECTRICAL/i.test(sourceName)) source=source.flatMap(item=>{
          const task=String(item.task||item.label||"");
          const vibration=/vibration/i.test(task);
          const combined=/\bDE\s*\/\s*NDE\b|horizontal\s*\/\s*vertical/i.test(task);
          const alreadyPositioned=/\b(?:DE|NDE)\s*(?:\([VH]\)|vibration\b)/i.test(task);
          return vibration&&(!alreadyPositioned||combined)
            ? [item,...["DE (V)","DE (H)","NDE (V)","NDE (H)"].map(position=>({...item,task:`Check vibration ${position}`,unit:"mm/s"}))]
            : [item];
        });
        const day = Number(asset.pmDay || 1);
        const dueDate = `${month}-${String(Math.min(28,Math.max(1,day))).padStart(2,"0")}`;
        let plannedSlots=plannedSlotsFor(asset);
        const annualTaskScheduled=annualPlannedThisMonth&&source.length>0;
        const plannedDate=annualTaskScheduled?annualPlannedDate:(plannedSlots.length?dateForPlanSlot(month,plannedSlots[0]):null);
        if(annualTaskScheduled){const slot=planSlotForDate(annualPlannedDate);plannedSlots=slot===null?[]:[slot];}
        const checklist = source.map((item,index) => ({
          id:`${asset.tag}-${index+1}`,
          label:String(item.task || item.label || `Inspection ${index+1}`).slice(0,500),
          checkType:String(item.checkType || "R"),
          frequency:String(item.frequency || "M").toUpperCase(),
          checked:false,
          value:"",
          requiresValue:/\b(temperature|température|courant|tension|pression|débit|vitesse|étalonnage|niveau|relevé|current|voltage|pressure|flow|speed|calibration|set.?point|reading|level|rpm|amperage|running hours|on time|off time|duration|ohm|value 1|value 2|ampere)\b/i.test(String(item.task || item.label || "")) || (/\bvibration\b/i.test(String(item.task||item.label||"")) && /\b(?:DE|NDE)\b/i.test(String(item.task||item.label||"")) ),
          unit:String(item.unit || ""),
          instruction:String(item.instruction || ""),
          sourceSheet:String(item.sourceSheet || "").slice(0,160),
          sourcePage:Number(item.sourcePage || 0) || null,
        }));
        const exactZone = String(asset.zoneId || "").replace(/^z/i,"");
        const numericZone = Number.parseInt(exactZone,10);
        const parentZone = Number.isFinite(numericZone) ? String(Math.floor(numericZone/100)*100).padStart(3,"0") : exactZone;
        const frequency=String(source[0]?.frequency||"M").toUpperCase(),sourceSheet=source[0]?.sourceSheet||sourceDoc.file||"",sourcePage=source[0]?.sourcePage||sourceDoc.page||null,checklistJson=JSON.stringify(checklist);
        const result = insert.run(`pm_${crypto.randomBytes(9).toString("hex")}`,asset.tag,parentZone,asset.subdept || "",dueDate,plannedDate,JSON.stringify(plannedSlots),frequency,sourceSheet,sourcePage,checklistJson,req.user.id,nowIso(),nowIso());
        created += result.changes;
        if(!result.changes){
          const draft=selectDraft.get(asset.tag,dueDate);
          if(draft){
            let previous=[];try{previous=JSON.parse(draft.checklistJson||"[]");if(!Array.isArray(previous))previous=[];}catch{previous=[];}
            const stableKey=item=>`${item?.sourceSheet||""}:${item?.sourcePage||""}:${item?.label||""}:${item?.checkType||""}:${item?.frequency||""}`;
            const byStableKey=new Map(previous.map(item=>[stableKey(item),item]));
            const byId=new Map(previous.map(item=>[String(item.id),item]));
            const used=new Set();
            const preserved=checklist.map(item=>{
              const byIdItem=byId.get(String(item.id));
              const old=byStableKey.get(stableKey(item))||(byIdItem?.label===item.label?byIdItem:null);
              if(!old)return item;
              used.add(old);
              return {...item,checked:!!old.checked,value:String(old.value||""),...(String(old.remark||"").trim()?{remark:String(old.remark)}:{})};
            });
            for(const old of previous)if(!used.has(old)&&(old.checked||String(old.value||"").trim()||String(old.remark||"").trim()))preserved.push(old);
            const nextChecklist=JSON.stringify(preserved);
            const changed=String(draft.areaCode)!==parentZone||String(draft.dept)!==(asset.subdept||"")||String(draft.frequency)!==frequency||String(draft.sourceSheet||"")!==String(sourceSheet||"")||Number(draft.sourcePage||0)!==Number(sourcePage||0)||nextChecklist!==String(draft.checklistJson||"[]")||(!draft.plannedDate&&plannedDate)||String(draft.plannedSlotsJson||"[]")==="[]"&&plannedSlots.length>0;
            if(changed){
              const updated=refreshDraft.run(parentZone,asset.subdept||"",frequency,sourceSheet,sourcePage,nextChecklist,plannedDate,JSON.stringify(plannedSlots),nowIso(),asset.tag,dueDate);
              refreshed+=updated.changes;
            }
          }
        }
    }
    audit({ actor:req.user, action:"pm_month_generated", entity:"pm_sheets", entityId:month, detail:`${created} fiches`, req });
    const visibleSheets = db.prepare("SELECT * FROM pm_sheets WHERE dueDate LIKE ? ORDER BY equipmentTag").all(`${month}-%`).filter(row=>visibleTo(req.user,row)).map(shapeSheet);
    res.status(201).json({ month, created, refreshed, sheets:visibleSheets });
  } catch (error) { next(error); }
});

router.put("/:id/schedule", (req, res, next) => {
  try {
    requireManager(req.user);
    const row = db.prepare("SELECT * FROM pm_sheets WHERE id=?").get(req.params.id);
    if (!row) throw notFound("Fiche PM introuvable.");
    if (!visibleTo(req.user,row)) throw forbidden("Fiche hors de votre périmètre.");
    if (row.status !== "brouillon") throw bad("La date ne peut être modifiée qu'avant l'approbation du planning.");
    const plannedDate = date(req.body?.plannedDate, { name:"date prévue" });
    if (!plannedDate.startsWith(row.dueDate.slice(0,7))) throw bad("La date prévue doit rester dans le mois sélectionné.");
    const plannedSlot=planSlotForDate(plannedDate);
    if (plannedSlot === null) throw bad("La date prévue doit être un jour du lundi au samedi.");
    db.prepare("UPDATE pm_sheets SET plannedDate=?,plannedSlotsJson=?,updatedAt=? WHERE id=?").run(plannedDate,JSON.stringify([plannedSlot]),nowIso(),row.id);
    audit({ actor:req.user, action:"pm_schedule_date_updated", entity:"pm_sheet", entityId:row.id, detail:plannedDate, req });
    res.json(shapeSheet(db.prepare("SELECT * FROM pm_sheets WHERE id=?").get(row.id)));
  } catch (error) { next(error); }
});

router.post("/:id/assign", (req, res, next) => {
  try {
    requireManager(req.user);
    const row = db.prepare("SELECT * FROM pm_sheets WHERE id=?").get(req.params.id);
    if (!row) throw notFound("Fiche PM introuvable.");
    if (!visibleTo(req.user,row)) throw forbidden("Fiche hors de votre périmètre.");
    if (row.status !== "approuvee") throw bad("La planification doit être approuvée avant l'assignation.");
    const techId = clean(req.body?.technicianId);
    const supervisorId = clean(req.body?.supervisorId);
    const technician = db.prepare("SELECT * FROM users WHERE id=? AND actif=1 AND role='technicien'").get(techId);
    const supervisor = db.prepare("SELECT * FROM users WHERE id=? AND actif=1 AND role='superviseur'").get(supervisorId);
    if (!technician || (row.dept && technician.dept !== row.dept)) throw bad("Technicien actif du département requis.");
    if (!supervisor || (row.dept && supervisor.dept !== row.dept)) throw bad("Superviseur actif du département requis.");
    db.prepare("UPDATE pm_sheets SET technicianId=?,supervisorId=?,status='attribuee',updatedAt=? WHERE id=?").run(techId,supervisorId,nowIso(),row.id);
    notify({ userId:techId,title:`PM attribuée · ${row.equipmentTag}`,body:`Échéance ${row.dueDate}`,level:"info",link:`/pm/${row.id}` });
    audit({ actor:req.user, action:"pm_assigned", entity:"pm_sheet", entityId:row.id, req });
    res.json(shapeSheet(db.prepare("SELECT * FROM pm_sheets WHERE id=?").get(row.id)));
  } catch (error) { next(error); }
});

router.post("/:id/status", (req, res, next) => {
  try {
    const row = db.prepare("SELECT * FROM pm_sheets WHERE id=?").get(req.params.id);
    if (!row) throw notFound("Fiche PM introuvable.");
    if (!visibleTo(req.user,row)) throw forbidden("Fiche hors de votre périmètre.");
    const target = oneOf(req.body?.status,["approuvee","en_cours","soumise","annulee"],"statut");
    const stamp = nowIso();
    if (target === "approuvee") {
      requireManager(req.user);
      if (row.status !== "brouillon") throw bad("Seule une fiche brouillon peut être approuvée.");
      db.prepare("UPDATE pm_sheets SET status='approuvee',approvedBy=?,approvedAt=?,updatedAt=? WHERE id=?").run(req.user.id,stamp,stamp,row.id);
    } else if (target === "en_cours") {
      if (req.user.role !== "technicien" || row.technicianId !== req.user.id || row.status !== "attribuee") throw forbidden("Seul le technicien assigné peut démarrer une PM approuvée et attribuée.");
      db.prepare("UPDATE pm_sheets SET status='en_cours',updatedAt=? WHERE id=?").run(stamp,row.id);
    } else if (target === "soumise") {
      if (req.user.role !== "technicien" || row.technicianId !== req.user.id || row.status !== "en_cours") throw forbidden("Seul le technicien assigné peut soumettre sa fiche en cours.");
      const checklist = JSON.parse(row.checklistJson || "[]");
      if (checklist.some(item => !item.checked || (item.requiresValue && !String(item.value || "").trim()))) throw bad("Cochez tous les contrôles et renseignez les valeurs de mesure requises avant signature.");
      const signature = clean(req.body?.signature);
      if (!signature || signature.length > 100_000) throw bad("Signature du technicien obligatoire.");
      db.prepare("UPDATE pm_sheets SET status='soumise',technicianSignature=?,submittedAt=?,updatedAt=? WHERE id=?").run(signature,stamp,stamp,row.id);
      const reportTitle = `PM à valider · ${row.equipmentTag}`;
      const reportBody = `Fiche soumise par le technicien · ${row.dueDate}`;
      if (row.supervisorId) notify({userId:row.supervisorId,title:reportTitle,body:reportBody,level:"info",link:`/pm/${row.id}`});
      const leaders = db.prepare("SELECT id FROM users WHERE actif=1 AND (role='gestionnaire' OR (dept=? AND role IN ('manager','deputy'))) ").all(row.dept || "");
      for (const leader of leaders) notify({userId:leader.id,title:reportTitle,body:reportBody,level:"info",link:`/pm/${row.id}`});
    } else {
      requireManager(req.user);
      if (row.status === "approuvee") throw bad("Une fiche déjà approuvée ne peut pas être annulée.");
      db.prepare("UPDATE pm_sheets SET status='annulee',updatedAt=? WHERE id=?").run(stamp,row.id);
    }
    audit({ actor:req.user, action:`pm_${target}`, entity:"pm_sheet", entityId:row.id, req });
    res.json(shapeSheet(db.prepare("SELECT * FROM pm_sheets WHERE id=?").get(row.id)));
  } catch (error) { next(error); }
});

router.put("/:id", (req, res, next) => {
  try {
    const row = db.prepare("SELECT * FROM pm_sheets WHERE id=?").get(req.params.id);
    if (!row) throw notFound("Fiche PM introuvable.");
    if (req.user.role !== "technicien" || row.technicianId !== req.user.id || row.status !== "en_cours") throw forbidden("Seul le technicien assigné peut renseigner une PM en cours d'exécution.");
    const supplied = Array.isArray(req.body?.checklist) ? req.body.checklist : null;
    if (!supplied) throw bad("La checklist complète est requise.");
    const original = JSON.parse(row.checklistJson || "[]");
    const byId = new Map(supplied.map(item => [String(item.id),item]));
    const checklist = original.map(item => {
      const value = byId.get(String(item.id));
      return value ? { ...item, checked:!!value.checked, value:String(value.value ?? "").slice(0,120), remark:String(value.remark ?? "").slice(0,300) } : item;
    });
    db.prepare("UPDATE pm_sheets SET checklistJson=?,remarks=?,updatedAt=? WHERE id=?").run(JSON.stringify(checklist),clean(req.body?.remarks).slice(0,1000),nowIso(),row.id);
    audit({ actor:req.user, action:"pm_sheet_updated", entity:"pm_sheet", entityId:row.id, req });
    res.json(shapeSheet(db.prepare("SELECT * FROM pm_sheets WHERE id=?").get(row.id)));
  } catch (error) { next(error); }
});

// Hierarchical approver signs the submitted maintenance report.
router.post("/:id/approve", (req, res, next) => {
  try {
    const row = db.prepare("SELECT * FROM pm_sheets WHERE id=?").get(req.params.id);
    if (!row) throw notFound("Fiche PM introuvable.");
    if (!visibleTo(req.user,row)) throw forbidden("Fiche hors de votre périmètre.");
    const isSupervisor = req.user.role === "superviseur" && row.supervisorId === req.user.id;
    if (!isSupervisor && !["gestionnaire","manager","deputy"].includes(req.user.role)) throw forbidden("Approbation réservée au superviseur assigné ou à la hiérarchie.");
    if (row.status !== "soumise") throw bad("La fiche doit être soumise par le technicien avant validation.");
    const signature = clean(req.body?.signature);
    if (!signature || signature.length > 100_000) throw bad("Signature de validation obligatoire.");
    db.prepare("UPDATE pm_sheets SET status='terminee',supervisorSignature=?,updatedAt=? WHERE id=?").run(signature,nowIso(),row.id);
    notify({ userId:row.technicianId,title:`PM approuvée · ${row.equipmentTag}`,body:`Rapport validé par ${req.user.nom}`,level:"success",link:`/pm/${row.id}` });
    audit({ actor:req.user, action:"pm_report_approved", entity:"pm_sheet", entityId:row.id, req });
    res.json(shapeSheet(db.prepare("SELECT * FROM pm_sheets WHERE id=?").get(row.id)));
  } catch (error) { next(error); }
});

export default router;
