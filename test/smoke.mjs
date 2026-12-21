// =====================================================================
// Test de fumée — vérifie l'authentification, le RBAC et les flux CRUD.
// Usage : node test/smoke.mjs  (serveur démarré sur PORT, défaut 3000)
// =====================================================================
import assert from "node:assert/strict";

const BASE = process.env.BASE_URL || `http://127.0.0.1:${process.env.PORT || 3000}`;
const ADMIN_EMAIL = process.env.SMOKE_ADMIN_EMAIL;
const PWD = process.env.SMOKE_ADMIN_PASSWORD;
const ALLOWED_ORIGIN = (process.env.CORS_ORIGINS || "http://localhost:3000,http://127.0.0.1:3000")
  .split(",")[0]
  .trim();
if (!ADMIN_EMAIL || !PWD) {
  throw new Error("Définissez SMOKE_ADMIN_EMAIL et SMOKE_ADMIN_PASSWORD pour le compte isolé de test.");
}
let pass = 0;
let fail = 0;

async function call(path, { method = "GET", token, body, cookie, origin } = {}) {
  const headers = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;
  if (cookie) headers.Cookie = cookie;
  if (origin) headers.Origin = origin;
  const res = await fetch(BASE + path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* non JSON */ }
  return {
    status: res.status,
    body: json,
    raw: text,
    setCookie: res.headers.getSetCookie?.() || [],
    allowOrigin: res.headers.get("access-control-allow-origin"),
  };
}

function check(name, fn) {
  return (async () => {
    try {
      await fn();
      pass++;
      console.log(`  ✓ ${name}`);
    } catch (e) {
      fail++;
      console.log(`  ✗ ${name} → ${e.message}`);
    }
  })();
}

console.log(`\nTest de fumée GMAO CIMKO — ${BASE}\n`);

await check("le shell et ses dépendances navigateur locales sont servis", async () => {
  const page = await fetch(BASE + "/");
  assert.equal(page.status,200);
  const html=await page.text();
  assert.doesNotMatch(html,/https:\/\/unpkg\.com\/(?:react|react-dom|prop-types|@babel|lucide|recharts)/i,"les bibliothèques critiques ne doivent pas dépendre d'un CDN");
  for(const asset of ["react.production.min.js","react-dom.production.min.js","prop-types.min.js","babel.min.js","lucide.min.js","Recharts.js"]){
    assert.ok(html.includes(`/assets/vendor/${asset}`),`le shell doit charger ${asset}`);
    const response=await fetch(`${BASE}/assets/vendor/${asset}`);
    assert.equal(response.status,200,`${asset} doit être disponible sans CDN`);
  }
});

await check("GET /api/health répond 200", async () => {
  const r = await call("/api/health");
  assert.equal(r.status, 200);
  assert.equal(r.body.ok, true);
});

await check("CORS accepte une origine configurée et refuse une autre origine", async () => {
  const allowed = await call("/api/health", { origin: ALLOWED_ORIGIN });
  assert.equal(allowed.status, 200);
  assert.equal(allowed.allowOrigin, ALLOWED_ORIGIN);

  const denied = await call("/api/health", { origin: "https://untrusted.invalid" });
  assert.equal(denied.status, 403);
});

await check("route protégée sans jeton → 401", async () => {
  const r = await call("/api/ots");
  assert.equal(r.status, 401);
});

await check("connexion valide renvoie un jeton et l'utilisateur", async () => {
  const r = await call("/api/auth/login", { method: "POST", body: { identifier: ADMIN_EMAIL, password: PWD } });
  assert.equal(r.status, 200, r.raw);
  assert.ok(r.body.accessToken?.length > 50);
  assert.equal(r.body.user.role, "gestionnaire");
  assert.equal(r.body.user.passwordHash, undefined, "le hash ne doit jamais sortir de l'API");
});

await check("mot de passe erroné → 401", async () => {
  const r = await call("/api/auth/login", { method: "POST", body: { identifier: ADMIN_EMAIL, password: "faux-mot-de-passe" } });
  assert.equal(r.status, 401);
});

await check("refresh par cookie httpOnly → nouveau jeton", async () => {
  const login = await call("/api/auth/login", { method: "POST", body: { identifier: ADMIN_EMAIL, password: PWD } });
  const cookie = login.setCookie.find((c) => c.startsWith("gmao_rt="))?.split(";")[0];
  assert.ok(cookie, "cookie de refresh absent");
  const r = await call("/api/auth/refresh", { method: "POST", cookie });
  assert.equal(r.status, 200);
  assert.ok(r.body.accessToken?.length > 50);
});

const admin = await call("/api/auth/login", { method: "POST", body: { identifier: ADMIN_EMAIL, password: PWD } });
const T = admin.body.accessToken;

let createdEquipment;
let createdPart;
let technician;
let technicianId;
let technicianUserId;
let deputyToken;
let supervisorToken;
let supervisorUserId;
let supervisorName = "Superviseur test";
await check("création d'un compte, d'un équipement et d'un prestataire", async () => {
  const user = await call("/api/users", {
    method: "POST", token: T,
    body: { nom: "Compte Test", matricule: `T-${Date.now()}`, email: `test-${Date.now()}@cimko.cd`, role: "technicien", dept: "electrique" },
  });
  assert.equal(user.status, 201, user.raw);
  assert.ok(user.body.temporaryPassword);
  const technicianLogin = await call("/api/auth/login", {
    method: "POST",
    body: { identifier: user.body.email, password: user.body.temporaryPassword },
  });
  assert.equal(technicianLogin.status, 200, technicianLogin.raw);
  technician = technicianLogin.body.accessToken;
  technicianId = technicianLogin.body.user.id;
  technicianUserId = technicianLogin.body.user.id;

  const deputy = await call("/api/users", { method:"POST", token:T, body:{ nom:"Deputy Test", matricule:`D-${Date.now()}`, email:`deputy-${Date.now()}@cimko.cd`, role:"deputy", dept:"electrique" } });
  assert.equal(deputy.status, 201, deputy.raw);
  const deputyLogin = await call("/api/auth/login", { method:"POST", body:{identifier:deputy.body.email,password:deputy.body.temporaryPassword} });
  assert.equal(deputyLogin.status, 200, deputyLogin.raw);
  deputyToken = deputyLogin.body.accessToken;

  const supervisor = await call("/api/users", { method:"POST", token:T, body:{ nom:supervisorName, matricule:`S-${Date.now()}`, email:`supervisor-${Date.now()}@cimko.cd`, role:"superviseur", dept:"electrique" } });
  assert.equal(supervisor.status, 201, supervisor.raw);
  const supervisorLogin = await call("/api/auth/login", { method:"POST", body:{identifier:supervisor.body.email,password:supervisor.body.temporaryPassword} });
  assert.equal(supervisorLogin.status, 200, supervisorLogin.raw);
  assert.ok(supervisorLogin.body.user.allowedModules.includes("dash"),"le rôle superviseur reçoit l'accès de consultation au dashboard");
  assert.equal(supervisorLogin.body.user.permissions.includes("kpi_edit"),false,"le superviseur ne reçoit pas le droit de modifier les KPI");
  supervisorToken = supervisorLogin.body.accessToken;
  supervisorUserId = supervisorLogin.body.user.id;

  const equipment = await call("/api/equipments", {
    method: "POST", token: T,
    body: { tag: `TEST.${Date.now()}`, name: "Équipement de test", subdept: "electrique", zoneId: "111", criticality: "moyen", status: "en_service", pmSchedule:[{frequency:"M",checkType:"R",task:"Mesurer la température du palier",unit:"°C",sourceSheet:"TEST-PM.pdf",sourcePage:1},{frequency:"M",checkType:"R",task:"Check vibration (DE/NDE, horizontal/vertical)",sourceSheet:"TEST-ELECTRICAL.pdf",sourcePage:2}] },
  });
  assert.equal(equipment.status, 201, equipment.raw);
  createdEquipment = equipment.body;

  const provider = await call("/api/providers", {
    method: "POST", token: T,
    body: { name: "Prestataire de test", specialty: "autre", contractStatus: "actif" },
  });
  assert.equal(provider.status, 201, provider.raw);

  const part = await call("/api/parts", {
    method: "POST", token: T,
    body: { ref: `TEST-${Date.now()}`, name: "Pièce de test", category: "autre", zone: "100", qty: 3, threshold: 1 },
  });
  assert.equal(part.status, 201, part.raw);
  createdPart = part.body;
});

await check("les fiches PM mensuelles suivent approbation, attribution, exécution et signature hiérarchique", async () => {
  const month = new Date().toISOString().slice(0, 7);
  const generated = await call("/api/pm/generate", { method:"POST", token:T, body:{month} });
  assert.equal(generated.status, 201, generated.raw);
  const sheet = generated.body.sheets.find(item => item.equipmentTag === createdEquipment.tag);
  assert.ok(sheet, "fiche PM personnalisée absente");
  assert.equal(sheet.checklist[0].sourceSheet, "TEST-PM.pdf");
  assert.equal(sheet.checklist[0].requiresValue, true, "un relevé température doit être obligatoire");
  assert.equal(sheet.checklist.filter(item=>/^Check vibration (DE|NDE)/.test(item.label)).length, 4, "les vibrations doivent séparer DE/NDE et vertical/horizontal");
  assert.equal(sheet.checklist.some(item=>/Check vibration \(DE\/NDE/.test(item.label)), true, "le contrôle vibratoire général doit rester dans la fiche");
  const register131 = generated.body.sheets.filter(item=>item.sourceSheet==="300ELECTRICAL.pdf"&&item.sourcePage===1&&item.areaCode==="100");
  assert.equal(register131.length, 21, "le registre source 300 page 1 doit reprendre les 21 équipements du 131");
  assert.equal(generated.body.sheets.filter(item=>item.sourceSheet==="DCS.pdf").length, 61, "les équipements DCS doivent être importés du registre source");
  assert.equal(generated.body.sheets.filter(item=>item.sourceSheet==="HVAC.pdf").length, 55, "les unités HVAC doivent être importées du registre source");
  const sourcePlanned=generated.body.sheets.find(item=>item.equipmentTag==="111.BC210");
  assert.deepEqual(sourcePlanned?.plannedSlots,[0],"le planning doit reprendre le créneau lundi de la ligne source instrument avec tag exact");
  assert.ok(sourcePlanned?.plannedDate,"le premier créneau source doit produire une date valide dans le mois");
  const dcsSourcePlanned=generated.body.sheets.find(item=>item.equipmentTag==="101CS100A01");
  assert.deepEqual(dcsSourcePlanned?.plannedSlots,[0],"le créneau DCS doit être repris depuis le planning source");
  const parentAreas=new Set(generated.body.sheets.map(item=>item.areaCode));
  for(const area of ["400","500","600","700","800"])assert.ok(parentAreas.has(area),`la zone mère ${area} doit figurer dans le planning PM`);
  assert.equal(generated.body.sheets.filter(item=>item.sourceSheet==="OTHER ELECTRICAL.pdf"&&item.sourcePage===5).length, 6, "les six pompes du registre Dewatering doivent être planifiées");
  const generatorSheet=generated.body.sheets.find(item=>item.sourceSheet==="OTHER ELECTRICAL.pdf"&&item.sourcePage===6);
  assert.ok(generatorSheet, "le générateur doit être planifié selon sa cadence source");
  assert.equal(generatorSheet.frequency,"2D");
  assert.ok(generatorSheet.checklist.some(item=>item.requiresValue&&/Running hours/i.test(item.label)), "les heures moteur doivent être des valeurs requises");
  const transformerSheet=generated.body.sheets.find(item=>item.equipmentTag==="900.HT100T01");
  assert.ok(transformerSheet?.checklist.some(item=>item.sourceSheet==="OTHER ELECTRICAL.pdf"&&/oil and winding temperature/i.test(item.label)), "la gamme mensuelle transformateur doit conserver ses tâches et sa source");
  if ([6,12].includes(Number(month.slice(5,7)))) assert.ok(transformerSheet.checklist.some(item=>/silica gel/i.test(item.label)), "la tâche semestrielle transformateur doit revenir à l'échéance");
  if (Number(month.slice(5,7))===12) {
    const earthingSheets=generated.body.sheets.filter(item=>item.sourceSheet==="OTHER ELECTRICAL.pdf"&&(item.sourcePage===7||item.sourcePage===8));
    assert.equal(earthingSheets.length,41,"les 41 points de mise à la terre annuels doivent être planifiés");
    assert.ok(earthingSheets.every(item=>item.checklist.filter(field=>field.requiresValue).length===4), "les quatre mesures ohmiques rainy/dry doivent être obligatoires");
  }
  if ([3,6,9,12].includes(Number(month.slice(5,7)))) assert.equal(generated.body.sheets.filter(item=>item.sourceSheet==="OFFICE AND ACCOMODATION.pdf").length, 85, "les fiches trimestrielles Office doivent être générées sur les mois du trimestre");
  assert.equal(sheet.areaCode, "100", "la PM doit être regroupée sous la zone mère");
  assert.equal(sheet.status, "brouillon");
  const plannedDay=Array.from({length:7},(_,index)=>10+index).find(day=>new Date(`${month}-${String(day).padStart(2,"0")}T00:00:00Z`).getUTCDay()!==0);
  const plannedDate=`${month}-${String(plannedDay).padStart(2,"0")}`;
  const invalidPlanDate=await call(`/api/pm/${sheet.id}/schedule`,{method:"PUT",token:T,body:{plannedDate:`${month.slice(0,4)}-${String(Number(month.slice(5,7))===12?1:Number(month.slice(5,7))+1).padStart(2,"0")}-10`}});
  assert.equal(invalidPlanDate.status,400,"la date planifiée doit rester dans le mois sélectionné");
  const scheduled=await call(`/api/pm/${sheet.id}/schedule`,{method:"PUT",token:T,body:{plannedDate}});
  assert.equal(scheduled.status,200,scheduled.raw);
  assert.equal(scheduled.body.plannedDate,plannedDate,"la date de planning doit être enregistrée sans changer la période mensuelle");
  const scheduledWeekday=new Date(`${plannedDate}T00:00:00Z`).getUTCDay();
  assert.deepEqual(scheduled.body.plannedSlots,[Math.min(3,Math.floor((Number(plannedDate.slice(8,10))-1)/7))*6+scheduledWeekday-1],"la cellule de planning doit suivre la date manuelle");
  const sunday=`${month}-${String(Array.from({length:31},(_,index)=>index+1).find(day=>day<=new Date(Number(month.slice(0,4)),Number(month.slice(5,7)),0).getDate()&&new Date(`${month}-${String(day).padStart(2,"0")}T00:00:00Z`).getUTCDay()===0)).padStart(2,"0")}`;
  const invalidSunday=await call(`/api/pm/${sheet.id}/schedule`,{method:"PUT",token:T,body:{plannedDate:sunday}});
  assert.equal(invalidSunday.status,400,"le planning hebdomadaire doit refuser un dimanche");
  const listed = await call(`/api/pm?month=${encodeURIComponent(month)}`,{token:T});
  assert.equal(listed.status,200,listed.raw);
  assert.ok(listed.body.some(item=>item.id===sheet.id),"l'ouverture du module doit retrouver les fiches déjà enregistrées");
  const repeated = await call("/api/pm/generate", { method:"POST", token:T, body:{month} });
  assert.equal(repeated.status, 201, repeated.raw);
  assert.equal(repeated.body.created,0,"une deuxième génération ne doit pas créer de doublons");
  assert.equal(repeated.body.refreshed,0,"une deuxième génération sans changement source doit rester stable");
  assert.ok(repeated.body.sheets.some(item=>item.id===sheet.id), "la nouvelle génération doit conserver les fiches déjà créées");
  const annualYear=Number(month.slice(0,4))+1;
  const annualPlan=await call(`/api/pm/annual?year=${annualYear}`,{token:T});
  assert.equal(annualPlan.status,200,annualPlan.raw);
  const equipmentCatalog=await call("/api/equipments",{token:T});
  assert.equal(equipmentCatalog.status,200,equipmentCatalog.raw);
  const annualTags=new Set(annualPlan.body.items.map(item=>item.equipmentTag));
  assert.equal(annualPlan.body.items.length,equipmentCatalog.body.length,"le plan annuel doit avoir une ligne par équipement du registre maître");
  assert.equal(annualTags.size,annualPlan.body.items.length,"aucun équipement ne doit être dupliqué dans le plan annuel");
  assert.ok(equipmentCatalog.body.every(item=>annualTags.has(item.tag)),"le plan annuel doit contenir chaque équipement du registre maître, même sans tâche Y");
  const annualItem=annualPlan.body.items.find(item=>item.equipmentTag===createdEquipment.tag);
  assert.ok(annualItem,"un équipement avec une tâche mensuelle doit apparaître dans le plan annuel");
  assert.ok(annualItem.tasks.some(task=>task.frequency==="M"),"la liste annuelle conserve les tâches du registre sans les filtrer sur Y");
  assert.equal(annualItem.hasPmTasks,true,"l'API signale la présence des gammes source pour cet équipement");
  const annualDate=`${annualYear}-12-15`;
  const savedAnnual=await call(`/api/pm/annual/${encodeURIComponent(annualItem.equipmentTag)}/schedule`,{method:"PUT",token:T,body:{year:annualYear,plannedDate:annualDate}});
  assert.equal(savedAnnual.status,200,savedAnnual.raw);
  const invalidAnnual=await call(`/api/pm/annual/${encodeURIComponent(annualItem.equipmentTag)}/schedule`,{method:"PUT",token:T,body:{year:annualYear,plannedDate:`${annualYear+1}-01-15`}});
  assert.equal(invalidAnnual.status,400,"la date annuelle doit rester dans l'année sélectionnée");
  const annualReload=await call(`/api/pm/annual?year=${annualYear}`,{token:T});
  assert.equal(annualReload.body.items.find(item=>item.equipmentTag===annualItem.equipmentTag)?.plannedDate,annualDate,"la date annuelle doit être persistée");
  const annualMonth=`${annualYear}-12`;
  const annualExecution=await call("/api/pm/generate",{method:"POST",token:T,body:{month:annualMonth}});
  assert.equal(annualExecution.status,201,annualExecution.raw);
  const annualExecutionSheet=annualExecution.body.sheets.find(item=>item.equipmentTag===annualItem.equipmentTag);
  assert.equal(annualExecutionSheet?.plannedDate,annualDate,"la date du plan annuel doit alimenter la fiche du mois correspondant");
  assert.ok(annualExecutionSheet?.checklist.some(item=>item.frequency==="M"),"la fiche du mois planifié doit inclure les tâches PM source même sans fréquence Y");
  const premature = await call(`/api/pm/${sheet.id}/assign`, { method:"POST", token:T, body:{technicianId,supervisorId:supervisorUserId} });
  assert.equal(premature.status, 400);
  const approvedPlan = await call(`/api/pm/${sheet.id}/status`, { method:"POST", token:T, body:{status:"approuvee"} });
  assert.equal(approvedPlan.status, 200, approvedPlan.raw);
  const lockedSchedule = await call(`/api/pm/${sheet.id}/schedule`, { method:"PUT", token:T, body:{plannedDate:`${month}-12`} });
  assert.equal(lockedSchedule.status, 400, "une date ne peut plus changer après approbation du planning");
  const assignedPm = await call(`/api/pm/${sheet.id}/assign`, { method:"POST", token:T, body:{technicianId,supervisorId:supervisorUserId} });
  assert.equal(assignedPm.status, 200, assignedPm.raw);
  const started = await call(`/api/pm/${sheet.id}/status`, { method:"POST", token:technician, body:{status:"en_cours"} });
  assert.equal(started.status, 200, started.raw);
  const blankReadings = started.body.checklist.map(item=>({...item,checked:true,value:""}));
  const blankSaved = await call(`/api/pm/${sheet.id}`, { method:"PUT", token:technician, body:{checklist:blankReadings,remarks:"Mesure manquante"} });
  assert.equal(blankSaved.status, 200, blankSaved.raw);
  const missingReading = await call(`/api/pm/${sheet.id}/status`, { method:"POST", token:technician, body:{status:"soumise",signature:"signature-technicien"} });
  assert.equal(missingReading.status, 400, "la soumission doit refuser un relevé numérique obligatoire absent");
  const checklist = started.body.checklist.map(item=>({...item,checked:true,value:"68.4"}));
  const saved = await call(`/api/pm/${sheet.id}`, { method:"PUT", token:technician, body:{checklist,remarks:"Mesure conforme"} });
  assert.equal(saved.status, 200, saved.raw);
  const submitted = await call(`/api/pm/${sheet.id}/status`, { method:"POST", token:technician, body:{status:"soumise",signature:"signature-technicien"} });
  assert.equal(submitted.status, 200, submitted.raw);
  const final = await call(`/api/pm/${sheet.id}/approve`, { method:"POST", token:supervisorToken, body:{signature:"signature-superviseur"} });
  assert.equal(final.status, 200, final.raw);
  assert.equal(final.body.status, "terminee");
  assert.equal(final.body.supervisorSignature, "signature-superviseur");
});

await check("plannings sources 2026 : 5 feuilles complètes et identifiables", async () => {
  const r = await call("/api/pm/planning", { token: T });
  assert.equal(r.status, 200, r.raw);
  assert.equal(r.body.sheets.length, 5);
  const dcs = r.body.sheets.find(s => s.id === "dcs");
  assert.ok(dcs && dcs.headerRows.length >= 3 && dcs.rows.length > 10, "le planning DCS doit contenir ses en-têtes et lignes");
  assert.ok(r.body.sheets.some(s => s.id === "instrument" && s.rows.some(row => row.cells.some(c => /111BC210/.test(c)))), "le planning instrumentation doit contenir les équipements source");
  assert.ok(r.body.sheets.some(s => s.id === "calibration" && s.subtitle.toLowerCase().includes("quart")), "le planning calibration est trimestriel");
});

await check("plannings sources : génération et personnalisation pour une autre année", async () => {
  const p2027 = await call("/api/pm/planning?year=2027", { token: T });
  assert.equal(p2027.status, 200, p2027.raw);
  assert.equal(p2027.body.year, 2027);
  assert.equal(p2027.body.sheets.length, 5);
  assert.ok(p2027.body.sheets.every(sheet => String(sheet.title).includes("2027")), "les titres doivent porter l'année demandée");
  assert.ok(p2027.body.sheets.some(sheet => (sheet.headerRows || []).some(row => (row || []).some(cell => /2027/.test(String(cell))))), "les en-têtes doivent porter l'année demandée");
  const target = p2027.body.sheets.find(sheet => sheet.id === "calibration");
  const rowIndex = target.rows.findIndex(row => !row.group && (row.cells || []).some(Boolean));
  target.rows[rowIndex].cells[target.tickStart] = "√";
  const saved = await call("/api/pm/planning", { method: "PUT", token: T, body: { year: 2027, sheets: p2027.body.sheets, sourceFiles: p2027.body.sourceFiles } });
  assert.equal(saved.status, 200, saved.raw);
  assert.equal(saved.body.customized, true);
  const reread = await call("/api/pm/planning?year=2027", { token: T });
  assert.equal(reread.body.sheets.find(sheet => sheet.id === "calibration").rows[rowIndex].cells[target.tickStart], "√", "la planification annuelle doit être conservée");
  const reset = await call("/api/pm/planning?year=2027", { method: "DELETE", token: T });
  assert.equal(reset.status, 200, reset.raw);
  assert.equal(reset.body.customized, false, "la réinitialisation doit revenir au modèle de base");
  const badYear = await call("/api/pm/planning?year=abc", { token: T });
  assert.equal(badYear.status, 400);
});

await check("le rapport OT est partagé avec le registre et clôture le planning", async () => {
  const created = await call("/api/ots", {
    method: "POST", token: T,
    body: { equipmentTag: createdEquipment.tag, type: "correctif", description: "Test synchronisation rapport", superviseur: supervisorName },
  });
  assert.equal(created.status, 201, created.raw);
  const ot = created.body;

  const plan = await call("/api/plan", {
    method: "POST", token: T,
    body: { otId: ot.id, date: new Date().toISOString().slice(0, 10), zoneCode: "100", type: "preventif", title: "Test workflow" },
  });
  assert.equal(plan.status, 201, plan.raw);
  assert.equal(plan.body.status, "brouillon");
  assert.equal(plan.body.technicianId, null);
  let approved = await call(`/api/plan/${plan.body.id}/status`, { method: "POST", token: T, body: { status: "approuve" } });
  assert.equal(approved.status, 200, approved.raw);
  const approvedOt = await call(`/api/ots/${ot.id}`, { token: T });
  assert.equal(approvedOt.body.status, "validation");
  const missingAssignment = await call(`/api/plan/${plan.body.id}/status`, { method: "POST", token: T, body: { status: "attribue" } });
  assert.equal(missingAssignment.status, 400);
  const assigned = await call(`/api/plan/${plan.body.id}/status`, { method: "POST", token: T, body: { status: "attribue", technicianId } });
  assert.equal(assigned.status, 200, assigned.raw);
  const assignedOt = await call(`/api/ots/${ot.id}`, { token: T });
  assert.equal(assignedOt.body.status, "assignation");
  assert.equal(assignedOt.body.technicianId, technicianUserId);
  assert.ok(approved.body.approvedBy && assigned.body.assignedBy);
  const blockedExecution = await call(`/api/ots/${ot.id}`, { method:"PUT", token:technician, body:{status:"execution"} });
  assert.equal(blockedExecution.status, 400, blockedExecution.raw);

  const deputyApproval = await call(`/api/ots/${ot.id}/approval`, { method:"POST", token:deputyToken, body:{stage:"deputy"} });
  assert.equal(deputyApproval.status, 200, deputyApproval.raw);
  const sameUserApproval = await call(`/api/ots/${ot.id}/approval`, { method:"POST", token:deputyToken, body:{stage:"supervisor"} });
  assert.equal(sameUserApproval.status, 403, sameUserApproval.raw);
  const supervisorApproval = await call(`/api/ots/${ot.id}/approval`, { method:"POST", token:supervisorToken, body:{stage:"supervisor"} });
  assert.equal(supervisorApproval.status, 200, supervisorApproval.raw);

  const technicianSign = await call(`/api/ots/${ot.id}`, {
    method: "PUT", token: technician,
    body: { status: "execution", signature_tech: "data:image/png;base64,dGVzdA==", workOrder: { workPerformed: "Remplacement et essai fonctionnel", safety: ["loto"], actualWorkers: 2, laborRatePerHour: 35 } },
  });
  assert.equal(technicianSign.status, 200, technicianSign.raw);
  assert.equal(technicianSign.body.workOrder.workPerformed, "Remplacement et essai fonctionnel");
  assert.equal(technicianSign.body.signatureTechBy, technicianUserId);
  const timerStarted = await call(`/api/ots/${ot.id}/timer`, { method: "POST", token: technician, body: { action: "start" } });
  assert.equal(timerStarted.status, 200, timerStarted.raw);
  assert.ok(timerStarted.body.timerStartedAt);
  const managerViewDuringClock = await call(`/api/ots/${ot.id}`, { token:T });
  assert.equal(managerViewDuringClock.body.durationSeconds, 0, "le temps actif ne doit pas être révélé à la hiérarchie avant synchronisation");
  await new Promise(resolve => setTimeout(resolve, 1200));
  const timerPaused = await call(`/api/ots/${ot.id}/timer`, { method: "POST", token: technician, body: { action: "pause" } });
  assert.equal(timerPaused.status, 200, timerPaused.raw);
  assert.equal(timerPaused.body.timerStartedAt, null);
  assert.ok(timerPaused.body.durationSeconds >= 1);
  assert.ok(timerPaused.body.workOrder.workStartTime && timerPaused.body.workOrder.workFinishTime);
  assert.equal(timerPaused.body.workOrder.actualWorkers, 2);

  const imageSaved = await call(`/api/ots/${ot.id}/report-images`, {
    method: "PUT", token: technician,
    body: { images: ["data:image/png;base64,dGVzdA=="] },
  });
  assert.equal(imageSaved.status, 200, imageSaved.raw);
  assert.equal(imageSaved.body.images.length, 1);

  const inspected = await call(`/api/ots/${ot.id}`, {
    method: "PUT", token: technician,
    body: { status: "controle", rca: { symptom: "Symptôme test", why1: "cause test", cause: "cause test", remedy: "remède test" } },
  });
  assert.equal(inspected.status, 200, inspected.raw);
  assert.equal(inspected.body.rca.cause, "cause test");
  const closed = await call(`/api/ots/${ot.id}`, {
    method: "PUT", token: T,
    body: { status: "cloture", signature_supervisor: "data:image/png;base64,dGVzdA==" },
  });
  assert.equal(closed.status, 200, closed.raw);
  assert.ok(closed.body.signatureSupervisorBy);
  const frozenImage = await call(`/api/ots/${ot.id}/report-images`, { method: "PUT", token: technician, body: { images: [] } });
  assert.equal(frozenImage.status, 400, frozenImage.raw);

  const reports = await call("/api/stats/reports?days=365", { token: T });
  assert.equal(reports.status, 200, reports.raw);
  assert.ok(reports.body.ots.some(item => item.id === ot.id && item.rca?.cause === "cause test" && item.images.length === 1));

  const plans = await call("/api/plan", { token: T });
  assert.equal(plans.status, 200, plans.raw);
  assert.equal(plans.body.find(item => item.id === plan.body.id)?.status, "realise");
});

await check("catalogue maître durable : tags uniques, feuilles sources et gammes PM", async () => {
  const r = await call("/api/equipments", { token: T });
  assert.equal(r.status, 200, r.raw);
  assert.ok(r.body.length >= 1421, `catalogue attendu, reçu ${r.body.length} équipements`);
  assert.equal(r.body.filter(item=>item.tag.startsWith("DEWATERING.")).length,6);
  assert.equal(r.body.filter(item=>item.tag.startsWith("EARTHING.")).length,41);
  assert.ok(r.body.find(item=>item.tag==="800.EG610")?.pmSchedule?.some(task=>task.sourceSheet==="OTHER ELECTRICAL.pdf"&&task.frequency==="2D"));
  assert.ok(r.body.find(item=>item.tag==="900.HT100T01")?.pmSchedule?.some(task=>task.frequency==="6M"));
  assert.equal(new Set(r.body.map(item => item.tag)).size, r.body.length);
  assert.ok(r.body.some(item => item.pmChecklist?.length > 0 || item.pmSchedule?.length > 0));
  assert.ok(r.body.some(item => item.sourceSheets?.length > 0));
});

await check("KPI mensuels persistés et protégés par rôle", async () => {
  const month = new Date().toISOString().slice(0, 7);
  const saved = await call(`/api/kpis/monthly/${month}`, {
    method: "PUT", token: T,
    body: { powerConsumptionMW: 14.8, powerFactor: 0.94, spareConsumption: 3250, spareConsumptionPerClicker: 0.14, clinkerProductionTonnes: 25000, plantAvailability: 96.2, minorInjury: 1, seriousInjury: 0, fatality: 0, notes: "test" },
  });
  assert.equal(saved.status, 200, saved.raw);
  assert.equal(saved.body.powerFactor, 0.94);
  assert.equal(saved.body.powerConsumptionMW, 14.8);
  assert.equal(saved.body.spareCostPerClinker, 0.13);
  assert.equal(saved.body.spareConsumptionPerClicker, 0.14);
  assert.equal(saved.body.plantAvailability, 96.2);
  assert.equal(saved.body.preventiveCompleted, 1);
  assert.ok(saved.body.preventivePlanned >= 1);
  assert.ok(saved.body.preventivePMRate > 0 && saved.body.preventivePMRate < 1, "le taux doit rapporter la PM signée à toutes les fiches planifiées du mois");
  const list = await call("/api/kpis/monthly", { token: T });
  assert.ok(list.body.some(item => item.month === month && item.minorInjury === 1 && item.plantAvailability === 96.2));
  const forbiddenWrite = await call(`/api/kpis/monthly/${month}`, { method: "PUT", token: technician, body: { powerConsumption: 1 } });
  assert.equal(forbiddenWrite.status, 403);
});

await check("dashboard superviseur en lecture seule et dashboard interdit au technicien", async () => {
  const profile=await call("/api/auth/me",{token:supervisorToken});
  assert.equal(profile.status,200,profile.raw);
  assert.ok(profile.body.user.allowedModules.includes("dash"),"les droits actifs doivent être renvoyés par le profil");
  assert.ok(profile.body.user.allowedModules.includes("pm"),"le superviseur doit accéder aux fiches PM à valider");
  assert.ok(profile.body.user.allowedModules.includes("report"),"le superviseur dispose de reports_view et doit voir les rapports");
  const dashboard=await call("/api/stats/dashboard",{token:supervisorToken});
  assert.equal(dashboard.status,200,dashboard.raw);
  const kpis=await call("/api/kpis/monthly",{token:supervisorToken});
  assert.equal(kpis.status,200,kpis.raw);
  const month=new Date().toISOString().slice(0,7);
  const deniedWrite=await call(`/api/kpis/monthly/${month}`,{method:"PUT",token:supervisorToken,body:{plantAvailability:97}});
  assert.equal(deniedWrite.status,403,"le superviseur peut consulter les KPI mais pas les modifier");
  const technicianDashboard=await call("/api/stats/dashboard",{token:technician});
  assert.equal(technicianDashboard.status,403,"le technicien ne doit pas accéder au dashboard sans le module dash");
});

await check("RBAC : technicien refusé sur /api/users", async () => {
  const r = await call("/api/users", { token: technician });
  assert.equal(r.status, 403);
});

await check("RBAC : technicien sans permission refusé sur les rapports", async () => {
  const r = await call("/api/stats/reports", { token: technician });
  assert.equal(r.status, 403);
});

await check("RBAC : technicien autorisé sur /api/ots", async () => {
  const r = await call("/api/ots", { token: technician });
  assert.equal(r.status, 200);
  assert.ok(Array.isArray(r.body));
});

await check("création d'OT avec données valides", async () => {
  const r = await call("/api/ots", {
    method: "POST", token: T,
    body: { equipmentTag: createdEquipment.tag, type: "correctif", priority: "haute", description: "Test de fumée automatisé" },
  });
  assert.equal(r.status, 201, r.raw);
  assert.match(r.body.number, /^OT-EL-\d{4}-\d{4}$/);
  assert.equal(r.body.status, "demande");
});

await check("création d'OT refusée : type invalide", async () => {
  const r = await call("/api/ots", {
    method: "POST", token: T,
    body: { equipmentTag: createdEquipment.tag, type: "nimporte", description: "x" },
  });
  assert.equal(r.status, 400);
});

await check("création d'OT refusée : équipement inexistant", async () => {
  const r = await call("/api/ots", {
    method: "POST", token: T,
    body: { equipmentTag: "FAUX-TAG", type: "correctif", description: "x" },
  });
  assert.equal(r.status, 400);
});

await check("mouvement de stock : entrée acceptée", async () => {
  const r = await call(`/api/parts/${createdPart.id}/movement`, { method: "POST", token: T, body: { type: "entree", qty: 3, reason: "Test" } });
  assert.equal(r.status, 200);
  assert.ok(r.body.qty > 0);
});

await check("mouvement de stock : sortie excessive refusée", async () => {
  const r = await call(`/api/parts/${createdPart.id}/movement`, { method: "POST", token: T, body: { type: "sortie", qty: 999999, reason: "Test" } });
  assert.equal(r.status, 400);
});

await check("endpoints analytiques disponibles", async () => {
  for (const ep of ["/api/stats/dashboard", "/api/stats/workload", "/api/stats/recommendations", "/api/stats/recurring", "/api/stats/map"]) {
    const r = await call(ep, { token: T });
    assert.equal(r.status, 200, `${ep} → ${r.status}`);
  }
});

await check("journal d'audit réservé au gestionnaire", async () => {
  const ok = await call("/api/stats/audit", { token: T });
  assert.equal(ok.status, 200);
  const ko = await call("/api/stats/audit", { token: technician });
  assert.equal(ko.status, 403);
});

await check("déconnexion révoque la session", async () => {
  const login = await call("/api/auth/login", { method: "POST", body: { identifier: ADMIN_EMAIL, password: PWD } });
  const cookie = login.setCookie.find((c) => c.startsWith("gmao_rt="))?.split(";")[0];
  await call("/api/auth/logout", { method: "POST", cookie });
  const r = await call("/api/auth/refresh", { method: "POST", cookie });
  assert.equal(r.status, 401);
});

console.log(`\n${pass} test(s) réussi(s), ${fail} échec(s)\n`);
process.exit(fail === 0 ? 0 : 1);
