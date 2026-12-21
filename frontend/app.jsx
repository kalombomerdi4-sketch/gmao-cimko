// =====================================================================
// GMAO CIMKO — Version Industrielle v4.5 (fichier complet)
// Moteur Work Order Complet (11 Types, 7 Étapes, 5 Pourquoi, Coûts, Timer)
// =====================================================================

const { useState, useEffect, useMemo, useRef } = React;

const {
  LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, Legend, ResponsiveContainer, ComposedChart, ReferenceLine
} = window.Recharts || Recharts || {};

const toArr = (v, key) => {
  if (Array.isArray(v)) return v;
  if (key && Array.isArray(v?.[key])) return v[key];
  if (Array.isArray(v?.data)) return v.data;
  if (Array.isArray(v?.items)) return v.items;
  if (Array.isArray(v?.list)) return v.list;
  return [];
};

// Formats d'impression proposés dans l'en-tête. Le format « document » garde la taille d'origine
// de chaque document ; les formats choisis imposent la taille de page et agrandissent le texte sur A3.
const PRINT_FORMATS = {
  "": null,
  "a4-portrait": { size: "A4 portrait", margin: "8mm", zoom: 1 },
  "a4-landscape": { size: "A4 landscape", margin: "5mm", zoom: 1 },
  "a3-portrait": { size: "A3 portrait", margin: "8mm", zoom: 1.35 },
  "a3-landscape": { size: "A3 landscape", margin: "5mm", zoom: 1.35 },
  "letter-portrait": { size: "Letter portrait", margin: "8mm", zoom: 1 },
};
const PRINT_FORMAT_STORAGE_KEY = "gmao_print_format";
function getPrintFormat() {
  try { return localStorage.getItem(PRINT_FORMAT_STORAGE_KEY) || ""; } catch (_) { return ""; }
}
function setPrintFormat(value) {
  try { localStorage.setItem(PRINT_FORMAT_STORAGE_KEY, value || ""); } catch (_) { /* stockage indisponible */ }
}
// Taille d'origine de chaque document quand aucun format n'est imposé dans l'en-tête.
const DEFAULT_PRINT_SIZES = {
  "pm-plan-source": { size: "A4 landscape", margin: "5mm" },
  "annual-pm": { size: "A4 landscape", margin: "7mm" },
  "pm-form": { size: "A4 landscape", margin: "5mm" },
  "work-order": { size: "A4 portrait", margin: "8mm" },
  "cimko-report": { size: "A4 portrait", margin: "8mm" },
};
function applyPrintFormat(target) {
  const format = getPrintFormat();
  document.body.dataset.printFormat = format;
  let style = document.getElementById("print-format-style");
  if (!style) {
    style = document.createElement("style");
    style.id = "print-format-style";
    // Ajouté en fin de <body> pour passer après la feuille de style globale de l'application.
    document.body.appendChild(style);
  }
  const chosen = PRINT_FORMATS[format];
  const spec = chosen || DEFAULT_PRINT_SIZES[target] || null;
  if (!spec) { style.textContent = ""; return; }
  const zoom = chosen ? chosen.zoom : 1;
  const pageRule = name => `@page${name ? " " + name : ""} { size:${spec.size}; margin:${spec.margin}; }`;
  const zoomRule = zoom !== 1
    ? `body[data-print-format] .pm-plan-print-area, body[data-print-format] .annual-pm-print-area, body[data-print-format] #pm-print-area, body[data-print-format] #work-order-print-area, body[data-print-format] #cimko-pdf-print-area { zoom:${zoom}; }`
    : "";
  style.textContent = `@media print { ${pageRule("")} ${pageRule("pm-plan-page")} ${pageRule("pm-sheet-page")} ${pageRule("work-order-page")} ${pageRule("annual-pm-page")} ${zoomRule} }`;
}

function printOnly(target) {
  document.body.dataset.printTarget = target;
  applyPrintFormat(target);
  const clearTarget = () => {
    if (document.body.dataset.printTarget === target) delete document.body.dataset.printTarget;
  };
  window.addEventListener("afterprint", clearTarget, { once: true });
  window.print();
}

function useSourceEquipmentOrder() {
  const [rows,setRows]=useState({});
  useEffect(()=>{let active=true;fetch("/assets/source-registers/pm-page-rows.json").then(response=>response.ok?response.json():{}).then(value=>{if(active)setRows(value||{});}).catch(()=>{});return()=>{active=false;};},[]);
  return useMemo(()=>{
    const positions=new Map();let index=0;
    for(const tags of Object.values(rows||{}))for(const tag of toArr(tags))if(!positions.has(String(tag)))positions.set(String(tag),index++);
    return positions;
  },[rows]);
}
function equipmentRowsInSourceOrder(equipments, sourceOrder=new Map()) {
  const parentZone=value=>{const n=Number.parseInt(String(value||""),10);return Number.isFinite(n)?Math.floor(n/100)*100:Number.MAX_SAFE_INTEGER;};
  const collator=new Intl.Collator("en",{numeric:true,sensitivity:"base"});
  return toArr(equipments).filter(Boolean).slice().sort((a,b)=>{
    const area=parentZone(a.zoneId)-parentZone(b.zoneId);if(area)return area;
    const aOrder=sourceOrder.get(String(a.tag)),bOrder=sourceOrder.get(String(b.tag));
    if(aOrder!==undefined&&bOrder!==undefined&&aOrder!==bOrder)return aOrder-bOrder;
    if(aOrder!==undefined&&bOrder===undefined)return -1;
    if(bOrder!==undefined&&aOrder===undefined)return 1;
    return collator.compare(a.sourceTag||a.tag||"",b.sourceTag||b.tag||"")||collator.compare(a.tag||"",b.tag||"")||collator.compare(a.name||"",b.name||"");
  });
}

class ErrorBoundary extends React.Component {
  constructor(props) { super(props); this.state = { hasError: false, error: null }; }
  static getDerivedStateFromError(error) { return { hasError: true, error }; }
  componentDidCatch(error, info) { console.error("Erreur GMAO :", error, info); }
  render() {
    if (this.state.hasError) {
      return (
        <div style={{ padding: 40, maxWidth: 620, margin: "40px auto", background: "white", borderRadius: 14, boxShadow: "0 10px 30px rgba(0,0,0,0.15)", border: "1px solid #E3E8EC" }}>
          <h2 style={{ color: "#C0392B", marginTop: 0 }}>Incident d'affichage</h2>
          <pre style={{ background: "#FBE9E7", padding: 12, borderRadius: 8, fontSize: 12, overflowX: "auto" }}>{String(this.state.error)}</pre>
          <button className="btn primary" onClick={() => window.location.reload()} style={{ marginTop: 14 }}>
            Recharger la GMAO
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

const Api = {
  base: "",
  accessToken: null,
  refreshing: null,
  onAuthLost: null,

  setToken(t) { this.accessToken = t || null; },

  headers(body) {
    const h = { Accept: "application/json" };
    if (body !== undefined) h["Content-Type"] = "application/json";
    if (this.accessToken) h.Authorization = "Bearer " + this.accessToken;
    return h;
  },

  async raw(path, options = {}) {
    try {
      return await fetch(this.base + path, { credentials: "same-origin", ...options });
    } catch (e) {
      throw new Error("Serveur injoignable. Vérifiez la connexion réseau.");
    }
  },

  async req(method, path, body, { retry = true } = {}) {
    const res = await this.raw(path, {
      method,
      headers: this.headers(body),
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });

    if (res.status === 401 && retry && !path.startsWith("/api/auth/login")) {
      const ok = await this.refresh();
      if (ok) return this.req(method, path, body, { retry: false });
      if (this.onAuthLost) this.onAuthLost();
    }

    if (!res.ok) {
      let payload = {};
      try { payload = await res.json(); } catch (_) { }
      const err = new Error(payload.error || `Erreur serveur (${res.status})`);
      err.status = res.status;
      err.code = payload.code;
      throw err;
    }
    if (res.status === 204) return null;
    return res.json();
  },

  get: (p) => Api.req("GET", p),
  post: (p, b) => Api.req("POST", p, b === undefined ? {} : b),
  put: (p, b) => Api.req("PUT", p, b === undefined ? {} : b),
  del: (p) => Api.req("DELETE", p),

  async refresh() {
    if (this.refreshing) return this.refreshing;
    this.refreshing = (async () => {
      try {
        const res = await this.raw("/api/auth/refresh", { method: "POST", headers: { Accept: "application/json" } });
        if (!res.ok) { this.setToken(null); return false; }
        const data = await res.json();
        this.setToken(data.accessToken);
        return data;
      } catch (_) {
        return false;
      } finally {
        this.refreshing = null;
      }
    })();
    return this.refreshing;
  },

  async login(identifier, password) {
    const data = await this.req("POST", "/api/auth/login", { identifier, password }, { retry: false });
    this.setToken(data.accessToken);
    return data.user;
  },

  async logout() {
    try { await this.req("POST", "/api/auth/logout", {}, { retry: false }); } catch (_) { }
    this.setToken(null);
  },
};

const Icon = ({ name, size = 15, strokeWidth = 2, ...rest }) => {
  const ref = useRef(null);
  useEffect(() => {
    if (ref.current && window.lucide) {
      ref.current.innerHTML = "";
      const iconDef = window.lucide[name] || window.lucide.icons?.[name];
      const svg = iconDef ? window.lucide.createElement(iconDef) : null;
      if (svg) {
        svg.setAttribute("width", size);
        svg.setAttribute("height", size);
        svg.setAttribute("stroke-width", strokeWidth);
        for (const k in rest) svg.setAttribute(k, rest[k]);
        ref.current.appendChild(svg);
      }
    }
  }, [name, size, strokeWidth]);
  return <span ref={ref} style={{ display: "inline-flex", verticalAlign: "-2px" }} />;
};

const COLORS = {
  primaire: "#175582", primaireDark: "#0E3A5C", primaireLight: "#0F6C97",
  accent: "#00A5D5", ok: "#1E8E5A", warn: "#C8801B", danger: "#C0392B",
  violet: "#7A5AC8", text: "#1B2A38", muted: "#5B6B7A", subtle: "#93A2AF",
  border: "#E3E8EC", borderLight: "#EEF2F4",
  bg: "#F4F6F8", panel: "#FFFFFF",
};

// Dictionnaire Bilingue Global avec 11 Types d'OT et Workflow en 7 Étapes
const I18N = {
  fr: {
    appName: "GMAO CIMKO",
    company: "Cimenterie Kongo",
    motto: "To tonga Congo",
    subtitle: "Gestion de Maintenance Assistée par Ordinateur",
    badgeOrEmail: "Matricule ou email",
    password: "Mot de passe",
    signin: "Se connecter",
    signingIn: "Connexion…",
    demoAccount: "Compte de test",
    security: "Sécurité",
    signout: "Déconnexion",
    notifications: "Centre de notifications",
    markAllRead: "Tout marquer lu",
    noNotifs: "Aucune notification récente.",
    total: "Total",
    active: "Actifs",
    search: "Rechercher…",
    cancel: "Annuler",
    save: "Enregistrer",
    create: "Créer",
    update: "Mettre à jour",
    delete: "Supprimer",
    confirmDelete: "Confirmer la suppression ?",
    dash: "Dashboard",
    ot: "Ordres de Travail",
    plan: "Planning",
    pm: "Maintenance préventive",
    equip: "Équipements",
    stock: "Stock",
    prov: "Prestataires",
    report: "Rapports",
    hist: "Historique",
    reco: "Recommandations",
    map: "Carte",
    admin: "Administration",
    load: "Charge",
    dashTitle: "Supervision Industrielle de Maintenance",
    dashSub: "Usine de Songololo · Production continue de clinker et ciment",
    availability: "Disponibilité usine",
    activeOts: "OTs Actifs",
    mtbf: "MTBF moyen",
    mttr: "MTTR moyen",
    failureRate: "Taux de panne",
    evolution: "Évolution MTBF / MTTR",
    distribution: "Répartition des interventions",
    pareto: "Pareto des causes de panne (80/20)",
    // 7 Étapes de Workflow OT
    st_demande: "Demande",
    st_validation: "Validation",
    st_planification: "Planifié",
    st_assignation: "Assigné",
    st_execution: "En exécution",
    st_controle: "Contrôle qualité",
    st_cloture: "Clôturé",
    st_attente_pieces: "Attente pièces",
    // 11 Types d'OT
    type_preventif: "Préventif",
    type_correctif: "Correctif",
    type_curatif: "Curatif",
    type_predictif: "Prédictif",
    type_inspection: "Inspection",
    type_calibration: "Calibration",
    type_amelioration: "Amélioration",
    type_modification: "Modification",
    type_securite: "Sécurité",
    type_environnement: "Environnement",
    type_projet: "Projet",
    type_urgent: "Urgent",
    pr_normale: "Normale", pr_haute: "Haute", pr_critique: "Critique",
    newOt: "Nouvel Ordre de Travail (OT)",
    equipConcerned: "Équipement concerné",
    workDesc: "Description des travaux",
    assignedTech: "Technicien assigné",
    supervisor: "Superviseur",
    consumePart: "Consommer une pièce de rechange",
    deductStock: "Déduire du stock",
    rcaTitle: "Rapport de Clôture & 5 Pourquoi",
    symptom: "Symptôme observé",
    cause: "Cause identifiée",
    remedy: "Remède appliqué",
    validateRca: "Valider le rapport technique",
    planTitle: "Planning & Calendrier Préventif",
    planSub: "Interventions préventives programmées",
    scheduleMaint: "Planifier une maintenance",
    inventoryTitle: "Magasin & Pièces de Rechange",
    inventorySub: "Gestion des stocks critiques et seuils d'alerte",
    newPart: "Nouvelle référence magasin",
    lowStock: "Stock bas",
    partRef: "Réf. constructeur",
    partName: "Désignation",
    partQty: "Quantité",
    partThreshold: "Seuil d'alerte",
    partPrice: "Prix unitaire",
    equipTitle: "Parc Équipements de l'Usine",
    equipSub: "Machines et moteurs électriques/mécaniques inventoriés",
    tag: "Tag Machine",
    criticality: "Criticité",
    accountTitle: "Sécurité du Compte",
    changePwd: "Changer mon mot de passe",
    currentPwd: "Mot de passe actuel",
    newPwd: "Nouveau mot de passe",
    confirmPwd: "Confirmation",
    scanQr: "Scanner QR Code",
    showQr: "Étiquette QR Code Machine",
    digitalSignature: "Signature électronique terrain (Doigt / Stylet)",
    clearSign: "Effacer",
    saveSign: "Signer et valider",
    lotoCheck: "Consignation électrique & LOTO validée",
    overdue: "EN RETARD",
    reopen: "Rouvrir cet OT",
    startTimer: "Démarrer intervention",
    stopTimer: "Pause / Arrêt",
    elapsedTime: "Temps passé",
    totalCost: "Coût Total de l'OT",
    laborCost: "Coût Main-d'œuvre",
    partsCost: "Coût Pièces",
  },
  en: {
    appName: "CMMS CIMKO",
    company: "Cimenterie Kongo",
    motto: "To tonga Congo",
    subtitle: "Computerized Maintenance Management System",
    badgeOrEmail: "Badge number or email",
    password: "Password",
    signin: "Sign In",
    signingIn: "Signing in…",
    demoAccount: "Test Account",
    security: "Security",
    signout: "Sign Out",
    notifications: "Notification Center",
    markAllRead: "Mark all as read",
    noNotifs: "No recent notifications.",
    total: "Total",
    active: "Active",
    search: "Search…",
    cancel: "Cancel",
    save: "Save",
    create: "Create",
    update: "Update",
    delete: "Delete",
    confirmDelete: "Confirm deletion?",
    dash: "Dashboard",
    ot: "Work Orders",
    plan: "Planning",
    pm: "Preventive Maintenance",
    equip: "Equipment",
    stock: "Inventory",
    prov: "Providers",
    report: "Reports",
    hist: "History",
    reco: "Recommendations",
    map: "Plant Map",
    admin: "Administration",
    load: "Workload",
    dashTitle: "Industrial Maintenance Supervision",
    dashSub: "Songololo Plant · Continuous clinker and cement operations",
    availability: "Plant Availability",
    activeOts: "Active Work Orders",
    mtbf: "Mean MTBF",
    mttr: "Mean MTTR",
    failureRate: "Failure Rate",
    evolution: "MTBF / MTTR Trend",
    distribution: "Work Order Breakdown",
    pareto: "Pareto Failure Causes (80/20)",
    // 7 Workflow Stages
    st_demande: "Requested",
    st_validation: "Validated",
    st_planification: "Scheduled",
    st_assignation: "Assigned",
    st_execution: "In Execution",
    st_controle: "QA Inspection",
    st_cloture: "Closed",
    st_attente_pieces: "Awaiting Parts",
    // 11 Work Order Types
    type_preventif: "Preventive",
    type_correctif: "Corrective",
    type_curatif: "Curative",
    type_predictif: "Predictive",
    type_inspection: "Inspection",
    type_calibration: "Calibration",
    type_amelioration: "Improvement",
    type_modification: "Modification",
    type_securite: "Safety",
    type_environnement: "Environmental",
    type_projet: "Project",
    type_urgent: "Urgent",
    pr_normale: "Normal", pr_haute: "High", pr_critique: "Critical",
    newOt: "New Work Order (WO)",
    equipConcerned: "Target Machine / Equipment",
    workDesc: "Scope of Work",
    assignedTech: "Assigned Technician",
    supervisor: "Supervisor",
    consumePart: "Consume Spare Part",
    deductStock: "Deduct from inventory",
    rcaTitle: "Technical Work Report & 5 Whys",
    symptom: "Observed Symptom",
    cause: "Root Cause",
    remedy: "Applied Remedy",
    validateRca: "Validate Technical Report",
    planTitle: "Preventive Schedule & Calendar",
    planSub: "Planned routine interventions",
    scheduleMaint: "Schedule Intervention",
    inventoryTitle: "Warehouse & Spare Parts Inventory",
    inventorySub: "Critical items and reorder thresholds",
    newPart: "New Warehouse Part",
    lowStock: "Low Stock",
    partRef: "Part Ref.",
    partName: "Description",
    partQty: "Quantity",
    partThreshold: "Alert Threshold",
    partPrice: "Unit Cost",
    equipTitle: "Plant Equipment Assets",
    equipSub: "Inventoried electric and mechanical drives",
    tag: "Asset Tag",
    criticality: "Criticality",
    accountTitle: "Account Security",
    changePwd: "Change Password",
    currentPwd: "Current Password",
    newPwd: "New Password",
    confirmPwd: "Confirm Password",
    scanQr: "Scan QR Code",
    showQr: "Asset QR Code Label",
    digitalSignature: "Field Digital Signature (Touch / Stylus)",
    clearSign: "Clear",
    saveSign: "Sign and Confirm",
    lotoCheck: "LOTO & Electrical Lockout Verified",
    overdue: "OVERDUE",
    reopen: "Reopen Work Order",
    startTimer: "Start Work Timer",
    stopTimer: "Pause / Stop",
    elapsedTime: "Elapsed Labor Time",
    totalCost: "Total WO Cost",
    laborCost: "Labor Cost",
    partsCost: "Spare Parts Cost",
  }
};

const globalCSS = `
* { box-sizing: border-box; }
html,body,#root { height: 100%; }
body { margin: 0; font-family: 'Inter', system-ui, sans-serif; background: ${COLORS.bg}; color: ${COLORS.text}; font-size: 13.5px; }
.mono { font-family: 'IBM Plex Mono', monospace; letter-spacing: 0.02em; }
.barlow { font-family: 'Barlow', sans-serif; font-weight: 700; letter-spacing: 0.01em; }
.app { min-height: 100vh; }

.sync-bar {
  background: #0E3A5C;
  color: white;
  padding: 5px 20px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 11.5px;
  border-bottom: 1px solid rgba(255,255,255,0.1);
}

.auth-bg {
  min-height: 100vh;
  background: radial-gradient(circle at 50% 20%, #175582 0%, #0E3A5C 60%, #082136 100%);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
}
.auth-card {
  background: white;
  border-radius: 20px;
  padding: 36px 32px;
  width: 100%;
  max-width: 440px;
  box-shadow: 0 25px 65px rgba(0,0,0,0.35);
}
.auth-head { display: flex; flex-direction: column; align-items: center; text-align: center; margin-bottom: 22px; }
.auth-logo-img { height: 58px; max-width: 180px; object-fit: contain; margin-bottom: 8px; }
.auth-title { font-family: 'Barlow', sans-serif; font-weight: 800; font-size: 20px; color: #0E3A5C; }
.auth-sub { font-size: 12px; color: #5B6B7A; margin-top: 2px; }
.auth-motto { font-size: 11px; color: #175582; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; margin-top: 4px; }
.auth-error { display: flex; align-items: center; gap: 8px; background: #FBE9E7; color: #C0392B; font-size: 12.5px; padding: 10px 12px; border-radius: 8px; margin-bottom: 14px; font-weight: 500; }
.auth-field { display: flex; flex-direction: column; gap: 6px; font-size: 12px; color: #5B6B7A; font-weight: 600; margin-bottom: 14px; }
.auth-field input { width: 100%; border: 1px solid #D3DBE1; background: #F8FBFC; border-radius: 8px; padding: 11px 13px; font-size: 13.5px; outline: none; }
.auth-submit { width: 100%; background: #175582; color: white; border: none; border-radius: 9px; padding: 12px; font-size: 14px; font-weight: 700; cursor: pointer; margin-top: 4px; }
.auth-submit:hover { background: #0E3A5C; }
.auth-note { font-size: 11px; color: #93A2AF; text-align: center; margin-top: 14px; padding-top: 14px; border-top: 1px solid #EEF2F4; line-height: 1.5; }

.nav { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; background: linear-gradient(120deg, #0a2d47 0%, #0E3A5C 100%); padding: 8px 20px; position: sticky; top: 0; z-index: 100; border-bottom: 1px solid rgba(255,255,255,0.13); }
.nav-brand { display: flex; align-items: center; gap: 10px; margin-right: 8px; color: white; }
.nav-brand-logo { height: 26px; background: white; padding: 2px 6px; border-radius: 6px; object-fit: contain; }
.nav-brand-title { font-family: 'Barlow'; font-weight: 800; font-size: 14px; letter-spacing: 0.04em; }
.nav-btn { display: flex; align-items: center; gap: 6px; background: transparent; border: none; border-radius: 8px; padding: 8px 11px; font-size: 12px; font-weight: 600; cursor: pointer; color: #CFE6F3; transition: all 0.15s; white-space: nowrap; }
.nav-btn:hover { background: rgba(255,255,255,0.08); color: white; }
.nav-btn.active { background: white; color: #175582; }
.nav-user { margin-left: auto; display: flex; align-items: center; gap: 10px; color: white; }
.nav-user-info { display: flex; flex-direction: column; align-items: flex-end; }
.nav-user-name { font-size: 12px; font-weight: 600; }
.nav-user-role { font-size: 10px; color: #9FD3EC; }
.nav-user-avatar { width: 30px; height: 30px; border-radius: 50%; object-fit: cover; border: 1.5px solid white; background: #0E3A5C; }
.nav-lang { display: flex; gap: 4px; background: rgba(255,255,255,0.12); border-radius: 999px; padding: 3px; }
.nav-lang button { border: none; background: transparent; color: #CFE6F3; padding: 4px 8px; border-radius: 999px; font-size: 10.5px; font-weight: 700; cursor: pointer; }
.nav-lang button.active { background: white; color: #175582; }

.module { padding: 22px 28px; min-width:0; width:100%; }
.module > * { min-width:0; }
.module-header { background: linear-gradient(120deg, #0E3A5C 0%, #175582 65%, #0F6C97 130%); border-radius: 14px; padding: 18px 22px; display: flex; justify-content: space-between; align-items: center; color: white; flex-wrap: wrap; gap: 10px; }
.module-title-block .title { font-family: 'Barlow'; font-weight: 800; font-size: 16px; }
.module-title-block .sub { font-size: 11.5px; color: #cfe6f3; margin-top: 2px; }
.module-stats { display: flex; gap: 22px; }
.module-stats .stat { display: flex; flex-direction: column; align-items: flex-end; }
.module-stats .stat-num { font-family: 'Barlow'; font-size: 22px; font-weight: 800; line-height: 1; }
.module-stats .stat-num.warn { color: #FBBF67; }
.module-stats .stat-num.danger { color: #FF8A7A; }
.module-stats .stat-num.ok { color: #B9F0D2; }
.module-stats .stat-label { font-size: 9.5px; text-transform: uppercase; letter-spacing: 0.06em; color: #a9d2e6; }
.toolbar { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; margin-bottom: 14px; margin-top: 14px; }
.toolbar .search { display: flex; align-items: center; gap: 8px; background: white; border: 1px solid ${COLORS.border}; border-radius: 8px; padding: 8px 12px; flex: 1; min-width: 200px; color: #93A2AF; }
.toolbar .search input { background: none; border: none; outline: none; color: #1B2A38; font-size: 13.5px; width: 100%; }
.filter-pills { display: flex; flex-wrap: wrap; gap: 6px; }
.filter-pill { font-size: 12px; font-weight: 500; padding: 8px 11px; border-radius: 8px; border: 1px solid ${COLORS.border}; background: #F8FBFC; color: #5B6B7A; cursor: pointer; }
.filter-pill.is-active { background: #175582; color: white; border-color: #175582; }
.filter-pill.danger.is-active { background: #C0392B; border-color: #C0392B; }
.btn { display: flex; align-items: center; gap: 6px; border: none; padding: 9px 14px; border-radius: 8px; font-size: 12.5px; font-weight: 600; cursor: pointer; }
.btn.primary { background: #175582; color: white; }
.btn.primary:hover { background: #0E3A5C; }
.btn.secondary { background: white; color: ${COLORS.text}; border: 1px solid #D3DBE1; }
.btn.danger { background: #C0392B; color: white; }
.btn.tiny { padding: 5px 9px; font-size: 11px; }

.table-wrap { background: white; border: 1px solid ${COLORS.border}; border-radius: 14px; overflow: hidden; }
table { width: 100%; border-collapse: collapse; }
table th { text-align: left; font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; color: #93A2AF; padding: 12px 14px; border-bottom: 1px solid ${COLORS.border}; background: #FAFBFC; font-weight: 600; }
table td { padding: 11px 14px; border-bottom: 1px solid ${COLORS.borderLight}; font-size: 13.5px; }
table tr:last-child td { border-bottom: none; }
table tr.clickable:hover { background: #F8FBFC; cursor: pointer; }
.badge { font-size: 11px; padding: 4px 10px; border-radius: 999px; font-weight: 600; display: inline-flex; align-items: center; gap: 4px; }
.badge.ok { background: #E4F5EC; color: #1E8E5A; }
.badge.warn { background: #FBEFDD; color: #C8801B; }
.badge.danger { background: #FBE9E7; color: #C0392B; }
.badge.info { background: #E4F5FB; color: #175582; }
.badge.muted { background: #EEF2F4; color: #5B6B7A; }

.overlay { position: fixed; inset: 0; background: rgba(14,58,92,0.78); display: flex; align-items: center; justify-content: center; z-index: 200; padding: 20px; }
.modal { background: white; border-radius: 16px; padding: 22px; width: 100%; max-width: 480px; display: flex; flex-direction: column; gap: 14px; max-height: 90vh; overflow-y: auto; }
.modal-head { display: flex; align-items: center; justify-content: space-between; }
.modal-head h2 { font-family: 'Barlow'; font-size: 19px; font-weight: 800; margin: 0; color: #175582; }
.drawer { background: white; border-radius: 16px; width: 100%; max-width: 600px; max-height: 92vh; display: flex; flex-direction: column; overflow: hidden; }
.drawer-head { display: flex; justify-content: space-between; align-items: flex-start; padding: 20px 22px 14px; border-bottom: 1px solid ${COLORS.borderLight}; }
.drawer-body { padding: 18px 22px; overflow-y: auto; }
.field { display: flex; flex-direction: column; gap: 6px; font-size: 12.5px; color: #5B6B7A; font-weight: 600; }
.field input, .field select, .field textarea { background: #F8FBFC; border: 1px solid #D3DBE1; border-radius: 7px; padding: 9px 11px; color: #1B2A38; font-size: 13.5px; outline: none; }
.field-row { display: flex; gap: 10px; }
.field-row .field { flex: 1; }
.icon-btn { background: transparent; border: none; color: #93A2AF; cursor: pointer; padding: 6px; border-radius: 6px; display: inline-flex; align-items: center; justify-content: center; }

.kpi-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 14px; margin-bottom: 20px; }
.kpi-card { background: white; border: 1px solid ${COLORS.border}; border-radius: 14px; padding: 16px; display: flex; align-items: center; gap: 12px; }
.kpi-icon { width: 38px; height: 38px; border-radius: 9px; background: #E4F5FB; color: #175582; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
.kpi-val { font-family: 'Barlow'; font-size: 24px; font-weight: 800; color: #0E3A5C; line-height: 1; }
.chart-card { background: white; border: 1px solid ${COLORS.border}; border-radius: 14px; padding: 18px; margin-bottom: 16px; }
.chart-title { font-family: 'Barlow'; font-weight: 700; font-size: 14px; color: #0E3A5C; margin-bottom: 4px; }
.chart-grid-2 { display: grid; grid-template-columns: 1.5fr 1fr; gap: 16px; }
@media(max-width: 980px){ .chart-grid-2{ grid-template-columns: minmax(0,1fr); } }
.dashboard-module { min-width:0; width:100%; }
.dashboard-readonly-note { margin:0 0 14px; padding:9px 12px; color:#175582; background:#EAF4FA; border:1px solid #BFE3F2; border-radius:8px; font-size:12px; font-weight:700; }
.dashboard-module .module-header > *,.dashboard-module .chart-grid-2 > *, .dashboard-module .kpi-card { min-width:0; }
.dashboard-module .chart-card { max-width:100%; overflow:hidden; }
.card-list { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 12px; }
.zone-card { background: white; border: 1px solid ${COLORS.border}; border-radius: 12px; padding: 16px; cursor: pointer; }
.map-flow { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; margin-bottom: 18px; }
.flow-box { background: white; border: 1.5px solid ${COLORS.border}; border-radius: 12px; padding: 14px 12px; width: 150px; cursor: pointer; }
.flow-box.alert { border-color: #C0392B; background: #FBF3F2; }
.calendar { background: white; border: 1px solid ${COLORS.border}; border-radius: 14px; overflow: hidden; }
.calendar-head { display: grid; grid-template-columns: repeat(7, 1fr); background: #FAFBFC; }
.calendar-head div { padding: 10px; text-align: center; font-size: 11px; font-weight: 700; color: #93A2AF; }
.calendar-grid { display: grid; grid-template-columns: repeat(7, 1fr); }
.calendar-cell { min-height: 80px; border-right: 1px solid ${COLORS.borderLight}; border-bottom: 1px solid ${COLORS.borderLight}; padding: 6px; }
.cal-chip { width: 100%; text-align: left; background: #F4F8FA; border: none; border-left: 3px solid #175582; border-radius: 4px; padding: 3px 6px; font-size: 10px; cursor: pointer; margin-bottom: 3px; }
.cal-chip-annual-pm { border-left-color:#8A5CC2; background:#F6F0FB; }

/* Workflow Stepper à 7 Étapes */
.stepper-7 { display: flex; justify-content: space-between; margin: 16px 0; overflow-x: auto; padding-bottom: 4px; }
.step-item { display: flex; flex-direction: column; align-items: center; gap: 4px; min-width: 68px; flex: 1; text-align: center; }
.step-bubble { width: 26px; height: 26px; border-radius: 50%; background: #EEF2F4; color: #7C8A97; display: flex; align-items: center; justify-content: center; font-size: 10px; font-weight: 700; }
.step-item.active .step-bubble { background: #175582; color: white; }
.step-item.completed .step-bubble { background: #1E8E5A; color: white; }
.step-label { font-size: 9px; color: #5B6B7A; font-weight: 600; }

.reco-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 12px; }
.reco-card { background: white; border: 1px solid ${COLORS.border}; border-left: 3px solid ${COLORS.border}; border-radius: 12px; padding: 14px 16px; cursor: pointer; }
.reco-card.prio-haute { border-left-color: #C0392B; }

/* Gantt Timeline Styles */
.gantt-wrap { background: white; border: 1px solid ${COLORS.border}; border-radius: 14px; overflow-x: auto; }
.gantt-header { display: flex; background: #FAFBFC; border-bottom: 1px solid ${COLORS.border}; min-width: 900px; }
.gantt-row { display: flex; border-bottom: 1px solid ${COLORS.borderLight}; min-width: 900px; align-items: center; }
.gantt-task-col { width: 240px; min-width: 240px; padding: 10px 12px; border-right: 1px solid ${COLORS.border}; font-weight: 600; }
.gantt-timeline-col { flex: 1; display: grid; grid-template-columns: repeat(31, 1fr); position: relative; height: 38px; align-items: center; }
.gantt-bar { position: absolute; height: 20px; border-radius: 4px; display: flex; align-items: center; padding: 0 6px; color: white; font-size: 10px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; cursor: pointer; }


.work-order-paper { page:work-order-page; background:#fff; color:#111; border:1px solid #222; padding:16px 18px; font-family:Arial, sans-serif; font-size:9px; line-height:1.18; max-width:840px; margin:0 auto; }
.wo-header { display:flex; justify-content:space-between; align-items:center; border-bottom:2px solid #111; padding:0 0 7px; min-height:66px; }
.wo-brand { display:flex; align-items:center; gap:14px; }
.wo-brand img { width:78px; height:56px; object-fit:contain; }
.wo-header h1 { font-size:21px; margin:0 0 3px; }
.wo-document-meta { line-height:1.5; text-align:right; }
.wo-meta { display:flex; justify-content:space-between; margin:9px 0 4px; }
.wo-priority { padding:5px 0; border-bottom:1px solid #aaa; }
.wo-priority-value { font-weight:700; margin-left:8px; }
.work-order-paper h2 { font-size:11px; margin:9px 0 4px; padding:3px 5px; background:#e9eef1; border-left:3px solid #175582; text-transform:none; }
.wo-grid { width:100%; border-collapse:collapse; table-layout:fixed; margin:3px 0 6px; }
.wo-grid th,.wo-grid td { border:1px solid #555; padding:4px 5px; text-align:left; vertical-align:top; overflow-wrap:anywhere; }
.wo-grid th { background:#edf1f3; font-weight:700; }
.wo-label { font-weight:700; margin:4px 0 2px; }
.wo-box { border:1px solid #777; padding:5px; min-height:27px; white-space:pre-wrap; }
.wo-description { min-height:38px; }
.wo-execution { min-height:66px; }
.wo-short { min-height:27px; }
.wo-checks { border:1px solid #999; padding:5px; line-height:1.9; }
.wo-line-grid { display:flex; justify-content:space-between; flex-wrap:wrap; gap:5px 12px; margin:5px 0; }
.wo-signatures td { height:40px; }
.wo-signatures img { max-height:34px; max-width:140px; object-fit:contain; }
.pm-print-area { page:pm-sheet-page; display:none; width:100%; box-sizing:border-box; background:#fff; color:#111; font:9px Arial,sans-serif; }
.pm-paper-header { display:flex; justify-content:space-between; align-items:flex-start; border-bottom:2px solid #111; padding:0 0 8px; }
.pm-paper-header b { font-size:12px; }
.pm-paper-date { font-size:10px; text-align:right; }
.pm-print-area h1 { font-size:14px; text-align:center; margin:10px 0; }
.pm-paper-meta { display:flex; flex-wrap:wrap; gap:4px 15px; border:1px solid #333; padding:6px; margin-bottom:6px; }
.pm-paper-legend { font-size:7px; margin:5px 0; }
.pm-paper-table-wrap { width:100%; overflow:visible; }
.pm-paper-table { width:100%; border-collapse:collapse; table-layout:fixed; font-size:7px; line-height:1.12; }
.pm-paper-table th,.pm-paper-table td { border:1px solid #333; padding:3px 4px; text-align:left; vertical-align:top; overflow-wrap:anywhere; word-break:normal; }
.pm-paper-table th { background:#eceff1; text-align:center; }
.pm-paper-table.pm-electrical { font-size:6.4px; }
.pm-paper-table.pm-electrical th:nth-child(1),.pm-paper-table.pm-electrical td:nth-child(1) { width:10%; }
.pm-paper-table.pm-electrical th:nth-child(2),.pm-paper-table.pm-electrical td:nth-child(2) { width:4%; }
.pm-paper-table.pm-electrical th:nth-child(3),.pm-paper-table.pm-electrical td:nth-child(3) { width:5%; }
.pm-paper-table.pm-electrical th:nth-child(4),.pm-paper-table.pm-electrical td:nth-child(4) { width:5%; }
.pm-paper-table.pm-electrical th:nth-child(5),.pm-paper-table.pm-electrical td:nth-child(5) { width:3%; }
.pm-paper-table.pm-electrical th:nth-child(6),.pm-paper-table.pm-electrical td:nth-child(6) { width:4%; }
.pm-paper-table.pm-electrical th:nth-child(7),.pm-paper-table.pm-electrical td:nth-child(7) { width:14%; }
.pm-paper-table.pm-electrical th:nth-child(8),.pm-paper-table.pm-electrical td:nth-child(8) { width:4%; }
.pm-paper-table.pm-electrical th:nth-child(n+9):nth-child(-n+12),.pm-paper-table.pm-electrical td:nth-child(n+9):nth-child(-n+12) { width:4%; }
.pm-paper-table.pm-electrical th:nth-child(13),.pm-paper-table.pm-electrical td:nth-child(13) { width:4%; }
.pm-paper-table.pm-electrical th:nth-child(14),.pm-paper-table.pm-electrical td:nth-child(14) { width:5%; }
.pm-paper-table.pm-electrical th:nth-child(15),.pm-paper-table.pm-electrical td:nth-child(15) { width:14%; }
.pm-paper-table.pm-electrical th:nth-child(16),.pm-paper-table.pm-electrical td:nth-child(16) { width:8%; }
.pm-paper-table.pm-electrical th:nth-child(17),.pm-paper-table.pm-electrical td:nth-child(17) { width:2%; }
.pm-signoff-table { width:100%; border-collapse:collapse; margin-top:12px; table-layout:fixed; }
.pm-signoff-table th,.pm-signoff-table td { border:1px solid #333; padding:4px; font-size:8px; vertical-align:top; }
.pm-signoff-table th { background:#eceff1; }
.pm-signature-cell { height:55px; display:flex; flex-direction:column; align-items:center; justify-content:flex-end; gap:3px; }
.pm-signature-cell span { border-bottom:1px solid #777; display:block; width:90%; height:32px; }
.pm-signature-cell img { max-width:96%; max-height:34px; object-fit:contain; }
.pm-paper-footer { border-top:1px solid #777; padding-top:4px; margin-top:7px; font-size:7px; }
.pm-paper-remarks { border:1px solid #555; min-height:32px; padding:5px; display:flex; gap:10px; }
.pm-source-head { display:grid; grid-template-columns:90px 1.05fr 2.05fr 1.15fr; min-height:48px; border:1px solid #333; text-align:center; align-items:stretch; }
.pm-source-head > * { border-right:1px solid #555; padding:6px; display:flex; flex-direction:column; justify-content:center; }
.pm-source-head > :last-child { border-right:0; }
.pm-source-head img { width:76px; height:42px; object-fit:contain; margin:auto; }
.pm-source-location { font-weight:700; font-size:10px; }
.pm-source-title { font-weight:700; font-size:13px; }
.pm-source-department { gap:6px; font-size:7px; }
.pm-source-legend { display:grid; grid-template-columns:90px 1fr; min-height:23px; border:1px solid #333; border-top:0; align-items:center; text-align:center; font-size:6px; }
.pm-source-legend b { border-right:1px solid #555; padding:5px; }
.pm-register-actions { display:grid; gap:8px; margin:10px 0; }
.pm-assign-controls { display:flex; gap:8px; flex-wrap:wrap; }
.pm-register-scroll { overflow:auto; max-height:62vh; border:1px solid #D3DBE1; }
.pm-register-table { border-collapse:collapse; width:100%; min-width:1000px; table-layout:fixed; font-size:10px; background:#fff; }
.pm-register-table th,.pm-register-table td { border:1px solid #9aa3aa; padding:4px; text-align:center; vertical-align:middle; }
.pm-register-table thead th { position:sticky; top:0; background:#eef1f3; z-index:1; font-weight:700; }
.pm-register-table.pm-register-electrical { min-width:1550px; font-size:9px; }
.pm-register-electrical th:nth-child(1) { width:120px; }
.pm-register-electrical th:nth-child(2) { width:76px; }
.pm-register-electrical th:nth-child(3) { width:180px; }
.pm-register-electrical th:nth-child(4) { width:80px; }
.pm-register-electrical th:nth-child(5) { width:46px; }
.pm-register-electrical th:nth-child(7) { width:150px; }
.pm-register-electrical th:nth-child(15) { width:155px; }
.pm-view-switch { display:flex; gap:6px; flex-wrap:wrap; margin:12px 0; }
.pm-view-switch .btn.selected { background:#175582; color:#fff; border-color:#175582; }
.pm-planning-scroll { overflow:auto; max-height:68vh; border:1px solid #D3DBE1; background:#fff; }
.pm-planning-table { border-collapse:collapse; width:100%; min-width:1760px; table-layout:fixed; font-size:10px; }
.pm-planning-table th,.pm-planning-table td { border:1px solid #c3cbd1; padding:4px; text-align:center; vertical-align:middle; }
.pm-planning-table thead th { position:sticky; top:0; z-index:2; background:#eef1f3; }
.pm-planning-table .pm-planning-asset { min-width:230px; text-align:left; position:sticky; left:0; z-index:1; background:#fff; }
.pm-planning-table thead .pm-planning-asset { z-index:3; background:#eef1f3; }
.pm-planning-table .pm-planning-area { min-width:70px; }
.pm-planning-table .pm-planning-slot { width:29px; min-width:29px; padding:2px; }
.pm-planning-table .pm-planning-slot.active { color:#175582; font-weight:900; font-size:15px; background:#eef7fd; }
.pm-planning-table .pm-planning-week { background:#dfe8ed; }
.pm-planning-table .pm-planning-actions { min-width:180px; }
.pm-plan-table td.pm-plan-editable { cursor:pointer; }
.pm-plan-table td.pm-plan-editable:hover { background:#eaf4fb; outline:1px solid #9cc4e0; }
.pm-planning-empty { padding:18px; color:#667784; }
.pm-planning-date { width:132px; min-width:132px; }
.annual-pm-wrap { display:flex; flex-direction:column; gap:10px; }
.annual-pm-note { padding:10px 12px; border:1px solid #D8E2E8; border-left:3px solid #175582; border-radius:8px; background:#F8FBFC; color:#526675; font-size:12px; line-height:1.45; }
.annual-pm-scroll { overflow:auto; max-height:70vh; border:1px solid #D3DBE1; background:#fff; }
.annual-pm-table { border-collapse:collapse; width:100%; min-width:1180px; table-layout:fixed; font-size:10px; }
.annual-pm-table th,.annual-pm-table td { border:1px solid #c3cbd1; padding:5px 4px; text-align:center; vertical-align:middle; }
.annual-pm-table thead th { position:sticky; top:0; z-index:2; background:#eef1f3; }
.annual-pm-toolbar { flex-wrap:wrap; align-items:flex-start; }
.annual-pm-year { display:flex; align-items:center; gap:8px; background:#fff; padding:6px 10px; border:1px solid #E3E8EC; border-radius:8px; }
.annual-pm-year input { width:90px; }
.annual-pm-filter { min-width:155px; max-width:220px; padding:6px; border:1px solid #D3DBE1; border-radius:8px; background:#fff; }
.annual-pm-filter[multiple] { min-height:70px; }
.annual-pm-table th:nth-child(1),.annual-pm-select { width:36px; }
.annual-pm-table th:nth-child(2) { width:280px; text-align:left; }
.annual-pm-table th:nth-child(3) { width:48px; }
.annual-pm-table th:nth-child(4) { width:82px; }
.annual-pm-table th:nth-child(n+5):nth-child(-n+16) { width:34px; }
.annual-pm-table th:last-child { width:142px; }
.annual-pm-print-area { display:none; }
.annual-pm-asset { text-align:left!important; }
.annual-pm-asset > * { display:block; }
.annual-pm-asset span { margin-top:2px; color:#526675; }
.annual-pm-asset small { margin-top:2px; color:#7A8993; font-size:8px; line-height:1.25; }
.annual-pm-month.selected { background:#EAF4FA; color:#175582; font-weight:900; font-size:14px; }
.annual-pm-date input { width:100%; min-width:0; padding:4px 2px; font-size:10px; }
@media (max-width:760px) { .pm-planning-table { min-width:1500px; } .pm-planning-table .pm-planning-asset { min-width:190px; } }
.pm-cell-input { width:100%; min-width:40px; box-sizing:border-box; border:0; border-bottom:1px solid #aab2b8; border-radius:0; padding:4px 2px; font:inherit; color:#111; background:transparent; text-align:center; }
.pm-cell-input:focus { outline:2px solid #175582; background:#f3faff; }
.pm-register-actions .signature-pad { max-width:380px; }
.pm-plan-scroll { overflow-x:auto; background:#fff; border:1px solid #E3E8EC; border-radius:8px; }
.pm-plan-banner { display:flex; align-items:stretch; gap:8px; background:#fff; border:1px solid #444; border-bottom:0; padding:4px 6px; }
.pm-plan-banner img { width:64px; height:38px; object-fit:contain; }
.pm-plan-banner .pm-plan-title { flex:1; text-align:center; display:flex; flex-direction:column; justify-content:center; }
.pm-plan-banner .pm-plan-title span { font-size:13px; font-weight:800; }
.pm-plan-banner .pm-plan-title b { font-size:14px; }
.pm-plan-banner .pm-plan-code { border-left:1px solid #444; padding-left:10px; display:flex; flex-direction:column; justify-content:center; align-items:center; min-width:110px; }
.pm-plan-table { width:100%; border-collapse:collapse; background:#fff; font-size:10px; }
.pm-plan-table th, .pm-plan-table td { border:1px solid #555; padding:1px 2px; text-align:center; white-space:nowrap; }
.pm-plan-table th { background:#f1f4f7; font-weight:700; font-size:9.5px; }
.pm-plan-table td:nth-child(2), .pm-plan-table td:nth-child(3) { text-align:left; max-width:220px; overflow:hidden; text-overflow:ellipsis; }
.pm-plan-table .pm-plan-group-row td { background:#d7e8f7; font-weight:700; }
.pm-plan-table .pm-plan-tick { background:#d9f2d0; font-weight:700; }
.pm-plan-footer { text-align:right; font-size:10px; color:COLORS.muted; padding:4px; }
@media print {
  @page pm-plan-page { size:A4 landscape; margin:5mm; }
  .pm-plan-print-area { page:pm-plan-page; font:5.5pt Arial,sans-serif; color:#111; width:100%; }
  .pm-plan-print-area .pm-plan-banner { border:1px solid #333; padding:2px 4px; margin-bottom:2px; }
  .pm-plan-print-area .pm-plan-banner img { width:48px; height:28px; }
  .pm-plan-print-area .pm-plan-title span { font-size:7pt; }
  .pm-plan-print-area .pm-plan-title b { font-size:8pt; }
  .pm-plan-print-area .pm-plan-scroll { overflow:visible; border:0; }
  .pm-plan-print-area table { width:100%; border-collapse:collapse; table-layout:fixed; }
  .pm-plan-print-area th, .pm-plan-print-area td { border:0.4pt solid #333; padding:0.4pt 1pt; font-size:4.4pt; line-height:1.05; overflow:hidden; }
  .pm-plan-print-area thead { display:table-header-group; }
  .pm-plan-print-area tr { break-inside:avoid; page-break-inside:avoid; }
  .pm-plan-print-area .pm-plan-group-row td { background:#d7e8f7!important; -webkit-print-color-adjust:exact; print-color-adjust:exact; }
  .pm-plan-print-area .pm-plan-tick { background:#d9f2d0!important; -webkit-print-color-adjust:exact; print-color-adjust:exact; }
  .pm-plan-print-area .pm-plan-footer { display:none; }
}
@media print {
  @page { size:A4 portrait; margin:8mm; }
  @page pm-sheet-page { size:A4 landscape; margin:5mm; }
  @page work-order-page { size:A4 portrait; margin:8mm; }
  @page annual-pm-page { size:A4 landscape; margin:7mm; }
  .pm-print-area { page:pm-sheet-page; font-size:7pt; }
  .annual-pm-print-area { page:annual-pm-page; font:7pt Arial,sans-serif; color:#111; width:100%; }
  .annual-pm-print-area header { display:flex; justify-content:space-between; align-items:center; border:1px solid #333; padding:6px 8px; margin-bottom:5px; }
  .annual-pm-print-area header b,.annual-pm-print-area header span { display:block; }
  .annual-pm-print-area header b { font-size:10pt; }
  .annual-pm-print-area header span,.annual-pm-print-area header small { font-size:7pt; }
  .annual-pm-print-area table { width:100%; border-collapse:collapse; table-layout:fixed; }
  .annual-pm-print-area th,.annual-pm-print-area td { border:1px solid #333; padding:2px 3px; text-align:center; vertical-align:middle; overflow-wrap:anywhere; }
  .annual-pm-print-area thead { display:table-header-group; }
  .annual-pm-print-area tbody tr { break-inside:avoid; page-break-inside:avoid; }
  .annual-pm-print-area th:nth-child(1) { width:9%; }
  .annual-pm-print-area th:nth-child(2) { width:22%; text-align:left; }
  .annual-pm-print-area th:nth-child(3) { width:5%; }
  .annual-pm-print-area th:nth-child(4) { width:8%; }
  .annual-pm-print-area th:nth-child(n+5):nth-child(-n+16) { width:2.7%; }
  .annual-pm-print-area th:last-child { width:10%; }
  .annual-pm-print-area td:nth-child(2) { text-align:left; }
  .annual-pm-print-area td small { display:block; font-size:5.5pt; color:#444; margin-top:2px; }
  .annual-pm-print-area td.planned { background:#eaf4fa!important; font-weight:bold; }
  .annual-pm-print-area footer { border-top:1px solid #777; padding-top:3px; margin-top:5px; font-size:6pt; }
  .pm-source-head { grid-template-columns:72px 1.05fr 2.05fr 1.15fr; min-height:39px; break-inside:avoid; }
  .pm-source-head > * { padding:3px; }
  .pm-source-head img { width:58px; height:32px; }
  .pm-source-title { font-size:9pt; line-height:1.05; }
  .pm-source-location { font-size:8pt; }
  .pm-source-department { font-size:6.5pt; gap:2px; }
  .pm-source-legend { min-height:17px; font-size:5.8pt; line-height:1.05; }
  .pm-source-legend b { padding:2px; }
  .pm-paper-table { font-size:6.8pt; line-height:1.04; }
  .pm-paper-table.pm-electrical { font-size:6.1pt; }
  .pm-paper-table th,.pm-paper-table td { padding:1.2px 2px; height:auto; }
  .pm-paper-table thead { display:table-header-group; }
  .pm-paper-table tr { break-inside:avoid; page-break-inside:avoid; }
  .pm-signoff-table { margin-top:5px; break-inside:avoid; page-break-inside:avoid; }
  .pm-signoff-table th,.pm-signoff-table td { padding:2px 3px; height:15px; font-size:6.7pt; }
  .pm-signature-cell { height:21px; }
  .pm-signature-cell span { height:12px; }
  .pm-signature-cell img { max-height:18px; }
  .pm-paper-footer { margin-top:4px; padding-top:2px; font-size:6pt; }
  .pm-paper-remarks { min-height:16px; padding:3px; break-inside:avoid; }
  .work-order-paper { page:work-order-page; max-width:none; width:100%; padding:0; border:0; font-size:8.5pt; line-height:1.12; }
  .work-order-paper h2 { margin:5px 0 3px; font-size:9pt; break-after:avoid; }
  .work-order-paper .wo-grid th,.work-order-paper .wo-grid td { padding:2px 3px; }
  .work-order-paper .wo-box { padding:3px; min-height:18px; }
  .work-order-paper .wo-description { min-height:26px; }
  .work-order-paper .wo-execution { min-height:42px; }
  .work-order-paper .wo-signatures td { height:30px; }
  .pm-register-actions,.pm-register-scroll { display:none !important; }
}

/* Organigramme Tree Styles */
.org-tree { display: flex; flex-direction: column; align-items: center; gap: 20px; padding: 20px; }
.org-level { display: flex; justify-content: center; gap: 16px; flex-wrap: wrap; }
.org-card { background: white; border: 1px solid #D3DBE1; border-top: 3px solid #175582; border-radius: 10px; padding: 10px 14px; width: 175px; text-align: center; box-shadow: 0 4px 12px rgba(0,0,0,0.06); }
.org-avatar { width: 44px; height: 44px; border-radius: 50%; object-fit: cover; margin-bottom: 6px; border: 2px solid #E3E8EC; }

/* Impression A4 du Rapport CIMKO */
@media print {
  html,body,#root,.app { min-height:0!important; height:auto!important; overflow:visible!important; }
  body * { visibility:hidden; }
  body[data-print-target="cimko-report"] #cimko-pdf-print-area, body[data-print-target="cimko-report"] #cimko-pdf-print-area *,
  body[data-print-target="work-order"] #work-order-print-area, body[data-print-target="work-order"] #work-order-print-area *,
  body[data-print-target="pm-form"] #pm-print-area, body[data-print-target="pm-form"] #pm-print-area *,
  body[data-print-target="annual-pm"] #annual-pm-print-area, body[data-print-target="annual-pm"] #annual-pm-print-area *,
  body[data-print-target="pm-plan-source"] #pm-plan-print-area, body[data-print-target="pm-plan-source"] #pm-plan-print-area *,
  body[data-print-target="equipment-label"] .equipment-label, body[data-print-target="equipment-label"] .equipment-label *,
  body[data-print-target="org-chart"] .org-tree, body[data-print-target="org-chart"] .org-tree * { visibility:visible; }
  body[data-print-target="cimko-report"] .overlay, body[data-print-target="work-order"] .overlay, body[data-print-target="pm-form"] .overlay { position:static!important; inset:auto!important; display:block!important; overflow:visible!important; padding:0!important; background:transparent!important; }
  body[data-print-target="cimko-report"] .modal, body[data-print-target="work-order"] .modal, body[data-print-target="pm-form"] .drawer { position:static!important; display:block!important; width:auto!important; max-width:none!important; max-height:none!important; overflow:visible!important; padding:0!important; border:0!important; border-radius:0!important; box-shadow:none!important; background:transparent!important; }
  body[data-print-target="work-order"] .modal-head, body[data-print-target="pm-form"] .drawer-head, body[data-print-target="cimko-report"] .modal-head,
  body[data-print-target="work-order"] .modal > div:last-child { display:none!important; }
  body[data-print-target="work-order"] .modal > div:not(#work-order-print-area), body[data-print-target="pm-form"] .drawer-body { overflow:visible!important; max-height:none!important; padding:0!important; }
  body[data-print-target="org-chart"] .org-tree, body[data-print-target="equipment-label"] .equipment-label { position:absolute; left:0; top:0; margin:0; }
  body[data-print-target="cimko-report"] #cimko-pdf-print-area { position:static!important; width:100%; margin:0; padding:8mm; background:#fff!important; color:#000!important; }
  body[data-print-target="work-order"] #work-order-print-area { position:static!important; width:100%; margin:0; padding:0; background:#fff!important; color:#000!important; }
  body[data-print-target="pm-form"] #pm-print-area { display:block!important; position:static!important; width:100%; margin:0; padding:0; background:#fff!important; color:#000!important; }
  body[data-print-target="annual-pm"] #annual-pm-print-area { display:block!important; position:static!important; width:100%; margin:0; padding:0; background:#fff!important; color:#000!important; }
  body[data-print-target="pm-plan-source"] #pm-plan-print-area { display:block!important; position:static!important; width:100%; margin:0; padding:0; background:#fff!important; color:#000!important; }
  .no-print { display:none!important; }
  .pdf-page-break { break-after:page; page-break-after:always; }
  #cimko-pdf-print-area,#work-order-print-area,#pm-print-area { box-sizing:border-box; }
}

.credit-line { text-align: center; font-size: 11px; color: #93A2AF; margin-top: 12px; letter-spacing: 0.03em; }
.app-credit { text-align: center; font-size: 11.5px; color: #93A2AF; padding: 18px 12px calc(24px + env(safe-area-inset-bottom)); letter-spacing: 0.03em; }
.app-credit b { color: #175582; font-weight: 700; }

/* ===== Adaptation téléphone / tablette / application installée ===== */
.nav-links { display: contents; }
.nav-burger { display: none; }
.nav { padding-top: max(8px, env(safe-area-inset-top)); }
body { overscroll-behavior-y: contain; -webkit-text-size-adjust: 100%; }
.table-wrap { overflow-x: auto; -webkit-overflow-scrolling: touch; }
.sync-bar > div:first-child { min-width: 0; flex: 1; }
.sync-bar > div:first-child span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

@media (max-width: 900px) {
  .nav { padding: 8px 10px; gap: 8px; }
  .nav-burger { display: inline-flex; align-items: center; justify-content: center; background: rgba(255,255,255,0.14); color: white; border: none; border-radius: 8px; padding: 7px 9px; cursor: pointer; margin-left: auto; }
  .nav-links { display: none; order: 20; width: 100%; flex-direction: column; gap: 4px; padding-top: 8px; margin-top: 2px; border-top: 1px solid rgba(255,255,255,0.15); }
  .nav-links.open { display: flex; }
  .nav-links .nav-btn { width: 100%; padding: 12px 14px; font-size: 14px; justify-content: flex-start; }
  .nav-user { margin-left: 0; gap: 6px; }
  .nav-user-info { display: none; }
  .module { padding: 12px; }
  .module-header { padding: 14px; border-radius: 12px; }
  .module-stats { gap: 14px; flex-wrap: wrap; }
  .module-stats .stat { align-items: flex-start; }
  .toolbar { gap: 8px; }
  .toolbar .search { min-width: 100%; }
  .filter-pills { width: 100%; }
  .table-wrap table { min-width: 680px; }
  .table-wrap th, .table-wrap td { white-space: nowrap; }
  .table-wrap td:nth-child(2) { white-space: normal; min-width: 170px; }
  .kpi-grid { grid-template-columns: repeat(2, 1fr); gap: 10px; }
  .kpi-card { padding: 12px; }
  .chart-card { padding: 12px; }
  .overlay { padding: 8px; }
  .modal, .drawer { max-width: 100%; max-height: 94vh; border-radius: 14px; }
  .modal { padding: 16px; }
  .drawer-head { padding: 14px 14px 10px; }
  .drawer-body { padding: 12px 14px; }
  .field-row { flex-wrap: wrap; }
  .field-row .field { min-width: 140px; }
  .field input, .field select, .field textarea, .auth-field input, .toolbar .search input { font-size: 16px; }
  .calendar-cell { min-height: 54px; padding: 3px; }
  .calendar-head div { padding: 6px 2px; font-size: 10px; }
  .cal-chip { font-size: 9px; padding: 2px 3px; }
  .flow-box { width: calc(50% - 6px); }
  .reco-grid, .card-list { grid-template-columns: 1fr; }
  .notif-panel { position: fixed !important; left: 8px !important; right: 8px !important; top: 58px !important; width: auto !important; }
  .sync-bar { padding: 5px 10px; font-size: 11px; }
  .dashboard-module .chart-grid-2 { grid-template-columns: minmax(0,1fr); }
  .dashboard-module .module-header { align-items: stretch; }
  .dashboard-module .module-header > div:last-child { justify-content: space-between; }
  .dashboard-module .chart-grid-2 > *, .dashboard-module .chart-card { min-width:0; }
}
@media (max-width: 600px) {
  .dashboard-module .kpi-grid { grid-template-columns: repeat(2,minmax(0,1fr)); gap:8px; }
  .dashboard-module .kpi-card { gap:8px; padding:10px; }
  .dashboard-module .kpi-icon { width:32px; height:32px; flex:0 0 32px; }
  .dashboard-module .kpi-val { font-size:clamp(18px,6vw,24px); }
  .dashboard-module .chart-card { padding:11px; }
  .dashboard-module .field-row { display:grid; grid-template-columns:minmax(0,1fr); }
  .dashboard-module .field { min-width:0!important; width:100%; }
}
@media (max-width: 360px) {
  .dashboard-module .kpi-grid { grid-template-columns:minmax(0,1fr); }
}
@media (max-width: 520px) {
  .nav-brand-title { display: none; }
  .nav-lang button { padding: 4px 6px; }
  .auth-bg { padding: 12px; align-items: flex-start; }
  .auth-card { padding: 24px 18px; margin-top: 24px; }
  .module-title-block .title { font-size: 15px; }
  .btn { padding: 10px 12px; }
}
@media screen and (max-width: 720px) {
  #root div[style*="grid-template-columns: 1fr 1fr"]:not(#cimko-pdf-print-area *),
  #root div[style*="grid-template-columns: 260px 1fr"]:not(#cimko-pdf-print-area *),
  #root div[style*="grid-template-columns: 170px 1fr"]:not(#cimko-pdf-print-area *),
  #root div[style*="grid-template-columns: 90px 1fr"]:not(#cimko-pdf-print-area *),
  #root div[style*="grid-template-columns: 1.3fr 1fr"]:not(#cimko-pdf-print-area *),
  #root div[style*="grid-template-columns: 130px 1fr 140px"]:not(#cimko-pdf-print-area *) { grid-template-columns: minmax(0,1fr) !important; }
  #root div[style*="grid-template-columns: repeat(4, 1fr)"]:not(#cimko-pdf-print-area *) { grid-template-columns: repeat(2,minmax(0,1fr)) !important; }
}
@media screen { #cimko-pdf-print-area { overflow-x: auto; } }
`;

const ROLE_META = {
  gestionnaire: { fr: "Gestionnaire", en: "Maintenance Manager", color: "#175582", level: 0 },
  manager:      { fr: "Manager", en: "Manager (H.O.D)", color: "#175582", level: 1 },
  deputy:       { fr: "Deputy Manager", en: "Deputy Manager (D.M)", color: "#175582", level: 1 },
  assistant:    { fr: "Assistant Manager", en: "Assistant Manager", color: "#0F6C97", level: 2 },
  superviseur:  { fr: "Superviseur", en: "Supervisor", color: "#00A5D5", level: 3 },
  ingenieur:    { fr: "Ingénieur", en: "Engineer", color: "#C8801B", level: 3 },
  technicien:   { fr: "Technicien", en: "Technician", color: "#7A5AC8", level: 4 },
};

const DEPT_META = {
  electrique: { fr: "Électrique & Instrumentation", en: "Electrical & Instrumentation", color: "#C8801B", soft: "#FBEFDD" },
  mecanique:  { fr: "Mécanique", en: "Mechanical", color: "#4B5A68", soft: "#EAEDF0" },
};

// 11 Types d'OT avec couleurs industrielles
const OT_TYPE_META = {
  preventif:     { color: "#175582", fr: "Préventif", en: "Preventive" },
  correctif:     { color: "#C8801B", fr: "Correctif", en: "Corrective" },
  curatif:       { color: "#E67E22", fr: "Curatif", en: "Curative" },
  predictif:     { color: "#2980B9", fr: "Prédictif", en: "Predictive" },
  inspection:    { color: "#16A085", fr: "Inspection", en: "Inspection" },
  calibration:   { color: "#8E44AD", fr: "Calibration", en: "Calibration" },
  amelioration:  { color: "#27AE60", fr: "Amélioration", en: "Improvement" },
  modification:  { color: "#D35400", fr: "Modification", en: "Modification" },
  securite:      { color: "#C0392B", fr: "Sécurité", en: "Safety" },
  environnement: { color: "#2ECC71", fr: "Environnement", en: "Environmental" },
  projet:        { color: "#34495E", fr: "Projet", en: "Project" },
};

function DeptBadge({ dept, lang = "fr" }) {
  if (!dept) return <span className="badge muted">Global</span>;
  const label = DEPT_META[dept]?.[lang] || dept;
  return <span className="badge" style={{ background: DEPT_META[dept]?.soft || "#EEF2F4", color: DEPT_META[dept]?.color || "#5B6B7A" }}>{label}</span>;
}
function StatusBadge({ status, lang = "fr" }) {
  const t = I18N[lang] || I18N.fr;
  const label = t["st_" + status] || status;
  const colorMap = {
    demande: COLORS.subtle, validation: COLORS.accent, planification: COLORS.primaire,
    assignation: COLORS.violet, execution: COLORS.warn, controle: "#2980B9",
    cloture: COLORS.primaireDark, attente_pieces: COLORS.danger
  };
  const color = colorMap[status] || COLORS.subtle;
  return <span className="badge" style={{ background: color + "22", color }}>{label}</span>;
}
function TypeBadge({ type, lang = "fr" }) {
  const meta = OT_TYPE_META[type] || { color: COLORS.primaire, fr: type, en: type };
  const label = meta[lang] || meta.fr;
  return <span className="badge" style={{ background: meta.color + "18", color: meta.color }}>{label}</span>;
}
function PriorityBadge({ priority, lang = "fr" }) {
  const t = I18N[lang] || I18N.fr;
  const map = { normale: { color: COLORS.muted, label: t.pr_normale }, haute: { color: COLORS.warn, label: t.pr_haute }, critique: { color: COLORS.danger, label: t.pr_critique } };
  const p = map[priority] || map.normale;
  return <span className="badge" style={{ background: p.color + "22", color: p.color }}>{p.label}</span>;
}
function ToastArea({ msg, onClear }) {
  if (!msg) return null;
  return (
    <div style={{ position:"fixed", top:75, right:24, background: msg.kind==="error" ? "#FBE9E7" : "#E4F5EC", color: msg.kind==="error" ? "#C0392B" : "#1E8E5A", padding:"10px 16px", borderRadius:8, fontWeight:600, zIndex: 400, boxShadow:"0 6px 18px rgba(0,0,0,0.12)" }}>
      {msg.text}
      <button className="icon-btn" onClick={onClear} style={{ marginLeft: 10 }}><Icon name="x" size={12} /></button>
    </div>
  );
}
function Modal({ title, onClose, children, footer, maxWidth = 520 }) {
  return (
    <div className="overlay" onClick={onClose}>
      <div className="modal" style={{ maxWidth }} onClick={e=>e.stopPropagation()}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose}><Icon name="x" size={16} /></button>
        </div>
        {children}
        {footer && <div style={{ display:"flex", justifyContent:"flex-end", gap:8, marginTop:10 }}>{footer}</div>}
      </div>
    </div>
  );
}
function Drawer({ eyebrow, title, subtitle, onClose, children, footer }) {
  return (
    <div className="overlay" onClick={onClose}>
      <div className="drawer" onClick={e=>e.stopPropagation()}>
        <div className="drawer-head">
          <div>
            {eyebrow && <div style={{ fontSize:11, color:"#93A2AF", textTransform:"uppercase" }}>{eyebrow}</div>}
            <h2 style={{ margin:"4px 0", fontFamily:"Barlow", color:"#0E3A5C" }}>{title}</h2>
            {subtitle && <div style={{ fontSize:12, color:"#93A2AF" }}>{subtitle}</div>}
          </div>
          <button className="icon-btn" onClick={onClose}><Icon name="x" size={18} /></button>
        </div>
        <div className="drawer-body">{children}</div>
        {footer && <div style={{ padding:"14px 22px", borderTop:"1px solid #EEF2F4", display:"flex", justifyContent:"flex-end", gap:8 }}>{footer}</div>}
      </div>
    </div>
  );
}

// =====================================================================
// COMPOSANT : PAD DE SIGNATURE ÉLECTRONIQUE TACTILE
// =====================================================================
function SignatureCanvasPad({ onSave, title, lang = "fr" }) {
  const t = I18N[lang] || I18N.fr;
  const canvasRef = useRef(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [hasSigned, setHasSigned] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    ctx.lineWidth = 2.5;
    ctx.lineCap = "round";
    ctx.strokeStyle = "#0E3A5C";
  }, []);

  const getPos = (e) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return { x: clientX - rect.left, y: clientY - rect.top };
  };

  const startDraw = (e) => {
    setIsDrawing(true);
    const pos = getPos(e);
    const ctx = canvasRef.current.getContext("2d");
    ctx.beginPath();
    ctx.moveTo(pos.x, pos.y);
  };

  const draw = (e) => {
    if (!isDrawing) return;
    const pos = getPos(e);
    const ctx = canvasRef.current.getContext("2d");
    ctx.lineTo(pos.x, pos.y);
    ctx.stroke();
    setHasSigned(true);
  };

  const stopDraw = () => setIsDrawing(false);

  const clear = () => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasSigned(false);
    onSave?.("");
  };

  return (
    <div style={{ background: "#F8FBFC", border: "1px solid #D3DBE1", borderRadius: 8, padding: 12, margin: "12px 0" }}>
      <div style={{ fontSize: 11, fontWeight: 700, color: COLORS.primaire, marginBottom: 6 }}>
        <Icon name="pen-tool" size={13} /> {title || t.digitalSignature}
      </div>
      <canvas
        ref={canvasRef}
        width={340}
        height={95}
        style={{ background: "white", border: "1px dashed #B8C7D3", borderRadius: 6, width: "100%", touchAction: "none" }}
        onMouseDown={startDraw}
        onMouseMove={draw}
        onMouseUp={stopDraw}
        onTouchStart={startDraw}
        onTouchMove={draw}
        onTouchEnd={stopDraw}
      />
      <div style={{ display: "flex", gap: 8, marginTop: 6, justifyContent: "flex-end" }}>
        <button type="button" className="btn tiny secondary" onClick={clear}>{t.clearSign}</button>
        <button 
          type="button" 
          className="btn tiny primary" 
          disabled={!hasSigned}
          onClick={() => onSave(canvasRef.current.toDataURL())}
        >
          {t.saveSign}
        </button>
      </div>
    </div>
  );
}

function equipmentTagFromQr(decoded) {
  const value = String(decoded || "").trim();
  const match = value.match(/^CIMKO:EQ:[^:]+:(.+)$/i);
  if (match) return match[1].trim();
  if (/^CIMKO:/i.test(value)) return value.slice(6).trim();
  return value;
}

function QrCodeDisplay({ tag, equipmentId, size = 120 }) {
  const containerRef = useRef(null);
  useEffect(() => {
    if (!containerRef.current) return;
    containerRef.current.innerHTML = "";
    try {
      if (window.qrcode) {
        const qr = window.qrcode(0, "M");
        qr.addData(`CIMKO:EQ:${equipmentId || tag}:${tag}`);
        qr.make();
        containerRef.current.innerHTML = qr.createSvgTag({ scalable: true });
        const svg = containerRef.current.querySelector("svg");
        if (svg) { svg.style.width = `${size}px`; svg.style.height = `${size}px`; }
      } else {
        const fallback = document.createElement("div");
        fallback.textContent = "QR indisponible hors connexion";
        fallback.style.cssText = "font-size:10px;text-align:center;color:#B42318;padding:8px";
        containerRef.current.appendChild(fallback);
      }
    } catch (_) {
      containerRef.current.textContent = "QR invalide";
    }
  }, [tag, equipmentId, size]);
  return <div className="equipment-label" style={{ display:"inline-flex", flexDirection:"column", alignItems:"center", background:"white", padding:8, borderRadius:8, border:"1px solid #D3DBE1" }}>
    <div ref={containerRef} style={{ width:size, height:size, display:"flex", alignItems:"center", justifyContent:"center" }} />
    <span className="mono" style={{ fontSize:10, fontWeight:700, marginTop:4, color:COLORS.primaire }}>{tag}</span>
  </div>;
}

function QrScannerModal({ isOpen, onClose, onDetected, lang = "fr" }) {
  const t = I18N[lang] || I18N.fr;
  const videoRef = useRef(null);
  const scannerRef = useRef(null);
  const streamRef = useRef(null);
  const timerRef = useRef(null);
  const finishedRef = useRef(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [statusMsg, setStatusMsg] = useState("Initialisation de la caméra…");
  const [attempt, setAttempt] = useState(0);
  const callbacksRef = useRef({});
  callbacksRef.current = { onDetected, onClose };

  useEffect(() => {
    if (!isOpen) return undefined;
    let disposed = false;
    finishedRef.current = false;
    const stopAll = async () => {
      if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null; }
      if (scannerRef.current) {
        const scanner = scannerRef.current; scannerRef.current = null;
        try { if (scanner.isScanning) await scanner.stop(); } catch (_) {}
        try { await scanner.clear(); } catch (_) {}
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
      if (videoRef.current) videoRef.current.srcObject = null;
    };
    const accept = async (decoded) => {
      if (disposed || finishedRef.current) return;
      const tag = equipmentTagFromQr(decoded);
      if (!tag || tag.length > 80) { setErrorMsg("QR CIMKO invalide."); return; }
      finishedRef.current = true;
      await stopAll();
      if (!disposed) { callbacksRef.current.onDetected(tag); callbacksRef.current.onClose(); }
    };
    const nativeCamera = async () => {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("Cette page doit être ouverte en HTTPS et l'accès caméra activé.");
      if (!window.BarcodeDetector) throw new Error("Le scanner QR est indisponible. Vérifiez votre navigateur ou rechargez la page connectée.");
      const detector = new window.BarcodeDetector({ formats: ["qr_code"] });
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
      if (disposed) { stream.getTracks().forEach((track) => track.stop()); return; }
      streamRef.current = stream;
      if (!videoRef.current) throw new Error("Aperçu caméra indisponible.");
      videoRef.current.srcObject = stream;
      await videoRef.current.play();
      setStatusMsg("Caméra active — placez le QR dans le cadre.");
      const scan = async () => {
        if (disposed || finishedRef.current) return;
        try {
          const codes = await detector.detect(videoRef.current);
          if (codes?.[0]?.rawValue) { await accept(codes[0].rawValue); return; }
        } catch (_) { /* continue la lecture caméra */ }
        timerRef.current = setTimeout(scan, 160);
      };
      scan();
    };
    const start = async () => {
      try {
        if (!window.isSecureContext && location.hostname !== "localhost") throw new Error("La caméra exige HTTPS. Ouvrez l'application sur son adresse sécurisée.");
        if (window.Html5Qrcode) {
          const scanner = new window.Html5Qrcode("qr-camera-feed", { verbose: false });
          scannerRef.current = scanner;
          await scanner.start({ facingMode: "environment" }, { fps: 10, qrbox: { width: 230, height: 230 } }, accept, () => {});
          if (!disposed) setStatusMsg("Caméra active — placez le QR dans le cadre.");
        } else {
          await nativeCamera();
        }
      } catch (error) {
        if (disposed) return;
        const message = error?.message || "Accès caméra refusé.";
        setErrorMsg(message.includes("Permission") || message.includes("NotAllowed") ? "Autorisez l'accès caméra dans les réglages du navigateur puis réessayez." : message);
        setStatusMsg("");
        await stopAll();
      }
    };
    const timer = setTimeout(start, 100);
    return () => { disposed = true; clearTimeout(timer); stopAll(); };
  }, [isOpen, attempt]);

  if (!isOpen) return null;
  return <Modal title={t.scanQr} onClose={onClose} footer={<button className="btn secondary" onClick={onClose}>{t.cancel}</button>}>
    <div id="qr-camera-feed" style={{ width:"100%", minHeight:250, background:"#082136", borderRadius:10, overflow:"hidden" }} />
    <video ref={videoRef} playsInline muted style={{ width:"100%", maxHeight:250, objectFit:"cover", position:"absolute", opacity:0, pointerEvents:"none" }} />
    <p style={{ fontSize:12, color:COLORS.muted, marginTop:8 }}>{errorMsg || statusMsg}</p>
    {errorMsg && <button className="btn secondary" onClick={() => { setErrorMsg(""); setStatusMsg("Nouvelle tentative caméra…"); setAttempt(v => v + 1); }}>Réessayer</button>}
  </Modal>;
}


// =====================================================================
// COMPOSANT : RAPPORT PDF OFFICIEL CIMKO (DYNAMIQUE, BILINGUE & VRAIS NOMS)
// =====================================================================
function PrintableWorkOrder({ report, equipment, users, onClose, lang = "fr" }) {
  const en = lang === "en";
  const L = (fr, english) => en ? english : fr;
  const data = report?.workOrder || {};
  const tech = toArr(users).find((u) => u.id === report?.technicianId);
  const requester = toArr(users).find((u) => u.id === report?.createdBy);
  const date = (value) => value ? String(value).slice(0, 10) : "________________";
  const check = (items, value, label) => <span style={{ marginRight: 12, whiteSpace: "nowrap" }}>{items?.includes(value) ? "☒" : "☐"} {label}</span>;
  const priorityIndex = { critique: 0, haute: 1, normale: 2 }[report?.priority] ?? 3;
  const priorityOptions = en ? ["Emergency","High","Medium","Low"] : ["Urgence","Élevée","Moyenne","Faible"];
  const parts = [...(data.spareParts || []), ...(report?.partsUsed || []).map((p) => ({ description: p.name, partNo: p.ref, qty: p.qty, amount: p.totalPrice ?? "" }))].slice(0, 6);
  const actualWorkers = Number(data.actualWorkers || 0);
  const calculatedManHours = Number((Number(report?.durationSeconds || 0) / 3600 * actualWorkers).toFixed(2));
  const hoursForCost = Number(report?.durationSeconds || 0) / 3600 * actualWorkers;
  const laborCost = hoursForCost * Number(data.laborRatePerHour || 0);
  const partsCost = (report?.partsUsed || []).reduce((sum, part) => sum + Number(part.totalPrice ?? (part.qty || 0) * (part.unitPrice || 0)), 0);
  const totalCost = laborCost + partsCost;
  return (
    <Modal title={`${L("Ordre de travail","Work Order")} · NYA-ELC-WO-101.00`} onClose={onClose} maxWidth={900}
      footer={<><button className="btn secondary" onClick={onClose}>{L("Fermer","Close")}</button><button className="btn primary" onClick={() => printOnly("work-order")}><Icon name="printer" size={14} /> {L("Imprimer / Enregistrer en PDF","Print / Save as PDF")}</button></>}>
      <div className="no-print" style={{ marginBottom: 10, color: COLORS.muted, fontSize: 12 }}>
        {L("Le formulaire suit le modèle Work Order fourni; les champs se mettent à jour avec les données enregistrées de l'OT.","This form follows the supplied Work Order template and is populated from the saved OT data.")}
        <a href="/assets/source-registers/Work%20Order%20Format.pdf" target="_blank" rel="noreferrer" style={{ marginLeft:8 }}>{L("Ouvrir le modèle source","Open source template")}</a>
      </div>
      <div id="work-order-print-area" className="work-order-paper">
        <header className="wo-header">
          <div className="wo-brand"><img src="/assets/logo.png" alt="CIMKO" /><div><h1>{L("ORDRE DE TRAVAIL","WORK ORDER")}</h1><b>{report?.dept === "mecanique" ? L("Département mécanique","Mechanical Department") : L("Département E&I","E&I Department")}</b></div></div>
          <div className="wo-document-meta"><b>{date(report?.createdOn)}</b><br />{L("Page 1 sur 1","Page 1 of 1")}<br /><b>NYA-ELC-WO-101.00</b></div>
        </header>
        <div className="wo-meta"><b>{L("N° Work Order :","Work Order No.:")}</b> {report?.number || "_____________________"}<span><b>{L("Date d'émission :","Date Issued:")}</b> {date(report?.createdOn)}</span></div>
        <div className="wo-priority"><b>{L("Priorité :","Priority:")}</b> {priorityOptions.map((value,index)=><span key={value} style={{marginRight:12,whiteSpace:"nowrap"}}>{priorityIndex===index?"☒":"☐"} {value}</span>)}</div>
        <h2>1. {L("Informations sur l'équipement","Equipment Information")}</h2>
        <table className="wo-grid"><tbody>
          <tr><th>{L("Élément","Item")}</th><th>{L("Détails","Details")}</th><th>{L("Élément","Item")}</th><th>{L("Détails","Details")}</th></tr>
          <tr><td>{L("Nom de l'équipement","Equipment Name")}</td><td>{report?.equipmentName || "—"}</td><td>{L("Fabricant","Manufacturer")}</td><td>{equipment?.manufacturer || "—"}</td></tr>
          <tr><td>{L("Tag équipement","Equipment Tag")}</td><td>{report?.equipmentTag || "—"}</td><td>{L("Tension / type de signal","Voltage / Signal Type")}</td><td>{data.voltageSignalType || "—"}</td></tr>
          <tr><td>{L("Zone / secteur","Area / Section")}</td><td>{equipment?.area || `${L("Zone","Area")} ${report?.zoneCode || "—"}`}</td><td>{L("N° d'actif","Asset No")}</td><td>{data.assetNo || equipment?.serial || "—"}</td></tr>
        </tbody></table>
        <h2>2. {L("Détails de la demande de travaux","Work Request Details")}</h2>
        <div className="wo-line-grid"><span>{L("Demandé par :","Requested By:")} {data.requestedBy || requester?.nom || "_________________________"}</span><span>{L("Nom :","Name:")} {data.requesterName || requester?.matricule || "__________"}</span><span>{L("Date de demande :","Request Date:")} {date(data.requestDate || report?.createdOn)}</span></div>
        <div className="wo-label">{L("Description du problème :","Description of Problem:")}</div><div className="wo-box wo-description">{report?.description || " "}</div>
        <div className="wo-label">{L("Symptômes observés","Observed Symptoms")}</div><div className="wo-checks">
          {check(data.symptoms,"equipment_tripped",L("Équipement déclenché","Equipment Tripped"))}{check(data.symptoms,"no_power",L("Absence d'alimentation","No Power Supply"))}{check(data.symptoms,"instrument_failure",L("Défaillance instrument","Instrument Failure"))}{check(data.symptoms,"calibration_required",L("Étalonnage requis","Calibration Required"))}{check(data.symptoms,"communication_fault",L("Défaut de communication","Communication Fault"))}{check(data.symptoms,"motor_not_running",L("Moteur à l'arrêt","Motor Not Running"))}{check(data.symptoms,"sensor_defective",L("Capteur défectueux","Sensor Defective"))}{check(data.symptoms,"other",`${L("Autre","Other")}: ${data.observedSymptomsOther || "________"}`)}
        </div>
        <h2>3. {L("Planification du travail","Job Planning")}</h2>
        <div className="wo-label">{L("Type de travail :","Type of Work:")}</div><div className="wo-checks">
          {check(data.workTypes,"breakdown",L("Maintenance corrective","Breakdown Maintenance"))}{check(data.workTypes,"preventive",L("Maintenance préventive","Preventive Maintenance"))}{check(data.workTypes,"predictive",L("Maintenance prédictive","Predictive Maintenance"))}{check(data.workTypes,"calibration",L("Étalonnage","Calibration"))}{check(data.workTypes,"inspection",L("Inspection","Inspection"))}{check(data.workTypes,"modification",L("Modification","Modification"))}{check(data.workTypes,"shutdown",L("Travaux d'arrêt","Shutdown Activity"))}
        </div>
        <div className="wo-label">{L("Ressources requises","Required Resources")}</div><table className="wo-grid"><tbody><tr><th>{L("Ressource","Resource")}</th><th>{L("Électricien","Electrician")}</th><th>{L("Technicien instr.","Inst. Technician")}</th><th>{L("Superviseur","Supervisor")}</th><th>{L("Sous-traitant","Contractor")}</th></tr><tr><td>{L("Quantité","Quantity")}</td>{["electrician","instrumentTechnician","supervisor","contractor"].map(key=><td key={key}>{data.resources?.[key] || ""}</td>)}</tr></tbody></table>
        <div className="wo-label">{L("Pièces de rechange requises","Spare Parts Required")}</div><table className="wo-grid"><tbody><tr><th>{L("Description pièce","Part Description")}</th><th>{L("Référence","Part No.")}</th><th>{L("Qté","Qty")}</th><th>{L("Montant","Amount")}</th></tr>{[0,1,2].map(i=>{const part=parts[i]||{};return <tr key={i}><td>{part.description||""}</td><td>{part.partNo||""}</td><td>{part.qty||""}</td><td>{part.amount||""}</td></tr>;})}</tbody></table>
        <h2>4. {L("Exigences de sécurité","Safety Requirements")}</h2><div className="wo-checks">
          {check(data.safety,"ptw",L("Permis de travail (PTW)","Permit to Work (PTW)"))}{check(data.safety,"electrical_isolation",L("Consignation électrique","Electrical Isolation"))}{check(data.safety,"loto",L("Consignation LOTO","Lock Out Tag Out (LOTO)"))}{check(data.safety,"gas_test",L("Test de gaz","Gas Test"))}{check(data.safety,"working_at_height",L("Travail en hauteur","Working at Height"))}{check(data.safety,"hot_work",L("Permis feu","Hot Work Permit"))}{check(data.safety,"ppe",L("EPI requis","PPE Required"))}
        </div><div className="wo-label">{L("Remarques :","Remarks:")}</div><div className="wo-box wo-short">{data.safetyRemarks || " "}</div>
        <h2>5. {L("Exécution des travaux","Work Execution - Job Performed")}</h2><div className="wo-box wo-execution">{data.workPerformed || " "}</div>
        <h2>6. {L("Détails de clôture","Completion Details")}</h2>
        <div className="wo-line-grid"><span>{L("Début :","Work Start Time:")} {data.workStartTime || "__________"}</span><span>{L("Fin :","Work Finish Time:")} {data.workFinishTime || "__________"}</span><span>{L("Heures-homme :","Total Man-Hours:")} {calculatedManHours.toFixed(2)}</span><span>{L("Effectif réel :","Actual workers:")} {data.actualWorkers || "—"}</span><span>{L("État équipement :","Equipment Status:")} {data.equipmentStatus || "__________"}</span></div>
        <div className="wo-label">{L("Coût réel de l'intervention","Actual Intervention Cost")}</div><table className="wo-grid"><tbody><tr><th>{L("Main-d'œuvre","Labor")}</th><th>{L("Pièces consommées","Consumed parts")}</th><th>{L("Total","Total")}</th></tr><tr><td>${laborCost.toFixed(2)}</td><td>${partsCost.toFixed(2)}</td><td><b>${totalCost.toFixed(2)}</b></td></tr></tbody></table>
        <table className="wo-grid wo-signatures"><tbody><tr><th>{L("Désignation","Designation")}</th><th>{L("Signature","Signature")}</th><th>{L("Date","Date")}</th></tr>
          <tr><td>{L("Technicien","Technician")} · {tech?.nom || ""}</td><td>{report?.signature_tech ? <img src={report.signature_tech} alt="Technician signature" /> : ""}</td><td>{date(report?.signatureTechAt)}</td></tr>
          <tr><td>{L("Superviseur","Supervisor")} · {report?.closedBy || report?.superviseur || ""}</td><td>{report?.signature_supervisor ? <img src={report.signature_supervisor} alt="Supervisor signature" /> : ""}</td><td>{date(report?.signatureSupervisorAt || report?.closedAt)}</td></tr>
        </tbody></table>
      </div>
    </Modal>
  );
}

function WorkOrderFields({ ot, equipment, canEdit, onSave, elapsedSeconds = 0, lang = "fr" }) {
  const en = lang === "en";
  const initialWorkOrder = ot.workOrder || {};
  const [draft, setDraft] = useState(initialWorkOrder);
  const [busy, setBusy] = useState(false);
  const [saveState, setSaveState] = useState("saved");
  const savedSnapshot = useRef(JSON.stringify(initialWorkOrder));
  const saveCallback = useRef(onSave);
  saveCallback.current = onSave;
  useEffect(() => {
    const saved = ot.workOrder || {};
    setDraft(saved);
    savedSnapshot.current = JSON.stringify(saved);
    setSaveState("saved");
  }, [ot.id, ot.updatedAt]);
  const set = (key, value) => setDraft((prev) => ({ ...prev, [key]: value }));
  const toggle = (key, value) => setDraft((prev) => ({ ...prev, [key]: (prev[key] || []).includes(value) ? prev[key].filter((x) => x !== value) : [...(prev[key] || []), value] }));
  const resource = (key, value) => setDraft((prev) => ({ ...prev, resources: { ...(prev.resources || {}), [key]: value === "" ? 0 : Number(value) } }));
  const setSparePart = (index, key, value) => setDraft((prev) => {
    const parts = [...(prev.spareParts || [])];
    while (parts.length <= index) parts.push({ description:"", partNo:"", qty:0, amount:"" });
    parts[index] = { ...parts[index], [key]: key === "qty" ? (value === "" ? 0 : Number(value)) : value };
    return { ...prev, spareParts: parts };
  });
  async function save(snapshot = draft, silent = false) {
    setBusy(true);
    setSaveState("saving");
    try {
      await saveCallback.current(snapshot, { silent });
      savedSnapshot.current = JSON.stringify(snapshot);
      setSaveState("saved");
    } catch (error) {
      setSaveState("error");
      throw error;
    } finally { setBusy(false); }
  }
  useEffect(() => {
    if (!canEdit) return undefined;
    const snapshot = JSON.stringify(draft);
    if (snapshot === savedSnapshot.current) return undefined;
    setSaveState("pending");
    const timeout = setTimeout(() => save(draft, true).catch(() => {}), 900);
    return () => clearTimeout(timeout);
  }, [draft, canEdit, ot.id]);
  const smallInput = (key, label, type = "text", readOnly = false) => <label className="field" style={{ flex: 1, minWidth: 150 }}><span>{label}</span><input type={type} value={draft[key] ?? ""} disabled={!canEdit || readOnly} readOnly={readOnly} onChange={(e) => set(key, e.target.value)} /></label>;
  const calculatedManHours = Number((Number(elapsedSeconds || 0) / 3600 * Number(draft.actualWorkers || 0)).toFixed(2));
  const symptomLabels = en ? [["equipment_tripped","Equipment tripped"],["no_power","No power supply"],["instrument_failure","Instrument failure"],["calibration_required","Calibration required"],["communication_fault","Communication fault"],["motor_not_running","Motor not running"],["sensor_defective","Sensor defective"],["other","Other"]] : [["equipment_tripped","Équipement déclenché"],["no_power","Absence d'alimentation"],["instrument_failure","Défaillance instrument"],["calibration_required","Étalonnage requis"],["communication_fault","Défaut de communication"],["motor_not_running","Moteur à l'arrêt"],["sensor_defective","Capteur défectueux"],["other","Autre"]];
  const workTypes = en ? [["breakdown","Breakdown"],["preventive","Preventive"],["predictive","Predictive"],["calibration","Calibration"],["inspection","Inspection"],["modification","Modification"],["shutdown","Shutdown activity"]] : [["breakdown","Panne"],["preventive","Préventif"],["predictive","Prédictif"],["calibration","Étalonnage"],["inspection","Inspection"],["modification","Modification"],["shutdown","Travaux d'arrêt"]];
  const safety = en ? [["ptw","Permit to Work (PTW)"],["electrical_isolation","Electrical isolation"],["loto","Lock Out Tag Out (LOTO)"],["gas_test","Gas test"],["working_at_height","Working at height"],["hot_work","Hot work permit"],["ppe","PPE required"]] : [["ptw","Permis de travail (PTW)"],["electrical_isolation","Consignation électrique"],["loto","Consignation LOTO"],["gas_test","Test de gaz"],["working_at_height","Travail en hauteur"],["hot_work","Permis feu"],["ppe","EPI requis"]];
  const checks = (key, items) => <div style={{ display:"flex", flexWrap:"wrap", gap:"6px 12px", margin:"5px 0 10px" }}>{items.map(([v,label])=><label key={v} style={{ fontSize:11, display:"inline-flex", gap:4, alignItems:"center" }}><input type="checkbox" disabled={!canEdit} checked={(draft[key]||[]).includes(v)} onChange={()=>toggle(key,v)} />{label}</label>)}</div>;
  return <section style={{ border:"1px solid #D3DBE1", borderRadius:10, padding:12, margin:"14px 0", background:"#fff" }}>
    <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", gap:10 }}><b>{en ? "Work Order form · NYA-ELC-WO-101.00" : "Formulaire Work Order · NYA-ELC-WO-101.00"}</b><span style={{ fontSize:10, color: saveState === "error" ? COLORS.danger : COLORS.muted }}>{saveState === "saving" || saveState === "pending" ? (en ? "Saving…" : "Enregistrement…") : saveState === "error" ? (en ? "Save failed — retry" : "Échec d'enregistrement — réessayez") : (en ? "Auto-saved to OT" : "Enregistré automatiquement dans l'OT")}</span></div>
    <div style={{ marginTop:8, display:"flex", flexWrap:"wrap", gap:8 }}>{smallInput("requestedBy",en?"Requested by":"Demandé par")}{smallInput("requesterName",en?"Requester name":"Nom du demandeur")}{smallInput("requestDate",en?"Request date":"Date de demande","date")}{smallInput("voltageSignalType",en?"Voltage / signal type":"Tension / type de signal")}{smallInput("assetNo",en?"Asset No.":"N° d'actif")}</div>
    <div style={{ marginTop:6, fontSize:11, fontWeight:700 }}>{en ? "Observed symptoms" : "Symptômes constatés"}</div>{checks("symptoms",symptomLabels)}{(draft.symptoms||[]).includes("other") && smallInput("observedSymptomsOther",en?"Other symptom":"Autre symptôme")}
    <div style={{ fontSize:11, fontWeight:700 }}>{en ? "Type of work" : "Type de travail"}</div>{checks("workTypes",workTypes)}
    <div style={{ fontSize:11, fontWeight:700 }}>{en ? "Required resources (quantity)" : "Ressources requises (quantités)"}</div>
    <div style={{ display:"flex", gap:8, flexWrap:"wrap" }}>{(en ? [["electrician","Electrician"],["instrumentTechnician","Instrumentation technician"],["supervisor","Supervisor"],["contractor","Contractor"]] : [["electrician","Électricien"],["instrumentTechnician","Technicien instrumentation"],["supervisor","Superviseur"],["contractor","Sous-traitant"]]).map(([key,label])=><label key={key} className="field" style={{ minWidth:120, flex:1 }}><span>{label}</span><input type="number" min="0" value={draft.resources?.[key] ?? ""} disabled={!canEdit} onChange={(e)=>resource(key,e.target.value)} /></label>)}</div>
    <div style={{ fontSize:11, fontWeight:700, marginTop:8 }}>{en ? "Spare parts required (description, reference, quantity, amount)" : "Pièces de rechange requises (description, référence, quantité, montant)"}</div>
    {[0,1,2].map((i)=><div key={i} style={{display:"flex",gap:6,flexWrap:"wrap",margin:"4px 0"}}>
      <input placeholder={en?"Description":"Description"} aria-label={en?"Part description":"Description pièce"} disabled={!canEdit} value={draft.spareParts?.[i]?.description||""} onChange={e=>setSparePart(i,"description",e.target.value)} style={{flex:2,minWidth:130}}/>
      <input placeholder="Part No." aria-label={en?"Part number":"Référence pièce"} disabled={!canEdit} value={draft.spareParts?.[i]?.partNo||""} onChange={e=>setSparePart(i,"partNo",e.target.value)} style={{flex:1,minWidth:95}}/>
      <input type="number" min="0" placeholder={en?"Qty":"Qté"} aria-label={en?"Quantity":"Quantité"} disabled={!canEdit} value={draft.spareParts?.[i]?.qty||""} onChange={e=>setSparePart(i,"qty",e.target.value)} style={{width:68}}/>
      <input type="number" min="0" step="0.01" placeholder={en?"Amount":"Montant"} aria-label={en?"Amount":"Montant"} disabled={!canEdit} value={draft.spareParts?.[i]?.amount||""} onChange={e=>setSparePart(i,"amount",e.target.value)} style={{width:90}}/>
    </div>)}
    <div style={{ fontSize:11, fontWeight:700, marginTop:8 }}>{en ? "Safety requirements" : "Sécurité"}</div>{checks("safety",safety)}
    <label className="field"><span>{en?"Safety remarks":"Remarques sécurité"}</span><textarea rows="2" value={draft.safetyRemarks||""} disabled={!canEdit} onChange={(e)=>set("safetyRemarks",e.target.value)} /></label>
    <label className="field" style={{ marginTop:8 }}><span>{en ? "5. Work Execution — Job Performed" : "5. Exécution — travaux réalisés"}</span><textarea rows="4" value={draft.workPerformed||""} disabled={!canEdit} onChange={(e)=>set("workPerformed",e.target.value)} /></label>
    <div style={{ display:"flex", gap:8, flexWrap:"wrap", marginTop:8 }}>
      {smallInput("workStartTime",en?"Work start time (timer)":"Début d'intervention (chrono)","time",true)}
      {smallInput("workFinishTime",en?"Work finish time (timer)":"Fin d'intervention (chrono)","time",true)}
      <label className="field" style={{flex:1,minWidth:150}}><span>{en?"Total man-hours (from timer)":"Heures-homme (calculées par chrono)"}</span><input type="number" value={calculatedManHours.toFixed(2)} readOnly disabled /></label>
      {smallInput("actualWorkers",en?"Actual workers":"Effectif réel","number")}
      {smallInput("laborRatePerHour",en?"Actual labor rate / hour ($)":"Taux réel main-d'œuvre / h ($)","number")}
      {smallInput("equipmentStatus",en?"Equipment status":"État de l'équipement")}
    </div>
    {canEdit && <button className="btn primary tiny" style={{ marginTop:10 }} disabled={busy} onClick={()=>save(draft,false)}><Icon name="save" size={13}/>{busy?(en?" Saving…":" Enregistrement…"):(en?" Save Work Order":" Enregistrer le Work Order")}</button>}
    <div style={{ fontSize:10, color:COLORS.muted, marginTop:8 }}>{en?"Equipment":"Équipement"} : {equipment?.tag || ot.equipmentTag} · {equipment?.area || `${en?"Area":"Zone"} ${ot.zoneCode || "—"}`} · {en?"Area":"Zone"} {ot.zoneCode || "—"}</div>
  </section>;
}


function PrintableCimkoReport({ report, users, onClose, onSaved, canEditImages = false, lang = "fr" }) {
  const [images, setImages] = useState(report?.images || []);

  const safeUsers = toArr(users);
  const techUser = safeUsers.find(u => u.id === report?.technicianId) ||
    { nom: report?.technicianId ? "Utilisateur non disponible" : "Non attribué", matricule: "—", role: "technicien" };
  const supervisor = safeUsers.find(u => u.nom === report?.superviseur) ||
    { nom: report?.superviseur || "—", matricule: "—", role: "superviseur" };
  const closer = safeUsers.find(u => u.nom === report?.closedBy) ||
    { nom: report?.closedBy || "—", matricule: "—", role: "" };
  const deputy = { nom: "—", matricule: "—", role: "deputy" };

  const techAvatar = techUser?.avatar || localStorage.getItem("cimko_avatar_" + techUser?.id) || "/assets/logo.png";

  const handleAddImage = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (!canEditImages) return alert("Seul le technicien assigné ou un responsable peut joindre des photos.");
    if (images.length >= 2) return alert("Le rapport accepte au maximum deux photos.");
    const reader = new FileReader();
    reader.onerror = () => alert("Impossible de lire cette image.");
    reader.onload = (ev) => {
      const img = new Image();
      img.onerror = () => alert("Le fichier sélectionné n'est pas une image lisible.");
      img.onload = async () => {
        const ratio = Math.min(1, 1200 / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * ratio));
        canvas.height = Math.max(1, Math.round(img.height * ratio));
        canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
        let quality = 0.75;
        let imageData = canvas.toDataURL("image/jpeg", quality);
        while (imageData.length > 400_000 && quality > 0.35) {
          quality -= 0.1;
          imageData = canvas.toDataURL("image/jpeg", quality);
        }
        if (imageData.length > 400_000) return alert("Cette photo reste trop volumineuse après compression.");
        try {
          const updated = await Api.put(`/api/ots/${report.id}/report-images`, { images: [...images, imageData] });
          setImages(updated.images || [...images, imageData]);
          if (onSaved) onSaved(updated);
        } catch (error) {
          alert("La photo n'a pas été enregistrée : " + error.message);
        }
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  };

  const isFr = lang === "fr";

  return (
    <Modal title={isFr ? "Rapport d'Intervention Officiel CIMKO" : "Official CIMKO Intervention Report"} maxWidth={880} onClose={onClose}
      footer={<>
        <button className="btn secondary" onClick={onClose}>{isFr ? "Fermer" : "Close"}</button>
        <button className="btn primary" onClick={() => printOnly("cimko-report")}><Icon name="printer" size={14} /> {isFr ? "Imprimer le rapport / PDF" : "Print intervention report / PDF"}</button>
      </>}>

      {canEditImages && images.length < 2 && <div className="no-print" style={{ display:"flex",justifyContent:"flex-end",marginBottom:12 }}>
        <label className="btn tiny primary" style={{ cursor: "pointer" }}>
          <Icon name="camera" size={13} /> {isFr ? "Joindre une photo au rapport" : "Attach a report photo"}
          <input type="file" accept="image/*" onChange={handleAddImage} style={{ display: "none" }} />
        </label>
      </div>}

      <div id="cimko-pdf-print-area" style={{ background: "white", padding: 24, border: "1px solid #000", fontFamily: "'Times New Roman', serif", color: "#000", lineHeight: 1.35 }}>

        {/* CADRE 1 : EN-TÊTE + SIGNATAIRES RÉELS (PAGE 1) */}
        <div style={{ border: "2px solid #000", marginBottom: 18 }}>
          <div style={{ display: "grid", gridTemplateColumns: "130px 1fr 140px", borderBottom: "2px solid #000", alignItems: "center", textAlign: "center" }}>
            <div style={{ padding: 8, borderRight: "2px solid #000" }}>
              <img src="/assets/logo.png" alt="CIMKO" style={{ height: 42, objectFit: "contain" }} onError={(e)=>{e.target.src="/logo.png";}} />
            </div>
            <div style={{ padding: 10, fontSize: 18, fontWeight: "bold", letterSpacing: "0.04em", textTransform: "uppercase" }}>
              {isFr ? "RAPPORT D'INTERVENTION DE MAINTENANCE" : "INTERVENTION REPORT"}
            </div>
            <div style={{ padding: 10, borderLeft: "2px solid #000", fontSize: 11, fontWeight: "bold" }}>
              {report?.closedAt ? report.closedAt.slice(0, 10) : new Date().toISOString().slice(0, 10)}
            </div>
          </div>

          <div style={{ textAlign: "center", padding: "16px", background: "#FAFAFA", borderBottom: "2px solid #000" }}>
            {images[0] ? (
              <img src={images[0]} alt="Machine" style={{ maxHeight: 170, maxWidth: "100%", objectFit: "contain", borderRadius: 4 }} />
            ) : (
              <div style={{ height: 130, display: "flex", alignItems: "center", justifyContent: "center", color: "#666", fontStyle: "italic", border: "1px dashed #bbb", margin: "0 40px" }}>
                [ {isFr ? "Photo de l'équipement / Afficheur digital de mesure" : "Equipment / Digital display photo"} ]
              </div>
            )}
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", fontSize: 10.5 }}>
            
            {/* 1. PREPARED BY */}
            <div style={{ borderRight: "1px solid #000", padding: 8 }}>
              <div style={{ fontWeight: "bold", borderBottom: "1px solid #999", paddingBottom: 3 }}>
                {isFr ? "Rédigé par" : "Prepared By"}
              </div>
              <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 6 }}>
                <img src={techAvatar} alt="Photo" style={{ width: 34, height: 34, borderRadius: "50%", objectFit: "cover", border: "1px solid #666" }} />
                <div>
                  <div style={{ fontWeight: "bold", fontSize: 11 }}>{techUser.nom}</div>
                  <div style={{ fontSize: 9.5, color: "#333" }}>{techUser.matricule}</div>
                </div>
              </div>
              <div style={{ marginTop: 4 }}><b>Title :</b> {techUser.role?.toUpperCase() || "TECH."}</div>
              <div style={{ height: 36, marginTop: 4 }}>
                {report?.signature_tech && <img src={report.signature_tech} alt="Sign" style={{ height: 32 }} />}
              </div>
              <div style={{ fontSize: 9.5 }}><b>Date :</b> {report?.createdOn || "—"}</div>
            </div>

            {/* 2. REVIEWED BY 1 */}
            <div style={{ borderRight: "1px solid #000", padding: 8 }}>
              <div style={{ fontWeight: "bold", borderBottom: "1px solid #999", paddingBottom: 3 }}>
                {isFr ? "Vérifié par (Sup.)" : "Reviewed By"}
              </div>
              <div style={{ marginTop: 8, fontWeight: "bold", fontSize: 11 }}>{supervisor.nom}</div>
              <div style={{ fontSize: 9.5, color: "#333" }}>{supervisor.matricule}</div>
              <div style={{ marginTop: 4 }}><b>Title :</b> {isFr ? "Superviseur associé à l'OT" : "Supervisor recorded on work order"}</div>
              <div style={{ height: 36, marginTop: 4 }} />
              <div style={{ fontSize: 9.5 }}><b>Date :</b> —</div>
            </div>

            {/* 3. REVIEWED BY 2 */}
            <div style={{ borderRight: "1px solid #000", padding: 8 }}>
              <div style={{ fontWeight: "bold", borderBottom: "1px solid #999", paddingBottom: 3 }}>
                {isFr ? "Contrôlé par (D.M)" : "Reviewed By"}
              </div>
              <div style={{ marginTop: 8, fontWeight: "bold", fontSize: 11 }}>{deputy.nom}</div>
              <div style={{ fontSize: 9.5, color: "#333" }}>{deputy.matricule}</div>
              <div style={{ marginTop: 4 }}><b>Title :</b> {isFr ? "Aucun contrôle enregistré" : "No review recorded"}</div>
              <div style={{ height: 36, marginTop: 4 }} />
              <div style={{ fontSize: 9.5 }}><b>Date :</b> —</div>
            </div>

            {/* 4. APPROVED BY */}
            <div style={{ padding: 8 }}>
              <div style={{ fontWeight: "bold", borderBottom: "1px solid #999", paddingBottom: 3 }}>
                {isFr ? "Clôturé par" : "Closed By"}
              </div>
              <div style={{ marginTop: 8, fontWeight: "bold", fontSize: 11 }}>{closer.nom}</div>
              <div style={{ fontSize: 9.5, color: "#333" }}>{closer.matricule}</div>
              <div style={{ marginTop: 4 }}><b>Title :</b> {isFr ? "Utilisateur ayant clôturé l'OT" : "Work-order closer"}</div>
              <div style={{ height: 36, marginTop: 4 }}>
                {report?.signature_supervisor && <img src={report.signature_supervisor} alt="Signature de clôture" style={{ height: 32 }} />}
              </div>
              <div style={{ fontSize: 9.5 }}><b>Date :</b> {report?.closedAt?.slice(0, 10) || "—"}</div>
            </div>

          </div>
        </div>

        <div className="pdf-page-break" />

        {/* SECTION 1 : CONTEXTE ET OBJECTIFS */}
        <div style={{ marginTop: 18 }}>
          <h3 style={{ fontSize: 13, textTransform: "uppercase", borderBottom: "1.5px solid #000", paddingBottom: 4 }}>
            1. {isFr ? "Contexte, Enjeux et Objectifs Techniques" : "Context, Challenges, and Objectives"}
          </h3>
          <p style={{ fontSize: 11.5 }}>
            {isFr 
              ? `Dans le cadre du programme de maintenance industrielle de l'usine CIMKO Songololo, l'équipe technique est intervenue sur l'équipement référencé ${report?.equipmentTag} (${report?.equipmentName}).`
              : `As part of the industrial maintenance schedule at CIMKO Songololo Plant, the engineering team executed field work on asset ${report?.equipmentTag} (${report?.equipmentName}).`}
          </p>
          <ul style={{ fontSize: 11.5, paddingLeft: 18 }}>
            <li><b>{isFr ? "N° d'Ordre de Travail" : "Work Order Ref"} :</b> {report?.number}</li>
            <li><b>{isFr ? "Zone Usine" : "Plant Area"} :</b> {report?.zoneCode ? `Zone ${report.zoneCode}` : "—"}</li>
            <li><b>{isFr ? "Département émetteur" : "Department"} :</b> {report?.dept?.toUpperCase() || "—"}</li>
            <li><b>{isFr ? "Description" : "Intervention Scope"} :</b> {report?.description || "—"}</li>
          </ul>
        </div>

        {/* SECTION 2 : PIÈCES ET MATÉRIEL */}
        <div style={{ marginTop: 18 }}>
          <h3 style={{ fontSize: 13, textTransform: "uppercase", borderBottom: "1.5px solid #000", paddingBottom: 4 }}>
            2. {isFr ? "Pièces de Rechange Consommées & Matériel" : "Parts Consumed & Standards Used"}
          </h3>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 10.5, marginTop: 8 }}>
            <thead>
              <tr style={{ background: "#f2f2f2" }}>
                <th style={{ border: "1px solid #000", padding: 5, textAlign: "left" }}>{isFr ? "Référence / Désignation" : "Description / Part No."}</th>
                <th style={{ border: "1px solid #000", padding: 5, textAlign: "center", width: 80 }}>{isFr ? "Quantité" : "Quantity"}</th>
                <th style={{ border: "1px solid #000", padding: 5, width: 120 }}>{isFr ? "Statut" : "Status"}</th>
              </tr>
            </thead>
            <tbody>
              {(report?.partsUsed || []).length > 0 ? (
                report.partsUsed.map((p, idx) => (
                  <tr key={idx}>
                    <td style={{ border: "1px solid #000", padding: 5 }}>{p.ref} - {p.name || "Pièce magasin"}</td>
                    <td style={{ border: "1px solid #000", padding: 5, textAlign: "center" }}>{p.qty}</td>
                    <td style={{ border: "1px solid #000", padding: 5 }}>{isFr ? "Consommé sur stock" : "Consumed from stock"}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="3" style={{ border: "1px solid #000", padding: 5 }}>{isFr ? "Aucune pièce renseignée." : "No parts recorded."}</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* SECTION 3 : CONSTAT RCA */}
        <div style={{ marginTop: 18 }}>
          <h3 style={{ fontSize: 13, textTransform: "uppercase", borderBottom: "1.5px solid #000", paddingBottom: 4 }}>
            3. {isFr ? "Constat Technique & Analyse des Causes Racines (RCA)" : "Technical Findings & Root Cause Analysis (RCA)"}
          </h3>
          <div style={{ fontSize: 11.5, display: "grid", gridTemplateColumns: "170px 1fr", gap: 6, marginTop: 8 }}>
            <b>{isFr ? "Symptôme observé" : "Observed Symptom"} :</b>
            <div>{report?.rca?.symptom || "—"}</div>
            
            <b>{isFr ? "Cause racine identifiée" : "Root Cause Identified"} :</b>
            <div>{report?.rca?.cause || "—"}</div>
            
            <b>{isFr ? "Action corrective appliquée" : "Corrective Action Applied"} :</b>
            <div>{report?.rca?.remedy || "—"}</div>
          </div>
        </div>

        {/* SECTION 4 : PHOTOS TERRAIN */}
        {images.length > 1 && (
          <div style={{ marginTop: 22 }}>
            <h3 style={{ fontSize: 13, textTransform: "uppercase", borderBottom: "1.5px solid #000", paddingBottom: 4 }}>
              4. {isFr ? "Preuves Photographiques des Travaux (Avant / Après / Afficheur)" : "Photographic Evidence (Before / During / After)"}
            </h3>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 12, marginTop: 10 }}>
              {images.slice(1).map((imgUrl, i) => (
                <div key={i} style={{ border: "1px solid #999", padding: 4, textAlign: "center" }}>
                  <img src={imgUrl} alt={`Photo ${i+1}`} style={{ maxHeight: 150, maxWidth: "100%", objectFit: "contain" }} />
                  <div style={{ fontSize: 9.5, color: "#555", marginTop: 2 }}>{isFr ? `Figure ${i+1} : Constat terrain` : `Fig ${i+1} : Field observation`}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* SECTION 5 : ATTESTATION FINALE */}
        <div style={{ marginTop: 22, borderTop: "2px solid #000", paddingTop: 8 }}>
          <div style={{ fontSize: 11, fontWeight: "bold", textTransform: "uppercase" }}>
            {isFr ? "ENREGISTREMENT DE L'INTERVENTION :" : "INTERVENTION RECORD :"}
          </div>
          <p style={{ fontSize: 10.5, fontStyle: "italic", margin: "4px 0" }}>
            {isFr
              ? `Ce document reprend les informations enregistrées pour l'ordre de travail ${report?.number || "—"}.`
              : `This document records the information saved for work order ${report?.number || "—"}.`}
          </p>
        </div>

      </div>
    </Modal>
  );
}

// =====================================================================
// COMPOSANT : EXPORT DU REGISTRE EXCEL EXACT (NYA-PLN-FRM-003.00)
// =====================================================================
function exportToExactExcelRegister(ots, equipments, users) {
  const escapeCell = (value) => String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  const safeOts = toArr(ots);
  const safeEq = toArr(equipments);
  const departments = new Set(safeOts.map(o => o.dept).filter(Boolean));
  const deptTitle = departments.size === 1
    ? (departments.has("mecanique") ? "MECHANICAL" : "ELECTRICAL")
    : "ALL DEPARTMENTS";
  const safeUsers = toArr(users);

  const tableHeaders = [
    "Nos", "Area Code", "Eqpt No", "Eqpt Name", "Problem faced",
    "Coorective Action", "Task received from/Department", "Date fault/task is",
    "Target Date if problem", "Fault status", "Comment", "Responsible",
    "Feedback from department Date"
  ];

  let html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
  <head>
    <meta charset="utf-8">
    <style>
      table { border-collapse: collapse; font-family: Arial, sans-serif; }
      .header-title { font-size: 16pt; font-weight: bold; text-align: center; }
      .header-ref { font-size: 11pt; font-weight: bold; text-align: right; }
      .col-header { background-color: #6C7A82; color: #FFFFFF; font-weight: bold; font-size: 10pt; border: 1px solid #000000; text-align: center; padding: 6px; }
      .col-header-blue { background-color: #00A5D5; color: #FFFFFF; font-weight: bold; font-size: 10pt; border: 1px solid #000000; text-align: center; padding: 6px; }
      .data-cell { border: 1px solid #7F7F7F; font-size: 9.5pt; padding: 4px 6px; }
      .data-cell-center { border: 1px solid #7F7F7F; font-size: 9.5pt; text-align: center; padding: 4px; }
    </style>
  </head>
  <body>
    <table>
      <tr>
        <td colspan="2" style="font-weight:bold; font-size:14pt; color:#175582;">CIMKO</td>
        <td colspan="8" class="header-title">${escapeCell(deptTitle)} MAINTENANCE REGISTER RECORD</td>
        <td colspan="3" class="header-ref">NYA-PLN-FRM-003.00</td>
      </tr>
      <tr><td colspan="13"></td></tr>
      <tr>
        ${tableHeaders.map((h, i) => `<th class="${i === 12 ? 'col-header-blue' : 'col-header'}">${h}</th>`).join('')}
      </tr>
  `;

  safeOts.forEach((o, index) => {
    const eq = safeEq.find(e => e.tag === o.equipmentTag);
    const areaCode = o.zoneCode || (eq ? String(eq.zoneId).replace("z","") : "—");
    const problem = (o.description || o.rca?.symptom || "").replace(/[\n\r]/g, " ");
    const action = (o.rca?.remedy || "").replace(/[\n\r]/g, " ");
    const dept = o.dept === "mecanique" ? "Mechanical" : o.dept === "electrique" ? "Electrical" : "—";
    const status = o.status === "cloture" ? "Closed" : (o.status === "execution" ? "Ongoing" : (o.status === "attente_pieces" ? "Awaiting Parts" : o.status));
    const comment = (o.rca?.cause || "").replace(/[\n\r]/g, " ");
    const resp = safeUsers.find(u => u.id === o.technicianId)?.nom || o.superviseur || "—";
    const feedbackDate = o.closedAt ? o.closedAt.slice(0, 10) : "";

    html += `
      <tr>
        <td class="data-cell-center">${index + 1}</td>
        <td class="data-cell-center">${escapeCell(areaCode)}</td>
        <td class="data-cell"><b>${escapeCell(o.equipmentTag || "")}</b></td>
        <td class="data-cell">${escapeCell(o.equipmentName || "")}</td>
        <td class="data-cell">${escapeCell(problem) }</td>
        <td class="data-cell">${escapeCell(action) }</td>
        <td class="data-cell-center">${escapeCell(dept) }</td>
        <td class="data-cell-center">${escapeCell(o.createdOn || "") }</td>
        <td class="data-cell-center">${escapeCell(o.dueDate || "") }</td>
        <td class="data-cell-center">${escapeCell(status) }</td>
        <td class="data-cell">${escapeCell(comment) }</td>
        <td class="data-cell">${escapeCell(resp) }</td>
        <td class="data-cell-center">${escapeCell(feedbackDate) }</td>
      </tr>
    `;
  });

  html += `
    </table>
  </body>
  </html>
  `;

  const blob = new Blob([html], { type: "application/vnd.ms-excel;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `NYA-PLN-FRM-003.00_${deptTitle}_REGISTER_${new Date().toISOString().slice(0,10)}.xls`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

// =====================================================================
// COMPOSANT : ORGANIGRAMME HIÉRARCHIQUE DES DÉPARTEMENTS
// =====================================================================
function OrgChartModal({ users, onClose }) {
  const [selectedDept, setSelectedDept] = useState("all");
  const safeUsers = toArr(users);

  const filtered = safeUsers.filter(u => {
    if (selectedDept === "all") return true;
    return u.dept === selectedDept || !u.dept;
  });

  const byLevel = [0, 1, 2, 3, 4].map(lvl =>
    filtered.filter(u => (ROLE_META[u.role]?.level ?? 4) === lvl)
  );

  return (
    <Modal title="Organigramme Hiérarchique de l'Usine" maxWidth={950} onClose={onClose}
      footer={<>
        <button className="btn secondary" onClick={onClose}>Fermer</button>
        <button className="btn primary" onClick={() => printOnly("org-chart")}><Icon name="printer" size={14} /> Imprimer l'organigramme</button>
      </>}>
      
      <div className="no-print" style={{ display: "flex", gap: 10, marginBottom: 16 }}>
        <button className={`btn tiny ${selectedDept === "all" ? "primary" : "secondary"}`} onClick={() => setSelectedDept("all")}>Tous les départements</button>
        <button className={`btn tiny ${selectedDept === "electrique" ? "primary" : "secondary"}`} onClick={() => setSelectedDept("electrique")}>Électrique & Instrumentation</button>
        <button className={`btn tiny ${selectedDept === "mecanique" ? "primary" : "secondary"}`} onClick={() => setSelectedDept("mecanique")}>Mécanique</button>
      </div>

      <div style={{ background: "#FAFBFC", padding: 20, borderRadius: 12, border: "1px solid #E3E8EC" }}>
        <div className="org-tree">
          {byLevel.map((levelUsers, lvl) => {
            if (levelUsers.length === 0) return null;
            return (
              <div key={lvl} style={{ width: "100%", display: "flex", flexDirection: "column", alignItems: "center" }}>
                <div style={{ fontSize: 10, fontWeight: 700, textTransform: "uppercase", color: COLORS.muted, marginBottom: 8, letterSpacing: "0.06em" }}>
                  {lvl === 0 ? "Direction de Maintenance" : (lvl === 1 ? "Management de Département (H.O.D & D.M)" : (lvl === 2 ? "Assistance Management" : (lvl === 3 ? "Supervision & Ingénierie Terrain" : "Exécution Technique")))}
                </div>
                <div className="org-level">
                  {levelUsers.map(u => {
                    const avatar = u.avatar || localStorage.getItem("cimko_avatar_" + u.id) || "/assets/logo.png";
                    return (
                      <div key={u.id} className="org-card" style={{ borderTopColor: ROLE_META[u.role]?.color || COLORS.primaire }}>
                        <img src={avatar} alt="Avatar" className="org-avatar" />
                        <div style={{ fontWeight: 800, fontSize: 12, color: "#0E3A5C" }}>{u.nom}</div>
                        <div className="mono" style={{ fontSize: 10, color: COLORS.muted, margin: "2px 0" }}>{u.matricule}</div>
                        <span className="badge info" style={{ fontSize: 9.5 }}>{ROLE_META[u.role]?.fr || u.role}</span>
                        {u.dept && <div style={{ fontSize: 9.5, color: "#555", marginTop: 4 }}>{u.dept === "electrique" ? "Électrique" : "Mécanique"}</div>}
                      </div>
                    );
                  })}
                </div>
                {lvl < 4 && <div style={{ width: 2, height: 20, background: "#C0D0DC", margin: "4px 0" }} />}
              </div>
            );
          })}
        </div>
      </div>
    </Modal>
  );
}

// =====================================================================
// 1) Authentification
// =====================================================================
function AuthScreen({ onLogin, lang = "fr", setLang, notice = "" }) {
  const t = I18N[lang] || I18N.fr;
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPwd, setShowPwd] = useState(false);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);

  async function submitLogin(e) {
    e.preventDefault(); setErr(""); setLoading(true);
    try {
      const user = await Api.login(identifier.trim(), password);
      onLogin(user);
    } catch (ex) { setErr(ex.message); }
    finally { setLoading(false); }
  }

  return (
    <div className="auth-bg">
      <style>{globalCSS}</style>
      <div className="auth-card">
        <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 6 }}>
          <div className="nav-lang">
            <button type="button" className={lang === "fr" ? "active" : ""} onClick={() => setLang && setLang("fr")}>FR</button>
            <button type="button" className={lang === "en" ? "active" : ""} onClick={() => setLang && setLang("en")}>EN</button>
          </div>
        </div>
        <div className="auth-head">
          <img
            src="/assets/logo.png"
            alt="CIMKO"
            className="auth-logo-img"
            onError={(e) => { e.target.src = "/logo.png"; }}
          />
          <div className="auth-title">{t.appName}</div>
          <div className="auth-sub">{t.subtitle}</div>
          <div className="auth-motto">« {t.motto} »</div>
        </div>

        {notice && !err && <div className="auth-error" style={{ background: "#E4F5EC", color: "#1E8E5A" }}><Icon name="check-circle" size={14} /> {notice}</div>}
        {err && <div className="auth-error"><Icon name="alert-triangle" size={14} /> {err}</div>}
        <form onSubmit={submitLogin}>
          <div className="auth-field"><span>{t.badgeOrEmail}</span>
            <input value={identifier} onChange={e => setIdentifier(e.target.value)} placeholder={lang === "en" ? "Badge number / email" : "Matricule / e-mail"} autoComplete="username" required />
          </div>
          <div className="auth-field"><span>{t.password}</span>
            <div style={{ position: "relative" }}>
              <input type={showPwd ? "text" : "password"} value={password} onChange={e => setPassword(e.target.value)} placeholder="••••••••" autoComplete="current-password" required style={{ paddingRight: 38 }} />
              <button type="button" onClick={() => setShowPwd(v => !v)} style={{ position: "absolute", right: 8, top: "50%", transform: "translateY(-50%)", border: "none", background: "transparent", cursor: "pointer", color: "#93A2AF" }}>
                <Icon name={showPwd ? "eye-off" : "eye"} size={15} />
              </button>
            </div>
          </div>
          <button className="auth-submit" disabled={loading}><Icon name="lock" size={14} /> &nbsp;{loading ? t.signingIn : t.signin}</button>
          <div className="auth-note">{lang === "en" ? "Access reserved for CIMKO staff. Forgot your password? Contact your administrator." : "Accès réservé au personnel CIMKO. Mot de passe oublié ? Contactez votre administrateur."}</div>
          <div className="credit-line">Developed by Merdi Kadima</div>
        </form>
      </div>
    </div>
  );
}

// =====================================================================
// 2) Module Administration (avec Photos & Organigramme)
// =====================================================================
function AdminModule({ user, lang = "fr", showToast, triggerRefresh }) {
  const t = I18N[lang] || I18N.fr;
  const en = lang === "en";
  const [q, setQ] = useState("");
  const [deptF, setDeptF] = useState("all");
  const [form, setForm] = useState(null);
  const [createdSummary, setCreatedSummary] = useState(null);
  const [resetSummary, setResetSummary] = useState(null);
  const [users, setUsers] = useState([]);
  const [showOrgChart, setShowOrgChart] = useState(false);

  useEffect(() => {
    Api.get("/api/users")
      .then(res => setUsers(toArr(res, "users")))
      .catch(e => showToast(e.message, "error"));
  }, []);

  const safeUsers = toArr(users);
  const filtered = safeUsers.filter(u => {
    if (!u) return false;
    const okQ = ((u.nom || "") + " " + (u.matricule || "") + " " + (u.email || "")).toLowerCase().includes(q.toLowerCase());
    const okD = deptF === "all" || u.dept === deptF || (deptF === "_global" && !u.dept);
    return okQ && okD;
  });

  async function save() {
    if (!form.nom || !form.matricule || !form.email) return alert("Remplissez tous les champs obligatoires.");
    const chosenPwd = form.password?.trim() || "";

    try {
      if (form._new) {
        const u = await Api.post("/api/users", {
          nom: form.nom.trim(), matricule: form.matricule.trim(), email: form.email.trim(),
          role: form.role, dept: form.role === "gestionnaire" ? null : form.dept,
          actif: true, password: chosenPwd || undefined
        });
        const finalPwd = u.temporaryPassword || chosenPwd;
        setUsers([...safeUsers, { ...u, actif: true }]);
        setForm(null);
        setCreatedSummary({ nom: form.nom, matricule: form.matricule, email: form.email, password: finalPwd });
      } else {
        const u = await Api.put("/api/users/" + form.id, { ...form, dept: form.role === "gestionnaire" ? null : form.dept });
        setUsers(safeUsers.map(x => x.id === u.id ? u : x));
        showToast(en ? "Account updated!" : "Compte mis à jour !");
        setForm(null);
      }
      triggerRefresh();
    } catch (e) { alert("Erreur : " + e.message); }
  }

  async function removeUser(u) {
    if (!confirm(t.confirmDelete)) return;
    try {
      await Api.del("/api/users/" + u.id);
      setUsers(safeUsers.filter(x => x.id !== u.id));
      showToast(en ? "Account deleted!" : "Compte supprimé !");
      triggerRefresh();
    } catch (e) { alert("Erreur : " + e.message); }
  }

  async function toggleActif(u) {
    const updated = await Api.put("/api/users/" + u.id, { ...u, actif: !u.actif });
    setUsers(safeUsers.map(x => x.id === u.id ? updated : x));
    triggerRefresh();
  }

  async function resetUserPassword(u) {
    if (!confirm(en ? `Generate a temporary password for ${u.nom}? Their current sessions will be revoked.` : `Générer un mot de passe temporaire pour ${u.nom} ? Ses sessions actuelles seront révoquées.`)) return;
    try {
      const result = await Api.post(`/api/users/${u.id}/reset-password`, {});
      setResetSummary({ name:u.nom, password:result.temporaryPassword });
      showToast(en ? "Temporary password generated." : "Mot de passe provisoire généré.");
    } catch (error) { showToast(error.message, "error"); }
  }

  return (
    <div className="module">
      <div className="module-header">
        <div className="module-title-block">
          <div className="title">{t.admin}</div>
          <div className="sub">{en ? "Profile management and maintenance org chart" : "Gestion des profils et organigramme de maintenance"}</div>
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <button className="btn secondary" onClick={() => setShowOrgChart(true)} style={{ background: "white", color: COLORS.primaire }}>
            <Icon name="git-pull-request" size={14} /> {en ? "Department org chart" : "Organigramme Départemental"}
          </button>
          <button className="btn primary" onClick={()=>setForm({ _new:true, nom:"", matricule:"", email:"", role:"technicien", dept:"electrique", actif:true, password:"" })}>
            <Icon name="user-plus" size={14} /> {en ? "New account" : "Nouveau compte"}
          </button>
        </div>
      </div>

      <div className="toolbar">
        <div className="search"><Icon name="search" size={14} /><input placeholder={t.search} value={q} onChange={e=>setQ(e.target.value)} /></div>
        <div className="filter-pills">
          <button className={`filter-pill ${deptF==="all"?"is-active":""}`} onClick={()=>setDeptF("all")}>{en ? "All" : "Tous"}</button>
          <button className={`filter-pill ${deptF==="electrique"?"is-active":""}`} onClick={()=>setDeptF("electrique")}>{en ? "Electrical" : "Électrique"}</button>
          <button className={`filter-pill ${deptF==="mecanique"?"is-active":""}`} onClick={()=>setDeptF("mecanique")}>{en ? "Mechanical" : "Mécanique"}</button>
        </div>
      </div>

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>{en ? "Employee" : "Agent"}</th>
              <th>{en ? "Employee ID" : "Matricule"}</th>
              <th>{en ? "Role" : "Rôle"}</th>
              <th>{en ? "Department" : "Département"}</th>
              <th>{en ? "Status" : "Statut"}</th>
              <th style={{ textAlign:"right" }}>{en ? "Actions" : "Actions"}</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map(u => {
              const avatar = u.avatar || localStorage.getItem("cimko_avatar_" + u.id) || "/assets/logo.png";
              return (
                <tr key={u.id}>
                  <td>
                    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <img src={avatar} alt="Avatar" style={{ width: 34, height: 34, borderRadius: "50%", objectFit: "cover", border: "1px solid #D3DBE1" }} />
                      <div>
                        <b>{u.nom}</b>
                        <div style={{ fontSize:11, color:COLORS.subtle }}>{u.email}</div>
                      </div>
                    </div>
                  </td>
                  <td className="mono" style={{ fontWeight:600 }}>{u.matricule}</td>
                  <td><span className="badge info">{ROLE_META[u.role]?.[lang] || u.role}</span></td>
                  <td><DeptBadge dept={u.dept} lang={lang} /></td>
                  <td>{u.actif ? <span className="badge ok">{en ? "Active" : "Actif"}</span> : <span className="badge danger">{en ? "Suspended" : "Suspendu"}</span>}</td>
                  <td style={{ textAlign:"right" }}>
                    <div style={{ display:"inline-flex", gap:6 }}>
                      <button className="btn secondary tiny" onClick={()=>setForm(u)}>{en?"Edit":"Modifier"}</button>
                      <button className="btn secondary tiny" onClick={()=>toggleActif(u)}>{u.actif ? (en?"Suspend":"Suspendre") : (en?"Activate":"Activer")}</button>
                      <button className="btn secondary tiny" onClick={()=>resetUserPassword(u)} title={en?"Reset password":"Réinitialiser le mot de passe"}>{en?"Reset password":"Réinitialiser MDP"}</button>
                      <button className="btn danger tiny" onClick={()=>removeUser(u)} title={t.delete}><Icon name="trash-2" size={12} /> {t.delete}</button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {form && (
        <Modal title={form._new ? (en ? "New staff account" : "Nouveau compte agent") : (en ? "Edit " : "Modifier ") + form.nom} onClose={()=>setForm(null)} footer={<>
          <button className="btn secondary" onClick={()=>setForm(null)}>{t.cancel}</button>
          <button className="btn primary" onClick={save}>{t.save}</button>
        </>}>
          <div className="field"><span>{en ? "Full name" : "Nom complet"}</span><input value={form.nom} onChange={e=>setForm({...form, nom:e.target.value})} placeholder="Jean Kalonji" required /></div>
          <div className="field-row">
            <div className="field"><span>Matricule</span><input value={form.matricule} onChange={e=>setForm({...form, matricule:e.target.value})} placeholder="EL-0410" required /></div>
            <div className="field"><span>Email</span><input value={form.email} onChange={e=>setForm({...form, email:e.target.value})} placeholder="j.kalonji@cimko.cd" required /></div>
          </div>
          {form._new && (
            <div className="field">
              <span style={{ color: COLORS.primaire, fontWeight: 700 }}>{en ? "Temporary password (optional):" : "Mot de passe provisoire (facultatif) :"}</span>
              <input value={form.password || ""} onChange={e=>setForm({...form, password: e.target.value})} placeholder={en ? "Leave empty: a secure password will be generated" : "Laisser vide : un mot de passe sécurisé sera généré"} />
              <span style={{ fontSize: 11, fontWeight: 400, color: COLORS.subtle }}>{en ? "The user must replace it at first sign-in (10 characters minimum if you enter one)." : "L'agent devra le remplacer à sa première connexion (10 caractères minimum si vous en saisissez un)."}</span>
            </div>
          )}
          <div className="field-row">
            <div className="field"><span>{en ? "Role" : "Rôle"}</span>
              <select value={form.role} onChange={e=>setForm({...form, role:e.target.value})}>
                {Object.entries(ROLE_META).map(([k,v]) => <option key={k} value={k}>{v[lang] || v.fr}</option>)}
              </select>
            </div>
            {form.role !== "gestionnaire" && (
              <div className="field"><span>{en ? "Department" : "Département"}</span>
                <select value={form.dept || "electrique"} onChange={e=>setForm({...form, dept:e.target.value})}>
                  <option value="electrique">{en ? "Electrical" : "Électrique"}</option>
                  <option value="mecanique">{en ? "Mechanical" : "Mécanique"}</option>
                </select>
              </div>
            )}
          </div>
        </Modal>
      )}

      {createdSummary && (
        <Modal title={en ? "Account created successfully!" : "Compte créé avec succès !"} onClose={()=>setCreatedSummary(null)} footer={
          <button className="btn primary" onClick={()=>setCreatedSummary(null)}>{en ? "I have saved these credentials" : "J'ai bien noté les accès"}</button>
        }>
          <div style={{ background: "#E4F5EC", border: "1px solid #1E8E5A", borderRadius: 8, padding: 14 }}>
            <div style={{ fontSize: 13, marginBottom: 8 }}>{en ? "Credentials to hand over to the employee:" : "Accès à transmettre à l'employé :"}</div>
            <div style={{ display: "grid", gridTemplateColumns: "90px 1fr", gap: 6, fontSize: 13 }}>
              <b>{en ? "Name:" : "Nom :"}</b> <div>{createdSummary.nom}</div>
              <b>{en ? "Employee ID:" : "Matricule :"}</b> <div className="mono">{createdSummary.matricule}</div>
              <b>Email :</b> <div>{createdSummary.email}</div>
              <b>{en ? "Password:" : "Mot de passe :"}</b> <div className="mono" style={{ fontSize: 17, fontWeight: 800, color: "#175582" }}>{createdSummary.password}</div>
            </div>
          </div>
        </Modal>
      )}

      {resetSummary && <Modal title={en?"Temporary password":"Mot de passe temporaire"} onClose={()=>setResetSummary(null)} footer={<button className="btn primary" onClick={()=>setResetSummary(null)}>{en?"Done":"Terminé"}</button>}>
        <div style={{background:"#FFF8E7",border:"1px solid #F6D98A",borderRadius:8,padding:14}}>
          <div>{en?"Give this one-time password directly to":"À transmettre directement à"} <b>{resetSummary.name}</b>:</div>
          <div className="mono" style={{fontSize:18,fontWeight:800,marginTop:8,wordBreak:"break-all"}}>{resetSummary.password}</div>
          <p style={{fontSize:12,marginBottom:0}}>{en?"The account remains intact. The user must choose a new password at next sign-in.":"Le compte et ses données sont conservés. L'utilisateur devra définir un nouveau mot de passe à sa prochaine connexion."}</p>
        </div>
      </Modal>}
      {showOrgChart && (
        <OrgChartModal users={users} onClose={() => setShowOrgChart(false)} />
      )}
    </div>
  );
}

// =====================================================================
// 3) Module Work Orders (11 Types, 7 Étapes, Coûts, 5 Pourquoi, Timer)
// =====================================================================
function OTModule({ ots, setOts, equipments, users, parts, setParts, user, lang = "fr", prefillForm = null, showToast, triggerRefresh }) {
  const t = I18N[lang] || I18N.fr;
  const en = lang === "en";
  const [q, setQ] = useState("");
  const [statusF, setStatusF] = useState("all");
  const [typeF, setTypeF] = useState("all");
  const [detail, setDetail] = useState(null);
  const [form, setForm] = useState(prefillForm);
  const [showScanner, setShowScanner] = useState(false);

  useEffect(() => {
    if (prefillForm) setForm(prefillForm);
  }, [prefillForm]);

  const safeOts = toArr(ots);
  const safeParts = toArr(parts);
  const todayStr = new Date().toISOString().slice(0, 10);

  const filtered = useMemo(() => safeOts.filter(o => {
    if (!o) return false;
    const okQ = ((o.number || "") + " " + (o.equipmentTag || "") + " " + (o.equipmentName || "") + " " + (o.technicianId || "")).toLowerCase().includes(q.toLowerCase());
    
    // Filtre spécial "En retard"
    if (statusF === "overdue") {
      const isOverdue = o.dueDate && o.dueDate < todayStr && o.status !== "cloture";
      return okQ && isOverdue;
    }

    const okS = statusF === "all" || o.status === statusF;
    const okT = typeF === "all" || o.type === typeF;
    return okQ && okS && okT;
  }), [safeOts, q, statusF, typeF, todayStr]);

  // Workflow en 7 étapes
  const STAGES_SEQUENCE = ["demande", "validation", "planification", "assignation", "execution", "controle", "cloture"];
  function getNextStage(s) {
    if (s === "attente_pieces") return "execution";
    const idx = STAGES_SEQUENCE.indexOf(s);
    if (idx >= 0 && idx < STAGES_SEQUENCE.length - 1) return STAGES_SEQUENCE[idx + 1];
    return s;
  }

  async function updateStatus(ot, targetStatus, extraPayload = {}) {
    try {
      const updated = await Api.put("/api/ots/" + ot.id, { ...extraPayload, status: targetStatus });
      setOts(safeOts.map(o => o.id === ot.id ? updated : o));
      setDetail(updated);
      showToast((en ? "Status updated: " : "Statut mis à jour : ") + (t["st_" + targetStatus] || targetStatus));
      triggerRefresh();
    } catch (e) { showToast("Erreur : " + e.message, "error"); }
  }

  async function assignWorkOrder(ot, technicianId) {
    try {
      const updated = await Api.put("/api/ots/" + ot.id, { status: "assignation", technicianId });
      setOts(safeOts.map(o => o.id === ot.id ? updated : o));
      setDetail(updated);
      showToast(en ? `WO assigned to ${toArr(users).find(u=>u.id===technicianId)?.nom || "a technician"}.` : `OT attribué à ${toArr(users).find(u=>u.id===technicianId)?.nom || "un technicien"}.`);
      triggerRefresh();
    } catch (e) { showToast((en ? "Assignment refused: " : "Attribution refusée : ") + e.message, "error"); }
  }

  async function reopenWorkOrder(ot) {
    try {
      const updated = await Api.put("/api/ots/" + ot.id, { status: "execution" });
      setOts(safeOts.map(o => o.id === ot.id ? updated : o));
      setDetail(updated);
      showToast(en ? "Work order reopened for intervention!" : "OT rouvert avec succès pour intervention !");
      triggerRefresh();
    } catch (e) { showToast("Erreur : " + e.message, "error"); }
  }

  async function saveWorkOrder(ot, workOrder, { silent = false } = {}) {
    try {
      const updated = await Api.put("/api/ots/" + ot.id, { workOrder });
      setOts(safeOts.map(o => o.id === ot.id ? updated : o));
      setDetail(updated);
      if (!silent) showToast(lang === "en" ? "Work Order saved and synchronized." : "Work Order enregistré et synchronisé.");
      return updated;
    } catch (e) { if (!silent) showToast((lang === "en" ? "Work Order save failed: " : "Work Order non enregistré : ") + e.message, "error"); throw e; }
  }

  async function saveRca(ot, rcaData) {
    try {
      const payload = { rca: rcaData };
      const updated = await Api.put("/api/ots/" + ot.id, payload);
      setOts(safeOts.map(o => o.id === ot.id ? updated : o));
      setDetail(updated);
      showToast(en ? "5-Whys analysis & report saved!" : "Analyse 5 Pourquoi & Rapport enregistrés !");
      triggerRefresh();
    } catch (e) { showToast("Erreur : " + e.message, "error"); }
  }

  async function consumePart(ot, partId, qty) {
    try {
      const amount = Number(qty || 1);
      const targetPart = safeParts.find(p => p.id === partId);
      if (!targetPart) return alert(en ? "Part not found." : "Pièce introuvable.");
      if (targetPart.qty < amount) return alert(en ? `Insufficient stock (${targetPart.qty} available in store).` : `Stock insuffisant (${targetPart.qty} disponibles en magasin).`);

      // 1. Mouvement magasin en base
      await Api.post(`/api/parts/${partId}/movement`, {
        type: "sortie",
        qty: amount,
        reason: `OT ${ot.number} - ${ot.equipmentName}`,
        ot_number: ot.number,
        otNumber: ot.number
      });

      // 2. Décompte financier et rattachement à l'OT
      const itemCost = Number(targetPart.price || 0) * amount;
      const newPartsUsed = [...(ot.partsUsed || []), {
        ref: targetPart.ref,
        name: targetPart.name,
        qty: amount,
        unitPrice: targetPart.price || 0,
        totalPrice: itemCost
      }];

      const updatedOt = await Api.put("/api/ots/" + ot.id, { partsUsed: newPartsUsed });

      // 3. Mise à jour synchrone de l'interface
      setParts(safeParts.map(p => p.id === partId ? { ...p, qty: Math.max(0, p.qty - amount) } : p));
      setOts(safeOts.map(o => o.id === ot.id ? updatedOt : o));
      setDetail(updatedOt);
      showToast(en ? `Part deducted (-${amount}) and cost added to the WO!` : `Pièce déduite (-${amount}) et coût ajouté à l'OT !`);
      triggerRefresh();
    } catch (e) {
      alert("Erreur lors de la consommation : " + e.message);
    }
  }

  async function createOt(data) {
    try {
      const payload = {
        ...data,
        tag: data.tag,
        equipmentTag: data.tag,
        equipmentName: data.equipmentName,
        status: "demande",
        createdOn: new Date().toISOString().slice(0, 10),
        tasks: [
          { phase: "avant", label: en ? 'Electrical isolation & LOTO lock verified' : "Consignation électrique & cadenas LOTO vérifié", checked: false },
          { phase: "avant", label: en ? 'Required PPE & work permit checked' : "Contrôle des EPI requis et permis de travail", checked: false },
          { phase: "pendant", label: en ? 'Preliminary inspection & safe dismantling' : "Inspection préliminaire et démontage sécurisé", checked: false },
          { phase: "pendant", label: en ? 'Replacement / Greasing / Repair' : "Remplacement / Graissage / Réparation", checked: false },
          { phase: "apres", label: en ? 'Laser alignment & vibration check' : "Contrôle d'alignement laser & vibrations", checked: false },
          { phase: "apres", label: en ? 'Work area cleaning & de-isolation' : "Nettoyage du poste et déconsignation", checked: false },
        ],
        partsUsed: [],
        rca: null,
        durationMinutes: 0
      };
      const o = await Api.post("/api/ots", payload);
      setOts([o, ...safeOts]);
      showToast((en ? "Work order saved under number " : "OT enregistré sous le numéro ") + o.number);
      setForm(null);
      triggerRefresh();
    } catch (e) { alert((en ? "WO creation error: " : "Erreur création OT : ") + e.message); }
  }

  const overdueCount = safeOts.filter(o => o.dueDate && o.dueDate < todayStr && o.status !== "cloture").length;

  return (
    <div className="module">
      <div className="module-header">
        <div className="module-title-block">
          <div className="title">{t.ot}</div>
          <div className="sub">{safeOts.length} {en ? "work orders managed · Songololo Plant" : "ordres de travail gérés · Usine de Songololo"}</div>
        </div>
        <div className="module-stats">
          <div className="stat"><div className="stat-num">{safeOts.length}</div><div className="stat-label">{t.total}</div></div>
          <div className="stat"><div className="stat-num warn">{safeOts.filter(o => o?.status === "execution").length}</div><div className="stat-label">{t.st_execution}</div></div>
          {overdueCount > 0 && (
            <div className="stat"><div className="stat-num danger">{overdueCount}</div><div className="stat-label">{t.overdue}</div></div>
          )}
          <div className="stat"><div className="stat-num ok">{safeOts.filter(o => o?.status === "cloture").length}</div><div className="stat-label">{t.st_cloture}</div></div>
        </div>
      </div>

      <div className="toolbar">
        <div className="search"><Icon name="search" size={14} /><input placeholder={t.search} value={q} onChange={e=>setQ(e.target.value)} /></div>
        <button className="btn secondary" onClick={() => setShowScanner(true)}>
          <Icon name="camera" size={14} /> {t.scanQr}
        </button>
        <button className="btn primary" onClick={()=>setForm({ type:"correctif", status:"demande", priority:"normale", description:"" })}>
          <Icon name="plus" size={14} /> {t.newOt}
        </button>
      </div>

      {/* Barre de Filtres Multicritères */}
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 12 }}>
        {/* Filtre par Statuts du Workflow */}
        <div className="filter-pills">
          <button className={`filter-pill ${statusF === "all" ? "is-active" : ""}`} onClick={() => setStatusF("all")}>Tous statuts</button>
          <button className={`filter-pill ${statusF === "demande" ? "is-active" : ""}`} onClick={() => setStatusF("demande")}>{t.st_demande}</button>
          <button className={`filter-pill ${statusF === "validation" ? "is-active" : ""}`} onClick={() => setStatusF("validation")}>{t.st_validation}</button>
          <button className={`filter-pill ${statusF === "execution" ? "is-active" : ""}`} onClick={() => setStatusF("execution")}>{t.st_execution}</button>
          <button className={`filter-pill ${statusF === "cloture" ? "is-active" : ""}`} onClick={() => setStatusF("cloture")}>{t.st_cloture}</button>
          {overdueCount > 0 && (
            <button className={`filter-pill danger ${statusF === "overdue" ? "is-active" : ""}`} onClick={() => setStatusF("overdue")}>
              ⚠️ {t.overdue} ({overdueCount})
            </button>
          )}
        </div>

        {/* Filtre par les 11 Types d'OT */}
        <select value={typeF} onChange={e => setTypeF(e.target.value)} style={{ padding: "6px 10px", borderRadius: 8, border: "1px solid #D3DBE1", background: "white", fontSize: 12 }}>
          <option value="all">Tous types d'intervention (11 types)</option>
          {Object.entries(OT_TYPE_META).map(([k, v]) => (
            <option key={k} value={k}>{v[lang] || v.fr}</option>
          ))}
        </select>
      </div>

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>OT</th>
              <th>{t.equip}</th>
              <th>Type</th>
              <th>{en ? "Priority" : "Priorité"}</th>
              <th>Statut</th>
              <th>{en ? "Due date" : "Échéance"}</th>
              <th>Coût Total</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map(o => {
              const isOverdue = o.dueDate && o.dueDate < todayStr && o.status !== "cloture";
              const partsCost = (o.partsUsed || []).reduce((acc, p) => acc + (p.totalPrice || p.qty * (p.unitPrice || 0) || 0), 0);
              const laborCost = (Number(o.durationMinutes || 0) / 60) * Number(o.workOrder?.actualWorkers || 0) * Number(o.workOrder?.laborRatePerHour || 0);
              const totalCost = partsCost + laborCost;

              return (
                <tr key={o.id} className="clickable" onClick={()=>setDetail(o)}>
                  <td className="mono" style={{ color: COLORS.primaire, fontWeight: 700 }}>
                    {o.number}
                    {isOverdue && <span className="badge danger" style={{ marginLeft: 6, fontSize: 9 }}>{t.overdue}</span>}
                  </td>
                  <td>
                    <b>{o.equipmentName}</b>
                    <div className="mono" style={{ fontSize: 11, color: COLORS.subtle }}>{o.equipmentTag}</div>
                  </td>
                  <td><TypeBadge type={o.type} lang={lang} /></td>
                  <td><PriorityBadge priority={o.priority} lang={lang} /></td>
                  <td><StatusBadge status={o.status} lang={lang} /></td>
                  <td className="mono" style={{ fontSize: 12, color: isOverdue ? COLORS.danger : "inherit", fontWeight: isOverdue ? 700 : 400 }}>
                    {o.dueDate || o.createdOn}
                  </td>
                  <td className="mono" style={{ fontWeight: 700, color: "#0E3A5C" }}>
                    ${Number(totalCost || 0).toFixed(2)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {detail && (
        <OTDrawer 
          getNextStage={getNextStage}
          ot={detail}
          equipment={toArr(equipments).find(e => e.tag === detail.equipmentTag)}
          users={toArr(users)} 
          parts={safeParts} 
          user={user}
          lang={lang} 
          showToast={showToast}
          onConsumePart={consumePart} 
          onClose={()=>setDetail(null)} 
          onReportSaved={updated => {
            setOts(safeOts.map(o => o.id === updated.id ? updated : o));
            setDetail(updated);
            triggerRefresh();
          }}
          onAdvanceDirect={() => updateStatus(detail, getNextStage(detail.status))}
          onAssignTech={(ot, technicianId) => assignWorkOrder(ot, technicianId)}
          onApprove={async stage => {
            try {
              const updated = await Api.post(`/api/ots/${detail.id}/approval`, { stage });
              setOts(safeOts.map(o => o.id === updated.id ? updated : o));
              setDetail(updated);
              triggerRefresh();
              showToast(lang === "en" ? `${stage === "deputy" ? "Deputy" : "Supervisor"} approval recorded.` : `Approbation ${stage === "deputy" ? "Deputy" : "superviseur"} enregistrée.`);
            } catch (error) { showToast(error.message, "error"); }
          }}
          onSetWaitingParts={() => updateStatus(detail, "attente_pieces")}
          onReopen={() => reopenWorkOrder(detail)}
          onSignAndClose={(supervisorSign) => updateStatus(detail, "cloture", { signature_supervisor: supervisorSign })}
          onSaveRca={rcaData => saveRca(detail, rcaData)}
          onSaveWorkOrder={workOrder => saveWorkOrder(detail, workOrder)}
          onSaveTechSignature={signature => updateStatus(detail, detail.status, { signature_tech: signature })}
          onTimerAction={async (action) => {
            try {
              const updated = await Api.post(`/api/ots/${detail.id}/timer`, { action });
              setOts(safeOts.map(o => o.id === detail.id ? updated : o));
              setDetail(updated);
              showToast(action === "start" ? (en ? "Timer started." : "Chronomètre démarré.") : (en ? "Work time recorded." : "Temps d'intervention enregistré."));
            } catch (e) { showToast((en ? "Timer: " : "Chronomètre : ") + e.message, "error"); }
          }}
          onToggleTask={async (taskIdx) => {
            const newTasks = (detail.tasks || []).map((task, i) => {
              if (i !== taskIdx) return task;
              if (task && typeof task === "object") return { ...task, checked: !task.checked };
              return { phase: "pendant", label: task, checked: true };
            });
            try {
              const updated = await Api.put("/api/ots/" + detail.id, { tasks: newTasks });
              setOts(safeOts.map(o => o.id === detail.id ? updated : o));
              setDetail(updated);
              triggerRefresh();
            } catch (e) { showToast("Erreur : " + e.message, "error"); }
          }}
        />
      )}

      {form && <OTCreateModal form={form} equipments={toArr(equipments)} users={toArr(users)} lang={lang} onClose={()=>setForm(null)} onCreate={createOt} />}
      <QrScannerModal isOpen={showScanner} onClose={() => setShowScanner(false)} onDetected={(tag) => setQ(tag)} lang={lang} />
    </div>
  );
}

// =====================================================================
// MODAL : CRÉATION D'OT AVEC 11 TYPES INDUSTRIELS
// =====================================================================
function OTCreateModal({ form, equipments, users, lang = "fr", onClose, onCreate }) {
  const t = I18N[lang] || I18N.fr;
  const en = lang === "en";
  const [f, setF] = useState(form);
  const [selectedTag, setSelectedTag] = useState(form?.tag || form?.equipmentTag || "");
  const [supF, setSupF] = useState("");
  const [dueDateF, setDueDateF] = useState(form?.dueDate || new Date().toISOString().slice(0, 10));

  const sourceOrder=useSourceEquipmentOrder();
  const safeEquips = equipmentRowsInSourceOrder(equipments,sourceOrder);
  const safeUsers = toArr(users);

  function onSelectEquipment(tag) {
    setSelectedTag(tag);
    const eq = safeEquips.find(e => e.tag === tag);
    if (eq) {
      setF(prev => ({
        ...prev, tag: eq.tag, equipmentTag: eq.tag, equipmentName: eq.name,
        zoneCode: String(eq.zoneId || "").replace("z", ""), dept: eq.subdept || ""
      }));
    }
  }

  function submit(ev) {
    if (ev) ev.preventDefault();
    if (!selectedTag || !f.equipmentName) return alert(en ? "Select an equipment." : "Sélectionnez un équipement.");
    const sup = supF || safeUsers.find(u => u?.role === "superviseur" && u?.actif && (!f.dept || u.dept === f.dept))?.nom || "";
    onCreate({ ...f, superviseur: sup, dueDate: dueDateF });
  }

  return (
    <Modal title={t.newOt} onClose={onClose} footer={<>
      <button className="btn secondary" onClick={onClose}>{t.cancel}</button>
      <button className="btn primary" onClick={submit}>{t.create}</button>
    </>}>
      <div className="field-row">
        <div className="field">
          <span>{en ? "Intervention type (11 types)" : "Type d'intervention (11 Types)"}</span>
          <select value={f.type || "correctif"} onChange={e=>setF({...f, type:e.target.value})}>
            {Object.entries(OT_TYPE_META).map(([k, v]) => (
              <option key={k} value={k}>{v[lang] || v.fr}</option>
            ))}
          </select>
        </div>
        <div className="field">
          <span>{en ? "Priority" : "Priorité"}</span>
          <select value={f.priority || "normale"} onChange={e=>setF({...f, priority:e.target.value})}>
            <option value="normale">{t.pr_normale}</option>
            <option value="haute">{t.pr_haute}</option>
            <option value="critique">{t.pr_critique}</option>
          </select>
        </div>
      </div>

      <div className="field">
        <span style={{ color: COLORS.primaire, fontWeight: 700 }}>{t.equipConcerned} :</span>
        <select value={selectedTag} onChange={e=>onSelectEquipment(e.target.value)} required>
          <option value="">-- {t.search} ({safeEquips.length} machines) --</option>
          {safeEquips.map(e => <option key={e.id} value={e.tag}>[{e.tag}] {e.name} (Zone {String(e.zoneId).replace("z","")})</option>)}
        </select>
      </div>

      <div className="field">
        <span>{t.workDesc}</span>
        <textarea value={f.description || ""} rows={3} onChange={e=>setF({...f, description:e.target.value})} placeholder={en ? "Details of findings or work to be done..." : "Détail des anomalies constatées ou travaux à réaliser..."} required />
      </div>

      <div className="field-row">
        <div className="field">
          <span>{en ? "Target due date" : "Date cible d'échéance"}</span>
          <input type="date" value={dueDateF} onChange={e => setDueDateF(e.target.value)} required />
        </div>
        <div className="field" style={{justifyContent:"center",color:COLORS.muted,fontSize:11}}>
          {en ? "The technician will be assigned by an authorized manager after validation and planning of the request." : "Le technicien sera attribué par un responsable habilité après validation et planification de la demande."}
        </div>
      </div>
    </Modal>
  );
}

// =====================================================================
// TIROIR OT ENRICHI : 7 ÉTAPES, TIMER, CALCUL COÛTS, 5 POURQUOI & DOUBLE SIGNATURE
// =====================================================================
function OTDrawer({ getNextStage, ot, equipment, users, parts, user, onReportSaved, onSaveWorkOrder, onSaveTechSignature, onAssignTech, onApprove, lang = "fr", showToast = () => {}, onConsumePart, onClose, onAdvanceDirect, onSetWaitingParts, onReopen, onSignAndClose, onSaveRca, onTimerAction, onToggleTask }) {
  const t = I18N[lang] || I18N.fr;
  const en = lang === "en";
  
  // États 5 Pourquoi (RCA)
  const [why1, setWhy1] = useState(ot.rca?.why1 || "");
  const [why2, setWhy2] = useState(ot.rca?.why2 || "");
  const [why3, setWhy3] = useState(ot.rca?.why3 || "");
  const [why4, setWhy4] = useState(ot.rca?.why4 || "");
  const [why5, setWhy5] = useState(ot.rca?.why5 || "");
  const [remedy, setRemedy] = useState(ot.rca?.remedy || "");
  
  // Pièces et temps
  const [selectedPart, setSelectedPart] = useState("");
  const [partQty, setPartQty] = useState(1);
  const [lotoChecked, setLotoChecked] = useState(false);
  const [showWorkOrder, setShowWorkOrder] = useState(false);
  const [showReport, setShowReport] = useState(false);
  const [assignTechId, setAssignTechId] = useState(ot.technicianId || "");
  useEffect(() => setAssignTechId(ot.technicianId || ""), [ot.id, ot.technicianId]);

  // Chronomètre serveur persistant : continue correctement après fermeture/rechargement.
  const timerRunning = !!ot.timerStartedAt;
  const [elapsedSeconds, setElapsedSeconds] = useState(Number(ot.timerAccumulatedSeconds ?? ot.durationSeconds ?? (ot.durationMinutes || 0) * 60));
  useEffect(() => {
    const accumulated = Number(ot.timerAccumulatedSeconds ?? ot.durationSeconds ?? (ot.durationMinutes || 0) * 60);
    const startedMs = ot.timerStartedAt ? Date.parse(ot.timerStartedAt) : null;
    const update = () => setElapsedSeconds(startedMs ? accumulated + Math.max(0, Math.floor((Date.now() - startedMs) / 1000)) : Number(ot.durationSeconds ?? accumulated));
    update();
    if (!startedMs) return undefined;
    const interval = setInterval(update, 1000);
    return () => clearInterval(interval);
  }, [ot.id, ot.timerStartedAt, ot.timerAccumulatedSeconds, ot.durationSeconds]);
  const elapsedMinutes = Math.floor(elapsedSeconds / 60);

  // Signatures
  const [techSignature, setTechSignature] = useState(ot.signature_tech || null);
  const [supSignature, setSupSignature] = useState(ot.signature_supervisor || null);

  const STAGES = [
    { key: "demande", label: t.st_demande },
    { key: "validation", label: t.st_validation },
    { key: "planification", label: t.st_planification },
    { key: "assignation", label: t.st_assignation },
    { key: "execution", label: t.st_execution },
    { key: "controle", label: t.st_controle },
    { key: "cloture", label: t.st_cloture }
  ];

  const currentIdx = STAGES.findIndex(s => s.key === ot.status);
  const safeUsers = toArr(users);
  const safeParts = toArr(parts);
  const tech = safeUsers.find(u => u.id === ot.technicianId);
  const isAssignedTechnician = user?.role === "technicien" && ot.technicianId === user.id;
  const isTechnicianOwner = user?.role === "technicien" && (ot.technicianId === user.id || ot.createdBy === user.id);
  const canEditTechnicianFields = isTechnicianOwner && ot.status !== "cloture";
  const canApproveDeputy = (user?.role === "deputy" || user?.role === "gestionnaire") && !ot.deputyApprovedBy;
  const canApproveSupervisor = ((user?.role === "superviseur" && ot.superviseur === user.nom) || user?.role === "gestionnaire") && !ot.supervisorApprovedBy;

  // Coût réel : pièces effectivement sorties du stock + taux horaire saisi × heures-homme mesurées.
  const partsTotalCost = (ot.partsUsed || []).reduce((acc, p) => acc + Number(p.totalPrice ?? (p.qty || 0) * (p.unitPrice || 0) ?? 0), 0);
  const laborRate = Number(ot.workOrder?.laborRatePerHour || 0);
  const actualWorkers = Number(ot.workOrder?.actualWorkers || 0);
  const visibleElapsedSeconds = timerRunning && !isAssignedTechnician
    ? Number(ot.timerAccumulatedSeconds ?? ot.durationSeconds ?? 0)
    : elapsedSeconds;
  const laborManHours = visibleElapsedSeconds / 3600 * actualWorkers;
  const laborTotalCost = laborManHours * laborRate;
  const grandTotalCost = partsTotalCost + laborTotalCost;
  const money = value => Number(value || 0).toLocaleString(lang === "en" ? "en-US" : "fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  return (
    <Drawer eyebrow={`OT · ${ot.number}`} title={ot.equipmentName} subtitle={`${ot.equipmentTag} · ${ot.zoneCode ? `Zone ${ot.zoneCode}` : "—"}`} onClose={onClose}
      footer={
        <div style={{ display: "flex", gap: 8, width: "100%", justifyContent: "space-between", flexWrap: "wrap", alignItems: "center" }}>
          {(user?.permissions?.includes("reports_view") || (user?.role === "technicien" && ot.technicianId === user.id)) && <div style={{display:"flex",gap:6,flexWrap:"wrap"}}>
            <button className="btn secondary" onClick={() => setShowWorkOrder(true)}><Icon name="file-text" size={13} /> {lang === "en" ? "Print Work Order" : "Imprimer le Work Order"}</button>
            <button className="btn secondary" onClick={() => setShowReport(true)}><Icon name="clipboard-list" size={13} /> {lang === "en" ? "Print intervention report" : "Imprimer le rapport d'intervention"}</button>
          </div>}
          
          <div style={{ display: "flex", gap: 8 }}>
            {ot.status === "cloture" ? (
              <button className="btn danger" onClick={onReopen}>
                <Icon name="rotate-ccw" size={13} /> {t.reopen}
              </button>
            ) : (
              <>
                {ot.status === "execution" && (
                  <button className="btn secondary" onClick={onSetWaitingParts} style={{ color: COLORS.violet }}>
                    <Icon name="clock" size={13} /> {t.st_attente_pieces}
                  </button>
                )}
                {ot.status === "planification" && (user?.permissions?.includes("ot_assign") || user?.role === "gestionnaire") ? (
                  <div style={{display:"flex",gap:6,alignItems:"center",flexWrap:"wrap"}}>
                    <select aria-label="Technicien à attribuer" value={assignTechId} onChange={e=>setAssignTechId(e.target.value)} style={{padding:8,border:"1px solid #D3DBE1",borderRadius:8,maxWidth:220}}>
                      <option value="">{en ? "Select a technician" : "Sélectionner un technicien"}</option>{safeUsers.filter(u=>u.role==="technicien"&&u.actif&&(!ot.dept||u.dept===ot.dept)).map(u=><option key={u.id} value={u.id}>{u.nom} · {u.matricule}</option>)}
                    </select>
                    <button className="btn primary" disabled={!assignTechId} onClick={()=>onAssignTech(ot,assignTechId)}>{en ? "Assign and send" : "Attribuer et transmettre"} <Icon name="arrow-right" size={13}/></button>
                  </div>
                ) : ot.status !== "planification" && <button className="btn primary" disabled={getNextStage(ot.status)==="execution" && (!ot.deputyApprovedBy || !ot.supervisorApprovedBy)} onClick={onAdvanceDirect} title={getNextStage(ot.status)==="execution" && (!ot.deputyApprovedBy || !ot.supervisorApprovedBy)?(lang === "en"?"Deputy and supervisor approvals required":"Approbations Deputy et superviseur requises"):""}>{lang === "en"?"Next step":"Étape suivante"} <Icon name="arrow-right" size={13} /></button>}
              </>
            )}
          </div>
        </div>
      }>
      
      {/* Badges d'état et types */}
      <div style={{ display: "flex", gap: 8, marginBottom: 12, flexWrap: "wrap" }}>
        <TypeBadge type={ot.type} lang={lang} />
        <PriorityBadge priority={ot.priority} lang={lang} />
        <StatusBadge status={ot.status} lang={lang} />
      </div>

      <div style={{background:"#F8FBFC",border:"1px solid #DCE5EA",borderRadius:9,padding:12,marginBottom:12}}>
        <b style={{fontSize:12}}>{lang === "en" ? "Pre-execution approvals" : "Approbations préalables à l'exécution"}</b>
        <div style={{display:"flex",gap:8,flexWrap:"wrap",alignItems:"center",marginTop:8}}>
          <span className={`badge ${ot.deputyApprovedBy?"ok":"warn"}`}>{lang === "en"?"Deputy":"Deputy"}: {ot.deputyApprovedBy?(safeUsers.find(u=>u.id===ot.deputyApprovedBy)?.nom|| (lang === "en"?"Approved":"Approuvé")):(lang === "en"?"Pending":"En attente")}</span>
          <span className={`badge ${ot.supervisorApprovedBy?"ok":"warn"}`}>{lang === "en"?"Supervisor":"Superviseur"}: {ot.supervisorApprovedBy?(safeUsers.find(u=>u.id===ot.supervisorApprovedBy)?.nom|| (lang === "en"?"Approved":"Approuvé")):(lang === "en"?"Pending":"En attente")}</span>
          {canApproveDeputy && <button className="btn secondary tiny" onClick={()=>onApprove("deputy")}>{lang === "en"?"Approve as Deputy":"Approuver (Deputy)"}</button>}
          {canApproveSupervisor && <button className="btn secondary tiny" onClick={()=>onApprove("supervisor")}>{lang === "en"?"Approve as Supervisor":"Approuver (superviseur)"}</button>}
        </div>
        {(!ot.deputyApprovedBy || !ot.supervisorApprovedBy) && <small style={{display:"block",marginTop:7,color:COLORS.muted}}>{lang === "en"?"Execution and timer remain locked until both distinct approvals are recorded.":"L'exécution et le chronomètre restent bloqués jusqu'à l'enregistrement des deux approbations distinctes."}</small>}
      </div>

      {/* WORKFLOW INDUSTRIEL EN 7 ÉTAPES */}
      <div className="stepper-7">
        {STAGES.map((s, idx) => {
          const isDone = currentIdx > idx || ot.status === "cloture";
          const isActive = currentIdx === idx;
          return (
            <div key={s.key} className={`step-item ${isActive ? "active" : ""} ${isDone ? "completed" : ""}`}>
              <div className="step-bubble">
                {isDone ? <Icon name="check" size={12} /> : idx + 1}
              </div>
              <div className="step-label">{s.label}</div>
            </div>
          );
        })}
      </div>

      {/* EN-TÊTE CHRONOMÈTRE & CALCULATEUR FINANCIER EN DIRECT */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, margin: "14px 0" }}>
        
        {/* Boîte Chronomètre */}
        <div style={{ background: "#F4F8FA", border: "1px solid #D0E2EC", borderRadius: 10, padding: 12 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: COLORS.primaire }}>{t.elapsedTime} :</div>
          <div style={{ fontFamily: "Barlow", fontSize: isAssignedTechnician?24:12, fontWeight: 800, color: isAssignedTechnician?"#0E3A5C":COLORS.muted, margin: "4px 0" }}>
            {isAssignedTechnician
              ? `${String(Math.floor(elapsedSeconds / 3600)).padStart(2,"0")}:${String(Math.floor((elapsedSeconds % 3600) / 60)).padStart(2,"0")}:${String(elapsedSeconds % 60).padStart(2,"0")}`
              : (lang === "en" ? "Private to assigned technician" : "Visible au technicien exécutant uniquement")}
          </div>
          {(ot.status === "execution" || timerRunning) && isAssignedTechnician && (
            <button className={`btn tiny ${timerRunning ? "danger" : "primary"}`} disabled={!timerRunning && ot.status !== "execution"}
              onClick={() => onTimerAction?.(timerRunning ? "pause" : "start")}
              style={{ width: "100%", justifyContent: "center" }}>
              <Icon name={timerRunning ? "pause" : "play"} size={12} />
              {timerRunning ? t.stopTimer : t.startTimer}
            </button>
          )}
        </div>

        {/* Boîte Coûts Réels de l'Intervention */}
        <div style={{ background: "#F8FBFC", border: "1px solid #D3DBE1", borderRadius: 10, padding: 12 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: "#5B6B7A" }}>{t.totalCost} :</div>
          <div style={{ fontFamily: "Barlow", fontSize: 24, fontWeight: 800, color: COLORS.ok, margin: "4px 0" }}>
            ${money(grandTotalCost)}
          </div>
          <div style={{ fontSize: 10.5, color: COLORS.muted }}>
            {lang === "en" ? "Labor" : "Main-d'œuvre"}: ${money(laborTotalCost)} · {lang === "en" ? "Used parts" : "Pièces sorties"}: ${money(partsTotalCost)}
            {(!laborRate || !actualWorkers) && <div>{lang === "en" ? "Enter actual workers and hourly rate in the Work Order to calculate labor cost." : "Renseignez les effectifs réels et le taux horaire dans le Work Order pour calculer la main-d'œuvre."}</div>}
          </div>
        </div>

      </div>

      <div style={{ fontSize: 13, background: "#FFF", padding: 12, borderRadius: 8, border: "1px solid #E3E8EC", margin: "10px 0" }}>
        <b>{en ? "Description:" : "Description :"}</b> {ot.description || (en ? "No description provided." : "Aucune description fournie.")}
      </div>

      <WorkOrderFields
        ot={ot}
        equipment={equipment}
        lang={lang}
        elapsedSeconds={elapsedSeconds}
        canEdit={canEditTechnicianFields}
        onSave={(workOrder, options) => onSaveWorkOrder(ot, workOrder, options)}
      />

      {/* CHECKLIST OPÉRATOIRE EN 3 PHASES */}
      <div style={{ background: "white", border: "1px solid #E3E8EC", borderRadius: 10, padding: 14, margin: "14px 0" }}>
        <div style={{ fontSize: 12.5, fontWeight: 700, color: "#0E3A5C", marginBottom: 10, display: "flex", alignItems: "center", gap: 6 }}>
          <Icon name="check-square" size={14} /> {en ? "Field checklists & operating checklists:" : "Checklists & Gammes Opératoires Terrain :"}
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {(ot.tasks || []).map((task, i) => {
            const isChecked = typeof task === "object" ? !!task.checked : false;
            const label = typeof task === "object" ? task.label : task;
            return (
              <label key={i} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12.5, cursor: "pointer" }}>
                <input type="checkbox" checked={isChecked} disabled={!canEditTechnicianFields} onChange={() => onToggleTask(i)} />
                <span style={{ textDecoration: isChecked ? "line-through" : "none", color: isChecked ? "#93A2AF" : "inherit" }}>
                  {label}
                </span>
              </label>
            );
          })}
        </div>
      </div>

      {/* SÉCURITÉ INDUSTRIELLE & CONSIGNATION LOTO */}
      <div style={{ background: "#FBF3F2", border: "1px solid #F5C6CB", borderRadius: 10, padding: 12, margin: "12px 0" }}>
        <div style={{ fontWeight: 700, fontSize: 12, color: COLORS.danger, display: "flex", alignItems: "center", gap: 6, marginBottom: 6 }}>
          <Icon name="shield-alert" size={14} /> {en ? "Plant safety & LOTO permit:" : "Sécurité Usine & Permis LOTO :"}
        </div>
        <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, cursor: "pointer", fontWeight: 600 }}>
          <input type="checkbox" checked={lotoChecked} disabled={!canEditTechnicianFields} onChange={(e) => setLotoChecked(e.target.checked)} />
          <span>{t.lotoCheck} ({en ? "isolation lock applied" : "Cadenas consignation posé"})</span>
        </label>
      </div>

      {/* PIÈCES DÉJÀ CONSOMMÉES SUR CET OT */}
      {(ot.partsUsed || []).length > 0 && (
        <div style={{ background: "#EEF2F4", borderRadius: 8, padding: 10, margin: "12px 0" }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: COLORS.text, marginBottom: 4 }}>{en ? "Parts issued from store:" : "Pièces déduites du magasin :"}</div>
          {ot.partsUsed.map((p, i) => (
            <div key={i} style={{ fontSize: 12, display: "flex", justifyContent: "space-between", margin: "2px 0" }}>
              <span>{p.ref} - {p.name || (en ? "Item" : "Article")}</span>
              <b>x{p.qty} (${p.totalPrice || p.qty * (p.unitPrice || 0)})</b>
            </div>
          ))}
        </div>
      )}

      {/* AJOUT ET DÉDUCTION DE PIÈCE SUR STOCK */}
      <div style={{ background: "#F8FBFC", border: "1px solid #D3DBE1", borderRadius: 8, padding: 12, margin: "14px 0" }}>
        <div style={{ fontWeight: 700, fontSize: 12, color: COLORS.primaire, marginBottom: 8, display: "flex", alignItems: "center", gap: 6 }}>
          <Icon name="boxes" size={14} /> {t.consumePart} :
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <select value={selectedPart} disabled={!canEditTechnicianFields} onChange={e=>setSelectedPart(e.target.value)} style={{ flex: 1, padding: 7, borderRadius: 6, border: "1px solid #D3DBE1" }}>
            <option value="">-- {t.stock} ({safeParts.length} {en ? "refs" : "réf"}) --</option>
            {safeParts.map(p => <option key={p.id} value={p.id}>{p.ref} - {p.name} ({en ? "Avail" : "Dispo"}: {p.qty})</option>)}
          </select>
          <input type="number" min="1" value={partQty} disabled={!canEditTechnicianFields} onChange={e=>setPartQty(e.target.value)} style={{ width: 60, padding: 7, borderRadius: 6, border: "1px solid #D3DBE1" }} />
          <button className="btn primary tiny" disabled={!canEditTechnicianFields} onClick={()=>{ if (selectedPart) onConsumePart(ot, selectedPart, partQty); }}>{en ? "Deduct from stock" : t.deductStock}</button>
        </div>
      </div>

      {/* ANALYSE DES CAUSES RACINES : MÉTHODE DES 5 POURQUOI (RCA) */}
      <div style={{ background: "white", border: "1px solid #E3E8EC", borderRadius: 10, padding: 14, margin: "14px 0" }}>
        <div style={{ fontWeight: 700, fontSize: 12.5, color: "#0E3A5C", marginBottom: 8 }}>
          <Icon name="help-circle" size={14} /> {en ? "Root cause analysis (5 Whys):" : "Analyse Cause Racine (Les 5 Pourquoi) :"}
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 12 }}>
          <input value={why1} disabled={!canEditTechnicianFields} onChange={e => setWhy1(e.target.value)} placeholder={en ? "1. Why did the machine stop?" : "1. Pourquoi la machine s'est-elle arrêtée ?"} style={{ padding: 6, borderRadius: 6, border: "1px solid #D3DBE1" }} />
          <input value={why2} disabled={!canEditTechnicianFields} onChange={e => setWhy2(e.target.value)} placeholder={en ? "2. Why?" : "2. Pourquoi ?"} style={{ padding: 6, borderRadius: 6, border: "1px solid #D3DBE1" }} />
          <input value={why3} disabled={!canEditTechnicianFields} onChange={e => setWhy3(e.target.value)} placeholder={en ? "3. Why?" : "3. Pourquoi ?"} style={{ padding: 6, borderRadius: 6, border: "1px solid #D3DBE1" }} />
          <input value={why4} disabled={!canEditTechnicianFields} onChange={e => setWhy4(e.target.value)} placeholder={en ? "4. Why?" : "4. Pourquoi ?"} style={{ padding: 6, borderRadius: 6, border: "1px solid #D3DBE1" }} />
          <input value={why5} disabled={!canEditTechnicianFields} onChange={e => setWhy5(e.target.value)} placeholder={en ? "5. Why (Final Root Cause)?" : "5. Pourquoi (Cause Racine Finale) ?"} style={{ padding: 6, borderRadius: 6, border: "1px solid #D3DBE1", fontWeight: 700 }} />
          
          <div style={{ marginTop: 6, fontWeight: 700 }}>{t.remedy} :</div>
          <textarea rows={2} value={remedy} disabled={!canEditTechnicianFields} onChange={e => setRemedy(e.target.value)} placeholder={en ? "Corrective action applied..." : "Action corrective appliquée..."} style={{ padding: 6, borderRadius: 6, border: "1px solid #D3DBE1" }} />
          
          <button className="btn primary tiny" disabled={!canEditTechnicianFields} style={{ alignSelf: "flex-end", marginTop: 4 }} onClick={() => onSaveRca({ why1, why2, why3, why4, why5, cause: why5 || why1, remedy })}>
            <Icon name="save" size={12} /> {t.validateRca}
          </button>
        </div>
      </div>

      {/* DOUBLE SIGNATURE ÉLECTRONIQUE (TECHNICIEN + SUPERVISEUR) */}
      <div style={{ borderTop: "1px solid #EEF2F4", paddingTop: 14 }}>
        <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 8 }}>{en ? "Validation & double signature:" : "Validation & Double Signature :"}</div>
        
        {user?.role === "technicien" && ot.technicianId === user.id && ["execution","attente_pieces","controle"].includes(ot.status) && (
          <SignatureCanvasPad
            title={en ? "1. Technician signature" : "1. Signature du Technicien Exécutant"}
            lang={lang}
            onSave={(signData) => {
              setTechSignature(signData);
              onSaveTechSignature(signData);
            }}
          />
        )}
        {(["gestionnaire", "manager"].includes(user?.role) || (user?.role === "superviseur" && ot.superviseur === user.nom)) && ot.status === "controle" && (
          <SignatureCanvasPad
            title={en ? "2. Manager approval — separate from the technician" : "2. Approbation du responsable — distincte du technicien"}
            lang={lang}
            onSave={(signData) => {
              setSupSignature(signData);
              onSignAndClose(signData);
            }}
          />
        )}
        <div style={{ fontSize:11, color:COLORS.muted, marginTop:8 }}>
          {en ? "Technician:" : "Technicien :"} {ot.signatureTechBy ? (toArr(users).find(u=>u.id===ot.signatureTechBy)?.nom || (en ? "Signed" : "Signé")) : (en ? "not signed" : "non signé")} ·
          {en ? "Approver:" : "Approbateur :"} {ot.signatureSupervisorBy ? (toArr(users).find(u=>u.id===ot.signatureSupervisorBy)?.nom || (en ? "Signed" : "Signé")) : (en ? "not signed" : "non signé")}
        </div>
      </div>

      {showWorkOrder && <PrintableWorkOrder report={ot} equipment={equipment} users={users} lang={lang} onClose={() => setShowWorkOrder(false)} />}
      {showReport && <PrintableCimkoReport
        report={ot} users={users} lang={lang}
        canEditImages={user?.role === "gestionnaire" || (user?.role === "technicien" && ot.technicianId === user.id)}
        onSaved={onReportSaved}
        onClose={() => setShowReport(false)}
      />}
    </Drawer>
  );
}

// =====================================================================
// 4) Module Planning avec VUE CALENDRIER & VUE GANTT
// =====================================================================
function PlanningModule({ ots, setOts, equipments, users, user, lang = "fr", showToast, triggerRefresh }) {
  const t = I18N[lang] || I18N.fr;
  const en = lang === "en";
  const today = new Date();
  const [viewMode, setViewMode] = useState("calendar");
  const [sourcePlans, setSourcePlans] = useState(null);
  const [sourcePlanId, setSourcePlanId] = useState("instrument");
  const [sourceYear, setSourceYear] = useState(() => new Date().getFullYear());
  const [sourceMonth, setSourceMonth] = useState("");
  const [sourceEditing, setSourceEditing] = useState(false);
  const [sourceSaving, setSourceSaving] = useState(false);
  const [sourceDirty, setSourceDirty] = useState(false);
  const [annualPmRows, setAnnualPmRows] = useState([]);
  const [annualPmBusy, setAnnualPmBusy] = useState(false);
  const [annualPmFilter, setAnnualPmFilter] = useState("");
  const [annualPmAreas, setAnnualPmAreas] = useState([]);
  const [annualPmDiscipline, setAnnualPmDiscipline] = useState("");
  const [annualPmSelectedTags, setAnnualPmSelectedTags] = useState([]);
  const sourceOrder=useSourceEquipmentOrder();
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth());
  const [form, setForm] = useState(null);
  const [detail, setDetail] = useState(null);
  const [selectedPlanTechnician, setSelectedPlanTechnician] = useState("");
  const [planTasks, setPlanTasks] = useState([]);
  const eligibleTechnicians = toArr(users).filter(person => person?.role === "technicien" && person?.actif);
  const canEditPlan = user?.permissions?.includes("plan_edit") || user?.role === "gestionnaire";
  useEffect(() => { setSelectedPlanTechnician(""); }, [detail?.id]);

  const monthsFr = ["Janvier","Février","Mars","Avril","Mai","Juin","Juillet","Août","Septembre","Octobre","Novembre","Décembre"];
  const monthsEn = ["January","February","March","April","May","June","July","August","September","October","November","December"];
  const weekdays = lang === "en" ? ["Mon","Tue","Wed","Thu","Fri","Sat","Sun"] : ["Lun","Mar","Mer","Jeu","Ven","Sam","Dim"];
  const currentMonths = lang === "en" ? monthsEn : monthsFr;

  useEffect(() => {
    let active = true;
    const refresh = () => {
      Api.get("/api/plan")
        .then(rows => { if (active) setPlanTasks(toArr(rows)); })
        .catch(e => console.error("Chargement du planning:", e));
    };
    const onFocus = () => { if (document.visibilityState === "visible") refresh(); };
    refresh();
    const timer = setInterval(refresh, 30_000);
    window.addEventListener("focus", onFocus);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, [user?.id]);
  
  useEffect(()=>{
    let active=true;setAnnualPmBusy(true);
    Api.get(`/api/pm/annual?year=${year}`).then(result=>{if(active)setAnnualPmRows(toArr(result?.items));}).catch(error=>{if(active)showToast(error.message,"error");}).finally(()=>{if(active)setAnnualPmBusy(false);});
    return()=>{active=false;};
  },[year]);

  useEffect(()=>{
    let active=true;
    setSourceDirty(false);setSourceEditing(false);
    Api.get(`/api/pm/planning?year=${encodeURIComponent(sourceYear)}`).then(result=>{if(active)setSourcePlans(result||null);}).catch(()=>{if(active)setSourcePlans(null);});
    return()=>{active=false;};
  },[sourceYear]);

  function toggleSourceTick(rowIndex, cellIndex) {
    setSourcePlans(current => {
      if (!current?.sheets) return current;
      const sheets = current.sheets.map(sheet => {
        if (sheet.id !== sourcePlanId) return sheet;
        const rows = (sheet.rows || []).map((row, index) => {
          if (index !== rowIndex) return row;
          const cells = [...(row.cells || [])];
          cells[cellIndex] = cells[cellIndex] ? "" : "√";
          return { ...row, cells };
        });
        return { ...sheet, rows };
      });
      return { ...current, sheets };
    });
    setSourceDirty(true);
  }

  async function saveSourcePlan() {
    if (!sourcePlans?.sheets) return;
    setSourceSaving(true);
    try {
      const saved = await Api.put("/api/pm/planning", { year: sourceYear, sheets: sourcePlans.sheets, sourceFiles: sourcePlans.sourceFiles });
      setSourcePlans(saved);
      setSourceDirty(false);
      setSourceEditing(false);
      showToast(lang === "en" ? "Planning saved." : "Planning enregistré.");
    } catch (error) {
      showToast(error.message, "error");
    } finally {
      setSourceSaving(false);
    }
  }

  async function cancelSourceEdit() {
    setSourceEditing(false);
    setSourceDirty(false);
    try {
      const fresh = await Api.get(`/api/pm/planning?year=${encodeURIComponent(sourceYear)}`);
      setSourcePlans(fresh || null);
    } catch { /* garde l'affichage actuel */ }
  }

  async function resetSourcePlan() {
    if (!window.confirm(lang === "en" ? `Reset the ${sourceYear} planning to the base model?` : `Rétablir le planning ${sourceYear} sur le modèle de base ?`)) return;
    setSourceSaving(true);
    try {
      const fresh = await Api.del(`/api/pm/planning?year=${encodeURIComponent(sourceYear)}`);
      setSourcePlans(fresh);
      setSourceDirty(false);
      setSourceEditing(false);
      showToast(lang === "en" ? "Planning reset." : "Planning réinitialisé.");
    } catch (error) {
      showToast(error.message, "error");
    } finally {
      setSourceSaving(false);
    }
  }

  async function updateAnnualPmDate(row,plannedDate){
    if(!plannedDate||plannedDate===row.plannedDate)return;
    try{
      const saved=await Api.put(`/api/pm/annual/${encodeURIComponent(row.equipmentTag)}/schedule`,{year,plannedDate});
      setAnnualPmRows(current=>current.map(item=>item.equipmentTag===saved.equipmentTag?{...item,plannedDate:saved.plannedDate}:item));
      showToast(lang==="en"?"Annual PM date saved.":"Date annuelle PM enregistrée.");
    }catch(error){showToast(error.message,"error");}
  }
  const annualMonths=lang==="en"?["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"]:["Jan","Fév","Mar","Avr","Mai","Jun","Jul","Aoû","Sep","Oct","Nov","Déc"];
  const orderedAnnualPmRows=equipmentRowsInSourceOrder(annualPmRows.map(row=>({...row,tag:row.equipmentTag})),sourceOrder);
  const annualAreaOptions=[...new Set(orderedAnnualPmRows.map(row=>row.zoneId).filter(Boolean))].sort((a,b)=>String(a).localeCompare(String(b),undefined,{numeric:true}));
  const annualDisciplineOptions=[...new Set(orderedAnnualPmRows.map(row=>row.discipline).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
  const filteredAnnualPmRows=orderedAnnualPmRows.filter(row=>(!annualPmAreas.length||annualPmAreas.includes(row.zoneId))&&(!annualPmDiscipline||row.discipline===annualPmDiscipline)&&`${row.sourceTag} ${row.equipmentTag} ${row.equipmentName} ${row.areaCode} ${row.zoneId} ${row.discipline} ${row.tasks.map(task=>`${task.frequency||""} ${task.task}`).join(" ")}`.toLowerCase().includes(annualPmFilter.toLowerCase()));
  const selectedAnnualPmRows=orderedAnnualPmRows.filter(row=>annualPmSelectedTags.includes(row.equipmentTag));
  const selectedAnnualPmZones=[...new Set(selectedAnnualPmRows.map(row=>row.zoneId).filter(Boolean))].sort((a,b)=>String(a).localeCompare(String(b),undefined,{numeric:true}));
  const printAnnualPm=()=>{if(!selectedAnnualPmRows.length)return;printOnly("annual-pm");};
  const annualMonthTasks=annualPmRows.filter(row=>row.plannedDate?.startsWith(`${year}-${String(month+1).padStart(2,"0")}-`)).map(row=>({id:`annual-pm-${row.equipmentTag}-${year}`,number:lang==="en"?"ANNUAL PM":"PM ANNUELLE",equipmentTag:row.equipmentTag,equipmentName:row.equipmentName,type:"preventif",status:"planifiee",dueDate:row.plannedDate,createdOn:row.plannedDate,description:row.tasks.map(task=>task.task).filter(Boolean).join(" · ")||"Maintenance préventive planifiée",pmAnnual:true,areaCode:row.areaCode,discipline:row.discipline}));
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstDay = (new Date(year, month, 1).getDay() + 6) % 7;

  const safeOts = toArr(ots);
  const monthTasks = useMemo(() => [...safeOts.filter(o => {
    const plannedDate = o?.dueDate || o?.createdOn;
    if (!plannedDate) return false;
    const d = new Date(plannedDate);
    return d.getFullYear() === year && d.getMonth() === month;
  }), ...annualMonthTasks], [safeOts, annualMonthTasks, year, month]);

  const byDay = useMemo(() => {
    const m = {};
    monthTasks.forEach(item => { const day = new Date(item.dueDate || item.createdOn).getDate(); (m[day] = m[day] || []).push(item); });
    return m;
  }, [monthTasks]);

  const allCells = [];
  for (let i = 0; i < firstDay; i++) allCells.push(null);
  for (let d = 1; d <= daysInMonth; d++) allCells.push(d);

  async function createTask(data) {
    let createdOt = null;
    try {
      const o = await Api.post("/api/ots", {
        type: data.type || "preventif", status: "demande", priority: "normale",
        description: data.title || data.description || ((lang === "en" ? "Preventive maintenance " : "Maintenance préventive ") + (data.tag || "")).trim(),
        zoneCode: data.zoneCode,
        dueDate: data.date, tasks: data.tasks || [], partsUsed: [], rca: null
      });
      createdOt = o;
      const plan = await Api.post("/api/plan", {
        otId: o.id, date: data.date, zoneCode: data.zoneCode,
        type: ["preventif","inspection","predictif","calibration","correctif"].includes(data.type) ? data.type : "preventif",
        title: data.title || `PM ${data.tag} · ${data.type || "preventif"}`,
        notes: data.notes || (lang === "en" ? `Linked WO: ${o.number}` : `OT lié : ${o.number}`)
      });

      setOts([o, ...safeOts]);
      setPlanTasks([plan, ...planTasks]);
      showToast(lang === "en" ? "Intervention scheduled!" : "Intervention planifiée !");
      setForm(null);
      triggerRefresh();
    } catch (e) {
      alert(createdOt
        ? `L'OT ${createdOt.number} a été créé, mais son inscription au planning a échoué. Vérifiez les données et le statut du planning avant de réessayer. ${e.message}`
        : (lang === "en" ? "Scheduling failed. Check your rights and try again. " : "La planification n'a pas pu être enregistrée. Vérifiez vos droits et réessayez. ") + e.message);
      if (createdOt) setOts([createdOt, ...safeOts]);
    }
  }

  async function advancePlan(plan) {
    const nextStatus = plan.status === "brouillon" ? "approuve" : "attribue";
    try {
      const updated = await Api.post(`/api/plan/${plan.id}/status`, {
        status: nextStatus,
        ...(nextStatus === "attribue" ? { technicianId: selectedPlanTechnician } : {}),
      });
      setPlanTasks(planTasks.map(item => item.id === updated.id ? updated : item));
      showToast(nextStatus === "approuve" ? (lang === "en" ? "Schedule approved." : "Planning approuvé.") : (lang === "en" ? "Task assigned." : "Tâche attribuée."));
    } catch (e) {
      showToast(e.message, "error");
    }
  }

  return (
    <div className="module">
      <div className="module-header">
        <div className="module-title-block">
          <div className="title">{t.planTitle}</div>
          <div className="sub">{viewMode==="annual-pm"?(lang==="en"?"Annual maintenance plan, aligned with the equipment source register":"Calendrier annuel des PM issu du registre équipement"): `${t.planSub} · ${currentMonths[month]} ${year}`}</div>
        </div>
        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <div className="nav-lang" style={{ background: "rgba(255,255,255,0.2)", padding: 2 }}>
            <button className={viewMode === "calendar" ? "active" : ""} onClick={() => setViewMode("calendar")}>
              <Icon name="calendar" size={12} /> {lang === "en" ? "Calendar" : "Calendrier"}
            </button>
            <button className={viewMode === "gantt" ? "active" : ""} onClick={() => setViewMode("gantt")}>
              <Icon name="bar-chart-horizontal" size={12} /> {lang === "en" ? "Gantt chart" : "Diagramme de Gantt"}
            </button>
            <button className={viewMode === "annual-pm" ? "active" : ""} onClick={() => setViewMode("annual-pm")}>
              <Icon name="calendar" size={12} /> {lang==="en"?"Annual preventive maintenance":"Maintenance préventive annuelle"}
            </button>
            <button className={viewMode === "source-plan" ? "active" : ""} onClick={() => setViewMode("source-plan")}>
              <Icon name="clipboard-list" size={12} /> {lang==="en"?"Annual source plans":"Plannings annuels sources"}
            </button>
          </div>
          {canEditPlan && (
            <button className="btn primary" onClick={()=>setForm({ date: new Date().toISOString().slice(0,10), type: "preventif" })}>
              <Icon name="plus" size={14} /> {t.scheduleMaint}
            </button>
          )}
        </div>
      </div>

      {viewMode==="annual-pm"?<div className="toolbar annual-pm-toolbar">
        <label className="annual-pm-year">{lang==="en"?"Plan year":"Année du plan"}<input aria-label={lang==="en"?"Annual PM year":"Année PM annuelle"} type="number" min="2000" max="2200" value={year} onChange={event=>setYear(Number(event.target.value)||today.getFullYear())}/></label>
        <div className="search"><Icon name="search" size={14}/><input placeholder={lang==="en"?"Equipment, source tag or area":"Équipement, tag source ou zone"} value={annualPmFilter} onChange={event=>setAnnualPmFilter(event.target.value)}/></div>
        <select className="annual-pm-filter" multiple size={3} aria-label={lang==="en"?"Filter by one or more areas":"Filtrer par une ou plusieurs zones"} value={annualPmAreas} onChange={event=>setAnnualPmAreas([...event.target.selectedOptions].map(option=>option.value))} title={lang==="en"?"Ctrl/Cmd-click to select several areas":"Ctrl/Cmd-clic pour sélectionner plusieurs zones"}>{annualAreaOptions.map(area=><option key={area} value={area}>{lang==="en"?"Zone":"Zone"} {area}</option>)}</select>
        <select className="annual-pm-filter" aria-label={lang==="en"?"Filter by discipline":"Filtrer par discipline"} value={annualPmDiscipline} onChange={event=>setAnnualPmDiscipline(event.target.value)}><option value="">{lang==="en"?"All disciplines":"Toutes disciplines"}</option>{annualDisciplineOptions.map(discipline=><option key={discipline} value={discipline}>{discipline}</option>)}</select>
        <span className="badge info">{filteredAnnualPmRows.filter(row=>row.plannedDate).length}/{filteredAnnualPmRows.length} {lang==="en"?"planned":"planifiés"}</span>
        <button className="btn secondary tiny" onClick={()=>setAnnualPmSelectedTags(filteredAnnualPmRows.map(row=>row.equipmentTag))}>{lang==="en"?"Select filtered":"Sélectionner filtrés"}</button>
        <button className="btn secondary tiny" onClick={()=>setAnnualPmSelectedTags([])} disabled={!annualPmSelectedTags.length}>{lang==="en"?"Clear selection":"Vider la sélection"}</button>
        <button className="btn primary tiny" onClick={printAnnualPm} disabled={!selectedAnnualPmRows.length}><Icon name="printer" size={13}/>{lang==="en"?` Print selected (${selectedAnnualPmRows.length})`:` Imprimer la sélection (${selectedAnnualPmRows.length})`}</button>
      </div>:<div className="toolbar">
        <div style={{ display: "flex", gap: 8, alignItems: "center", background: "white", padding: 4, borderRadius: 8, border: "1px solid #E3E8EC" }}>
          <button className="icon-btn" onClick={()=>setMonth(m => m === 0 ? 11 : m - 1)}><Icon name="chevron-left" /></button>
          <b>{currentMonths[month]} {year}</b>
          <button className="icon-btn" onClick={()=>setMonth(m => m === 11 ? 0 : m + 1)}><Icon name="chevron-right" /></button>
        </div>
        <div style={{ fontSize: 12, color: COLORS.muted }}><b>{monthTasks.length}</b> intervention(s) sur ce mois</div>
      </div>}

      {viewMode === "calendar" && (
        <div className="calendar">
          <div className="calendar-head">{weekdays.map(w => <div key={w}>{w}</div>)}</div>
          <div className="calendar-grid">
            {allCells.map((d, i) => {
              if (!d) return <div key={"e"+i} className="calendar-cell" style={{ background:"#FAFBFC" }} />;
              const dayTasks = byDay[d] || [];
              return (
                <div key={d} className="calendar-cell">
                  <div style={{ fontSize: 11, fontWeight: 700, color: COLORS.muted }}>{d}</div>
                  {dayTasks.map(item => (
                    <button key={item.id} className={`cal-chip ${item.pmAnnual?"cal-chip-annual-pm":""}`} onClick={()=>setDetail(item)} title={item.pmAnnual?(lang==="en"?"Annual preventive maintenance":"Maintenance préventive annuelle"):item.number}>
                      {item.pmAnnual?(lang==="en"?"PM · ":"PM · "):""}{item.equipmentTag}
                    </button>
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {viewMode === "gantt" && (
        <div className="gantt-wrap">
          <div className="gantt-header">
            <div className="gantt-task-col">{lang === "en" ? "Task / Equipment" : "Tâche / Équipement"}</div>
            <div className="gantt-timeline-col">
              {Array.from({ length: daysInMonth }, (_, idx) => (
                <div key={idx} style={{ textAlign: "center", fontSize: 10, color: "#888", borderRight: "1px dashed #E3E8EC" }}>
                  {idx + 1}
                </div>
              ))}
            </div>
          </div>
          {monthTasks.length === 0 ? (
            <div style={{ padding: 24, textAlign: "center", color: "#888" }}>{lang === "en" ? "No intervention scheduled for this month in the Gantt view." : "Aucune intervention planifiée sur ce mois pour le Gantt."}</div>
          ) : (
            monthTasks.map(task => {
              const startDay = new Date(task.dueDate || task.createdOn).getDate();
              const duration = 2;
              const leftPercent = ((startDay - 1) / daysInMonth) * 100;
              const widthPercent = Math.max(3.5, (duration / daysInMonth) * 100);
              const barColor = task.status === "cloture" ? COLORS.primaireDark : (task.status === "execution" ? COLORS.warn : COLORS.primaire);

              return (
                <div key={task.id} className="gantt-row">
                  <div className="gantt-task-col" style={{ display: "flex", justifyContent: "space-between", fontSize: 11.5 }}>
                    <span className="mono" style={{ color: COLORS.primaire }}>{task.equipmentTag}</span>
                    <span className="badge muted" style={{ fontSize: 9.5 }}>{task.type}</span>
                  </div>
                  <div className="gantt-timeline-col">
                    <div
                      className="gantt-bar"
                      style={{ left: `${leftPercent}%`, width: `${widthPercent}%`, background: barColor }}
                      onClick={() => setDetail(task)}
                      title={`${task.equipmentTag} - ${task.number}`}
                    >
                      {task.number}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {viewMode==="annual-pm"&&<div className="annual-pm-wrap">
        <div className="annual-pm-note">{lang==="en"?"The complete equipment catalogue is listed, regardless of PM frequency. Use the discipline filter and select one or more zones. Planned dates also appear in the Planning calendar and Gantt.":"Le catalogue complet des équipements est affiché, quelle que soit la fréquence PM. Filtre par discipline et sélectionne une ou plusieurs zones. Les dates planifiées apparaissent aussi dans le calendrier et le Gantt du module Planning."}</div>
        {annualPmBusy?<div className="pm-planning-empty">{lang==="en"?"Loading annual PM schedule…":"Chargement du planning PM…"}</div>:<div className="annual-pm-scroll"><table className="annual-pm-table"><thead><tr><th className="annual-pm-select"><input type="checkbox" aria-label={lang==="en"?"Select filtered equipment":"Sélectionner les équipements filtrés"} checked={filteredAnnualPmRows.length>0&&filteredAnnualPmRows.every(row=>annualPmSelectedTags.includes(row.equipmentTag))} onChange={event=>setAnnualPmSelectedTags(event.target.checked?[...new Set([...annualPmSelectedTags,...filteredAnnualPmRows.map(row=>row.equipmentTag)])]:annualPmSelectedTags.filter(tag=>!filteredAnnualPmRows.some(row=>row.equipmentTag===tag)))}/></th><th>{lang==="en"?"Equipment / source tag":"Équipement / tag source"}</th><th>{lang==="en"?"Zone":"Zone"}</th><th>{lang==="en"?"Discipline":"Discipline"}</th>{annualMonths.map((label,index)=><th key={index}>{label}</th>)}<th>{lang==="en"?"Planned date":"Date prévue"}</th></tr></thead><tbody>{filteredAnnualPmRows.map(row=>{const plannedMonth=row.plannedDate?Number(row.plannedDate.slice(5,7))-1:-1;const checked=annualPmSelectedTags.includes(row.equipmentTag);return <tr key={row.equipmentTag}><td className="annual-pm-select"><input type="checkbox" aria-label={`${lang==="en"?"Select":"Sélectionner"} ${row.sourceTag}`} checked={checked} onChange={event=>setAnnualPmSelectedTags(current=>event.target.checked?[...new Set([...current,row.equipmentTag])]:current.filter(tag=>tag!==row.equipmentTag))}/></td><td className="annual-pm-asset"><b>{row.sourceTag}</b><span>{row.equipmentName}</span><small>{row.equipmentTag}{row.tasks.length?` · ${row.tasks.map(task=>`${task.frequency||""} ${task.task}`).filter(Boolean).join(" · ")}`:lang==="en"?" · No PM task in master register":" · Aucune tâche PM dans le registre maître"}</small></td><td>{row.zoneId||row.areaCode}</td><td>{row.discipline||"—"}</td>{annualMonths.map((label,index)=><td key={index} className={`annual-pm-month ${plannedMonth===index?"selected":""}`} aria-label={`${label} ${row.sourceTag}`}>{plannedMonth===index?"✓":""}</td>)}<td className="annual-pm-date">{canEditPlan?<input aria-label={`${lang==="en"?"Annual PM date":"Date PM annuelle"} ${row.sourceTag}`} type="date" min={`${year}-01-01`} max={`${year}-12-31`} value={row.plannedDate||""} onChange={event=>updateAnnualPmDate(row,event.target.value)}/>:row.plannedDate||"—"}</td></tr>;})}</tbody></table>{!filteredAnnualPmRows.length&&<div className="pm-planning-empty">{lang==="en"?"No equipment matches these filters.":"Aucun équipement ne correspond à ces filtres."}</div>}</div>}
        <div id="annual-pm-print-area" className="annual-pm-print-area"><header><div><b>CIMKO · {lang==="en"?"ANNUAL PREVENTIVE MAINTENANCE PLAN":"PLAN ANNUEL DE MAINTENANCE PRÉVENTIVE"}</b><span>{lang==="en"?"Year":"Année"} {year}</span></div><small>{selectedAnnualPmRows.length} {lang==="en"?"equipment selected":"équipements sélectionnés"} · {selectedAnnualPmZones.length?`${lang==="en"?"Zones":"Zones"} ${selectedAnnualPmZones.join(", ")}`:(lang==="en"?"All zones":"Toutes zones")}</small></header><table><thead><tr><th>{lang==="en"?"Source tag":"Tag source"}</th><th>{lang==="en"?"Equipment / PM tasks":"Équipement / tâches PM"}</th><th>{lang==="en"?"Zone":"Zone"}</th><th>{lang==="en"?"Discipline":"Discipline"}</th>{annualMonths.map((label,index)=><th key={index}>{label}</th>)}<th>{lang==="en"?"Planned date":"Date prévue"}</th></tr></thead><tbody>{selectedAnnualPmRows.map(row=>{const plannedMonth=row.plannedDate?Number(row.plannedDate.slice(5,7))-1:-1;return <tr key={row.equipmentTag}><td>{row.sourceTag}<small>{row.equipmentTag}</small></td><td>{row.equipmentName}<small>{row.tasks.map(task=>`${task.frequency||""} ${task.task}`).filter(Boolean).join(" · ")|| (lang==="en"?"No task configured":"Aucune tâche configurée")}</small></td><td>{row.zoneId||row.areaCode}</td><td>{row.discipline||"—"}</td>{annualMonths.map((label,index)=><td key={index} className={plannedMonth===index?"planned":""}>{plannedMonth===index?"✓":""}</td>)}<td>{row.plannedDate||"—"}</td></tr>;})}</tbody></table><footer>{lang==="en"?"Generated from the CIMKO equipment master register":"Généré depuis le catalogue maître des équipements CIMKO"} · {new Date().toISOString().slice(0,10)}</footer></div>
      </div>}
      {viewMode === "source-plan" && (() => {
        const sheets = toArr(sourcePlans?.sheets);
        const activeSheet = sheets.find(sheet => sheet.id === sourcePlanId) || sheets[0];
        const labels = { calibration: en ? "Calibration" : "Calibration", camps: en ? "Camps" : "Camps", dcs: "DCS", grid: en ? "Grid" : "Grille HT", instrument: en ? "Instrumentation" : "Instrumentation" };
        const monthNamePattern = /^(janvier|février|fevrier|mars|avril|mai|juin|juillet|août|aout|septembre|octobre|novembre|décembre|decembre|january|february|march|april|may|june|july|august|september|october|november|december)\b/i;
        const headerRows = toArr(activeSheet?.headerRows);
        const monthHeaderRow = activeSheet ? headerRows.findIndex(row => toArr(row).filter(cell => monthNamePattern.test(String(cell || ""))).length >= 6) : -1;
        const monthStarts = monthHeaderRow >= 0
          ? toArr(headerRows[monthHeaderRow]).reduce((acc, cell, index) => { if (monthNamePattern.test(String(cell || ""))) acc.push(index); return acc; }, [])
          : [];
        const longestRow = Math.max(activeSheet?.width || 0, ...headerRows.map(row => toArr(row).length), ...toArr(activeSheet?.rows).map(row => toArr(row.cells).length));
        let displayColumns = Array.from({ length: longestRow }, (_, index) => index);
        if (sourceMonth && monthStarts.length === 12) {
          const monthIndex = Number(sourceMonth) - 1;
          const startCol = monthStarts[monthIndex];
          const endCol = monthIndex < 11 ? monthStarts[monthIndex + 1] : longestRow;
          const labelColumns = Array.from({ length: monthStarts[0] }, (_, index) => index);
          displayColumns = [...labelColumns, ...Array.from({ length: Math.max(0, endCol - startCol) }, (_, index) => startCol + index)];
        }
        const headerCellFor = (row, col) => {
          for (let start = col; start >= 0; start--) {
            if (!row[start]) continue;
            let end = start + 1;
            while (end < row.length && !row[end]) end++;
            if (col >= start && col < end) return { text: row[start], start };
            break;
          }
          return { text: "", start: col };
        };
        const renderHeaderRow = (row, rowIndex) => {
          const cells = [];
          let i = 0;
          while (i < displayColumns.length) {
            const info = headerCellFor(row, displayColumns[i]);
            let j = i + 1;
            while (j < displayColumns.length && headerCellFor(row, displayColumns[j]).start === info.start) j++;
            cells.push(info.text
              ? <th key={`${rowIndex}-${i}`} colSpan={j - i}>{info.text}</th>
              : <th key={`${rowIndex}-${i}`} colSpan={j - i}></th>);
            i = j;
          }
          return <tr key={rowIndex}>{cells}</tr>;
        };
        const fillable = canEditPlan;
        const printSubtitle = sourceMonth ? `${currentMonths[Number(sourceMonth) - 1]} ${sourceYear}` : "";
        return <div className="pm-plan-wrap">
          <div className="toolbar no-print">
            <div className="filter-pills">
              {sheets.map(sheet => <button key={sheet.id} className={`filter-pill ${activeSheet?.id === sheet.id ? "is-active" : ""}`} onClick={() => setSourcePlanId(sheet.id)}>{labels[sheet.id] || sheet.id}</button>)}
            </div>
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <label style={{ fontSize: 12, fontWeight: 700, display: "flex", alignItems: "center", gap: 6 }}>{en ? "Year" : "Année"}
                <input aria-label={en ? "Planning year" : "Année du planning"} type="number" min="2000" max="2200" value={sourceYear}
                  onChange={event => { const value = Number(event.target.value); if (Number.isInteger(value) && value >= 2000 && value <= 2200) setSourceYear(value); }} style={{ width: 78 }} />
              </label>
              <select aria-label={en ? "Planning month" : "Mois du planning"} value={sourceMonth} onChange={event => setSourceMonth(event.target.value)}>
                <option value="">{en ? "Full year" : "Année complète"}</option>
                {currentMonths.map((label, index) => <option key={label} value={String(index + 1)}>{label}</option>)}
              </select>
              {sourcePlans?.customized && <span className="badge warn">{en ? "Customized" : "Personnalisé"}</span>}
              {fillable && !sourceEditing && <button className="btn secondary" onClick={() => setSourceEditing(true)}><Icon name="pencil" size={13} /> {en ? "Edit planning" : "Modifier le planning"}</button>}
              {sourceEditing && <>
                <button className="btn primary" disabled={sourceSaving || !sourceDirty} onClick={saveSourcePlan}><Icon name="save" size={13} /> {sourceSaving ? (en ? "Saving…" : "Enregistrement…") : (en ? "Save" : "Enregistrer")}</button>
                <button className="btn secondary" disabled={sourceSaving} onClick={cancelSourceEdit}>{en ? "Cancel" : "Annuler"}</button>
              </>}
              {fillable && sourcePlans?.customized && !sourceEditing && <button className="btn secondary" disabled={sourceSaving} onClick={resetSourcePlan}>{en ? "Reset" : "Réinitialiser"}</button>}
              <button className="btn primary" disabled={!activeSheet} onClick={() => printOnly("pm-plan-source")}><Icon name="printer" size={14} /> {en ? "Print / Save as PDF" : "Imprimer / Enregistrer en PDF"}</button>
            </div>
          </div>
          {sourceEditing && <div className="pm-planning-empty" style={{ padding: "8px 12px" }}>{en ? "Click a planning cell to add or remove the planned mark, then save." : "Cliquez sur une case de planning pour ajouter ou retirer la coche, puis enregistrez."}</div>}
          {!activeSheet ? <div className="pm-planning-empty">{en ? `Loading ${sourceYear} source plans…` : `Chargement des plannings sources ${sourceYear}…`}</div> : (
            <div id="pm-plan-print-area" className="pm-plan-print-area">
              <header className="pm-plan-banner">
                <img src="/assets/logo.png" alt="CIMKO" />
                <div className="pm-plan-title"><span>{activeSheet.plant}</span><b>{activeSheet.title}{printSubtitle ? ` — ${printSubtitle}` : ""}</b></div>
                <div className="pm-plan-code"><b>{activeSheet.code}</b><span>{activeSheet.subtitle}</span></div>
              </header>
              <div className="pm-plan-scroll">
                <table className="pm-plan-table">
                  <thead>{toArr(activeSheet.headerRows).map(renderHeaderRow)}</thead>
                  <tbody>{toArr(activeSheet.rows).map((row, rowIndex) => <tr key={rowIndex} className={row.group ? "pm-plan-group-row" : ""}>
                    {displayColumns.map(cellIndex => {
                      const cell = toArr(row.cells)[cellIndex] || "";
                      const inTicks = !row.group && cellIndex >= activeSheet.tickStart && cellIndex < activeSheet.tickStart + activeSheet.tickCount;
                      const editable = sourceEditing && inTicks;
                      const className = [cell && inTicks ? "pm-plan-tick" : "", editable ? "pm-plan-editable" : ""].filter(Boolean).join(" ");
                      return <td key={cellIndex} className={className}
                        onClick={editable ? () => toggleSourceTick(rowIndex, cellIndex) : undefined}
                        title={editable ? (en ? "Click to add/remove the planned mark" : "Cliquez pour ajouter/retirer la coche de planning") : undefined}>{cell}</td>;
                    })}
                  </tr>)}</tbody>
                </table>
              </div>
              <footer className="pm-plan-footer">{activeSheet.code} · {activeSheet.file} · {sourceYear}{printSubtitle ? ` · ${printSubtitle}` : ""} · {en ? "Page 1 of 1" : "Page 1 sur 1"}</footer>
            </div>
          )}
        </div>;
      })()}
      {form && <PlanTaskModal form={form} equipments={toArr(equipments)} users={toArr(users)} lang={lang} onClose={()=>setForm(null)} onCreate={createTask} />}
      {detail && (
        <Drawer eyebrow="Planning" title={detail.equipmentName} subtitle={detail.equipmentTag} onClose={()=>setDetail(null)}>
          <div style={{ marginTop: 10 }}>{lang === "en" ? "Planned date:" : "Date prévue :"} <b>{detail.dueDate || detail.createdOn}</b></div>
          <div style={{ marginTop: 10 }}>{detail.description || (lang === "en" ? "Scheduled maintenance." : "Maintenance programmée.")}</div>
          {(() => {
            const plan = planTasks.find(item => item.otId === detail.id);
            if (!plan) return <div style={{ marginTop: 12, color: COLORS.muted }}>{lang === "en" ? "No planning approval linked." : "Aucune approbation de planning associée."}</div>;
            const assigned = toArr(users).find(item => item.id === plan.technicianId);
            const canApprove = plan.status === "brouillon" && user?.permissions?.includes("plan_sign");
            const canAssign = plan.status === "approuve" && user?.permissions?.includes("ot_assign") && !!selectedPlanTechnician;
            return (
              <div style={{ marginTop: 12, padding: 10, background: "#F8FBFC", borderRadius: 8 }}>
                <div>{lang === "en" ? "Approval" : "Approbation"} : <b>{plan.status}</b></div>
                <div>{lang === "en" ? "Technician" : "Technicien"} : <b>{assigned?.nom || (lang === "en" ? "To be assigned on confirmation" : "À attribuer lors de la confirmation")}</b></div>
                {plan.status === "approuve" && user?.permissions?.includes("ot_assign") && <div className="field" style={{marginTop:8}}>
                  <span>{lang === "en" ? "Technician (assignment is saved on confirmation)" : "Technicien (l'attribution est enregistrée en confirmant)"}</span>
                  <select value={selectedPlanTechnician} onChange={e=>setSelectedPlanTechnician(e.target.value)}>
                    <option value="">{lang === "en" ? "Select a technician" : "Sélectionner un technicien"}</option>
                    {eligibleTechnicians.map(item=><option key={item.id} value={item.id}>{item.nom} · {item.matricule}</option>)}
                  </select>
                </div>}
                {canApprove && <button className="btn primary tiny" style={{ marginTop: 8 }} onClick={() => advancePlan(plan)}>{lang === "en" ? "Approve" : "Approuver"}</button>}
                {plan.status === "approuve" && user?.permissions?.includes("ot_assign") && <button className="btn primary tiny" style={{ marginTop: 8 }} disabled={!selectedPlanTechnician} onClick={() => advancePlan(plan)}>{lang === "en" ? "Confirm assignment" : "Confirmer l'attribution"}</button>}
                {plan.status === "attribue" && detail.status !== "cloture" && <div style={{ marginTop: 8, color: COLORS.muted }}>{lang === "en" ? "Completion will be confirmed when the WO and its report are closed." : "La réalisation sera confirmée à la clôture de l'OT et de son rapport."}</div>}
              </div>
            );
          })()}
        </Drawer>
      )}
    </div>
  );
}

function PlanTaskModal({ form, equipments, users, lang = "fr", onClose, onCreate }) {
  const t = I18N[lang] || I18N.fr;
  const en = lang === "en";
  const [f, setF] = useState(form);
  const [selectedTag, setSelectedTag] = useState("");
  const [pmChoice, setPmChoice] = useState("");
  const sourceOrder=useSourceEquipmentOrder();
  const safeEquips = equipmentRowsInSourceOrder(equipments,sourceOrder);
  const selectedEquipment = safeEquips.find(e => e.tag === selectedTag);
  const pmChoices = selectedEquipment && (f.type || "preventif") === "preventif" ? [
    ...(selectedEquipment.pmChecklist || []).map((task, index) => ({ key:`check-${index}`, frequency:"M", task:typeof task === "string" ? task : String(task?.task || task?.label || ""), sourceSheet:(selectedEquipment.sourceSheets||[])[0]?.file, sourcePage:(selectedEquipment.sourceSheets||[])[0]?.page })),
    ...(selectedEquipment.pmSchedule || []).map((task, index) => ({ key:`pm-${index}`, ...task, task:String(task?.task || task?.label || "") })),
  ].filter(item => String(item.task || "").trim()).filter((item,index,all)=>all.findIndex(other=>String(other.task).trim()===String(item.task).trim())===index) : [];

  function tasksFor(equipment, type) {
    if (!equipment || type !== "preventif") return [];
    const choices = [
      ...(equipment.pmChecklist || []).map((task, index) => ({ key:`check-${index}`, task:typeof task === "string" ? task : String(task?.task || task?.label || "") })),
      ...(equipment.pmSchedule || []).map((task, index) => ({ key:`pm-${index}`, task:String(task?.task || task?.label || "") })),
    ].filter(item => String(item.task || "").trim()).filter((item,index,all)=>all.findIndex(other=>String(other.task).trim()===String(item.task).trim())===index);
    return choices.slice(0,40).map(item=>({phase:"pendant",label:String(item.task).slice(0,200),checked:false}));
  }

  function onSelectEquipment(tag) {
    setSelectedTag(tag);
    const eq = safeEquips.find(e => e.tag === tag);
    if (eq) {
      setF(prev => ({
        ...prev, tag: eq.tag, equipment: eq.tag, equipmentName: eq.name,
        zoneCode: String(eq.zoneId || "").replace("z", ""), dept: eq.subdept || "",
        title: prev.title || `PM ${eq.tag} · ${eq.name}`,
        tasks: tasksFor(eq, prev.type || "preventif"),
        notes: (prev.type || "preventif") === "preventif" ? "Contrôles préventifs chargés depuis la fiche de l'équipement." : ((prev.notes||"").startsWith("Source ")||prev.notes==="Contrôles préventifs chargés depuis la fiche de l'équipement.") ? "" : (prev.notes || ""),
      }));
      setPmChoice("");
    }
  }

  function submit(ev) {
    if (ev) ev.preventDefault();
    if (!selectedTag || !f.equipmentName) return alert(en ? "Select an equipment." : "Sélectionnez un équipement.");
    onCreate(f);
  }

  return (
    <Modal title={t.scheduleMaint} onClose={onClose} footer={<>
      <button className="btn secondary" onClick={onClose}>{t.cancel}</button>
      <button className="btn primary" onClick={submit}>{t.save}</button>
    </>}>
      <div className="field">
        <span style={{ color: COLORS.primaire, fontWeight: 700 }}>{t.equipConcerned} :</span>
        <select value={selectedTag} onChange={e=>onSelectEquipment(e.target.value)} required>
          <option value="">-- {t.search} ({safeEquips.length}) --</option>
          {safeEquips.map(e => <option key={e.id} value={e.tag}>[{e.tag}] {e.name}</option>)}
        </select>
      </div>
      {pmChoices.length > 0 && <div className="field" style={{background:"#F8FBFC",padding:10,borderRadius:8,border:"1px solid #D3DBE1"}}>
        <span>{en ? "Master PM sheet task / checklist" : "Gamme / tâche de la feuille Master PM"} · {selectedEquipment?.area || `Area ${selectedEquipment?.zoneId}`}</span>
        <select value={pmChoice} onChange={e=>{
          const key=e.target.value; setPmChoice(key);
          const choice=pmChoices.find(item=>item.key===key);
          if (choice) setF(prev=>{
            const tasks=toArr(prev.tasks);
            const exists=tasks.some(task=>String(task?.label||task).trim()===String(choice.task).trim());
            return {...prev,title:`PM ${selectedEquipment.tag} · ${choice.task.slice(0,100)}`,tasks:exists?tasks:[...tasks,{phase:"pendant",label:choice.task,checked:false}].slice(0,40),notes:`Source ${choice.sourceSheet||"Master PM"} p.${choice.sourcePage||"—"} · fréquence ${choice.frequency}`};
          });
        }}>
          <option value="">{en ? "Choose a source task (optional)" : "Choisir un contrôle source (facultatif)"}</option>{pmChoices.map(item=><option key={item.key} value={item.key}>{item.frequency} · {item.task}</option>)}
        </select>
        <small style={{color:COLORS.muted}}>{en ? "The equipment preventive checklist is loaded automatically into the WO. A selected source task is added to the list; lines remain editable by authorized people." : "La checklist préventive de l'équipement est chargée automatiquement dans l'OT. Un contrôle source sélectionné est ajouté à la liste; les lignes restent modifiables par les personnes autorisées."}</small>
      </div>}
      <div className="field"><span>{en ? "Task title" : "Intitulé de la tâche"}</span><input value={f.title || ""} onChange={e=>setF({...f,title:e.target.value})} required /></div>
      <div className="field"><span>{en ? "Type" : "Type"}</span>
        <select value={f.type || "preventif"} onChange={e=>{const type=e.target.value;setPmChoice("");setF(prev=>({...prev,type,tasks:tasksFor(selectedEquipment,type),notes:type==="preventif"&&selectedEquipment?"Contrôles préventifs chargés depuis la fiche de l'équipement.":((prev.notes||"").startsWith("Source ")||prev.notes==="Contrôles préventifs chargés depuis la fiche de l'équipement.")?"":prev.notes}));}}>
          <option value="preventif">{en ? "Preventive" : "Préventif"}</option><option value="inspection">Inspection</option>
          <option value="predictif">{en ? "Predictive / vibration" : "Prédictif / vibration"}</option><option value="calibration">Calibration</option><option value="correctif">{en ? "Corrective" : "Correctif"}</option>
        </select>
      </div>
      <div className="field"><span>{en ? "Date" : "Date"}</span>
        <input type="date" value={f.date} onChange={e=>setF({...f, date:e.target.value})} required />
      </div>
      <div style={{fontSize:12,color:COLORS.muted}}>{en ? "The technician is assigned only on the ‘Assign’ confirmation after approval." : "L'affectation du technicien sera effectuée uniquement lors de la confirmation « Attribuer » après approbation."}</div>
    </Modal>
  );
}

// =====================================================================
// 5) Module Stock
// =====================================================================
function StockModule({ parts, setParts, lang = "fr", showToast, triggerRefresh }) {
  const t = I18N[lang] || I18N.fr;
  const en = lang === "en";
  const [q, setQ] = useState("");
  const [detail, setDetail] = useState(null);
  const [form, setForm] = useState(null);
  const [moveForm, setMoveForm] = useState(null);

  const safeParts = toArr(parts);
  const filtered = safeParts.filter(p => p && ((p.ref || "") + " " + (p.name || "")).toLowerCase().includes(q.toLowerCase()));
  const lowStockCount = safeParts.filter(p => p && p.qty <= p.threshold).length;

  async function createPart() {
    if (!form.ref || !form.name) return alert(en ? "Fill in the reference and description." : "Remplissez la référence et la désignation.");
    try {
      const p = await Api.post("/api/parts", { ...form, qty: Number(form.qty || 0), price: Number(form.price || 0) });
      setParts([...safeParts, p]);
      showToast(en ? "Stock item created!" : "Article créé au stock !");
      setForm(null);
      triggerRefresh();
    } catch (e) { alert("Erreur : " + e.message); }
  }

  async function registerMovement(part, type, qty, reason) {
    if (Number(qty) <= 0) return alert(en ? "Invalid quantity." : "Quantité invalide.");
    try {
      const updated = await Api.post("/api/parts/" + part.id + "/movement", { type, qty: Number(qty), reason });
      setParts(safeParts.map(x => x.id === updated.id ? { ...x, qty: updated.qty } : x));
      setDetail({ ...part, qty: updated.qty });
      showToast(en ? "Movement recorded!" : "Mouvement enregistré !");
      setMoveForm(null);
      triggerRefresh();
    } catch (e) { alert("Erreur : " + e.message); }
  }

  return (
    <div className="module">
      <div className="module-header">
        <div className="module-title-block"><div className="title">{t.inventoryTitle}</div><div className="sub">{t.inventorySub}</div></div>
        <div className="module-stats">
          <div className="stat"><div className="stat-num">{safeParts.length}</div><div className="stat-label">{t.total}</div></div>
          <div className="stat"><div className="stat-num warn">{lowStockCount}</div><div className="stat-label">{t.lowStock}</div></div>
        </div>
      </div>

      <div className="toolbar">
        <div className="search"><Icon name="search" size={14} /><input placeholder={t.search} value={q} onChange={e=>setQ(e.target.value)} /></div>
        <button className="btn primary" onClick={()=>setForm({ ref:"", name:"", category:"autre", zone:"100", qty: 0, threshold: 0, supplier:"", price: 0, location:"" })}>
          <Icon name="plus" size={14} /> {t.newPart}
        </button>
      </div>

      <div className="table-wrap">
        <table>
          <thead><tr><th>{t.partRef}</th><th>{t.partName}</th><th>Zone</th><th>{t.partQty}</th><th>{t.partThreshold}</th><th>{t.partPrice}</th></tr></thead>
          <tbody>
            {filtered.map(p => {
              const isLow = p.qty <= p.threshold;
              return (
                <tr key={p.id} className="clickable" onClick={()=>setDetail(p)}>
                  <td className="mono" style={{ color: COLORS.primaire, fontWeight: 600 }}>{p.ref}</td>
                  <td>{p.name}</td>
                  <td>Zone {p.zone}</td>
                  <td style={{ fontWeight: 700, color: isLow ? COLORS.danger : COLORS.ok }}>
                    {p.qty} {isLow && <span className="badge danger" style={{ marginLeft: 6 }}>{t.lowStock}</span>}
                  </td>
                  <td>{p.threshold}</td>
                  <td className="mono">${p.price}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {detail && (
        <Drawer eyebrow={t.stock} title={detail.name} subtitle={detail.ref} onClose={()=>setDetail(null)}
          footer={<button className="btn primary" onClick={()=>setMoveForm({ type: "entree", qty: 1, reason: en ? "Restocking" : "Réapprovisionnement" })}><Icon name="arrow-down-circle" size={13} /> {en ? "Stock in / out" : "Entrée / Sortie"}</button>}>
          <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:12 }}>
            <div><div style={{ fontSize:10, color:"#93A2AF" }}>{t.partQty}</div><b style={{ fontSize: 20, color: detail.qty<=detail.threshold?COLORS.danger:COLORS.ok }}>{detail.qty}</b></div>
            <div><div style={{ fontSize:10, color:"#93A2AF" }}>{t.partThreshold}</div><b>{detail.threshold}</b></div>
          </div>
        </Drawer>
      )}

      {form && (
        <Modal title={t.newPart} onClose={()=>setForm(null)} footer={<>
          <button className="btn secondary" onClick={()=>setForm(null)}>{t.cancel}</button>
          <button className="btn primary" onClick={createPart}>{t.save}</button>
        </>}>
          <div className="field"><span>{t.partRef}</span><input value={form.ref} onChange={e=>setForm({...form, ref:e.target.value})} required /></div>
          <div className="field"><span>{t.partName}</span><input value={form.name} onChange={e=>setForm({...form, name:e.target.value})} required /></div>
          <div className="field-row">
            <div className="field"><span>{t.partQty}</span><input type="number" value={form.qty} onChange={e=>setForm({...form, qty:e.target.value})} /></div>
            <div className="field"><span>{t.partThreshold}</span><input type="number" value={form.threshold} onChange={e=>setForm({...form, threshold:e.target.value})} /></div>
          </div>
          <div className="field-row">
            <div className="field"><span>{en ? "Category" : "Catégorie"}</span>
              <select value={form.category} onChange={e=>setForm({...form, category:e.target.value})}>
                <option value="roulements">{en ? "Bearings" : "Roulements"}</option>
                <option value="courroies">{en ? "Belts" : "Courroies"}</option>
                <option value="joints">{en ? "Seals" : "Joints"}</option>
                <option value="filtres">{en ? "Filters" : "Filtres"}</option>
                <option value="electrique">{en ? "Electrical" : "Électrique"}</option>
                <option value="instrumentation">Instrumentation</option>
                <option value="lubrifiants">{en ? "Lubricants" : "Lubrifiants"}</option>
                <option value="mecanique">{en ? "Mechanical" : "Mécanique"}</option>
                <option value="visserie">{en ? "Fasteners" : "Visserie"}</option>
                <option value="autre">{en ? "Other" : "Autre"}</option>
              </select>
            </div>
            <div className="field"><span>Zone</span>
              <select value={form.zone} onChange={e=>setForm({...form, zone:e.target.value})}>
                <option value="100">Zone 100</option><option value="200">Zone 200</option><option value="300">Zone 300</option>
                <option value="400">Zone 400</option><option value="500">Zone 500</option><option value="600">Zone 600</option>
              </select>
            </div>
          </div>
          <div className="field-row">
            <div className="field"><span>{en ? "Supplier" : "Fournisseur"}</span><input value={form.supplier} onChange={e=>setForm({...form, supplier:e.target.value})} /></div>
            <div className="field"><span>{t.partPrice} (USD)</span><input type="number" min="0" step="0.01" value={form.price} onChange={e=>setForm({...form, price:e.target.value})} /></div>
          </div>
          <div className="field"><span>{en ? "Store location" : "Emplacement magasin"}</span><input value={form.location} onChange={e=>setForm({...form, location:e.target.value})} placeholder={en ? "Shelf / bin" : "Rayon / casier"} /></div>
        </Modal>
      )}

      {moveForm && (
        <Modal title={en ? "Store movement" : "Mouvement Magasin"} onClose={()=>setMoveForm(null)} footer={<>
          <button className="btn secondary" onClick={()=>setMoveForm(null)}>{t.cancel}</button>
          <button className="btn primary" onClick={()=>registerMovement(detail, moveForm.type, moveForm.qty, moveForm.reason)}>{t.save}</button>
        </>}>
          <div className="field"><span>Type</span>
            <select value={moveForm.type} onChange={e=>setMoveForm({...moveForm, type:e.target.value})}>
              <option value="entree">{en ? "Stock in" : "Entrée Magasin"}</option>
              <option value="sortie">{en ? "Stock out" : "Sortie Magasin"}</option>
            </select>
          </div>
          <div className="field"><span>{t.partQty}</span>
            <input type="number" min="1" value={moveForm.qty} onChange={e=>setMoveForm({...moveForm, qty:e.target.value})} required />
          </div>
          <div className="field"><span>{en ? "Reason" : "Motif"}</span>
            <input value={moveForm.reason} onChange={e=>setMoveForm({...moveForm, reason:e.target.value})} required />
          </div>
        </Modal>
      )}
    </div>
  );
}

// =====================================================================
// 6) Module Prestataires
// =====================================================================
function ProvidersModule({ ots, lang = "fr", showToast, triggerRefresh }) {
  const t = I18N[lang] || I18N.fr;
  const en = lang === "en";
  const [providers, setProviders] = useState([]);
  const [q, setQ] = useState("");
  const [detail, setDetail] = useState(null);
  const [form, setForm] = useState(null);
  const [selectedOt, setSelectedOt] = useState("");

  useEffect(() => {
    Api.get("/api/providers").then(res => setProviders(toArr(res, "providers"))).catch(()=>{});
  }, []);

  const safeProviders = toArr(providers);
  const filtered = safeProviders.filter(p => p && (p.name || "").toLowerCase().includes(q.toLowerCase()));

  async function createProvider() {
    if (!form.name) return alert(en ? "Name is required." : "Le nom est obligatoire.");
    try {
      const p = await Api.post("/api/providers", form);
      setProviders([...safeProviders, p]);
      showToast(en ? "Contractor saved!" : "Sous-traitant enregistré !");
      setForm(null);
      triggerRefresh();
    } catch (e) { alert("Erreur : " + e.message); }
  }

  async function linkOt() {
    if (!selectedOt || !detail) return;
    try {
      const updated = await Api.post(`/api/providers/${detail.id}/link-ot`, { otNumber: selectedOt });
      setProviders(safeProviders.map(p => p.id === detail.id ? updated : p));
      setDetail(updated);
      setSelectedOt("");
      showToast(en ? "Work order linked to contract!" : "OT rattaché au contrat !");
      triggerRefresh();
    } catch (e) { alert("Erreur : " + e.message); }
  }

  return (
    <div className="module">
      <div className="module-header">
        <div className="module-title-block"><div className="title">{t.prov}</div><div className="sub">{en ? "Contract tracking and delegated work orders" : "Suivi des contrats et des OTs délégués"}</div></div>
        <div className="module-stats"><div className="stat"><div className="stat-num ok">{safeProviders.filter(p=>p?.contractStatus==="actif").length}</div><div className="stat-label">{t.active}</div></div></div>
      </div>

      <div className="toolbar">
        <div className="search"><Icon name="search" size={14} /><input placeholder={t.search} value={q} onChange={e=>setQ(e.target.value)} /></div>
        <button className="btn primary" onClick={()=>setForm({ name:"", specialty:"electrique", phone:"", email:"", contractStatus:"actif", contractAmount:"", contractStart:"", contractEnd:"" })}>
          <Icon name="plus" size={14} /> {en ? "New provider" : "Nouveau prestataire"}
        </button>
      </div>

      <div className="card-list">
        {filtered.map(p => (
          <div key={p.id} className="zone-card" onClick={()=>setDetail(p)}>
            <div style={{ fontWeight: 700, fontSize: 15, color: COLORS.primaire }}>{p.name}</div>
            <div style={{ fontSize: 12, color: COLORS.muted }}>{p.specialty}</div>
            <div style={{ marginTop: 8, display:"flex", justifyContent:"space-between" }}>
              <span className="badge ok">{({actif:en?"Active":"Actif",expire:en?"Expired":"Expiré",suspendu:en?"Suspended":"Suspendu"}[p.contractStatus]||p.contractStatus)}</span>
              <span style={{ fontSize: 11, color: COLORS.subtle }}>{(p.linkedOts||[]).length} OT</span>
            </div>
          </div>
        ))}
      </div>

      {detail && (
        <Drawer eyebrow={t.prov} title={detail.name} subtitle={detail.specialty} onClose={()=>setDetail(null)}>
          <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10, marginBottom: 14 }}>
            <div><div style={{ fontSize:10, color:"#93A2AF" }}>Contact</div><b>{detail.phone || detail.email || "—"}</b></div>
            <div><div style={{ fontSize:10, color:"#93A2AF" }}>{en ? "Amount" : "Montant"}</div><b className="mono">{detail.contractAmount || "—"}</b></div>
          </div>
          <div style={{ borderTop: "1px solid #EEF2F4", paddingTop: 12 }}>
            <div style={{ fontWeight: 700, fontSize: 12.5, color: COLORS.primaire, marginBottom: 8 }}>{en ? "Link a work order:" : "Rattacher un Ordre de Travail :"}</div>
            <div style={{ display: "flex", gap: 8 }}>
              <select value={selectedOt} onChange={e=>setSelectedOt(e.target.value)} style={{ flex: 1, padding: 7, borderRadius: 6, border: "1px solid #D3DBE1" }}>
                <option value="">{en ? "-- Select a WO --" : "-- Choisir un OT --"}</option>
                {toArr(ots).map(o => <option key={o.id} value={o.number}>{o.number} - {o.equipmentName}</option>)}
              </select>
              <button className="btn primary tiny" onClick={linkOt}><Icon name="link" size={13} /> {en ? "Link" : "Lier"}</button>
            </div>
            <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 4 }}>
              {(detail.linkedOts || []).map((no, idx) => (
                <div key={idx} className="mono" style={{ background: "#E4F5FB", padding: 6, borderRadius: 6, fontSize: 12 }}>{no}</div>
              ))}
            </div>
          </div>
        </Drawer>
      )}

      {form && (
        <Modal title={en ? "New provider contract" : "Nouveau contrat prestataire"} onClose={()=>setForm(null)} footer={<>
          <button className="btn secondary" onClick={()=>setForm(null)}>{t.cancel}</button>
          <button className="btn primary" onClick={createProvider}>{t.save}</button>
        </>}>
          <div className="field"><span>{en ? "Company name" : "Nom entreprise"}</span><input value={form.name} onChange={e=>setForm({...form, name:e.target.value})} required /></div>
          <div className="field"><span>{en ? "Specialty" : "Spécialité"}</span>
            <select value={form.specialty} onChange={e=>setForm({...form, specialty:e.target.value})}>
              <option value="electrique">{en ? "Electrical & High Voltage" : "Électrique & Haute Tension"}</option>
              <option value="mecanique">{en ? "Heavy mechanical" : "Mécanique lourde"}</option>
              <option value="levage">{en ? "Lifting" : "Levage"}</option>
              <option value="instrumentation">Instrumentation</option>
              <option value="generateurs">{en ? "Generator sets" : "Groupes électrogènes"}</option>
              <option value="genie_civil">{en ? "Civil engineering" : "Génie civil"}</option>
              <option value="autre">{en ? "Other" : "Autre"}</option>
            </select>
          </div>
          <div className="field-row">
            <div className="field"><span>{en ? "Phone" : "Téléphone"}</span><input value={form.phone} onChange={e=>setForm({...form, phone:e.target.value})} placeholder="+243 …" /></div>
            <div className="field"><span>Email</span><input value={form.email} onChange={e=>setForm({...form, email:e.target.value})} /></div>
          </div>
          <div className="field-row">
            <div className="field"><span>{en ? "Contract start" : "Début du contrat"}</span><input type="date" value={form.contractStart} onChange={e=>setForm({...form, contractStart:e.target.value})} /></div>
            <div className="field"><span>{en ? "Contract end" : "Fin du contrat"}</span><input type="date" value={form.contractEnd} onChange={e=>setForm({...form, contractEnd:e.target.value})} /></div>
          </div>
          <div className="field-row">
            <div className="field"><span>{en ? "Contract amount" : "Montant du contrat"}</span><input value={form.contractAmount} onChange={e=>setForm({...form, contractAmount:e.target.value})} placeholder={en ? "e.g. 25,000 USD" : "ex. 25 000 USD"} /></div>
            <div className="field"><span>{en ? "Contract status" : "Statut du contrat"}</span>
              <select value={form.contractStatus} onChange={e=>setForm({...form, contractStatus:e.target.value})}>
                <option value="actif">{en ? "Active" : "Actif"}</option>
                <option value="expire">{en ? "Expired" : "Expiré"}</option>
                <option value="suspendu">{en ? "Suspended" : "Suspendu"}</option>
              </select>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

// =====================================================================
// 7) Module Rapports avec Visualisation & Extraction PDF CIMKO
// =====================================================================
function ReportsModule({ ots, setOts, equipments, users, user, lang = "fr", triggerRefresh }) {
  const t = I18N[lang] || I18N.fr;
  const en = lang === "en";
  const safeOts = toArr(ots);
  const reports = safeOts.filter(ot => ot?.rca || ot?.status === "cloture" || ot?.signature_tech || ot?.workOrder?.workPerformed);
  const [selectedReport, setSelectedReport] = useState(null);
  const [q, setQ] = useState("");
  const [statusF, setStatusF] = useState("all");
  const filteredReports = reports.filter(r =>
    (statusF === "all" || r.status === statusF) &&
    `${r.number} ${r.equipmentTag} ${r.equipmentName} ${r.rca?.cause || ""}`.toLowerCase().includes(q.toLowerCase())
  );
  function exportReports() {
    const rows = [["Work order","Equipment tag","Equipment name","Area","Status","Problem","Observed symptom","Root cause","Corrective action","Technician","Technician signed at","Approved by","Approved at","Closed at"]];
    filteredReports.forEach(r => rows.push([r.number,r.equipmentTag,r.equipmentName,r.zoneCode,r.status,r.description,r.rca?.symptom,r.rca?.cause,r.rca?.remedy,r.technicianId,r.signatureTechAt,r.closedBy,r.signatureSupervisorAt,r.closedAt]));
    const csv = "\uFEFF" + rows.map(row=>row.map(v=>`"${String(v??"").replace(/"/g,'""')}"`).join(";")).join("\r\n");
    const blob = new Blob([csv],{type:"text/csv;charset=utf-8"}); const a=document.createElement("a");
    a.href=URL.createObjectURL(blob); a.download=`rapports-maintenance-${new Date().toISOString().slice(0,10)}.csv`; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  }

  return (
    <div className="module">
      <div className="module-header">
        <div className="module-title-block">
          <div className="title">{t.report}</div>
          <div className="sub">{filteredReports.length} {lang === "en" ? "reports filtered" : "rapports filtrés"} / {reports.length} {lang === "en" ? "recorded in the WO register" : "enregistrés dans le registre OT"}</div>
        </div>
      </div>

      <div className="toolbar" style={{ marginTop:14 }}>
        <div className="search"><Icon name="search" size={14}/><input placeholder="Rechercher OT, équipement ou cause" value={q} onChange={e=>setQ(e.target.value)} /></div>
        <select value={statusF} onChange={e=>setStatusF(e.target.value)} style={{padding:8,border:"1px solid #D3DBE1",borderRadius:8}}>
          <option value="all">Tous les statuts</option>{["demande","validation","planification","assignation","execution","controle","cloture"].map(s=><option key={s} value={s}>{s}</option>)}
        </select>
        <button className="btn secondary" onClick={exportReports}><Icon name="download" size={14}/> {lang === "en" ? "Export filtered rows" : "Exporter les lignes filtrées"}</button>
      </div>
      <div className="table-wrap" style={{ marginTop: 16 }}>
        <table>
          <thead>
            <tr>
              <th>OT</th>
              <th>{t.equip}</th>
              <th>{t.symptom}</th>
              <th>{t.cause}</th>
              <th>{t.remedy}</th>
              <th>Validation</th>
              <th style={{ textAlign: "right" }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredReports.map(r => (
              <tr key={r.id}>
                <td className="mono" style={{ fontWeight: 600, color: COLORS.primaire }}>{r.number}</td>
                <td><b>{r.equipmentName}</b><div className="mono" style={{ fontSize: 11, color: COLORS.subtle }}>{r.equipmentTag}</div></td>
                <td>{r.rca?.symptom || r.description || "—"}</td>
                <td>{r.rca?.cause || "—"}</td>
                <td>{r.rca?.remedy || r.workOrder?.workPerformed || "—"}</td>
                <td><StatusBadge status={r.status} lang={lang}/><div style={{fontSize:10,color:COLORS.muted,marginTop:3}}>{r.signatureSupervisorBy ? `${lang === "en" ? "Approved by" : "Approuvé par"} ${toArr(users).find(u=>u.id===r.signatureSupervisorBy)?.nom||"responsable"}` : "En attente d'approbation"}</div></td>
                <td style={{ textAlign: "right" }}>
                  <button className="btn primary tiny" onClick={() => setSelectedReport(r)}>
                    <Icon name="file-text" size={13} /> {lang === "en" ? "Generate PDF" : "Générer PDF CIMKO"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {selectedReport && (
        <PrintableCimkoReport
          report={selectedReport}
          users={users}
          lang={lang}
          canEditImages={user?.role === "gestionnaire" || (user?.role === "technicien" && selectedReport.technicianId === user.id)}
          onSaved={updated => {
            setOts(toArr(ots).map(item => item.id === updated.id ? updated : item));
            setSelectedReport(updated);
            triggerRefresh?.();
          }}
          onClose={() => setSelectedReport(null)}
        />
      )}
    </div>
  );
}

// =====================================================================
// 8) Module Historique avec Export Excel NYA-PLN-FRM-003.00 Exact
// =====================================================================
function HistoryModule({ equipments, ots, users, lang = "fr" }) {
  const t = I18N[lang] || I18N.fr;
  const en = lang === "en";
  const [q, setQ] = useState("");
  const [deptF, setDeptF] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [detail, setDetail] = useState(null);
  const safeEquips = toArr(equipments);
  const safeOts = toArr(ots);

  const meta = safeEquips.map(e => {
    const entries = safeOts.filter(o => o && (o.equipmentTag === e.tag || o.tag === e.tag));
    const urgentCount = entries.filter(o => o && ["urgent", "correctif", "curatif"].includes(o.type)).length;
    return { ...e, entries, isRecurring: urgentCount >= 3 };
  });

  const filtered = meta.filter(e => (e.tag + " " + e.name + " " + (e.area||"")).toLowerCase().includes(q.toLowerCase())
    && (deptF === "all" || e.subdept === deptF));
  const exportFilteredOts = [...new Map(filtered.flatMap(e => e.entries)
    .filter(o => (!dateFrom || o.createdOn >= dateFrom) && (!dateTo || o.createdOn <= dateTo))
    .map(o => [o.id, o])).values()];

  return (
    <div className="module">
      <div className="module-header">
        <div className="module-title-block">
          <div className="title">{t.hist}</div>
          <div className="sub">Registre d'historique maintenance et interventions</div>
        </div>
        <button 
          className="btn secondary" 
          onClick={() => exportToExactExcelRegister(exportFilteredOts, equipments, users)}
          style={{ background: "white", color: COLORS.primaire, fontWeight: 700 }}
        >
          <Icon name="download" size={14} /> {lang === "en" ? "Export filtered WOs (Excel/HTML)" : "Exporter les OT filtrés (Excel/HTML)"}
        </button>
      </div>

      <div className="toolbar">
        <div className="search"><Icon name="search" size={14} /><input placeholder={t.search} value={q} onChange={e=>setQ(e.target.value)} /></div>
        <select value={deptF} onChange={e=>setDeptF(e.target.value)} style={{padding:8,border:"1px solid #D3DBE1",borderRadius:8}}><option value="all">Tous les départements</option><option value="electrique">Électrique / Instrumentation</option><option value="mecanique">Mécanique</option></select>
        <label style={{fontSize:11}}>Du <input type="date" value={dateFrom} onChange={e=>setDateFrom(e.target.value)} /></label>
        <label style={{fontSize:11}}>Au <input type="date" value={dateTo} onChange={e=>setDateTo(e.target.value)} /></label>
        <span style={{fontSize:11,color:COLORS.muted}}>{exportFilteredOts.length} {lang === "en" ? "WOs included in export" : "OT inclus à l'export"}</span>
      </div>

      <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
        {filtered.map(eq => (
          <div key={eq.id} className="clickable" style={{ background:"white", border:"1px solid #E3E8EC", borderLeft:`4px solid ${eq.isRecurring?COLORS.danger:COLORS.primaire}`, borderRadius:10, padding:"12px 16px" }} onClick={()=>setDetail(eq)}>
            <div style={{ display:"flex", justifyContent:"space-between" }}>
              <div><b>{eq.name}</b> <span className="mono" style={{ color:COLORS.subtle }}>({eq.tag})</span></div>
              {eq.isRecurring && <span className="badge danger">⚠️ {lang === "en" ? "Recurring alert" : "Alerte Récurrente"}</span>}
            </div>
            <div style={{ fontSize:12, color:COLORS.muted, marginTop:4 }}>{eq.entries.length} intervention(s)</div>
          </div>
        ))}
      </div>

      {detail && (
        <Drawer eyebrow="Historique des travaux" title={detail.name} subtitle={detail.tag} onClose={()=>setDetail(null)}>
          <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 10 }}>
            {detail.entries.length === 0 ? <div style={{ color: "#93A2AF" }}>{lang === "en" ? "No intervention recorded." : "Aucune intervention enregistrée."}</div> :
              detail.entries.map(e => (
                <div key={e.id} style={{ background: "#F8FBFC", padding: 10, borderRadius: 8, borderLeft: `3px solid ${e.type==="urgent"?COLORS.danger:COLORS.primaire}` }}>
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <b>{e.number}</b> <span className="mono" style={{ fontSize: 11 }}>{e.createdOn}</span>
                  </div>
                  <div style={{ fontSize: 12.5, margin: "4px 0" }}>{e.description || "—"}</div>
                  <StatusBadge status={e.status} lang={lang} />
                </div>
              ))
            }
          </div>
        </Drawer>
      )}
    </div>
  );
}

// =====================================================================
// 9) Module Recommandations
// =====================================================================
function RecommendationsModule({ ots, lang = "fr", onPlanOtFromReco }) {
  const t = I18N[lang] || I18N.fr;
  const en = lang === "en";
  const safeOts = toArr(ots);
  const autoRecos = useMemo(() => {
    const counts = {};
    safeOts.forEach(o => {
      if (!o) return;
      const tag = o.equipmentTag || o.tag;
      if (tag && (o.type === "urgent" || o.type === "correctif")) {
        counts[tag] = (counts[tag] || 0) + 1;
      }
    });
    return Object.entries(counts).filter(([_, count]) => count >= 2).map(([tag, count]) => {
      const sample = safeOts.find(o => o && (o.equipmentTag || o.tag) === tag);
      return {
        id: "auto-" + tag,
        tag,
        name: sample?.equipmentName || tag,
        zoneCode: sample?.zoneCode || null,
        dept: sample?.dept || null,
        count,
        title: lang === "en" ? `${count} recent failures detected` : `${count} pannes récentes détectées`,
        desc: lang === "en" ? "This equipment exceeds the critical recurrence threshold. A preventive overhaul is recommended." : "Cet équipement dépasse le seuil critique de récurrence. Une révision préventive est recommandée."
      };
    });
  }, [safeOts]);

  return (
    <div className="module">
      <div className="module-header">
        <div className="module-title-block"><div className="title">{t.reco}</div><div className="sub">Détection automatique des pannes récurrentes</div></div>
      </div>
      <div className="reco-grid" style={{ marginTop: 16 }}>
        {autoRecos.map(r => (
          <div key={r.id} className="reco-card prio-haute">
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span className="badge danger">{lang === "en" ? "Recurring alert" : "Alerte Récurrente"}</span>
              <span className="mono" style={{ fontSize: 11 }}>{r.tag}</span>
            </div>
            <div style={{ fontWeight: 700, margin: "8px 0 4px" }}>{r.title}</div>
            <div style={{ fontSize: 12.5, color: COLORS.muted }}>Machine : <b>{r.name}</b></div>
            <p style={{ fontSize: 12, color: COLORS.text, marginTop: 6 }}>{r.desc}</p>
            <button className="btn primary tiny" style={{ marginTop: 8 }} onClick={()=>onPlanOtFromReco(r)}>
              <Icon name="calendar-plus" size={13} /> {t.scheduleMaint}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

// =====================================================================
// 10) Module Carte de l'Usine CIMKO
// =====================================================================
// PM Monthly sheets module. Inserted into app.jsx by the patch script below.
function pmTemplateFor(sheet) {
  const source = [sheet?.sourceSheet, ...(sheet?.checklist || []).map(item=>item.sourceSheet)].filter(Boolean).join(" ").toUpperCase();
  if (source.includes("INSTRUMENT")) return { kind:"instrument", code:"NYA-ELC-CHK-008.01", department:"Electrical Department", title:"INSTRUMENT PREVENTIVE MAINTENANCE", columns:["Equip. No. & Name","Maintenance/ Lubrication","Column2","Sub Department","Status","Description of activity","Remarks"], legend:"T : TOP UP  -  C : CHANGE -  D : DAILY  -  W : WEEKLY  -  F : FORTNIGHTLY  -  M : MONTHLY  -  3M : QUARTERLY  -  6M : HALF YEARLY  -  Y : YEARLY  -  2Y : 2 YEARLY  -  3Y : 3 YEARLY  -  O : OTHERS",signers:["Check by","Supervisor","PM Incharge/D.M","Manager"] };
  if (source.includes("DCS")) return { kind:"dcs", code:"NYA-ELC-CHK-009.01", department:"Electrical Department", title:"DCS EQUIPMENTS — DCS Equipment Inspection", columns:["Equip, No, & Name","Maintenance/ Lubrication","Column2","Sub Department","Status","Check the power supply, input/output status","PLC status LEDs","Communication status","Temperature and ventilation","Cleanliness","Visual inspection of wiring and terminat, check the corrosion","Remark"], legend:"T : TOP UP  -  C : CHANGE -  D : DAILY  -  W : WEEKLY  -  F : FORTNIGHTLY  -  M : MONTHLY  -  3M : QUARTERLY  -  6M : HALF YEARLY  -  Y : YEARLY  -  2Y : 2 YEARLY  -  O : OTHERS",signers:["Checked by","Supervisor","Ass.M/ Dep.M","PM Incharge","Manager"] };
  if (source.includes("HVAC")) return { kind:"hvac", code:"NYA-ELC-CHK-010.01", department:"Electrical Department", title:"Preventive Manintinance HVAC CIMKO NYUMBA YA AKIBA CEMENT PLANT", columns:["S.No","Area Code","Area Name","Clean Filters indoor","Clean outdoor coil (Filter)","Check Drain Pipe/And Clean","Check the Fan status","Check Sound","Check Opening/Closing of Damper","Check cooling (Make trouble shooting)","Check Remote State/ Make Trouble Shooting","Clean electrical board","Check the Physical condition (Dropping of water and others)","Remarks"], legend:"M : MONTHLY",signers:["Check by","Incharge/A.M","PM Head/D.M","Manager"] };
  if (source.includes("OFFICE") || source.includes("ACCOMODATION")) return { kind:"office", code:"NYA-ELC-CHK-003.01", department:"Electrical Department", title:"Inspection Of None FLS Equipment - Quarterly", columns:["N0","Areas","Subareas","Identification of electrical problem (Socket,light,Acs,exhaust fans etc)","Remark"], legend:"Inspection Of None FLS Equipment - Quarterly",signers:["Check by","Supervisor","PM Incharge","Manager"] };
  if (source.includes("OTHER ELECTRICAL.PDF")) {
    const page=Number(sheet?.sourcePage||sheet?.checklist?.[0]?.sourcePage||0);
    if(page===1||page===2)return {kind:"electrical",code:"NYA-ELC-CHK-001.01",department:"Electrical Department",title:"Preventive Manintinance and Lubrication Master schedule - Monthly Electrical Maintenance Plan",columns:["Equip, No, & Name","Maintenance/ Lubrication","Column2","Sub Department","Status","Check the Sound","Check the Physical Condition of all instruments (motion detector, transmitter, proximity switch etc) related to this equipment","Check the Temperature (°)","Check the Vibration","DE (V) mm/s","DE (H) mm/s","NDE (V) mm/s","NDE (H) mm/s","Check the Current","Clean the motor/instrument if required","Mention all abnormalities found in area during inspection (light,socket etc)","Remark","O"],legend:"T : TOP UP  -  C : CHANGE  -  D : DAILY  -  W : WEEKLY  -  F : FORTNIGHTLY  -  M : MONTHLY  -  3M : QUARTERLY  -  6M : HALF YEARLY  -  Y : YEARLY  -  2Y : 2 YEARLY  -  3Y : 3 YEARLY  -  O : OTHERS",signers:["Checked by","Supervisor","A,M","PM Incharge/DM","Manager"]};
    if(page===3||page===4)return {kind:"instrument",code:"NYA-ELC-CHK-011.01",department:"Electrical Department",title:"Preventive Manintinance and Lubrication Master schedule - Grid - M",columns:["Equip. No","Maintenance/ Lubrication","Column2","Sub Department","Status","Description of activity","Instructions","Remarks"],legend:"T : TOP UP  -  C : CHANGE  -  D : DAILY  -  W : WEEKLY  -  F : FORTNIGHTLY  -  M : MONTHLY  -  3M : QUARTERLY  -  6M : HALF YEARLY  -  Y : YEARLY  -  2Y : 2 YEARLY  -  3Y : 3 YEARLY  -  O : OTHERS",signers:["Checked by","PM Head","Manager"]};
    if(page===5)return {kind:"dewatering",code:"NYA-ELC-CHK-012.00",department:"Electrical",title:"DEWATERING SYSTEM INSPECTION - Weekly",columns:["Equip. No. & Name","Status","Running Ampere","Motor DE V (mm/s)","Motor DE H (mm/s)","Motor DE gE","Motor DE Temperature","Motor NDE V (mm/s)","Motor NDE H (mm/s)","Motor NDE gE","Motor NDE Temperature","Motor Condition check","Motor Temperature check","Motor Noise","Remarks"],legend:"WEEKLY · DEWATERING SYSTEM INSPECTION",signers:["Check by","PM Incharge/D.M","Manager"]};
    if(page===6)return {kind:"generator",code:"NYA-ELC-CHK-013.00",department:"Electrical",title:"Preventive Maintenance - Every 02 days (Monday, Wednesday, Friday) - Generator",columns:["Equipment no","Maintenance/Lubrication","Machine","Running Hours check before starting","Generator ON time","Generator Off time","Running test Duration","Check the Sound","Check the battery and Voltage status","Check the Physical condition","Check the Current","Confirm the mode of generator after stoppage if required","Instruction","Remarks"],legend:"Every 02 days it should run 20 min without the load. Check the diesel level (if less, fill it).",signers:["Inspected by","Production supervisor/AM","Electrical AM/DM","Electrical Manager"]};
    if(page===7||page===8)return {kind:"earthing",code:"NYA-ELC-CHK-036.01",department:"Electrical",title:"EARTHING MEASUREMENT - YEARLY BASIS - 2026",columns:["Area name","Rainy Season Value 1 (OHM)","Rainy Season Value 2 (OHM)","Rainy Season Remark","Dry season Value 1 (OHM)","Dry season Value 2 (OHM)","Dry season Remark","Coment"],legend:"Value 01: one meter measurement from the earthing socket. Value 02: 10 meters measurement from the earthing socket.",signers:["Checked by","Manager"]};
  }
  if (source.includes("ELECTRICAL") || source.includes("CLASSEUR")) return { kind:"electrical", code:"NYA-ELC-CHK-004.01", department:"Electrical Department", title:"Preventive Manintinance and Lubrication Master schedule - Monthtly", columns:["Equip, No, & Name","Maintenance/ Lubrication","Column2","Sub Department","Status","Check the Sound","Check the Physical Condition of all instruments (motion detector, transmitter, proximity switch etc) related to this equipment","Check the Temperature (°)","Check the Vibration","DE (V) mm/s","DE (H) mm/s","NDE (V) mm/s","NDE (H) mm/s","Check the Current","Clean the motor/instrument if required","Mention all abnormalities found in area during inspection (light,socket etc)","Remark","O"], legend:"T : TOP UP  -  C : CHANGE -  D : DAILY  -  W : WEEKLY  -  F : FORTNIGHTLY  -  M : MONTHLY  -  3M : QUARTERLY  -  6M : HALF YEARLY  -  Y : YEARLY  -  2Y : 2 YEARLY  -  3Y : 3 YEARLY  -  O : OTHERS",signers:["Checked by","Supervisor","A,M","PM Incharge/DM","Manager"] };
  return { kind:"generic", code:"PM-MONTHLY", department:"Maintenance Department", title:"Monthly Preventive Maintenance", columns:["Equipment","Zone","Maintenance/Lubrication","Status","Description of activity","Value / reading","Remark"], legend:"M : MONTHLY",signers:["Technician","Supervisor","Deputy / Manager"] };
}

function PmTableHeader({template,columns}) {
  if(template.kind==="electrical")return <thead><tr>{columns.map((column,index)=>{if(/^DE \(V\)/i.test(column))return <th key="vibration-group" colSpan={4}>Check the Vibration</th>;if(/^(DE|NDE) \([VH]\)/i.test(column))return null;return <th key={`${column}-${index}`} rowSpan={2}>{column}</th>;})}</tr><tr>{columns.filter(column=>/^(DE|NDE) \([VH]\)/i.test(column)).map(column=><th key={column}>{column}</th>)}</tr></thead>;
  if(template.kind==="dewatering")return <thead><tr><th rowSpan={2}>Equip. No. &amp; Name</th><th rowSpan={2}>Status</th><th rowSpan={2}>Running Ampere</th><th colSpan={4}>Motor DE</th><th colSpan={4}>Motor NDE</th><th rowSpan={2}>Motor Condition check</th><th rowSpan={2}>Motor Temperature check</th><th rowSpan={2}>Motor Noise</th><th rowSpan={2}>Remarks</th></tr><tr>{["V (mm/s)","H (mm/s)","gE","Temperature","V (mm/s)","H (mm/s)","gE","Temperature"].map((x,i)=><th key={i}>{x}</th>)}</tr></thead>;
  if(template.kind==="earthing")return <thead><tr><th rowSpan={2}>Area name</th><th colSpan={3}>Rainy Season</th><th colSpan={3}>Dry season</th><th rowSpan={2}>Coment</th></tr><tr>{["Value 1 (OHM)","Value 2 (OHM)","Remark","Value 1 (OHM)","Value 2 (OHM)","Remark"].map((x,i)=><th key={i}>{x}</th>)}</tr></thead>;
  return <thead><tr>{columns.map((column,index)=><th key={`${column}-${index}`}>{column}</th>)}</tr></thead>;
}

function pmFormDate(value) {
  const month=String(value||"").slice(0,7),date=new Date(`${month||new Date().toISOString().slice(0,7)}-01T00:00:00`);
  return `${date.toLocaleDateString("en-US",{month:"long"})} _____, ${date.getFullYear()}`;
}

function PrintablePmForm({ sheets=[], equipments=[], users=[], lang="fr", pageTitles={}, pageRows={} }) {
  const records=pmOrderedRows(sheets,pageRows); if(!records.length)return null;
  const first=records[0], template=pmTemplateFor(first), safeEquipments=toArr(equipments), safeUsers=toArr(users);
  const equipmentFor=sheet=>safeEquipments.find(item=>item.tag===sheet.equipmentTag);
  const electrical=template.kind==="electrical";
  const columns=electrical?template.columns.filter(column=>column!=="Check the Vibration"):template.columns;
  const title=pmRegisterTitle(first,pageTitles,equipmentFor(first));
  const valueFor=(sheet,column)=>{
    const eq=equipmentFor(sheet), list=sheet.checklist||[];
    if(column.startsWith("Equip")||column.startsWith("Equipment"))return electrical?eq?.sourceTag||sheet.equipmentTag:`${eq?.sourceTag||sheet.equipmentTag} ${eq?.name||""}`;
    if(column==="Machine")return eq?.name||eq?.sourceTag||sheet.equipmentTag;
    if(column==="Area name")return eq?.sourceTag||eq?.name||"";
    if(column==="Instruction"&&template.kind==="generator")return template.legend;
    if(column==="Maintenance/ Lubrication"||column==="Maintenance/Lubrication")return sheet.frequency||"M";
    if(column==="Column2")return template.kind==="electrical"?eq?.name||"":template.kind==="dcs"?"Inspection PLC Panel Control/DCS":"";
    if(column==="Sub Department")return ({electrique:"Electrical",instrument:"Instrument",mecanique:"Mechanical"}[sheet.dept]||sheet.dept||"");
    if(column==="Status")return list[0]?.checkType||"R";
    if(column==="Zone")return sheet.areaCode;
    if(column==="Equipment")return sheet.equipmentTag;
    if(column==="S.No")return records.indexOf(sheet)+1;
    if(column==="N0")return eq?.sourceTag||records.indexOf(sheet)+1;
    if(column==="Area Code")return sheet.areaCode;
    if(column==="Area Name")return eq?.name||eq?.area||"";
    if(column.startsWith("Areas"))return eq?.area||"";
    if(column.startsWith("Subareas"))return eq?.name||"";
    if(column==="Remark"||column==="Remarks"||column==="Coment")return sheet.remarks||"";
    if(column==="O")return "";
    const index=pmFieldIndex(sheet,column);if(index<0)return "";
    const item=list[index];
    if(/abnormalities|Identification of electrical problem/i.test(column))return item.remark||item.value||"";
    return item.value||(item.checked?"OK":"");
  };
  const otherRows=template.kind==="instrument"?records.flatMap(sheet=>(sheet.checklist||[]).map(item=>({sheet,item}))):records.map(sheet=>({sheet,item:null}));
  const technician=safeUsers.find(person=>person.id===first.technicianId);
  const supervisor=safeUsers.find(person=>person.id===first.supervisorId);
  const signature=(image,name)=>image?<div className="pm-signature-cell"><img src={image} alt="Signature"/><small>{name||""}</small></div>:<div className="pm-signature-cell"><span/>{name||""}</div>;
  const header=<PmTableHeader template={template} columns={columns}/>;
  return <div id="pm-print-area" className="pm-print-area">
    <div className="pm-source-head"><img src="/assets/logo.png" alt="CIMKO"/><div className="pm-source-location">{title}</div><div className="pm-source-title">{template.title}</div><div className="pm-source-department"><b>{template.department}</b><span>{template.code}</span><span>{pmFormDate(first.dueDate)}</span></div></div>
    <div className="pm-source-legend"><b>LEGEND</b><span>{template.legend}</span></div>
    <div className="pm-paper-table-wrap"><table className={`pm-paper-table pm-${template.kind}`}>{header}<tbody>{electrical?records.map(sheet=><tr key={sheet.id}>{columns.map((column,index)=><td key={`${sheet.id}-${index}`}>{valueFor(sheet,column)}</td>)}</tr>):otherRows.map(({sheet,item},index)=><tr key={item?.id||`${sheet.id}-${index}`}>{template.columns.map((column,columnIndex)=>{
      if(!item)return <td key={`${column}-${columnIndex}`}>{valueFor(sheet,column)}</td>;
      let value="";if(column.startsWith("Equip")||column.startsWith("Equipment"))value=`${sheet.equipmentTag} · ${equipmentFor(sheet)?.name||sheet.equipmentTag}`;else if(/Maintenance\/ Lubrication|Maintenance\/Lubrication/i.test(column))value=item.frequency||sheet.frequency||"M";else if(column==="Column2")value=item.checkType==="S"?"Calibration":"";else if(column==="Sub Department")value="Electrical";else if(column==="Status")value=item.checkType||"R";else if(/Description of activity/i.test(column))value=item.label;else if(/Instructions/i.test(column))value=item.instruction||"";else if(column==="Value / reading")value=item.value||"";else if(/^Remark$|^Remarks$/i.test(column))value=item.remark||item.value||sheet.remarks||"";else value=item.value||(item.checked?"OK":"");return <td key={`${column}-${columnIndex}`}>{value}</td>;
    })}</tr>)}</tbody></table></div>
    {records.some(row=>row.remarks)||electrical?<div className="pm-paper-remarks"><b>Remark</b><span>{records.map(row=>row.remarks).filter(Boolean).join(" · ")}</span></div>:null}
    <table className="pm-signoff-table"><tbody>{template.signers.map((role,index)=><tr key={role}><th>{role}</th><td>Name : {index===0?technician?.nom||"":index===1?supervisor?.nom||"":index===template.signers.length-1?"Mr.Asim Shahzad":""}</td><td>Sign by : {index===0?signature(first.technicianSignature,technician?.nom):index===1?signature(first.supervisorSignature,supervisor?.nom):<div className="pm-signature-cell"><span/></div>}</td></tr>)}</tbody></table>
    <footer className="pm-paper-footer">{template.code} · {first.sourceSheet||""} · Page {first.sourcePage||""} · {first.dueDate}</footer>
  </div>;
}

function exportPmWorkbook(sheets, equipments, month, lang, pageTitles={}, pageRows={}) {
  if(!window.JSZip)throw new Error(lang==="en"?"Excel export library is unavailable.":"La bibliothèque Excel est indisponible.");
  const zip=new window.JSZip(), equipmentList=toArr(equipments), grouped=new Map();
  for(const sheet of sheets){
    const template=pmTemplateFor(sheet), sourceKey=sheet.sourceSheet&&sheet.sourcePage?`${sheet.sourceSheet}:${sheet.sourcePage}`:`equipment:${sheet.equipmentTag}`;
    const key=`${template.kind}|${sourceKey}`;
    if(!grouped.has(key))grouped.set(key,{template,sourceKey,sheets:[]});grouped.get(key).sheets.push(sheet);
  }
  if(!grouped.size)grouped.set("generic|empty",{template:pmTemplateFor({}),sourceKey:"",sheets:[]});
  for(const group of grouped.values())group.sheets=pmOrderedRows(group.sheets,pageRows);
  const colName=n=>{let result="";while(n){n--;result=String.fromCharCode(65+n%26)+result;n=Math.floor(n/26);}return result;};
  const safeXml=value=>escapeXml(value).replace(/'/g,"&apos;");
  const usedSheetNames=new Set();
  const docs=[...grouped.values()].map((group,index)=>{
    const template=group.template, electrical=template.kind==="electrical";
    const columns=electrical?template.columns.filter(column=>column!=="Check the Vibration"):template.columns;
    const first=group.sheets[0]||{}, equipmentFor=sheet=>equipmentList.find(item=>item.tag===sheet.equipmentTag);
    const rows=[];
    const valueFor=(sheet,column,item=null)=>{
      const equipment=equipmentFor(sheet);
      if(column.startsWith("Equip")||column.startsWith("Equipment"))return electrical?equipment?.sourceTag||sheet.equipmentTag:`${equipment?.sourceTag||sheet.equipmentTag} ${equipment?.name||""}`;
      if(column==="Machine")return equipment?.name||equipment?.sourceTag||sheet.equipmentTag;
      if(column==="Area name")return equipment?.sourceTag||equipment?.name||"";
      if(column==="Instruction"&&template.kind==="generator")return template.legend;
      if(column==="Maintenance/ Lubrication"||column==="Maintenance/Lubrication")return item?.frequency||sheet.frequency||"M";
      if(column==="Column2")return electrical?equipment?.name||"":template.kind==="dcs"?"Inspection PLC Panel Control/DCS":item?.checkType==="S"?"Calibration":"";
      if(column==="Sub Department")return electrical?"Electrical":sheet.dept||equipment?.subdept||"";
      if(column==="Status")return item?.checkType||sheet.checklist?.[0]?.checkType||"R";
      if(column==="Zone")return sheet.areaCode;
      if(column==="Equipment")return sheet.equipmentTag;
      if(column==="S.No")return rows.length+1;
      if(column==="N0")return equipment?.sourceTag||rows.length+1;
      if(column==="Area Code")return sheet.areaCode;
      if(column==="Area Name")return equipment?.name||equipment?.area||"";
      if(column.startsWith("Areas"))return equipment?.area||"";
      if(column.startsWith("Subareas"))return equipment?.name||"";
      if(column==="Remark"||column==="Remarks"||column==="Coment")return electrical||!item?sheet.remarks||"":item?.remark||item?.value||sheet.remarks||"";
      if(column==="O")return "";
      if(!electrical&&/Description of activity/i.test(column))return item?.label||"";
      if(/Instructions/i.test(column))return item?.instruction||"";
      if(!item){const itemIndex=pmFieldIndex(sheet,column);item=itemIndex>=0?sheet.checklist[itemIndex]:null;}
      if(!item)return "";
      if(/abnormalities|Identification of electrical problem/i.test(column))return item.remark||item.value||"";
      return item.value||(item.checked?"OK":"");
    };
    if(electrical||template.kind!=="instrument"){for(const sheet of group.sheets)rows.push(columns.map(column=>valueFor(sheet,column)));}
    else for(const sheet of group.sheets)for(const item of sheet.checklist||[])rows.push(template.columns.map(column=>valueFor(sheet,column,item)));
    const location=pageTitles?.[group.sourceKey]||pmRegisterTitle(first,pageTitles,equipmentFor(first));
    const width=columns.length;
    const groupedHeader=["electrical","dewatering","earthing"].includes(template.kind);
    const headTop=electrical?columns.map(column=>{
      if(/^DE \(V\)/i.test(column))return "Check the Vibration";
      if(/^(DE|NDE) \([VH]\)/i.test(column))return "";
      return column;
    }):template.kind==="dewatering"?["Equip. No. & Name","Status","Running Ampere","Motor DE","","","","Motor NDE","","","","Motor Condition check","Motor Temperature check","Motor Noise","Remarks"]:template.kind==="earthing"?["Area name","Rainy Season","","","Dry season","","","Coment"]:columns;
    const headSecond=electrical?columns.map(column=>/^(DE|NDE) \([VH]\)/i.test(column)?column:""):template.kind==="dewatering"?["","","","V (mm/s)","H (mm/s)","gE","Temperature","V (mm/s)","H (mm/s)","gE","Temperature","","","",""]:template.kind==="earthing"?["","Value 1 (OHM)","Value 2 (OHM)","Remark","Value 1 (OHM)","Value 2 (OHM)","Remark",""]:[];
    const matrix=[["CIMKO",location,template.title,template.department],[template.code,pmFormDate(first.dueDate||`${month}-01`),"", ""],[template.legend],[...headTop],...(groupedHeader?[[...headSecond]]:[]),...rows];
    const headerStart=4, dataStart=groupedHeader?6:5;
    const rowsXml=matrix.map((row,rowIndex)=>`<row r="${rowIndex+1}"${rowIndex===0?' ht="28" customHeight="1"':rowIndex===2?' ht="24" customHeight="1"':''}>${row.map((value,colIndex)=>{if(value===""||value==null)return "";const ref=`${colName(colIndex+1)}${rowIndex+1}`;const styled=rowIndex>=headerStart-1&&rowIndex<dataStart-1;return `<c r="${ref}" t="inlineStr"${styled?' s="1"':''}><is><t xml:space="preserve">${safeXml(value)}</t></is></c>`;}).join("")}</row>`).join("");
    let merges=[];
    if(electrical){const firstV=columns.findIndex(column=>/^DE \(V\)/i.test(column))+1;for(let col=1;col<=width;col++)if(col<firstV||col>firstV+3)merges.push(`${colName(col)}4:${colName(col)}5`);merges.push(`${colName(firstV)}4:${colName(firstV+3)}4`);}
    if(template.kind==="dewatering"){for(const col of [1,2,3,12,13,14,15])merges.push(`${colName(col)}4:${colName(col)}5`);merges.push("D4:G4","H4:K4");}
    if(template.kind==="earthing"){merges.push("A4:A5","B4:D4","E4:G4","H4:H5");}
    const colWidths=columns.map((column,index)=>{let w=14;if(index===0)w=22;else if(/Physical Condition|abnormalities/i.test(column))w=32;else if(/Remark|Description of activity/i.test(column))w=26;else if(/DE \(|NDE \(/.test(column))w=10;else if(/Sound|Status|Column2/.test(column))w=12;return `<col min="${index+1}" max="${index+1}" width="${w}" customWidth="1"/>`;}).join("");
    const pageNo=first.sourcePage||index+1;
    let sheetName=String(location||`${template.kind} ${pageNo}`).replace(/[\\/?*\[\]:]/g,"-").slice(0,31)||`PM ${index+1}`;
    if(usedSheetNames.has(sheetName))sheetName=`${sheetName.slice(0,22)} ${index+1}`;
    usedSheetNames.add(sheetName);
    const mergesXml=merges.length?`<mergeCells count="${merges.length}">${merges.map(ref=>`<mergeCell ref="${ref}"/>`).join("")}</mergeCells>`:"";
    zip.file(`xl/worksheets/sheet${index+1}.xml`,`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="${dataStart-1}" topLeftCell="A${dataStart}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${colWidths}</cols><sheetFormatPr defaultRowHeight="19"/><sheetData>${rowsXml}</sheetData>${mergesXml}<autoFilter ref="A${dataStart-1}:${colName(width)}${Math.max(dataStart-1,matrix.length)}"/></worksheet>`);
    return {name:sheetName,id:index+1,rows:rows.length};
  });
  zip.file("[Content_Types].xml",`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${docs.map((_,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}</Types>`);
  zip.folder("_rels").file(".rels",`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
  zip.folder("xl").folder("_rels").file("workbook.xml.rels",`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${docs.map(item=>`<Relationship Id="rId${item.id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${item.id}.xml"/>`).join("")}<Relationship Id="rId${docs.length+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`);
  zip.folder("xl").file("workbook.xml",`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${docs.map(item=>`<sheet name="${safeXml(item.name)}" sheetId="${item.id}" r:id="rId${item.id}"/>`).join("")}</sheets></workbook>`);
  zip.folder("xl").file("styles.xml",`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="10"/><name val="Arial"/></font><font><b/><sz val="10"/><name val="Arial"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE7EDF1"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf xfId="0"/><xf xfId="0" fontId="1" fillId="1" applyFont="1" applyFill="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`);
  zip.generateAsync({type:"blob",mimeType:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}).then(blob=>{const link=document.createElement("a");link.href=URL.createObjectURL(blob);link.download=`pm-${month}.xlsx`;link.click();setTimeout(()=>URL.revokeObjectURL(link.href),2000);});
}

function pmFieldIndex(sheet, column) {
  const list=sheet?.checklist||[];
  let pattern=null;
  if(/Running Ampere/i.test(column))pattern=/^Running Ampere$/i;
  else if(/Motor DE V/i.test(column))pattern=/Motor DE vibration V/i;
  else if(/Motor DE H/i.test(column))pattern=/Motor DE vibration H/i;
  else if(/Motor DE gE/i.test(column))pattern=/Motor DE vibration gE/i;
  else if(/Motor DE Temperature/i.test(column))pattern=/Motor DE temperature/i;
  else if(/Motor NDE V/i.test(column))pattern=/Motor NDE vibration V/i;
  else if(/Motor NDE H/i.test(column))pattern=/Motor NDE vibration H/i;
  else if(/Motor NDE gE/i.test(column))pattern=/Motor NDE vibration gE/i;
  else if(/Motor NDE Temperature/i.test(column))pattern=/Motor NDE temperature/i;
  else if(/Motor Condition check/i.test(column))pattern=/Motor Condition check/i;
  else if(/Motor Temperature check/i.test(column))pattern=/Motor Temperature check/i;
  else if(/Motor Noise/i.test(column))pattern=/Motor Noise/i;
  else if(/Running Hours check/i.test(column))pattern=/Running hours check before starting/i;
  else if(/Generator ON time/i.test(column))pattern=/Generator ON time/i;
  else if(/Generator Off time/i.test(column))pattern=/Generator Off time/i;
  else if(/Running test Duration/i.test(column))pattern=/Running test Duration/i;
  else if(/Check the battery and Voltage/i.test(column))pattern=/battery and Voltage status/i;
  else if(/Check the Physical condition/i.test(column))pattern=/Check the Physical condition/i;
  else if(/Check the Current/i.test(column))pattern=/Check the Current/i;
  else if(/Confirm the mode/i.test(column))pattern=/Confirm the mode of generator/i;
  else if(/Rainy Season Value 1/i.test(column))pattern=/Rainy Season Value 1/i;
  else if(/Rainy Season Value 2/i.test(column))pattern=/Rainy Season Value 2/i;
  else if(/Rainy Season Remark/i.test(column))pattern=/Rainy Season Remark/i;
  else if(/Dry season Value 1/i.test(column))pattern=/Dry Season Value 1/i;
  else if(/Dry season Value 2/i.test(column))pattern=/Dry Season Value 2/i;
  else if(/Dry season Remark/i.test(column))pattern=/Dry Season Remark/i;
  if(/^NDE \(V\)/i.test(column))pattern=/vibration.*\bNDE\s*\(V\)/i;
  else if(/^NDE \(H\)/i.test(column))pattern=/vibration.*\bNDE\s*\(H\)/i;
  else if(/^DE \(V\)/i.test(column))pattern=/vibration.*\bDE\s*\(V\)/i;
  else if(/^DE \(H\)/i.test(column))pattern=/vibration.*\bDE\s*\(H\)/i;
  else if(/sound/i.test(column))pattern=/sound/i;
  else if(/Physical Condition/i.test(column))pattern=/physical/i;
  else if(/Temperature/i.test(column))pattern=/temperature|température/i;
  else if(/Current/i.test(column))pattern=/current|courant/i;
  else if(/power supply|input\/output/i.test(column))pattern=/power supply|input\/output/i;
  else if(/PLC status/i.test(column))pattern=/PLC status/i;
  else if(/Communication status/i.test(column))pattern=/communication/i;
  else if(/Temperature and ventilation/i.test(column))pattern=/temperature|ventilation/i;
  else if(/Cleanliness/i.test(column))pattern=/cleanliness/i;
  else if(/Clean Filters indoor/i.test(column))pattern=/clean filters indoor/i;
  else if(/Clean outdoor coil/i.test(column))pattern=/clean outdoor coil/i;
  else if(/Clean electrical board/i.test(column))pattern=/clean electrical board/i;
  else if(/wiring|corrosion|terminat/i.test(column))pattern=/wiring|corrosion|terminat/i;
  else if(/Clean/i.test(column))pattern=/clean/i;
  else if(/Drain Pipe/i.test(column))pattern=/drain pipe/i;
  else if(/Fan status/i.test(column))pattern=/fan status/i;
  else if(/Opening\/Closing of Damper/i.test(column))pattern=/damper/i;
  else if(/Check cooling/i.test(column))pattern=/cooling|trouble shooting/i;
  else if(/Remote State/i.test(column))pattern=/remote state|trouble shooting/i;
  else if(/Physical condition/i.test(column))pattern=/physical condition|dropping of water/i;
  else if(/Identification of electrical problem/i.test(column))pattern=/identification of electrical problem/i;
  else if(/abnormalities/i.test(column))pattern=/abnormalit|remark/i;
  else if(/Description of activity/i.test(column))pattern=/.*/;
  return pattern?list.findIndex(item=>pattern.test(String(item.label||""))): -1;
}

function pmRegisterTitle(sheet, pageTitles, equipment) {
  const exact=pageTitles?.[`${sheet.sourceSheet}:${sheet.sourcePage}`];
  if(exact && !/^(Supervisor|December|PM|Electrical)$/i.test(exact)) return exact;
  if(String(sheet.sourceSheet).includes("DCS"))return "DCS EQUIPMENTS";
  if(String(sheet.sourceSheet).includes("HVAC"))return "Preventive Manintinance HVAC CIMKO NYUMBA YA AKIBA CEMENT PLANT";
  return equipment?.area||`Area ${sheet.areaCode}`;
}

function pmOrderedRows(rows,pageRows={}) {
  const list=toArr(rows);if(!list.length)return list;
  const first=list[0],order=pageRows?.[`${first.sourceSheet}:${first.sourcePage}`];
  if(!Array.isArray(order))return list;
  const positions=new Map(order.map((tag,index)=>[tag,index]));
  return [...list].sort((a,b)=>(positions.get(a.equipmentTag)??Number.MAX_SAFE_INTEGER)-(positions.get(b.equipmentTag)??Number.MAX_SAFE_INTEGER));
}

function PMRegisterDrawer({ rows, equipments, users, lang, user, pageTitles, pageRows, onClose, onRowsUpdated, showToast }) {
  const en=lang==="en", safeRows=pmOrderedRows(rows,pageRows), safeEquipments=toArr(equipments), safeUsers=toArr(users);
  const [drafts,setDrafts]=useState(safeRows);
  const [dirty,setDirty]=useState(false);
  const [signature,setSignature]=useState("");
  const [technicianId,setTechnicianId]=useState(safeRows.find(row=>row.technicianId)?.technicianId||"");
  const [supervisorId,setSupervisorId]=useState(safeRows.find(row=>row.supervisorId)?.supervisorId||"");
  const [busy,setBusy]=useState(false);
  const template=pmTemplateFor(drafts[0]||safeRows[0]||{});
  const electrical=template.kind==="electrical";
  const columns=electrical?template.columns.filter(column=>column!=="Check the Vibration"):template.columns;
  const registerLines=template.kind==="instrument"?drafts.flatMap(sheet=>(sheet.checklist||[]).map((item,itemIndex)=>({sheet,itemIndex,key:`${sheet.id}-${item.id||itemIndex}`}))):drafts.map(sheet=>({sheet,itemIndex:-1,key:sheet.id}));
  const isManager=["gestionnaire","manager","deputy","assistant"].includes(user?.role);
  const editable=sheet=>user?.role==="technicien"&&sheet.technicianId===user.id&&sheet.status==="en_cours";
  const equipmentFor=sheet=>safeEquipments.find(item=>item.tag===sheet.equipmentTag);
  const saveRows=async()=>{
    const active=drafts.filter(editable);
    if(!active.length){setDirty(false);return drafts;}
    const updates=await Promise.all(active.map(sheet=>Api.put(`/api/pm/${sheet.id}`,{checklist:sheet.checklist,remarks:sheet.remarks||""})));
    const byId=new Map(updates.map(row=>[row.id,row]));
    const next=drafts.map(row=>byId.get(row.id)||row);
    setDrafts(next);setDirty(false);onRowsUpdated(next);return next;
  };
  useEffect(()=>{
    if(!dirty)return undefined;
    const timeout=setTimeout(()=>saveRows().catch(error=>showToast(error.message,"error")),800);
    return()=>clearTimeout(timeout);
  },[dirty,drafts]);
  const setItemValue=(sheetId,index,key,value)=>{
    setDrafts(current=>current.map(sheet=>{
      if(sheet.id!==sheetId)return sheet;
      const checklist=(sheet.checklist||[]).map((item,itemIndex)=>itemIndex===index?{...item,[key]:value,checked:Boolean(String(value||"").trim())}:item);
      if(electrical && index>=0 && /vibration/i.test(String(checklist[index]?.label||"")) && /\b(?:DE|NDE)\s*\(/i.test(String(checklist[index]?.label||""))){
        const generic=checklist.findIndex(item=>/vibration/i.test(item.label)&&!/\b(?:DE|NDE)\s*\(/i.test(item.label));
        if(generic>=0)checklist[generic]={...checklist[generic],checked:checklist.filter(item=>/vibration/i.test(item.label)&&/\b(?:DE|NDE)\s*\(/i.test(item.label)).every(item=>String(item.value||"").trim())};
      }
      return {...sheet,checklist};
    }));setDirty(true);
  };
  const setRemark=(sheetId,value)=>{setDrafts(current=>current.map(sheet=>sheet.id===sheetId?{...sheet,remarks:value}:sheet));setDirty(true);};
  const runGroup=async(rowsToRun,fn,message)=>{
    if(!rowsToRun.length)return;
    setBusy(true);
    try{const results=await Promise.all(rowsToRun.map(fn));const byId=new Map(results.map(row=>[row.id,row]));const next=drafts.map(row=>byId.get(row.id)||row);setDrafts(next);onRowsUpdated(next);showToast(message);}
    catch(error){showToast(error.message,"error");}
    finally{setBusy(false);}
  };
  const approvePlan=()=>runGroup(drafts.filter(row=>row.status==="brouillon"),row=>Api.post(`/api/pm/${row.id}/status`,{status:"approuvee"}),en?"Register plan approved.":"Planification du registre approuvée.");
  const assign=()=>runGroup(drafts.filter(row=>row.status==="approuvee"),row=>Api.post(`/api/pm/${row.id}/assign`,{technicianId,supervisorId}),en?"Register assigned.":"Registre attribué au technicien.");
  const start=()=>runGroup(drafts.filter(row=>row.status==="attribuee"&&row.technicianId===user?.id),row=>Api.post(`/api/pm/${row.id}/status`,{status:"en_cours"}),en?"Register started.":"Registre démarré.");
  const submit=async()=>{
    setBusy(true);
    try{
      const next=await saveRows();
      const active=next.filter(row=>editable(row));
      if(active.some(row=>(row.checklist||[]).some(item=>!item.checked||(item.requiresValue&&!String(item.value||"").trim()))))throw new Error(en?"Complete every inspection cell and required reading before signing.":"Remplissez chaque contrôle et relevé obligatoire avant de signer.");
      const results=await Promise.all(active.map(row=>Api.post(`/api/pm/${row.id}/status`,{status:"soumise",signature})));
      const byId=new Map(results.map(row=>[row.id,row]));const updated=next.map(row=>byId.get(row.id)||row);setDrafts(updated);onRowsUpdated(updated);showToast(en?"Completed register submitted to supervision.":"Registre complété transmis à la supervision.");
    }catch(error){showToast(error.message,"error");}finally{setBusy(false);}
  };
  const approveReport=()=>runGroup(drafts.filter(row=>row.status==="soumise"&&(user?.role==="superviseur"?row.supervisorId===user.id:isManager)),row=>Api.post(`/api/pm/${row.id}/approve`,{signature}),en?"Register approved.":"Registre approuvé.");
  const fieldContent=(sheet,column)=>{
    const eq=equipmentFor(sheet), checklist=sheet.checklist||[];
    if(column.startsWith("Equip")||column.startsWith("Equipment"))return template.kind==="instrument"?`${eq?.sourceTag||sheet.equipmentTag} ${eq?.name||""}`:eq?.sourceTag||sheet.equipmentTag;
    if(column==="Machine")return eq?.name||eq?.sourceTag||sheet.equipmentTag;
    if(column==="Area name")return eq?.sourceTag||eq?.name||"";
    if(column==="Instruction"&&template.kind==="generator")return template.legend;
    if(column==="Maintenance/ Lubrication"||column==="Maintenance/Lubrication")return sheet.frequency||"M";
    if(column==="Column2")return template.kind==="electrical"?eq?.name||"":template.kind==="dcs"?"Inspection PLC Panel Control/DCS":"";
    if(column==="Sub Department")return ({electrique:"Electrical",instrument:"Instrument",mecanique:"Mechanical"}[sheet.dept]||sheet.dept||"");
    if(column==="Status")return checklist[0]?.checkType||"R";
    if(column==="Zone")return sheet.areaCode;
    if(column==="Equipment")return sheet.equipmentTag;
    if(column==="S.No")return drafts.indexOf(sheet)+1;
    if(column==="N0")return eq?.sourceTag||drafts.indexOf(sheet)+1;
    if(column==="Area Code")return sheet.areaCode;
    if(column==="Area Name")return eq?.name||eq?.area||"";
    if(column.startsWith("Areas"))return eq?.area||"";
    if(column.startsWith("Subareas"))return eq?.name||"";
    if(column==="O")return "";
    if(column==="Remark"||column==="Remarks"||column==="Coment")return sheet.remarks||"";
    if(/Maintenance\/ Lubrication/i.test(column))return sheet.frequency||"M";
    const index=pmFieldIndex(sheet,column);
    if(index<0)return "";
    const item=checklist[index];
    if(/abnormalities|Identification of electrical problem/i.test(column))return item.remark||item.value||"";
    return item.value||"";
  };
  const cell=(sheet,column,lineIndex=-1)=>{
    const canEdit=editable(sheet), lineItem=lineIndex>=0?(sheet.checklist||[])[lineIndex]:null;
    if(!electrical&&lineItem){
      if(column.startsWith("Equip")||column.startsWith("Equipment"))return <span>{equipmentFor(sheet)?.sourceTag||sheet.equipmentTag} · {equipmentFor(sheet)?.name||""}</span>;
      if(column==="Maintenance/ Lubrication"||column==="Maintenance/Lubrication")return <span>{lineItem.frequency||sheet.frequency||"M"}</span>;
      if(column==="Column2")return <span>{lineItem.checkType==="S"?"Calibration":""}</span>;
      if(column==="Sub Department")return <span>{sheet.dept||""}</span>;
      if(column==="Status")return <label className="pm-line-status"><span>{lineItem.checkType||"R"}</span><input type="checkbox" checked={!!lineItem.checked} disabled={!canEdit} onChange={event=>{setDrafts(current=>current.map(row=>row.id!==sheet.id?row:{...row,checklist:row.checklist.map((item,index)=>index===lineIndex?{...item,checked:event.target.checked}:item)}));setDirty(true);}}/></label>;
      if(/Description of activity/i.test(column))return <span>{lineItem.label}</span>;
      if(/Instructions/i.test(column))return <span>{lineItem.instruction||""}</span>;
      if(/^Remark$|^Remarks$/i.test(column))return canEdit?<div className="pm-line-remarks">{lineItem.requiresValue&&<input className="pm-cell-input" aria-label="Reading" value={lineItem.value||""} placeholder={lineItem.unit||"Valeur"} onChange={event=>setItemValue(sheet.id,lineIndex,"value",event.target.value)}/>}<input className="pm-cell-input" aria-label="Remark" value={lineItem.remark||""} placeholder={en?"Result / remark":"Résultat / remarque"} onChange={event=>setItemValue(sheet.id,lineIndex,"remark",event.target.value)}/></div>:<span>{lineItem.remark||lineItem.value||""}</span>;
      return <span>{fieldContent(sheet,column)}</span>;
    }
    if((column==="Remark"||column==="Remarks"||column==="Coment")&&canEdit)return <input className="pm-cell-input" aria-label={column} value={sheet.remarks||""} onChange={event=>setRemark(sheet.id,event.target.value)}/>;
    const index=pmFieldIndex(sheet,column);
    if(canEdit&&index>=0){const item=sheet.checklist[index];const isRemark=/abnormalities|Identification of electrical problem/i.test(column);return <input className="pm-cell-input" aria-label={column} value={isRemark?(item.remark||item.value||""):(item.value||"")} placeholder={item.unit||""} onChange={event=>setItemValue(sheet.id,index,isRemark?"remark":"value",event.target.value)}/>;}
    const value=fieldContent(sheet,column);
    return <span>{value||""}</span>;
  };
  const title=pmRegisterTitle(drafts[0]||safeRows[0],pageTitles,equipmentFor(drafts[0]||safeRows[0]));
  const allStatus=drafts.every(row=>row.status==="terminee");
  const closeRegister=()=>{if(dirty)saveRows().then(onClose).catch(error=>showToast(error.message,"error"));else onClose();};
  return <Drawer eyebrow={`${template.code} · ${drafts[0]?.sourceSheet||""} p.${drafts[0]?.sourcePage||"—"}`} title={title} subtitle={`${drafts.length} ${en?"equipment lines":"lignes équipement"} · ${drafts[0]?.dueDate||""}`} onClose={closeRegister}>
    <div className="pm-register-actions no-print">
      {isManager&&drafts.some(row=>row.status==="brouillon")&&<button className="btn primary" disabled={busy} onClick={approvePlan}>{en?"Approve register plan":"Approuver le planning du registre"}</button>}
      {isManager&&drafts.some(row=>row.status==="approuvee")&&<div className="pm-assign-controls"><select value={technicianId} onChange={event=>setTechnicianId(event.target.value)}><option value="">{en?"Select technician":"Choisir technicien"}</option>{safeUsers.filter(person=>person.role==="technicien"&&person.actif&&(!drafts[0]?.dept||person.dept===drafts[0].dept)).map(person=><option key={person.id} value={person.id}>{person.nom}</option>)}</select><select value={supervisorId} onChange={event=>setSupervisorId(event.target.value)}><option value="">{en?"Select supervisor":"Choisir superviseur"}</option>{safeUsers.filter(person=>person.role==="superviseur"&&person.actif&&(!drafts[0]?.dept||person.dept===drafts[0].dept)).map(person=><option key={person.id} value={person.id}>{person.nom}</option>)}</select><button className="btn primary" disabled={busy||!technicianId||!supervisorId} onClick={assign}>{en?"Assign all lines":"Attribuer toutes les lignes"}</button></div>}
      {user?.role==="technicien"&&drafts.some(row=>row.status==="attribuee"&&row.technicianId===user.id)&&<button className="btn primary" disabled={busy} onClick={start}>{en?"Start register":"Démarrer le registre"}</button>}
      {user?.role==="technicien"&&drafts.some(editable)&&<><button className="btn secondary" disabled={busy||!dirty} onClick={()=>saveRows().then(()=>showToast(en?"Register saved.":"Registre enregistré.")).catch(error=>showToast(error.message,"error"))}>{en?"Save now":"Enregistrer maintenant"}</button><SignatureCanvasPad title={en?"Technician signature":"Signature du technicien"} lang={lang} onSave={setSignature}/><button className="btn primary" disabled={busy||!signature} onClick={submit}>{en?"Sign and submit all lines":"Signer et transmettre toutes les lignes"}</button></>}
      {drafts.some(row=>row.status==="soumise"&&(user?.role==="superviseur"?row.supervisorId===user.id:isManager))&&<><SignatureCanvasPad title={en?"Supervisor signature":"Signature du superviseur"} lang={lang} onSave={setSignature}/><button className="btn primary" disabled={busy||!signature} onClick={approveReport}>{en?"Approve completed register":"Approuver le registre complété"}</button></>}
      {allStatus&&<span className="badge ok">{en?"All register lines approved":"Toutes les lignes du registre sont approuvées"}</span>}
      <button className="btn secondary" onClick={()=>printOnly("pm-form")}><Icon name="printer" size={13}/>{en?" Print / Save as PDF":" Imprimer / Enregistrer en PDF"}</button>
      {dirty&&<span className="badge warn">{en?"Saving automatically…":"Enregistrement automatique…"}</span>}
    </div>
    <div className="pm-register-scroll"><table className={`pm-register-table pm-register-${template.kind}`}>
      <PmTableHeader template={template} columns={columns}/>
      <tbody>{registerLines.map(line=><tr key={line.key}>{columns.map((column,index)=><td key={`${line.key}-${index}`}>{cell(line.sheet,column,line.itemIndex)}</td>)}</tr>)}</tbody>
    </table></div>
    {drafts.some(row=>row.status==="terminee")&&<div className="badge ok" style={{marginTop:8}}>{en?"Approved lines":"Lignes approuvées"}: {drafts.filter(row=>row.status==="terminee").length}/{drafts.length}</div>}
    <PrintablePmForm sheets={drafts} equipments={safeEquipments} users={safeUsers} lang={lang} pageTitles={pageTitles} pageRows={pageRows}/>
  </Drawer>;
}

function WorkloadModule({ lang = "fr" }) {
  const en = lang === "en";
  const [rows, setRows] = useState([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const load = () => {
    setBusy(true);
    Api.get("/api/stats/workload")
      .then(data => { setRows(toArr(data)); setError(""); })
      .catch(e => setError(e.message))
      .finally(() => setBusy(false));
  };
  useEffect(() => { load(); }, []);
  const safe = toArr(rows);
  const stateLabel = s => en
    ? ({ overload: "Overloaded", normal: "Balanced", under: "Available" }[s] || s)
    : ({ overload: "Surchargé", normal: "Équilibré", under: "Disponible" }[s] || s);
  const stateStyle = s => s === "overload"
    ? { background: "#FBE9E7", color: COLORS.danger }
    : s === "normal" ? { background: "#FBEFDD", color: COLORS.warn } : { background: "#E4F5EC", color: COLORS.ok };
  const barColor = s => s === "overload" ? COLORS.danger : s === "normal" ? COLORS.warn : COLORS.ok;
  const overloadCount = safe.filter(r => r.state === "overload").length;
  const underCount = safe.filter(r => r.state === "under").length;
  return (
    <div className="module">
      <div className="module-header">
        <div className="module-title-block">
          <div className="title">{en ? "Technician workload" : "Charge des techniciens"}</div>
          <div className="sub">{en ? "Open work orders and estimated hours per technician (40 h weekly capacity)" : "Ordres de travail ouverts et heures estimées par technicien (capacité 40 h par semaine)"}</div>
        </div>
        <div className="module-stats">
          <div className="stat"><div className="stat-num">{safe.length}</div><div className="stat-label">{en ? "Technicians" : "Techniciens"}</div></div>
          <div className="stat"><div className="stat-num" style={{ color: COLORS.danger }}>{overloadCount}</div><div className="stat-label">{stateLabel("overload")}</div></div>
          <div className="stat"><div className="stat-num" style={{ color: COLORS.ok }}>{underCount}</div><div className="stat-label">{stateLabel("under")}</div></div>
        </div>
      </div>
      <div className="toolbar">
        <button className="btn secondary" onClick={load}><Icon name="refresh-cw" size={14} /> {en ? "Refresh" : "Actualiser"}</button>
      </div>
      {error && <div className="auth-error"><Icon name="alert-triangle" size={14} /> {error}</div>}
      {busy ? <div style={{ padding: 20, color: COLORS.muted }}>{en ? "Loading…" : "Chargement…"}</div> : (
        <div className="card-list">
          {safe.length === 0
            ? <div style={{ padding: 20, color: COLORS.muted }}>{en ? "No active technician." : "Aucun technicien actif."}</div>
            : safe.map(row => (
              <div key={row.id} className="zone-card" style={{ cursor: "default" }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
                  <div>
                    <b style={{ color: COLORS.primaire }}>{row.nom}</b>
                    <div style={{ fontSize: 11, color: COLORS.subtle }}>{(row.dept === "electrique" ? (en ? "Electrical" : "Électrique") : row.dept === "mecanique" ? (en ? "Mechanical" : "Mécanique") : (row.dept || "—"))}{row.zone ? ` · ${row.zone}` : ""}</div>
                  </div>
                  <span className="badge" style={stateStyle(row.state)}>{stateLabel(row.state)}</span>
                </div>
                <div style={{ display: "flex", gap: 16, flexWrap: "wrap", marginTop: 10, fontSize: 12 }}>
                  <span>{en ? "Open WOs" : "OT ouverts"} : <b>{row.openOts}</b></span>
                  <span>{en ? "Critical" : "Critiques"} : <b>{row.critical}</b></span>
                  <span>{en ? "Estimated hours" : "Heures estimées"} : <b>{row.hours} h / {row.capacity} h</b></span>
                  <span><b>{row.percent}%</b></span>
                </div>
                <div style={{ height: 8, background: "#EEF2F4", borderRadius: 6, marginTop: 8, overflow: "hidden" }}>
                  <div style={{ height: "100%", width: `${Math.min(100, Math.max(0, row.percent))}%`, background: barColor(row.state) }} />
                </div>
              </div>
            ))}
        </div>
      )}
    </div>
  );
}

function PMModule({ user, users, equipments, lang = "fr", showToast = () => {} }) {
  const en = lang === "en";
  const [month, setMonth] = useState(new Date().toISOString().slice(0,7));
  const [sheets, setSheets] = useState([]);
  const [selected, setSelected] = useState(null);
  const [pageTitles, setPageTitles] = useState({});
  const [pageRows, setPageRows] = useState({});
  const [busy, setBusy] = useState(false);
  const [equipmentFilter, setEquipmentFilter] = useState("");
  const [areaFilter, setAreaFilter] = useState("");
  const [disciplineFilter, setDisciplineFilter] = useState("");
  const [viewMode] = useState("registers");
  const isManager = ["gestionnaire","manager","deputy","assistant"].includes(user?.role) && (user?.role === "gestionnaire" || user?.permissions?.includes("plan_edit"));
  const safeUsers = toArr(users);
  const safeEquipments = toArr(equipments);
  const equipmentByTag = useMemo(() => new Map(safeEquipments.map(item => [item.tag,item])), [safeEquipments]);
  const fetchSheets = async () => {
    setBusy(true);
    try {
      // Opening the PM tab must only read saved sheets. Generation stays an explicit action
      // so a large monthly import or a slow database cannot make the whole page fail to load.
      const result=await Api.get(`/api/pm?month=${encodeURIComponent(month)}`);
      setSheets(toArr(result));
    } catch(error) { showToast(error.message,"error"); }
    finally { setBusy(false); }
  };
  useEffect(()=>{fetchSheets();setSelected(null);},[month]);
  useEffect(()=>{
    fetch("/assets/source-registers/pm-page-titles.json").then(response=>response.ok?response.json():{}).then(setPageTitles).catch(()=>{});
    fetch("/assets/source-registers/pm-page-rows.json").then(response=>response.ok?response.json():{}).then(setPageRows).catch(()=>{});
  },[]);
  const normalizeArea=value=>{const numeric=Number.parseInt(String(value||""),10);return Number.isFinite(numeric)?String(Math.floor(numeric/100)*100).padStart(3,"0"):String(value||"");};
  const disciplines=[...new Set(safeEquipments.map(item=>item.discipline||item.subdept).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
  const filtered = sheets.filter(sheet => {
    const equipment=equipmentByTag.get(sheet.equipmentTag);
    return (!areaFilter || normalizeArea(sheet.areaCode) === areaFilter)
      && (!equipmentFilter || `${sheet.equipmentTag} ${equipment?.name||""} ${sheet.areaCode}`.toLowerCase().includes(equipmentFilter.toLowerCase()))
      && (!disciplineFilter || (equipment?.discipline||equipment?.subdept)===disciplineFilter);
  });
  const registerGroups = (()=>{
    const map=new Map();
    for(const sheet of filtered){
      const key=sheet.sourceSheet&&sheet.sourcePage?`${sheet.sourceSheet}:${sheet.sourcePage}`:`equipment:${sheet.equipmentTag}`;
      if(!map.has(key))map.set(key,{key,sheets:[]});map.get(key).sheets.push(sheet);
    }
    return [...map.values()];
  })();
  const selectedGroup = selected ? sheets.filter(sheet=>sheet.sourceSheet===selected.sourceSheet&&sheet.sourcePage===selected.sourcePage&&sheet.dueDate===selected.dueDate&&(selected.sourceSheet&&selected.sourcePage?true:sheet.equipmentTag===selected.equipmentTag)) : [];
  const updateRegisterRows = updated => {
    const byId=new Map(updated.map(row=>[row.id,row]));
    setSheets(rows=>rows.map(row=>byId.get(row.id)||row));
    setSelected(row=>row?byId.get(row.id)||row:null);
  };
  const generate = async () => {
    setBusy(true);
    try{const result=await Api.post("/api/pm/generate",{month});setSheets(toArr(result.sheets));showToast(en?`Source registers ready: ${result.created} new lines, ${result.refreshed||0} refreshed drafts.`:`Registres prêts : ${result.created} nouvelles lignes, ${result.refreshed||0} brouillons actualisés.`);}
    catch(error){showToast(error.message,"error");}finally{setBusy(false);}
  };
  const exportCsv = () => {
    try { exportPmWorkbook(filtered,equipments,month,lang,pageTitles,pageRows); }
    catch(error) { showToast(error.message,"error"); }
  };
  const areas=[...new Set([...sheets.map(sheet=>normalizeArea(sheet.areaCode)),...safeEquipments.map(item=>normalizeArea(item.zoneId))].filter(Boolean))].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));
  const dayLabels=en?["M","T","W","T","F","S"]:["L","M","M","J","V","S"];
  const planningSlots=Array.from({length:24},(_,index)=>({index,week:Math.floor(index/6)+1,day:dayLabels[index%6]}));
  const planningSlotsFor=sheet=>{const source=Array.isArray(sheet.plannedSlots)?sheet.plannedSlots:[];if(source.length)return source;const value=sheet.plannedDate||(sheet.status==="brouillon"?"":sheet.dueDate);if(!value)return [];const day=Number(String(value).slice(8,10)),weekday=new Date(`${value}T00:00:00Z`).getUTCDay();if(!Number.isFinite(day)||day<1||weekday===0)return [];return [Math.min(3,Math.floor((day-1)/7))*6+weekday-1];};
  const planningRows=[...filtered].sort((a,b)=>String(a.areaCode).localeCompare(String(b.areaCode),undefined,{numeric:true})||String(a.sourceSheet).localeCompare(String(b.sourceSheet))||String(a.equipmentTag).localeCompare(String(b.equipmentTag),undefined,{numeric:true}));
  async function updateScheduleDate(sheet,plannedDate){
    if(!plannedDate||plannedDate===sheet.plannedDate)return;
    try{const updated=await Api.put(`/api/pm/${sheet.id}/schedule`,{plannedDate});setSheets(rows=>rows.map(row=>row.id===updated.id?updated:row));showToast(en?"Planned date updated.":"Date prévue mise à jour.");}
    catch(error){showToast(error.message,"error");fetchSheets();}
  }
  const pmStatusLabel = status => ({brouillon:en?"Draft":"Brouillon",approuvee:en?"Schedule approved":"Planning approuvé",attribuee:en?"Assigned":"Attribuée",en_cours:en?"In progress":"En cours",soumise:en?"Submitted":"Soumise",terminee:en?"Approved / closed":"Approuvée / terminée",annulee:en?"Cancelled":"Annulée"}[status] || status);
  return <div className="module">
    <div className="module-header"><div className="module-title-block"><div className="title">{en?"Monthly preventive maintenance":"Maintenance préventive mensuelle"}</div><div className="sub">{en?"Equipment plan, source-specific PM forms, signatures and export":"Planning par équipement, fiches PM des registres sources, signatures et export"}</div></div><div style={{display:"flex",gap:8,flexWrap:"wrap"}}><input aria-label={en?"Planning month":"Mois du planning"} type="month" value={month} onChange={event=>setMonth(event.target.value)}/><button className="btn secondary" onClick={exportCsv}>{en?"Export Excel workbook":"Exporter le classeur Excel"}</button><button className="btn secondary" disabled={!selected} onClick={()=>printOnly("pm-form")}>{en?"Print selected form / PDF":"Imprimer la fiche ouverte / PDF"}</button>{isManager&&<button className="btn primary" onClick={generate} disabled={busy}>{busy?(en?"Loading…":"Chargement…"):(en?"Generate month":"Générer le mois")}</button>}</div></div>
    <div className="toolbar"><div className="search"><Icon name="search" size={14}/><input placeholder={en?"Equipment, tag or area":"Équipement, tag ou zone"} value={equipmentFilter} onChange={event=>setEquipmentFilter(event.target.value)}/></div><select value={areaFilter} onChange={event=>setAreaFilter(event.target.value)}><option value="">{en?"All parent areas":"Toutes les zones mères"}</option>{areas.map(area=><option key={area} value={area}>{area}</option>)}</select><select value={disciplineFilter} onChange={event=>setDisciplineFilter(event.target.value)}><option value="">{en?"All disciplines":"Toutes les disciplines"}</option>{disciplines.map(discipline=><option key={discipline} value={discipline}>{discipline}</option>)}</select><span className="badge info">{filtered.length} {en?"equipment lines":"lignes équipement"}</span></div>
    {viewMode==="registers"&&<div className="table-wrap"><table><thead><tr><th>{en?"Source document / form":"Document source / formulaire"}</th><th>{en?"Parent area":"Zone mère"}</th><th>{en?"Due date":"Échéance"}</th><th>{en?"Equipment lines":"Lignes équipement"}</th><th>{en?"Progress":"Avancement"}</th><th/></tr></thead><tbody>{registerGroups.map(group=>{const first=group.sheets[0];const complete=group.sheets.filter(row=>row.status==="terminee").length;const submitted=group.sheets.filter(row=>row.status==="soumise").length;const title=pmRegisterTitle(first,pageTitles,equipmentByTag.get(first.equipmentTag));return <tr key={group.key}><td><b>{title}</b><small className="mono" style={{display:"block",color:COLORS.subtle}}>{first.sourceSheet}{first.sourcePage?` · p.${first.sourcePage}`:""}</small></td><td>{first.areaCode}</td><td>{first.dueDate}</td><td>{group.sheets.length}</td><td><span className={`badge ${complete===group.sheets.length?"ok":submitted?"warn":"info"}`}>{complete===group.sheets.length?pmStatusLabel("terminee"):submitted?`${submitted}/${group.sheets.length} ${pmStatusLabel("soumise")}`:pmStatusLabel(first.status)}</span></td><td><button className="btn secondary tiny" onClick={()=>setSelected(first)}>{en?"Open register":"Ouvrir le registre"}</button></td></tr>;})}</tbody></table>{!registerGroups.length&&<div style={{padding:20,color:COLORS.muted}}>{en?"No source registers for this month. Generate the monthly plan.":"Aucun registre source pour ce mois. Générez le planning mensuel."}</div>}</div>}
    {selected&&selectedGroup.length>0&&<PMRegisterDrawer key={`${selected.sourceSheet}:${selected.sourcePage}:${selected.dueDate}`} rows={selectedGroup} equipments={equipments} users={safeUsers} lang={lang} user={user} pageTitles={pageTitles} pageRows={pageRows} onClose={()=>setSelected(null)} onRowsUpdated={updateRegisterRows} showToast={showToast}/>}
  </div>;
}

function MapModule({ equipments, ots, onSelectEquip, lang = "fr" }) {
  const t = I18N[lang] || I18N.fr;
  const [selected, setSelected] = useState(null);
  const safeEquips = toArr(equipments);
  const safeOts = toArr(ots);
  const zoneCode = value => String(value || "").replace(/^z/i, "").trim();
  const parentCode = value => {
    const code = zoneCode(value);
    const numeric = Number.parseInt(code, 10);
    return Number.isFinite(numeric) ? String(Math.floor(numeric / 100) * 100) : code;
  };
  const groups = [...new Set(safeEquips.map(e => parentCode(e.zoneId)).filter(Boolean))]
    .sort((a,b) => a.localeCompare(b, undefined, { numeric:true }))
    .map(code => {
      const list = safeEquips.filter(e => parentCode(e.zoneId) === code);
      const subzones = [...new Set(list.map(e => zoneCode(e.zoneId)))].sort((a,b) => a.localeCompare(b, undefined, { numeric:true }));
      const openTags = new Set(safeOts.filter(o => o.status !== "cloture" && o.status !== "termine").map(o => o.equipmentTag || o.tag));
      return { code, list, subzones, alert:list.some(e => openTags.has(e.tag)), areaCount:subzones.length };
    });
  return (
    <div className="module">
      <div className="module-header"><div className="module-title-block"><div className="title">{t.map}</div><div className="sub">{lang === "en" ? "Plant areas grouped by the hundred-zone code" : "Zones d'usine regroupées par secteur de centaines"}</div></div></div>
      {groups.length === 0 ? <div className="chart-card" style={{marginTop:16}}>{lang === "en" ? "No equipment has an Area/zone code yet." : "Aucun équipement n'a encore de code de zone."}</div> :
        <div className="card-list" style={{marginTop:18}}>{groups.map(group => (
          <button key={group.code} className={`zone-card ${group.alert ? "alert" : ""}`} style={{textAlign:"left",minHeight:126}} onClick={()=>setSelected(group)}>
            <div className="mono" style={{fontSize:12,color:COLORS.subtle}}>{lang === "en" ? "AREA" : "ZONE"} {group.code}</div>
            <div style={{fontWeight:800,fontSize:24,color:COLORS.primaire,margin:"5px 0"}}>{group.list.length}</div>
            <div style={{fontSize:11,color:COLORS.muted}}>{lang === "en" ? "equipment" : "équipements"} · {group.areaCount} {lang === "en" ? "sub-areas" : "sous-zones"}</div>
            <div style={{fontSize:10,color:COLORS.subtle,marginTop:6}}>{group.subzones.slice(0,8).join(" · ")}{group.subzones.length>8?" …":""}</div>
            {group.alert && <span className="badge danger" style={{marginTop:7}}>{lang === "en" ? "Open WO" : "OT ouvert"}</span>}
          </button>
        ))}</div>}
      {selected && <Drawer eyebrow={`${lang === "en" ? "Area" : "Zone"} ${selected.code}`} title={`${selected.list.length} ${lang === "en" ? "equipment" : "équipements"}`} onClose={()=>setSelected(null)}>
        <div style={{display:"flex",flexDirection:"column",gap:12,marginTop:10}}>
          {selected.subzones.map(subzone => {
            const list=selected.list.filter(e=>zoneCode(e.zoneId)===subzone);
            return <section key={subzone} style={{border:"1px solid #E3E8EC",borderRadius:9,padding:9}}>
              <b style={{display:"block",marginBottom:7}}>{lang === "en" ? "Sub-area" : "Sous-zone"} {subzone} · {list.length}</b>
              <div style={{display:"grid",gap:5}}>{list.map(e=><button key={e.id} className="btn secondary" style={{justifyContent:"space-between",textAlign:"left"}} onClick={()=>{onSelectEquip(e);setSelected(null);}}>
                <span><b>{e.name}</b><small className="mono" style={{display:"block",color:COLORS.subtle}}>{e.tag}</small></span><Icon name="chevron-right" size={14}/>
              </button>)}</div>
            </section>;
          })}
        </div>
      </Drawer>}
    </div>
  );
}

// =====================================================================
// 11) Module Dashboard (Calculs Réactifs en temps réel)
// =====================================================================
// Calcul des indicateurs à partir des données réelles (OT, équipements, stock)
function computeDashboardStats(ots, equipments, parts, lang) {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const isFailure = (o) => ["correctif", "curatif", "urgent"].includes(o.type);
  const open = ots.filter(o => o.status !== "cloture");
  const closed = ots.filter(o => o.status === "cloture");
  const overdue = open.filter(o => o.dueDate && new Date(o.dueDate) < today);
  const failures = ots.filter(isFailure);

  const monthKey = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
  const thisMonth = monthKey(new Date());
  const closedThisMonth = closed.filter(o => o.closedAt && monthKey(new Date(o.closedAt)) === thisMonth).length;

  // MTTR : durée moyenne (heures) des interventions correctives clôturées dont la durée a été saisie
  const repaired = closed.filter(o => isFailure(o) && Number(o.durationMinutes) > 0);
  const mttr = repaired.length ? repaired.reduce((a, o) => a + Number(o.durationMinutes), 0) / repaired.length / 60 : null;

  // MTBF : intervalle moyen (heures) entre deux pannes successives d'un même équipement
  const perEquip = {};
  failures.forEach(o => { (perEquip[o.equipmentTag] = perEquip[o.equipmentTag] || []).push(new Date(o.createdOn).getTime()); });
  const gaps = [];
  Object.values(perEquip).forEach(list => {
    list.sort((a, b) => a - b);
    for (let i = 1; i < list.length; i++) gaps.push((list[i] - list[i - 1]) / 36e5);
  });
  const mtbf = gaps.length ? gaps.reduce((a, g) => a + g, 0) / gaps.length : null;

  const inServiceRate = equipments.length > 0
    ? (equipments.filter(e => e.status === "en_service").length / equipments.length) * 100
    : null;

  const failureRate = ots.length ? (failures.length / ots.length) * 100 : null;

  // Réalisation du préventif : OT préventifs échus déjà clôturés
  const duePrev = ots.filter(o => o.type === "preventif" && o.dueDate && new Date(o.dueDate) <= today);
  const preventiveRate = duePrev.length ? (duePrev.filter(o => o.status === "cloture").length / duePrev.length) * 100 : null;

  // 6 derniers mois : OT créés / clôturés
  const monthly = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(today.getFullYear(), today.getMonth() - i, 1);
    const key = monthKey(d);
    monthly.push({
      m: d.toLocaleDateString(lang === "en" ? "en-GB" : "fr-FR", { month: "short" }),
      created: ots.filter(o => o.createdOn && monthKey(new Date(o.createdOn)) === key).length,
      closed: closed.filter(o => o.closedAt && monthKey(new Date(o.closedAt)) === key).length,
    });
  }

  const byType = Object.entries(ots.reduce((acc, o) => { acc[o.type] = (acc[o.type] || 0) + 1; return acc; }, {}))
    .map(([type, total]) => ({ type, total })).sort((a, b) => b.total - a.total);

  const stageOrder = ["demande", "validation", "planification", "assignation", "execution", "attente_pieces", "controle", "cloture"];
  const byStage = stageOrder.map(st => ({ stage: st, total: ots.filter(o => o.status === st).length }));

  // Pareto des pannes par équipement
  const failCount = {};
  failures.forEach(o => { failCount[o.equipmentTag] = failCount[o.equipmentTag] || { tag: o.equipmentTag, name: o.equipmentName, count: 0 }; failCount[o.equipmentTag].count++; });
  const ranked = Object.values(failCount).sort((a, b) => b.count - a.count).slice(0, 8);
  const rankedTotal = Object.values(failCount).reduce((a, x) => a + x.count, 0);
  let cum = 0;
  const pareto = ranked.map(x => { cum += x.count; return { ...x, label: x.tag, cumPct: Math.round((cum / rankedTotal) * 100) }; });

  // Causes racines saisies dans les rapports 5 Pourquoi
  const causeCount = {};
  closed.filter(isFailure).forEach(o => {
    const c = String(o.rca?.cause || "").trim();
    if (c) { const k = c.toLowerCase(); causeCount[k] = causeCount[k] || { cause: c, count: 0 }; causeCount[k].count++; }
  });
  const causes = Object.values(causeCount).sort((a, b) => b.count - a.count).slice(0, 6);

  return {
    total: ots.length, open: open.length, overdue: overdue.length, closedThisMonth,
    mttr, mtbf, inServiceRate, failureRate, preventiveRate,
    monthly, byType, byStage, pareto, causes,
    equipTotal: equipments.length,
    equipDown: equipments.filter(e => e.status && e.status !== "en_service").length,
    lowStock: parts.filter(p => Number(p.qty) <= Number(p.threshold)).length,
    partsTotal: parts.length,
  };
}

function EmptyChart({ lang }) {
  return <div style={{ height: 160, display: "flex", alignItems: "center", justifyContent: "center", textAlign: "center", color: "#93A2AF", fontSize: 12.5, padding: 12 }}>
    {lang === "en" ? "No data yet — figures appear as work orders are recorded." : "Pas encore de données — les graphiques se remplissent au fil des OT enregistrés."}
  </div>;
}

function escapeXml(value) {
  return String(value ?? "").replace(/[<>&\"]/g, c => ({"<":"&lt;",">":"&gt;","&":"&amp;",'"':"&quot;"}[c]));
}

async function chartSvgToPng(svgNode) {
  const svg = svgNode.cloneNode(true);
  const rect = svgNode.getBoundingClientRect();
  const width = Math.max(640, Math.ceil(rect.width || 640));
  const height = Math.max(300, Math.ceil(rect.height || 300));
  svg.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  svg.setAttribute("width", width);
  svg.setAttribute("height", height);
  const source = new XMLSerializer().serializeToString(svg);
  const url = URL.createObjectURL(new Blob([source], { type: "image/svg+xml;charset=utf-8" }));
  try {
    const image = await new Promise((resolve, reject) => {
      const img = new Image(); img.onload = () => resolve(img); img.onerror = reject; img.src = url;
    });
    const canvas = document.createElement("canvas"); canvas.width = width * 2; canvas.height = height * 2;
    const ctx = canvas.getContext("2d"); ctx.scale(2, 2); ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, width, height); ctx.drawImage(image, 0, 0, width, height);
    return { data: canvas.toDataURL("image/png").split(",")[1], width: canvas.width, height: canvas.height };
  } finally { URL.revokeObjectURL(url); }
}

async function exportDashboardWorkbook(lang, kpis) {
  if (!window.JSZip) throw new Error(lang === "en" ? "Excel export library is unavailable." : "La bibliothèque d'export Excel est indisponible.");
  const zip = new window.JSZip();
  const charts = [...document.querySelectorAll("[data-dashboard-chart]")];
  const images = [];
  for (const [index, card] of charts.entries()) {
    const svg = card.querySelector("svg.recharts-surface");
    const title = card.querySelector(".chart-title")?.textContent?.trim() || `Chart ${index + 1}`;
    if (!svg) { images.push({ title, png: null }); continue; }
    try { images.push({ title, png: await chartSvgToPng(svg) }); }
    catch (error) { console.warn("Chart image skipped", title, error); images.push({ title, png: null }); }
  }
  const monthlyHeaders = lang === "en"
    ? ["Month", "Power consumption (MW)", "Power factor (no target)", "Spare consumption (USD)", "Clinker production (tonnes)", "Spare consumption (USD / CLICKER)", "Derived spare cost (USD / tonne clinker)", "Plant availability (%)", "Preventive planned", "Preventive completed", "Preventive completion (%)", "Minor injury", "Serious injury", "Fatality", "Notes"]
    : ["Mois", "Consommation électrique (MW)", "Facteur de puissance (sans cible)", "Consommation de pièces (USD)", "Production clinker (tonnes)", "Consommation pièces (USD / CLICKER)", "Coût pièces calculé (USD / tonne clinker)", "Disponibilité usine (%)", "Préventifs planifiés", "Préventifs réalisés", "Préventif réalisé (%)", "Blessure mineure", "Blessure grave", "Décès", "Notes"];
  const monthlyRows = [monthlyHeaders, ...kpis.map(row => [row.month, row.powerConsumptionMW, row.powerFactor, row.spareConsumption, row.clinkerProductionTonnes, row.spareConsumptionPerClicker, row.spareCostPerClinker, row.plantAvailability, row.preventivePlanned, row.preventiveCompleted, row.preventivePMRate, row.minorInjury, row.seriousInjury, row.fatality, row.notes || ""])];
  const colName = n => { let s=""; for(n++;n;n=Math.floor((n-1)/26)) s=String.fromCharCode((n-1)%26+65)+s; return s; };
  const cell = (address, value, style=0) => {
    const safe = escapeXml(value);
    if (typeof value === "number" && Number.isFinite(value)) return `<c r="${address}"${style?` s="${style}"`:""}><v>${value}</v></c>`;
    return `<c r="${address}" t="inlineStr"${style?` s="${style}"`:""}><is><t xml:space="preserve">${safe}</t></is></c>`;
  };
  const dataSheet = monthlyRows.map((row, ri) => `<row r="${ri+1}">${row.map((value, ci)=>cell(`${colName(ci)}${ri+1}`,value,ri===0?1:0)).join("")}</row>`).join("");
  zip.file("xl/worksheets/sheet2.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"/></sheetViews><sheetFormatPr defaultRowHeight="18"/><cols><col min="1" max="1" width="14" customWidth="1"/><col min="2" max="15" width="24" customWidth="1"/></cols><sheetData>${dataSheet}</sheetData><autoFilter ref="A1:O${monthlyRows.length}"/></worksheet>`);

  const dashboardCellRows = new Map();
  const putDashboardCell = (row, xml) => dashboardCellRows.set(row, [...(dashboardCellRows.get(row) || []), xml]);
  putDashboardCell(1, cell("A1",lang === "en" ? "CIMKO · MAINTENANCE DASHBOARD" : "CIMKO · TABLEAU DE BORD MAINTENANCE",2));
  putDashboardCell(2, cell("A2",lang === "en" ? `Exported ${new Date().toLocaleString("en-GB")}` : `Exporté le ${new Date().toLocaleString("fr-FR")}`));
  const drawingAnchors = [], drawingRels = [];
  let imageId = 0;
  images.forEach((item, i) => {
    const col = (i % 2) * 10;
    const top = 3 + Math.floor(i / 2) * 18;
    putDashboardCell(top, cell(`${colName(col)}${top}`,item.title,1));
    if (!item.png) return;
    imageId++;
    const fromRow = top, toRow = top + 16, toCol = col + 9;
    zip.file(`xl/media/image${imageId}.png`, item.png.data, { base64: true });
    drawingRels.push(`<Relationship Id="rId${imageId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/image${imageId}.png"/>`);
    drawingAnchors.push(`<xdr:twoCellAnchor editAs="oneCell"><xdr:from><xdr:col>${col}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${fromRow}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:to><xdr:col>${toCol}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${toRow}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to><xdr:pic><xdr:nvPicPr><xdr:cNvPr id="${imageId}" name="${escapeXml(item.title)}"/><xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr><xdr:blipFill><a:blip r:embed="rId${imageId}"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill><xdr:spPr><a:xfrm/><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:twoCellAnchor>`);
  });
  const dashboardRows = [...dashboardCellRows.entries()].sort((a,b)=>a[0]-b[0]).map(([row,cells])=>`<row r="${row}"${row===1?' ht="28" customHeight="1"':''}>${cells.join("")}</row>`);
  zip.file("xl/worksheets/sheet1.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetViews><sheetView showGridLines="0" workbookViewId="0"/></sheetViews><sheetFormatPr defaultRowHeight="18"/><cols><col min="1" max="20" width="12" customWidth="1"/></cols><sheetData>${dashboardRows.join("")}</sheetData><drawing r:id="rId1"/></worksheet>`);
  zip.file("xl/worksheets/_rels/sheet1.xml.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing1.xml"/></Relationships>`);
  zip.file("xl/drawings/drawing1.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">${drawingAnchors.join("")}</xdr:wsDr>`);
  zip.file("xl/drawings/_rels/drawing1.xml.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${drawingRels.join("")}</Relationships>`);
  zip.file("xl/styles.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0E3A5C"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`);
  zip.file("xl/workbook.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Dashboard" sheetId="1" r:id="rId1"/><sheet name="KPI Data" sheetId="2" r:id="rId2"/></sheets></workbook>`);
  zip.file("xl/_rels/workbook.xml.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`);
  zip.file("_rels/.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
  zip.file("[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/></Types>`);
  const blob = await zip.generateAsync({ type: "blob", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", compression: "DEFLATE" });
  const url = URL.createObjectURL(blob); const a = document.createElement("a"); a.href = url; a.download = `dashboard-maintenance-${new Date().toISOString().slice(0,10)}.xlsx`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 2500);
}

function DashboardModule({ ots, equipments, parts, user, showToast = () => {}, lang = "fr" }) {
  const t = I18N[lang] || I18N.fr;
  const en = lang === "en";
  const stats = useMemo(
    () => computeDashboardStats(toArr(ots).filter(Boolean), toArr(equipments).filter(Boolean), toArr(parts).filter(Boolean), lang),
    [ots, equipments, parts, lang]
  );
  const fmt = (v, digits = 1) => (v === null || v === undefined || Number.isNaN(v) ? null : Number(v).toFixed(digits));
  const typeLabel = (k) => t["type_" + k] || k;
  const stageLabel = (k) => t["st_" + k] || k;
  const noData = stats.total === 0;
  const canViewStock = !!user?.allowedModules?.includes("stock");
  const canEditKpis = !!user?.permissions?.includes("kpi_edit");
  const [monthlyKpis, setMonthlyKpis] = useState([]);
  const [kpiMonth, setKpiMonth] = useState(new Date().toISOString().slice(0,7));
  const [kpiBusy, setKpiBusy] = useState(false);
  const emptyKpiForm = { powerConsumptionMW:"", powerFactor:"", spareConsumption:"", spareConsumptionPerClicker:"", clinkerProductionTonnes:"", plantAvailability:"", minorInjury:"", seriousInjury:"", fatality:"", notes:"" };
  const [kpiForm, setKpiForm] = useState(emptyKpiForm);
  useEffect(() => { Api.get("/api/kpis/monthly").then(rows => setMonthlyKpis(toArr(rows))).catch(error => console.error("Monthly KPIs:", error)); }, []);
  useEffect(() => {
    const existing = monthlyKpis.find(row => row.month === kpiMonth);
    setKpiForm(existing ? { powerConsumptionMW:existing.powerConsumptionMW ?? "", powerFactor:existing.powerFactor ?? "", spareConsumption:existing.spareConsumption ?? "", spareConsumptionPerClicker:existing.spareConsumptionPerClicker ?? "", clinkerProductionTonnes:existing.clinkerProductionTonnes ?? "", plantAvailability:existing.plantAvailability ?? "", minorInjury:existing.minorInjury ?? "", seriousInjury:existing.seriousInjury ?? "", fatality:existing.fatality ?? "", notes:existing.notes||"" } : emptyKpiForm);
  }, [monthlyKpis, kpiMonth]);
  const saveMonthlyKpi = async (event) => {
    event.preventDefault(); setKpiBusy(true);
    try {
      const saved = await Api.put(`/api/kpis/monthly/${kpiMonth}`, kpiForm);
      setMonthlyKpis(previous => [...previous.filter(row => row.month !== saved.month), saved].sort((a,b)=>a.month.localeCompare(b.month)));
      showToast(lang === "en" ? "Monthly KPIs saved." : "KPI mensuels enregistrés.");
    } catch (error) { showToast(error.message, "error"); }
    finally { setKpiBusy(false); }
  };
  const kpiChartData = monthlyKpis.map(row => ({ ...row, monthLabel: new Date(`${row.month}-01T00:00:00`).toLocaleDateString(lang === "en" ? "en-GB" : "fr-FR", { month:"short", year:"2-digit" }) }));
  const selectedKpi = monthlyKpis.find(row => row.month === kpiMonth) || {};
  const targetMetrics = [
    { label: en ? "Power consumption" : "Consommation électrique", value:selectedKpi.powerConsumptionMW, unit:"MW", target:"≤ 15 MW", pass:v=>v<=15, delta:v=>v-15 },
    { label: en ? "Power factor" : "Facteur de puissance", value:selectedKpi.powerFactor, unit:"", target:en?"No target":"Pas de cible", pass:()=>null },
    { label: en ? "Spare consumption / CLICKER" : "Consommation pièces / CLICKER", value:selectedKpi.spareConsumptionPerClicker, unit:"USD/CLICKER", target:"≤ 0.15 USD/CLICKER", pass:v=>v<=0.15, delta:v=>v-0.15 },
    { label: en ? "Plant availability" : "Disponibilité usine", value:selectedKpi.plantAvailability, unit:"%", target:"≥ 95%", pass:v=>v>=95, delta:v=>v-95 },
    { label: en ? "Preventive maintenance" : "Maintenance préventive", value:selectedKpi.preventivePMRate, unit:"%", target:"≥ 85%", pass:v=>v>=85, delta:v=>v-85 },
    { label: en ? "Minor injuries" : "Blessures mineures", value:selectedKpi.minorInjury, unit:"", target:"< 2", pass:v=>v<2, delta:v=>v-2 },
    { label: en ? "Serious injuries" : "Blessures graves", value:selectedKpi.seriousInjury, unit:"", target:"< 1", pass:v=>v<1, delta:v=>v-1 },
    { label: en ? "Fatalities" : "Décès", value:selectedKpi.fatality, unit:"", target:"= 0", pass:v=>v===0, delta:v=>v },
  ];
  const exportDashboard = async () => {
    try { await exportDashboardWorkbook(lang, kpiChartData); }
    catch (error) { showToast((lang === "en" ? "Excel export failed: " : "Export Excel impossible : ") + error.message, "error"); }
  };

  return (
    <div className="module dashboard-module">
      <div className="module-header" style={{ marginBottom: 20 }}>
        <div className="module-title-block">
          <div className="title">{t.dashTitle}</div>
          <div className="sub">{t.dashSub} · « {t.motto} »</div>
        </div>
        <div style={{display:"flex",alignItems:"center",gap:10,flexWrap:"wrap"}}>
          <div className="module-stats">
            <div className="stat"><div className="stat-num">{stats.open}</div><div className="stat-label">{t.activeOts}</div></div>
            <div className="stat"><div className={"stat-num " + (stats.overdue > 0 ? "danger" : "ok")}>{stats.overdue}</div><div className="stat-label">{t.overdue}</div></div>
          </div>
          <button className="btn secondary" onClick={exportDashboard}><Icon name="download" size={14}/>{en?"Export dashboard to Excel":"Exporter le Dashboard en Excel"}</button>
        </div>
      </div>

      {user?.role === "superviseur" && <div className="dashboard-readonly-note" role="status">{en?"Supervisor dashboard — view only":"Tableau de bord superviseur — consultation uniquement"}</div>}

      {noData && (
        <div style={{ background: "#E4F5FB", color: "#175582", border: "1px solid #BFE3F2", borderRadius: 10, padding: "12px 14px", marginBottom: 16, fontSize: 13 }}>
          {en
            ? "No data recorded yet. Add equipment, then create work orders: every indicator below is calculated automatically from your real data."
            : "Aucune donnée enregistrée pour l'instant. Ajoutez vos équipements puis créez des ordres de travail : tous les indicateurs ci-dessous se calculent automatiquement à partir de vos données réelles."}
        </div>
      )}

      <div className="kpi-grid">
        <KPI icon="clipboard-list" label={en ? "Work orders (total)" : "OT enregistrés"} value={stats.total} />
        <KPI icon="check-circle" label={en ? "Closed this month" : "Clôturés ce mois"} value={stats.closedThisMonth} />
        <KPI icon="alert-triangle" label={t.failureRate} value={fmt(stats.failureRate)} unit="%" />
        <KPI icon="clock" label={t.mttr} value={fmt(stats.mttr)} unit="h" />
        <KPI icon="activity" label={t.mtbf} value={fmt(stats.mtbf, 0)} unit="h" />
        <KPI icon="shield-check" label={en ? "Equipment in service" : "Parc actuellement en service"} value={fmt(stats.inServiceRate, 1)} unit="%" />
        <KPI icon="calendar" label={en ? "Preventive done" : "Préventif réalisé"} value={fmt(stats.preventiveRate, 0)} unit="%" />
        <KPI icon="package" label={en ? "Machines stopped / in repair" : "Machines à l'arrêt / en réparation"} value={stats.equipDown} />
        {canViewStock && <KPI icon="boxes" label={en ? "Parts below threshold" : "Pièces sous le seuil"} value={stats.lowStock} />}
      </div>
      <div style={{ fontSize: 11, color: "#93A2AF", margin: "-6px 2px 18px" }}>
        {en
          ? "MTTR: recorded repair duration · MTBF: interval between recorded failures of the same machine · In-service rate: equipment currently marked in service · \"—\" means not enough data yet."
            : "MTTR : durée saisie des interventions correctives clôturées · MTBF : intervalle entre les pannes enregistrées d'une même machine · Parc en service : état opérationnel déclaré actuellement · « — » : pas encore assez de données."}
      </div>

      <section className="chart-card" style={{ marginTop:18 }}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:10,flexWrap:"wrap"}}>
          <div><div className="chart-title">{en ? "Monthly objectives / KPIs" : "Objectifs / KPI mensuels"}</div><div style={{fontSize:11,color:COLORS.muted}}>{en ? "Plant-level monthly measurements and safety events" : "Mesures mensuelles de l'usine et événements de sécurité"}</div></div>
          <label className="field" style={{minWidth:160}}><span>{en?"Reporting month":"Mois de déclaration"}<input type="month" value={kpiMonth} onChange={event=>setKpiMonth(event.target.value)} /></span></label>
        </div>
        <form onSubmit={saveMonthlyKpi} style={{marginTop:12}}>
          <div className="field-row">
            <label className="field"><span>{en?"Power consumption (MW) · target ≤15":"Consommation électrique (MW) · cible ≤15"}<input type="number" min="0" step="0.01" value={kpiForm.powerConsumptionMW} disabled={!canEditKpis} onChange={e=>setKpiForm({...kpiForm,powerConsumptionMW:e.target.value})}/></span></label>
            <label className="field"><span>{en?"Power factor (no target)":"Facteur de puissance (sans cible)"}<input type="number" min="0" max="1" step="0.001" value={kpiForm.powerFactor} disabled={!canEditKpis} onChange={e=>setKpiForm({...kpiForm,powerFactor:e.target.value})}/></span></label>
            <label className="field"><span>{en?"Spare consumption (USD)":"Consommation pièces (USD)"}<input type="number" min="0" step="0.01" value={kpiForm.spareConsumption} disabled={!canEditKpis} onChange={e=>setKpiForm({...kpiForm,spareConsumption:e.target.value})}/></span></label>
            <label className="field"><span>{en?"Clinker produced (tonnes)":"Production de clinker (tonnes)"}<input type="number" min="0" step="0.01" value={kpiForm.clinkerProductionTonnes} disabled={!canEditKpis} onChange={e=>setKpiForm({...kpiForm,clinkerProductionTonnes:e.target.value})}/></span></label>
          </div>
          <div className="field-row" style={{marginTop:8}}>
            <label className="field"><span>{en?"Spare consumption (USD/CLICKER) · target ≤0.15":"Consommation pièces (USD/CLICKER) · cible ≤0,15"}<input type="number" min="0" step="0.0001" value={kpiForm.spareConsumptionPerClicker} disabled={!canEditKpis} onChange={e=>setKpiForm({...kpiForm,spareConsumptionPerClicker:e.target.value})}/></span></label>
            <label className="field"><span>{en?"Plant availability (%) · target ≥95":"Disponibilité usine (%) · cible ≥95"}<input type="number" min="0" max="100" step="0.01" value={kpiForm.plantAvailability} disabled={!canEditKpis} onChange={e=>setKpiForm({...kpiForm,plantAvailability:e.target.value})}/></span></label>
            <div className="field" style={{justifyContent:"center",fontSize:11,color:COLORS.muted}}>{en?"Clinker production remains a separate production KPI.":"La production clinker reste un indicateur de production distinct."}</div>
          </div>
          <div style={{fontSize:12,fontWeight:700,margin:"14px 0 8px"}}>{en?"Worker and public safety":"Sécurité des travailleurs et du public"}</div>
          <div className="field-row">
            <label className="field"><span>{en?"Minor injury":"Blessure mineure"}<input type="number" min="0" step="1" value={kpiForm.minorInjury} disabled={!canEditKpis} onChange={e=>setKpiForm({...kpiForm,minorInjury:e.target.value})}/></span></label>
            <label className="field"><span>{en?"Serious injury":"Blessure grave"}<input type="number" min="0" step="1" value={kpiForm.seriousInjury} disabled={!canEditKpis} onChange={e=>setKpiForm({...kpiForm,seriousInjury:e.target.value})}/></span></label>
            <label className="field"><span>{en?"Fatality":"Décès"}<input type="number" min="0" step="1" value={kpiForm.fatality} disabled={!canEditKpis} onChange={e=>setKpiForm({...kpiForm,fatality:e.target.value})}/></span></label>
          </div>
          <label className="field" style={{marginTop:10}}><span>{en?"Notes":"Notes"}<textarea rows="2" maxLength="1000" value={kpiForm.notes} disabled={!canEditKpis} onChange={e=>setKpiForm({...kpiForm,notes:e.target.value})}/></span></label>
          {canEditKpis && <button className="btn primary" disabled={kpiBusy} style={{marginTop:10}}><Icon name="save" size={14}/>{kpiBusy?(en?"Saving…":"Enregistrement…"):(en?"Save this month":"Enregistrer ce mois")}</button>}
          {!canEditKpis && <div style={{fontSize:11,color:COLORS.muted,marginTop:8}}>{en?"Read-only. A manager or deputy can enter the monthly values.":"Consultation seule. Un gestionnaire ou adjoint peut saisir les valeurs mensuelles."}</div>}
        </form>
      </section>

      <div className="chart-card" style={{marginTop:14}}>
        <div className="chart-title">{en?"Target variance and monthly result":"Écart aux cibles et résultat mensuel"} · {kpiMonth}</div>
        <div className="card-list" style={{marginTop:10}}>{targetMetrics.map(metric=>{
          const hasValue=metric.value!==null&&metric.value!==undefined&&Number.isFinite(Number(metric.value));
          const passed=hasValue?metric.pass(Number(metric.value)):null;
          const delta=hasValue&&metric.delta?Number(metric.delta(Number(metric.value))):null;
          return <div key={metric.label} className="zone-card" style={{cursor:"default",borderColor:passed===true?"#1E8E5A":passed===false?"#C0392B":COLORS.border}}>
            <div style={{fontSize:11,color:COLORS.muted}}>{metric.label}</div>
            <div style={{fontSize:19,fontWeight:800,color:passed===false?COLORS.danger:passed===true?COLORS.ok:COLORS.primaire,margin:"4px 0"}}>{hasValue?`${Number(metric.value).toFixed(metric.unit===""?0:2)} ${metric.unit}`:"—"}</div>
            <div style={{fontSize:10,color:COLORS.muted}}>{en?"Target":"Cible"}: {metric.target}{delta!==null&&<span style={{marginLeft:6,color:delta>0&&metric.label.includes("consumption")?COLORS.danger:COLORS.subtle}}>{en?"Δ":"Écart"} {delta>0?"+":""}{delta.toFixed(2)}{metric.unit}</span>}</div>
            {passed!==null&&<span className={`badge ${passed?"ok":"danger"}`} style={{marginTop:7}}>{passed?(en?"On target":"Conforme"):(en?"Out of target":"Hors cible")}</span>}
          </div>;
        })}</div>
        <div style={{fontSize:10,color:COLORS.subtle,marginTop:8}}>{en?"Power factor has no target. Availability is entered from the plant's approved monthly production report; preventive completion is calculated from due preventive plan tasks.":"Le facteur de puissance n'a pas de cible. La disponibilité est saisie depuis le rapport mensuel de production validé; le taux PM est calculé sur les tâches préventives arrivées à échéance."}</div>
      </div>

      <div className="chart-grid-2" style={{marginTop:16}}>
        <div className="chart-card" data-dashboard-chart>
          <div className="chart-title">{en?"Power consumption (MW)":"Consommation électrique (MW)"} · {en?"target ≤15":"cible ≤15"}</div>
          {kpiChartData.length===0?<EmptyChart lang={lang}/>:<ResponsiveContainer width="100%" height={230}><LineChart data={kpiChartData}><CartesianGrid strokeDasharray="3 3"/><XAxis dataKey="monthLabel"/><YAxis/><Tooltip/><Legend/><ReferenceLine y={15} stroke="#C0392B" strokeDasharray="5 5" label={en?"Target 15 MW":"Cible 15 MW"}/><Line dataKey="powerConsumptionMW" name="MW" stroke="#175582" strokeWidth={2.5} dot connectNulls={false}/></LineChart></ResponsiveContainer>}
        </div>
        <div className="chart-card" data-dashboard-chart>
          <div className="chart-title">{en?"Power factor (no target)":"Facteur de puissance (sans cible)"}</div>
          {kpiChartData.length===0?<EmptyChart lang={lang}/>:<ResponsiveContainer width="100%" height={230}><LineChart data={kpiChartData}><CartesianGrid strokeDasharray="3 3"/><XAxis dataKey="monthLabel"/><YAxis domain={[0,1]}/><Tooltip/><Legend/><Line dataKey="powerFactor" name={en?"Power factor":"Facteur de puissance"} stroke="#1E8E5A" strokeWidth={2.5} dot/></LineChart></ResponsiveContainer>}
        </div>
        <div className="chart-card" data-dashboard-chart>
          <div className="chart-title">{en?"Spare consumption per CLICKER":"Consommation pièces par CLICKER"} · ≤ 0.15 USD/CLICKER</div>
          {kpiChartData.length===0?<EmptyChart lang={lang}/>:<ResponsiveContainer width="100%" height={230}><LineChart data={kpiChartData}><CartesianGrid strokeDasharray="3 3"/><XAxis dataKey="monthLabel"/><YAxis/><Tooltip/><Legend/><ReferenceLine y={0.15} stroke="#C0392B" strokeDasharray="5 5" label="0.15 USD/CLICKER"/><Line dataKey="spareConsumptionPerClicker" name="USD/CLICKER" stroke="#805AD5" strokeWidth={2.5} dot/></LineChart></ResponsiveContainer>}
        </div>
        <div className="chart-card" data-dashboard-chart>
          <div className="chart-title">{en?"Plant availability":"Disponibilité usine"} · ≥ 95%</div>
          {kpiChartData.length===0?<EmptyChart lang={lang}/>:<ResponsiveContainer width="100%" height={230}><LineChart data={kpiChartData}><CartesianGrid strokeDasharray="3 3"/><XAxis dataKey="monthLabel"/><YAxis domain={[0,100]}/><Tooltip/><Legend/><ReferenceLine y={95} stroke="#C0392B" strokeDasharray="5 5" label="95%"/><Line dataKey="plantAvailability" name="%" stroke="#1E8E5A" strokeWidth={2.5} dot/></LineChart></ResponsiveContainer>}
        </div>
        <div className="chart-card" data-dashboard-chart>
          <div className="chart-title">{en?"Preventive maintenance completed":"Maintenance préventive réalisée"} · ≥ 85%</div>
          {kpiChartData.length===0?<EmptyChart lang={lang}/>:<ResponsiveContainer width="100%" height={230}><LineChart data={kpiChartData}><CartesianGrid strokeDasharray="3 3"/><XAxis dataKey="monthLabel"/><YAxis domain={[0,100]}/><Tooltip/><Legend/><ReferenceLine y={85} stroke="#C0392B" strokeDasharray="5 5" label="85%"/><Line dataKey="preventivePMRate" name="%" stroke="#175582" strokeWidth={2.5} dot/></LineChart></ResponsiveContainer>}
        </div>
        <div className="chart-card" data-dashboard-chart>
          <div className="chart-title">{en?"Worker and public safety":"Sécurité des travailleurs et du public"}</div>
          {kpiChartData.length===0?<EmptyChart lang={lang}/>:<ResponsiveContainer width="100%" height={230}><ComposedChart data={kpiChartData}><CartesianGrid strokeDasharray="3 3"/><XAxis dataKey="monthLabel"/><YAxis allowDecimals={false}/><Tooltip/><Legend/><ReferenceLine y={2} stroke="#D68B1E" strokeDasharray="4 4" label={en?"Minor <2":"Mineure <2"}/><ReferenceLine y={1} stroke="#C0392B" strokeDasharray="4 4" label={en?"Serious <1":"Grave <1"}/><Bar dataKey="minorInjury" name={en?"Minor injury":"Blessure mineure"} fill="#F6AD55"/><Bar dataKey="seriousInjury" name={en?"Serious injury":"Blessure grave"} fill="#E53E3E"/><Bar dataKey="fatality" name={en?"Fatality = 0":"Décès = 0"} fill="#742A2A"/></ComposedChart></ResponsiveContainer>}
        </div>
      </div>

      <div className="chart-grid-2">
        <div className="chart-card" data-dashboard-chart>
          <div className="chart-title">{en ? "Monthly activity (last 6 months)" : "Activité mensuelle (6 derniers mois)"}</div>
          {noData ? <EmptyChart lang={lang} /> : (
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={stats.monthly}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="m" />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Legend />
                <Bar dataKey="created" name={en ? "Created" : "Créés"} fill={COLORS.primaire} radius={[4, 4, 0, 0]} />
                <Bar dataKey="closed" name={en ? "Closed" : "Clôturés"} fill={COLORS.ok} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        <div className="chart-card" data-dashboard-chart>
          <div className="chart-title">{t.distribution}</div>
          {noData ? <EmptyChart lang={lang} /> : (
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={stats.byType.map(x => ({ name: typeLabel(x.type), total: x.total }))}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="name" interval={0} angle={-25} textAnchor="end" height={60} />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="total" name={en ? "Work orders" : "OT"} fill="#175582" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        <div className="chart-card" data-dashboard-chart>
          <div className="chart-title">{en ? "Work orders by workflow stage" : "OT par étape du workflow"}</div>
          {noData ? <EmptyChart lang={lang} /> : (
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={stats.byStage.map(x => ({ name: stageLabel(x.stage), total: x.total }))}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="name" interval={0} angle={-25} textAnchor="end" height={60} />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="total" name={en ? "Work orders" : "OT"} fill={COLORS.accent} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        <div className="chart-card" data-dashboard-chart>
          <div className="chart-title">{en ? "Failures by machine (Pareto)" : "Pannes par équipement (Pareto)"}</div>
          {stats.pareto.length === 0 ? <EmptyChart lang={lang} /> : (
            <ResponsiveContainer width="100%" height={240}>
              <ComposedChart data={stats.pareto}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="label" />
                <YAxis yAxisId="left" allowDecimals={false} />
                <YAxis yAxisId="right" orientation="right" domain={[0, 100]} />
                <Tooltip />
                <Bar yAxisId="left" dataKey="count" name={en ? "Failures" : "Pannes"} fill={COLORS.accent} radius={[4, 4, 0, 0]} />
                <Line yAxisId="right" type="monotone" dataKey="cumPct" name={en ? "% cumulative" : "% cumulé"} stroke={COLORS.danger} strokeWidth={2.5} />
              </ComposedChart>
            </ResponsiveContainer>
          )}
        </div>

        <div className="chart-card" style={{ gridColumn: "1/-1" }}>
          <div className="chart-title">{en ? "Main root causes (from 5-Whys reports)" : "Principales causes racines (rapports 5 Pourquoi)"}</div>
          {stats.causes.length === 0 ? (
            <div style={{ color: "#93A2AF", fontSize: 12.5, padding: "10px 2px" }}>
              {en ? "No root cause recorded yet — they appear once corrective jobs are closed with a report." : "Aucune cause enregistrée pour l'instant — elles apparaissent quand des OT correctifs sont clôturés avec leur rapport."}
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 6 }}>
              {stats.causes.map(c => (
                <div key={c.cause} style={{ display: "flex", justifyContent: "space-between", gap: 10, background: "#F8FBFC", padding: "8px 12px", borderRadius: 8, fontSize: 13 }}>
                  <span>{c.cause}</span><b style={{ color: COLORS.primaire }}>{c.count}</b>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function KPI({ icon, label, value, unit }) {
  const empty = value === null || value === undefined;
  return (
    <div className="kpi-card">
      <div className="kpi-icon"><Icon name={icon} size={18} /></div>
      <div><div className="kpi-val">{empty ? "—" : value}{!empty && unit && <span style={{ fontSize:13, color:"#93A2AF" }}>{unit}</span>}</div><div style={{ fontSize:11.5, color:"#5B6B7A" }}>{label}</div></div>
    </div>
  );
}

// =====================================================================
// 12) Sécurité & Profil avec Photo de Profil
// =====================================================================
function AccountModule({ user, lang = "fr", showToast, onPasswordChanged }) {
  const t = I18N[lang] || I18N.fr;
  const en = lang === "en";
  const [currentPassword, setCurrent] = useState("");
  const [newPassword, setNew] = useState("");
  const [confirmPwd, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [avatar, setAvatar] = useState(user?.avatar || localStorage.getItem("cimko_avatar_" + user?.id) || "/assets/logo.png");

  const handleAvatarChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (ev) => {
        const img = new Image();
        img.onload = () => {
          // Réduction à 256 px max : évite de saturer le stockage du téléphone et le serveur
          const ratio = Math.min(1, 256 / Math.max(img.width, img.height));
          const canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.round(img.width * ratio));
          canvas.height = Math.max(1, Math.round(img.height * ratio));
          canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
          const base64 = canvas.toDataURL("image/jpeg", 0.85);
          setAvatar(base64);
          try { localStorage.setItem("cimko_avatar_" + user?.id, base64); } catch (_) {}
          Api.put("/api/auth/me", { avatar: base64 }).catch(() => {});
          showToast(en ? "Profile photo updated!" : "Photo de profil mise à jour !");
        };
        img.onerror = () => showToast(en ? "Unreadable image." : "Image illisible.", "error");
        img.src = ev.target.result;
      };
      reader.readAsDataURL(file);
    }
  };

  async function changePassword(e) {
    e.preventDefault();
    if (newPassword !== confirmPwd) return showToast(en ? "Passwords do not match." : "Les mots de passe ne correspondent pas.", "error");
    setBusy(true);
    try {
      await Api.post("/api/auth/change-password", { currentPassword, newPassword });
      setCurrent(""); setNew(""); setConfirm("");
      showToast(en ? "Password updated! Please sign in again." : "Mot de passe mis à jour ! Reconnectez-vous.");
      if (onPasswordChanged) onPasswordChanged();
    } catch (ex) { showToast(ex.message, "error"); }
    finally { setBusy(false); }
  }

  return (
    <div className="module">
      <div className="module-header">
        <div className="module-title-block">
          <div className="title">{t.accountTitle}</div>
          <div className="sub">{user.nom} ({user.matricule})</div>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "260px 1fr", gap: 20, marginTop: 16, alignItems: "start" }}>
        
        {/* CARTE PHOTO DE PROFIL */}
        <div style={{ background: "white", padding: 22, borderRadius: 14, border: "1px solid #E3E8EC", textAlign: "center" }}>
          <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 12 }}>Photo de profil (Badge)</div>
          <img src={avatar} alt="Profile" style={{ width: 110, height: 110, borderRadius: "50%", objectFit: "cover", margin: "0 auto 12px", border: "3px solid #175582" }} />
          <div>
            <label className="btn tiny primary" style={{ cursor: "pointer", display: "inline-flex" }}>
              <Icon name="camera" size={13} /> Changer ma photo
              <input type="file" accept="image/*" onChange={handleAvatarChange} style={{ display: "none" }} />
            </label>
          </div>
          <div style={{ fontSize: 11, color: COLORS.muted, marginTop: 8 }}>
            Cette photo s'affichera sur vos rapports d'intervention et dans l'organigramme usine.
          </div>
        </div>

        {/* FORMULAIRE MOT DE PASSE */}
        <div style={{ background: "white", padding: 22, borderRadius: 14, border: "1px solid #E3E8EC" }}>
          <h3 style={{ margin: "0 0 12px", fontSize: 15 }}>{t.changePwd}</h3>
          <form onSubmit={changePassword}>
            <div className="field"><span>{t.currentPwd}</span><input type="password" value={currentPassword} onChange={e => setCurrent(e.target.value)} required /></div>
            <div className="field" style={{ marginTop: 10 }}><span>{t.newPwd}</span><input type="password" value={newPassword} onChange={e => setNew(e.target.value)} required minLength={10} /></div>
            <div className="field" style={{ marginTop: 10 }}><span>{t.confirmPwd}</span><input type="password" value={confirmPwd} onChange={e => setConfirm(e.target.value)} required minLength={10} /></div>
            <button className="btn primary" disabled={busy} style={{ marginTop: 14 }}>{busy ? "…" : t.update}</button>
          </form>
        </div>

      </div>
    </div>
  );
}

// =====================================================================
// Équipements Interactifs (QR Code SVG + Scanner Caméra + Action directe)
// =====================================================================
function downloadEquipmentCatalogCsv(equipments) {
  const rows = [["Equipment Tag", "Source Tag", "Name", "Department", "Discipline", "Area", "Area Code", "Status", "Criticality", "Manufacturer", "Serial / Asset No", "Source Sheet(s)", "PM Checklist", "PM Tasks"]];
  for (const e of toArr(equipments)) rows.push([
    e.tag, e.sourceTag || e.tag, e.name, e.subdept, e.discipline, e.area, e.zoneId, e.status, e.criticality,
    e.manufacturer, e.serial, (e.sourceSheets || []).map(s => `${s.file} p.${s.page}`).join(" | "),
    (e.pmChecklist || []).join(" | "), (e.pmSchedule || []).map(p => `${p.frequency} · ${p.task}${p.instruction?` — ${p.instruction}`:""}`).join(" | "),
  ]);
  const csv = "\uFEFF" + rows.map(row => row.map(value => `"${String(value ?? "").replace(/"/g, '""')}"`).join(";")).join("\r\n");
  const blob = new Blob([csv], { type:"text/csv;charset=utf-8" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `parc-CIMKO-filtre-${new Date().toISOString().slice(0,10)}.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

function EquipmentModule({ equipments, setEquipments, targetEquip = null, lang = "fr", showToast, triggerRefresh }) {
  const t = I18N[lang] || I18N.fr;
  const en = lang === "en";
  const [q, setQ] = useState("");
  const [zoneF, setZoneF] = useState("all");
  const [disciplineF, setDisciplineF] = useState("all");
  const [detail, setDetail] = useState(targetEquip);
  const [form, setForm] = useState(null);
  const [showScanner, setShowScanner] = useState(false);

  useEffect(() => {
    if (targetEquip) setDetail(targetEquip);
  }, [targetEquip]);

  const safeEquips = toArr(equipments);
  const zones = [...new Set(safeEquips.map(e => String(e.zoneId || "")).filter(Boolean))].sort();
  const filtered = safeEquips.filter(e => e && ((e.tag || "") + " " + (e.name || "") + " " + (e.area || "")).toLowerCase().includes(q.toLowerCase())
    && (zoneF === "all" || String(e.zoneId) === zoneF)
    && (disciplineF === "all" || (e.discipline || e.subdept) === disciplineF));

  async function saveEquipment() {
    if (!form.tag || !form.name || !form.subdept || !form.zoneId || !form.criticality || !form.status) {
      return alert(en ? "Fill in the tag, name, department, zone, criticality and operating status." : "Renseignez le tag, la désignation, le département, la zone, la criticité et l'état opérationnel.");
    }
    try {
      const e = form.id ? await Api.put("/api/equipments/" + form.id, form) : await Api.post("/api/equipments", form);
      setEquipments(form.id ? safeEquips.map(item => item.id === e.id ? e : item) : [e, ...safeEquips]);
      if (form.id) setDetail(e);
      showToast(form.id ? (en ? "Equipment sheet updated." : "Fiche équipement mise à jour.") : (en ? "Equipment added!" : "Équipement ajouté !"));
      setForm(null);
      triggerRefresh();
    } catch (err) { alert("Erreur : " + err.message); }
  }

  async function updateEquipStatus(eq, newStatus) {
    try {
      const updated = await Api.put("/api/equipments/" + eq.id, { ...eq, status: newStatus });
      setEquipments(safeEquips.map(x => x.id === eq.id ? updated : x));
      setDetail(updated);
      showToast(en ? "Machine status updated!" : "Statut machine mis à jour !");
      triggerRefresh();
    } catch (err) { alert("Erreur : " + err.message); }
  }

  function handleScannedTag(scannedTag) {
    const found = safeEquips.find(e => e.tag.toLowerCase() === scannedTag.toLowerCase() || e.id.toLowerCase() === scannedTag.toLowerCase());
    if (found) {
      setDetail(found);
      showToast((en ? "Machine identified: " : "Machine identifiée : ") + found.name);
    } else {
      setQ(scannedTag);
      showToast((en ? "Scanned tag: " : "Tag scanné : ") + scannedTag);
    }
  }

  return (
    <div className="module">
      <div className="module-header">
        <div className="module-title-block"><div className="title">{t.equipTitle}</div><div className="sub">{safeEquips.length} {t.equipSub}</div></div>
      </div>
      <div className="toolbar">
        <div className="search"><Icon name="search" size={14} /><input placeholder={t.search} value={q} onChange={e=>setQ(e.target.value)} /></div>
        <select value={zoneF} onChange={e=>setZoneF(e.target.value)} aria-label={en ? "Filter by zone code" : "Filtrer par code de zone"} style={{ padding:8,border:"1px solid #D3DBE1",borderRadius:8 }}>
          <option value="all">{en ? "All zones" : "Toutes les zones"}</option>{zones.map(zone=><option key={zone} value={zone}>Zone {zone}</option>)}
        </select>
        <select value={disciplineF} onChange={e=>setDisciplineF(e.target.value)} aria-label={en ? "Filter by discipline" : "Filtrer par discipline"} style={{ padding:8,border:"1px solid #D3DBE1",borderRadius:8 }}>
          <option value="all">{en ? "All disciplines" : "Toutes disciplines"}</option>{[...new Set(safeEquips.map(e=>e.discipline).filter(Boolean))].sort().map(d=><option key={d} value={d}>{d}</option>)}
        </select>
        <button className="btn secondary" onClick={() => downloadEquipmentCatalogCsv(filtered)}><Icon name="download" size={14} /> {en ? "Export" : "Exporter"} {filtered.length} {en ? "equipment" : "équipements"}</button>
        <button className="btn secondary" onClick={() => setShowScanner(true)}>
          <Icon name="camera" size={14} /> {t.scanQr}
        </button>
        <button className="btn primary" onClick={()=>setForm({ tag:"", name:"", subdept:"", zoneId:"", area:"", discipline:"", criticality:"", status:"", manufacturer:"", serial:"" })}>
          <Icon name="plus" size={14} /> {en ? "New equipment" : "Nouvel équipement"}
        </button>
      </div>
      <div className="table-wrap">
        <table>
          <thead><tr><th>{en ? "Equipment code" : "Code équipement"}</th><th>{t.partName}</th><th>Area / Zone</th><th>Discipline</th><th>{en ? "Status" : "Statut"}</th><th>{t.criticality}</th><th>QR</th></tr></thead>
          <tbody>
            {filtered.map(e => (
              <tr key={e.id} className="clickable" onClick={()=>setDetail(e)}>
                <td className="mono" style={{ fontWeight: 600, color: COLORS.primaire }}>{e.tag}</td>
                <td>{e.name}</td>
                <td>{e.area || `Area ${String(e.zoneId).replace("z","")}`} · {String(e.zoneId).replace("z","")}</td>
                <td>{e.discipline || e.subdept}</td>
                <td><span className="badge" style={{ background: e.status==="arret"?"#FBE9E7":"#E4F5EC", color: e.status==="arret"?COLORS.danger:COLORS.ok }}>{e.status || "en_service"}</span></td>
                <td><span className="badge" style={{ background: e.criticality==="critique"?"#FBE9E7":"#EEF2F4", color: e.criticality==="critique"?COLORS.danger:"inherit" }}>{e.criticality}</span></td>
                <td><Icon name="qr-code" size={16} style={{ color: COLORS.primaire }} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {detail && (
        <Drawer eyebrow={en ? "Equipment sheet & QR code" : "Fiche Équipement & QR Code"} title={detail.name} subtitle={detail.tag} onClose={()=>setDetail(null)}>
          <div style={{ display: "grid", gridTemplateColumns: "1.3fr 1fr", gap: 14, marginBottom: 16 }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <div><div style={{ fontSize: 10, color: "#93A2AF" }}>{en ? "Department" : "Département"}</div><b>{detail.subdept}</b></div>
              <div><div style={{ fontSize: 10, color: "#93A2AF" }}>Area / code usine</div><b>{detail.area || `Area ${detail.zoneId}`} · {String(detail.zoneId).replace("z","")}</b></div>
              <div><div style={{ fontSize: 10, color: "#93A2AF" }}>Discipline / feuille source</div><b>{detail.discipline || detail.subdept}</b><div style={{fontSize:10}}>{(detail.sourceSheets||[]).map(s=>s.file).filter((v,i,a)=>a.indexOf(v)===i).map(file=><a key={file} href={`/assets/source-registers/${encodeURIComponent(file)}`} target="_blank" rel="noreferrer" style={{marginRight:6}}>{file}</a>)}</div></div>
              <div><div style={{ fontSize: 10, color: "#93A2AF" }}>{en ? "Manufacturer / Model" : "Fabricant / Modèle"}</div><b>{detail.manufacturer || "—"}</b></div>
              <div><div style={{ fontSize: 10, color: "#93A2AF" }}>{en ? "Serial no." : "N° Série"}</div><b className="mono">{detail.serial || "—"}</b></div>
              <div><div style={{ fontSize: 10, color: "#93A2AF" }}>Compteur heures</div><b className="mono" style={{ color: COLORS.muted }}>—</b></div>
              <div><div style={{ fontSize: 10, color: "#93A2AF" }}>{en ? "Current status" : "État actuel"}</div><b>{detail.status || "en_service"}</b></div>
            </div>

            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
              <QrCodeDisplay tag={detail.tag} equipmentId={detail.id} size={120} />
              <button 
                className="btn tiny secondary" 
                style={{ marginTop: 8 }}
                onClick={() => printOnly("equipment-label")}
              >
                <Icon name="printer" size={12} /> {en ? "Print label" : "Imprimer étiquette"}
              </button>
            </div>
          </div>

          {(detail.pmChecklist?.length > 0 || detail.pmSchedule?.length > 0) && <div style={{ margin:"8px 0 14px", background:"#F8FBFC",border:"1px solid #D3DBE1",borderRadius:8,padding:10 }}>
            <b>{en ? "Master PM · source sheet tasks" : "Master PM · tâches de la feuille source"}</b>
            {(detail.pmChecklist||[]).map((task,i)=><div key={`c${i}`} style={{fontSize:11,marginTop:4}}>☐ {task}</div>)}
            {(detail.pmSchedule||[]).map((task,i)=><div key={`p${i}`} style={{fontSize:11,marginTop:4}}><b>{task.frequency}</b> · {task.task} <span style={{color:COLORS.muted}}>({task.sourceSheet}, p.{task.sourcePage}){task.instruction?` · ${task.instruction}`:""}</span></div>)}
          </div>}
          <div style={{ borderTop: "1px solid #EEF2F4", paddingTop: 12 }}>
            <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:8 }}><div style={{ fontSize: 11, fontWeight: 700 }}>{en ? "Equipment sheet:" : "Fiche équipement :"}</div><button className="btn tiny secondary" onClick={()=>setForm({...detail})}><Icon name="edit" size={12}/> {en ? "Edit" : "Modifier"}</button></div>
            <div style={{ display: "flex", gap: 8, marginBottom:12 }}>
              <button className="btn tiny ok" onClick={()=>updateEquipStatus(detail, "en_service")}>{en ? "In service" : "En service"}</button>
              <button className="btn tiny secondary" onClick={()=>updateEquipStatus(detail, "maintenance")}>{en ? "Under maintenance" : "En maintenance"}</button>
              <button className="btn tiny danger" onClick={()=>updateEquipStatus(detail, "arret")}>{en ? "Out of service" : "Arrêt panne"}</button>
            </div>
          </div>
        </Drawer>
      )}

      {form && (
        <Modal title={form.id ? (en ? "Edit equipment sheet" : "Modifier la fiche équipement") : (en ? "Add equipment" : "Ajouter un équipement")} onClose={()=>setForm(null)} footer={<>
          <button className="btn secondary" onClick={()=>setForm(null)}>{t.cancel}</button>
          <button className="btn primary" onClick={saveEquipment}>{t.save}</button>
        </>}>
          <div className="field"><span>{t.tag}</span><input value={form.tag} onChange={e=>setForm({...form, tag:e.target.value})} placeholder="111.AF060M01" required /></div>
          <div className="field"><span>{t.partName}</span><input value={form.name} onChange={e=>setForm({...form, name:e.target.value})} placeholder="Moteur broyeur" required /></div>
          <div className="field-row">
            <div className="field"><span>{en ? "Department" : "Département"}</span>
              <select required value={form.subdept} onChange={e=>setForm({...form, subdept:e.target.value})}>
                <option value="">{en ? "Select a department" : "Sélectionner un département"}</option>
                <option value="electrique">{en ? "Electrical & Instrumentation" : "Électrique & Instrumentation"}</option>
                <option value="mecanique">{en ? "Mechanical" : "Mécanique"}</option>
              </select>
            </div>
            <div className="field"><span>{en ? "Zone" : "Zone"}</span>
              <select required value={form.zoneId} onChange={e=>setForm({...form, zoneId:e.target.value})}>
                <option value="">{en ? "Select the exact Area code" : "Sélectionner le code Area exact"}</option>
                {[...new Set([...zones, "100", "200", "300", "400", "500", "600", "700", "800"])].sort().map(zone=><option key={zone} value={zone}>Area / Code {zone}</option>)}
              </select>
            </div>
          </div>
          <div className="field-row">
            <div className="field"><span>Area / section</span><input value={form.area || ""} onChange={e=>setForm({...form, area:e.target.value})} placeholder={`Area ${form.zoneId || ""}`} /></div>
            <div className="field"><span>Discipline</span><select value={form.discipline || ""} onChange={e=>setForm({...form, discipline:e.target.value})}><option value="">{en ? "Default" : "Par défaut"}</option><option value="electrique">{en ? "Electrical" : "Électrique"}</option><option value="instrumentation">Instrumentation</option><option value="mecanique">{en ? "Mechanical" : "Mécanique"}</option><option value="hvac">HVAC</option><option value="dcs">DCS</option></select></div>
          </div>
          <div className="field-row">
            <div className="field"><span>{t.criticality}</span>
              <select required value={form.criticality} onChange={e=>setForm({...form, criticality:e.target.value})}>
                <option value="">{en ? "Select a criticality" : "Sélectionner une criticité"}</option>
                <option value="faible">{en ? "Low" : "Faible"}</option>
                <option value="moyen">{en ? "Medium" : "Moyenne"}</option>
                <option value="critique">{en ? "Critical" : "Critique"}</option>
              </select>
            </div>
            <div className="field"><span>{en ? "Manufacturer" : "Fabricant"}</span>
              <input value={form.manufacturer} onChange={e=>setForm({...form, manufacturer:e.target.value})} placeholder={en ? "Manufacturer / model" : "Fabricant / modèle"} />
            </div>
          </div>
          <div className="field"><span>{en ? "Serial no." : "N° de série"}</span>
            <input value={form.serial} onChange={e=>setForm({...form, serial:e.target.value})} />
          </div>
          <div className="field"><span>{en ? "Operating status" : "État opérationnel"}</span>
            <select required value={form.status} onChange={e=>setForm({...form, status:e.target.value})}>
              <option value="">{en ? "Select a status" : "Sélectionner un état"}</option>
              <option value="en_service">{en ? "In service" : "En service"}</option>
              <option value="arret">{en ? "Stopped" : "À l'arrêt"}</option>
              <option value="maintenance">{en ? "Under maintenance" : "En maintenance"}</option>
              <option value="hors_service">{en ? "Out of service" : "Hors service"}</option>
            </select>
          </div>
        </Modal>
      )}

      <QrScannerModal isOpen={showScanner} onClose={() => setShowScanner(false)} onDetected={handleScannedTag} lang={lang} />
    </div>
  );
}

// =====================================================================
// Changement de mot de passe obligatoire à la première connexion
// =====================================================================
function ForcePasswordScreen({ user, lang = "fr", onDone, onCancel }) {
  const en = lang === "en";
  const [currentPassword, setCurrent] = useState("");
  const [newPassword, setNew] = useState("");
  const [confirmPwd, setConfirm] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault(); setErr("");
    if (newPassword !== confirmPwd) return setErr(en ? "Passwords do not match." : "Les mots de passe ne correspondent pas.");
    setBusy(true);
    try {
      await Api.post("/api/auth/change-password", { currentPassword, newPassword });
      onDone(en ? "Password updated. Please sign in with your new password." : "Mot de passe mis à jour. Connectez-vous avec votre nouveau mot de passe.");
    } catch (ex) { setErr(ex.message); }
    finally { setBusy(false); }
  }

  return (
    <div className="auth-bg">
      <div className="auth-card">
        <div className="auth-head">
          <img src="/assets/logo.png" alt="CIMKO" className="auth-logo-img" />
          <div className="auth-title">{en ? "Choose your new password" : "Choisissez votre nouveau mot de passe"}</div>
          <div className="auth-sub">{user?.nom} ({user?.matricule})</div>
        </div>
        <div className="auth-note" style={{ borderTop: "none", marginTop: 0, paddingTop: 0, marginBottom: 12, textAlign: "left" }}>
          {en
            ? "For your security, you must replace the temporary password before using the application (10 characters minimum)."
            : "Pour votre sécurité, vous devez remplacer le mot de passe temporaire avant d'utiliser l'application (10 caractères minimum)."}
        </div>
        {err && <div className="auth-error"><Icon name="alert-triangle" size={14} /> {err}</div>}
        <form onSubmit={submit}>
          <div className="auth-field"><span>{en ? "Temporary password" : "Mot de passe temporaire"}</span>
            <input type="password" value={currentPassword} onChange={e => setCurrent(e.target.value)} autoComplete="current-password" required />
          </div>
          <div className="auth-field"><span>{en ? "New password" : "Nouveau mot de passe"}</span>
            <input type="password" value={newPassword} onChange={e => setNew(e.target.value)} autoComplete="new-password" required minLength={10} />
          </div>
          <div className="auth-field"><span>{en ? "Confirm new password" : "Confirmer le nouveau mot de passe"}</span>
            <input type="password" value={confirmPwd} onChange={e => setConfirm(e.target.value)} autoComplete="new-password" required minLength={10} />
          </div>
          <button className="auth-submit" disabled={busy}>{busy ? "…" : (en ? "Save and continue" : "Enregistrer et continuer")}</button>
          <button type="button" className="auth-submit" onClick={onCancel} style={{ background: "transparent", color: "#5B6B7A", border: "1px solid #D3DBE1", marginTop: 8 }}>
            {en ? "Sign out" : "Se déconnecter"}
          </button>
          <div className="credit-line">Developed by Merdi Kadima</div>
        </form>
      </div>
    </div>
  );
}

// =====================================================================
// Racine App (Lancement de l'application & Navigation principale)
// =====================================================================
function App() {
  // Langue : choix mémorisé, sinon langue du téléphone / ordinateur (français par défaut)
  const [lang, setLangState] = useState(() => {
    try {
      const saved = localStorage.getItem("cimko_lang");
      if (saved === "fr" || saved === "en") return saved;
    } catch (_) {}
    return String(navigator.language || "fr").toLowerCase().startsWith("en") ? "en" : "fr";
  });
  const setLang = (l) => { setLangState(l); try { localStorage.setItem("cimko_lang", l); } catch (_) {} };
  const [printFormat, setPrintFormatState] = useState(() => getPrintFormat());
  const changePrintFormat = (value) => { setPrintFormatState(value); setPrintFormat(value); };
  const [menuOpen, setMenuOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const [installEvt, setInstallEvt] = useState(null);
  const [isStandalone, setIsStandalone] = useState(() => window.matchMedia?.("(display-mode: standalone)").matches || !!navigator.standalone);
  const [user, setUser] = useState(null);
  const [booted, setBooted] = useState(false);
  const [tab, setTab] = useState("dash");
  const [users, setUsers] = useState([]);
  const [equipments, setEquipments] = useState([]);
  const [ots, setOts] = useState([]);
  const [parts, setParts] = useState([]);
  const [notifs, setNotifs] = useState([]);
  const [showNotifs, setShowNotifs] = useState(false);
  const [prefillOt, setPrefillOt] = useState(null);
  const [targetEquip, setTargetEquip] = useState(null);
  const [toast, setToast] = useState(null);
  const [dataLoadFailures, setDataLoadFailures] = useState([]);
  const [isOnline, setIsOnline] = useState(navigator.onLine);

  const showToast = (text, kind = "ok") => { setToast({ text, kind }); setTimeout(() => setToast(null), 3000); };
  const t = I18N[lang] || I18N.fr;
  const accessRevision = user ? `${user.id}:${user.role}:${(user.allowedModules||[]).join("|")}` : "";

  useEffect(() => { document.documentElement.lang = lang; }, [lang]);

  useEffect(() => {
    const onBeforeInstall = (e) => { e.preventDefault(); setInstallEvt(e); };
    const onInstalled = () => setInstallEvt(null);
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  async function installApp() {
    if (!installEvt) {
      showToast(lang === "en"
        ? "Install from the browser menu: ‘Install app’ on desktop/Android, or Share → Add to Home Screen on iPhone/iPad."
        : "Installation : menu du navigateur → « Installer l'application » sur ordinateur/Android, ou Partager → « Sur l'écran d'accueil » sur iPhone/iPad.", "warn");
      return;
    }
    installEvt.prompt();
    try {
      const choice = await installEvt.userChoice;
      if (choice?.outcome === "accepted") setIsStandalone(true);
    } catch (_) {}
    setInstallEvt(null);
  }

  useEffect(() => {
    const handleOnline = () => { setIsOnline(true); showToast(lang === "en" ? "Network restored — Sync active" : "Réseau rétabli — Synchronisation active", "ok"); };
    const handleOffline = () => { setIsOnline(false); showToast(lang === "en" ? "Offline mode enabled" : "Mode hors-ligne activé", "warn"); };
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [lang]);

  useEffect(() => {
    Api.onAuthLost = () => { setUser(null); setTab("dash"); };
    Api.refresh().then(res => {
      if (res?.user) {
        setUser(res.user);
        setTab("dash");
      }
      setBooted(true);
    }).catch(() => setBooted(true));
  }, []);

  // Re-fetch effective role permissions so accounts reflect deployment and admin changes without a manual cache clear.
  useEffect(() => {
    if (!user?.id) return undefined;
    let active = true;
    const refreshIdentity = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const result = await Api.get("/api/auth/me");
        if (active && result?.user?.id === user.id) setUser(current => current?.id === result.user.id ? result.user : current);
      } catch (error) {
        if (error?.status && error.status !== 401) console.warn("Actualisation du profil:", error);
      }
    };
    const timer = setInterval(refreshIdentity, 120_000);
    window.addEventListener("focus", refreshIdentity);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener("focus", refreshIdentity);
    };
  }, [user?.id]);

  const equipmentsSyncedAt = useRef(0);

  const loadData = async ({ light = false } = {}) => {
    if (!user) return false;
    const allowed = user.allowedModules || [];
    const skipEquipments = light && Date.now() - equipmentsSyncedAt.current < 300_000;
    const resources = [
      {name:"annuaire",load:()=>Api.get("/api/directory"),apply:value=>setUsers(toArr(value,"users"))},
      ...(skipEquipments ? [] : [{name:"équipements",load:async()=>{ const value = await Api.get("/api/equipments"); equipmentsSyncedAt.current = Date.now(); return value; },apply:value=>setEquipments(toArr(value,"equipments"))}]),
      {name:"ordres de travail",load:()=>allowed.includes("ot")?Api.get("/api/ots"):Promise.resolve([]),apply:value=>setOts(toArr(value,"ots"))},
      {name:"stock",load:()=>allowed.includes("stock")?Api.get("/api/parts"):Promise.resolve([]),apply:value=>setParts(toArr(value,"parts"))},
      {name:"notifications",load:()=>Api.get("/api/notifications"),apply:value=>setNotifs(toArr(value,"notifications"))},
    ];
    const results=await Promise.allSettled(resources.map(resource=>resource.load()));
    const failures=[];
    results.forEach((result,index)=>{
      if(result.status==="fulfilled")resources[index].apply(result.value);
      else{
        const status=result.reason?.status?`HTTP ${result.reason.status}`:"réseau";
        failures.push(`${resources[index].name} (${status})`);
        console.error(`Chargement ${resources[index].name}:`,result.reason);
      }
    });
    setDataLoadFailures(failures);
    return failures.length===0;
  };

  useEffect(() => {
    loadData();
  }, [accessRevision]);

  useEffect(() => {
    if (!user) return undefined;
    const syncWhenVisible = () => {
      if (document.visibilityState === "visible") loadData({ light: true });
    };
    const timer = setInterval(syncWhenVisible, 30_000);
    window.addEventListener("focus", syncWhenVisible);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", syncWhenVisible);
    };
  }, [accessRevision]);

  if (!booted) return <div style={{ padding: 40, textAlign: "center", fontSize: 16, fontWeight: 700, color: "#175582" }}>{lang === "en" ? "Loading GMAO CIMKO…" : "Chargement GMAO CIMKO…"}</div>;
  if (!user) return (
    <>
      <style>{globalCSS}</style>
      <AuthScreen lang={lang} setLang={setLang} notice={notice} onLogin={u => {
        const mods = u.allowedModules || [];
        setNotice("");
        setUser(u);
        setTab(mods.includes("dash") ? "dash" : (mods[0] || "dash"));
      }} />
    </>
  );

  if (user.mustChangePassword) {
    return (
      <>
        <style>{globalCSS}</style>
        <ForcePasswordScreen
          user={user}
          lang={lang}
          onDone={(msg) => { Api.logout().finally(() => { setUser(null); setNotice(msg); }); }}
          onCancel={() => { Api.logout().finally(() => setUser(null)); }}
        />
      </>
    );
  }

  const allowed = user.allowedModules || ["dash", "ot", "equip", "hist", "map"];

  const NAV = [
    { id: "dash",   label: t.dash,   icon: "activity" },
    { id: "ot",     label: t.ot,     icon: "clipboard-list" },
    { id: "plan",   label: t.plan,   icon: "calendar" },
    { id: "load",   label: t.load,   icon: "activity" },
    { id: "pm",     label: t.pm,     icon: "check-square" },
    { id: "equip",  label: t.equip,  icon: "package" },
    { id: "stock",  label: t.stock,  icon: "boxes" },
    { id: "prov",   label: t.prov,   icon: "truck" },
    { id: "report", label: t.report, icon: "file-text" },
    { id: "hist",   label: t.hist,   icon: "history" },
    { id: "reco",   label: t.reco,   icon: "lightbulb" },
    { id: "map",    label: t.map,    icon: "map-pin" },
    { id: "admin",  label: t.admin,  icon: "users-cog" },
  ];

  const visibleNav = NAV.filter(n => allowed.includes(n.id));
  const activeId = tab === "account" ? "account" : allowed.includes(tab) ? tab : (visibleNav[0]?.id || null);
  const safeNotifs = toArr(notifs);
  const unreadNotifs = safeNotifs.filter(n => n && !n.read).length;

  function planOtFromReco(reco) {
    setPrefillOt({
      type: "preventif",
      priority: "haute",
      tag: reco.tag,
      equipmentTag: reco.tag,
      equipmentName: reco.name,
      zoneCode: reco.zoneCode,
      dept: reco.dept,
      description: `Révision suite pannes récurrentes (${reco.count} incidents récents).`
    });
    setTab("ot");
  }

  function handleMapSelectEquip(eq) {
    setTargetEquip(eq);
    setTab("equip");
  }

  const userAvatar = user?.avatar || localStorage.getItem("cimko_avatar_" + user?.id) || "/assets/logo.png";

  function renderActive() {
    switch (activeId) {
      case "admin":   return <AdminModule user={user} lang={lang} showToast={showToast} triggerRefresh={loadData} />;
      case "ot":      return <OTModule ots={ots} setOts={setOts} equipments={equipments} users={users} parts={parts} setParts={setParts} user={user} lang={lang} prefillForm={prefillOt} showToast={showToast} triggerRefresh={loadData} />;
      case "plan":    return <PlanningModule ots={ots} setOts={setOts} equipments={equipments} users={users} user={user} lang={lang} showToast={showToast} triggerRefresh={loadData} />;
      case "load":    return <WorkloadModule lang={lang} />;
      case "pm":      return <PMModule user={user} users={users} equipments={equipments} lang={lang} showToast={showToast} />;
      case "equip":   return <EquipmentModule equipments={equipments} setEquipments={setEquipments} targetEquip={targetEquip} lang={lang} showToast={showToast} triggerRefresh={loadData} />;
      case "stock":   return <StockModule parts={parts} setParts={setParts} lang={lang} showToast={showToast} triggerRefresh={loadData} />;
      case "prov":    return <ProvidersModule ots={ots} lang={lang} showToast={showToast} triggerRefresh={loadData} />;
      case "report":  return <ReportsModule ots={ots} setOts={setOts} equipments={equipments} users={users} user={user} lang={lang} triggerRefresh={loadData} />;
      case "hist":    return <HistoryModule equipments={equipments} ots={ots} users={users} lang={lang} />;
      case "reco":    return <RecommendationsModule ots={ots} lang={lang} onPlanOtFromReco={planOtFromReco} />;
      case "map":     return <MapModule equipments={equipments} ots={ots} onSelectEquip={handleMapSelectEquip} lang={lang} />;
      case "dash":    return <DashboardModule ots={ots} equipments={equipments} parts={parts} user={user} showToast={showToast} lang={lang} />;
      case "account": return <AccountModule user={user} lang={lang} showToast={showToast} onPasswordChanged={() => { Api.logout().finally(() => { setUser(null); setNotice(lang === "en" ? "Password updated. Please sign in again." : "Mot de passe mis à jour. Reconnectez-vous."); }); }} />;
      default:        return <div className="module"><div className="dashboard-readonly-note" role="status">{lang==="en"?"No modules are assigned to this profile.":"Aucun module n’est attribué à ce profil."}</div></div>;
    }
  }

  return (
    <div>
      <style>{globalCSS}</style>
      <ToastArea msg={toast} onClear={() => setToast(null)} />

      {/* BANDEAU PERMANENT DE SYNCHRONISATION */}
      <div className="sync-bar" style={{ background: !isOnline ? "#C0392B" : dataLoadFailures.length ? "#A66A00" : "#0E3A5C" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <Icon name={!isOnline ? "wifi-off" : dataLoadFailures.length ? "alert-triangle" : "wifi"} size={13} />
          <span>{!isOnline
            ? (lang === "en" ? "Offline mode — Data secured locally" : "Mode hors-ligne — Données sécurisées localement")
            : dataLoadFailures.length
              ? `${lang === "en" ? "Data unavailable" : "Données non chargées"} : ${dataLoadFailures.join(", ")}`
              : (lang === "en" ? "Connected to the plant network (Songololo)" : "Connecté au réseau de l'usine (Songololo)")}</span>
        </div>
        <button
          onClick={async () => {
            if (await loadData()) showToast(lang === "en" ? "Data synchronized!" : "Données synchronisées !");
            else showToast(lang === "en" ? "Synchronization failed. Check your connection and access." : "Synchronisation impossible. Vérifiez votre connexion et vos accès.", "error");
          }}
          style={{ background: "rgba(255,255,255,0.18)", color: "white", border: "none", padding: "3px 10px", borderRadius: 4, fontSize: 11, cursor: "pointer", fontWeight: 700 }}
        >
          <Icon name="refresh-cw" size={11} /> {lang === "en" ? "Sync" : "Synchroniser"}
        </button>
      </div>

      <nav className="nav">
        <div className="nav-brand">
          <img
            src="/assets/logo.png"
            alt="CIMKO"
            className="nav-brand-logo"
            onError={(e) => { e.target.src = "/logo.png"; }}
          />
          <span className="nav-brand-title">{t.appName}</span>
        </div>

        <button className="nav-burger" onClick={() => setMenuOpen(v => !v)} aria-label="Menu" aria-expanded={menuOpen}>
          <Icon name={menuOpen ? "x" : "menu"} size={18} />
        </button>

        <div className={"nav-links" + (menuOpen ? " open" : "")}>
          {visibleNav.map(item => (
            <button key={item.id} className={`nav-btn ${activeId === item.id ? "active" : ""}`} onClick={() => { setTab(item.id); setMenuOpen(false); }}>
              <Icon name={item.icon} size={13} /> {item.label}
            </button>
          ))}

          <button className={`nav-btn ${activeId === "account" ? "active" : ""}`} onClick={() => { setTab("account"); setMenuOpen(false); }} title={t.security}>
            <Icon name="shield-check" size={13} /> {t.security}
          </button>

          {!isStandalone && (
            <button className="nav-btn" onClick={installApp}>
              <Icon name="download" size={13} /> {lang === "en" ? "Install app" : "Installer l'application"}
            </button>
          )}
        </div>

        {/* Espace Notifications */}
        <div style={{ position: "relative" }}>
          <button
            className="icon-btn"
            onClick={() => setShowNotifs(!showNotifs)}
            style={{ position: "relative", color: "white", background: "rgba(255,255,255,0.12)", padding: "7px 9px", borderRadius: 8 }}
            title={t.notifications}
          >
            <Icon name="bell" size={14} />
            {unreadNotifs > 0 && (
              <span style={{ position: "absolute", top: -4, right: -4, background: "#C0392B", color: "white", borderRadius: "50%", padding: "1px 5px", fontSize: 9.5, fontWeight: 800 }}>
                {unreadNotifs}
              </span>
            )}
          </button>

          {showNotifs && (
            <div className="notif-panel" style={{ position: "absolute", right: 0, top: 40, width: 310, background: "white", borderRadius: 12, boxShadow: "0 14px 40px rgba(0,0,0,0.25)", zIndex: 500, padding: 14, color: COLORS.text }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid #EEF2F4", paddingBottom: 8, marginBottom: 8 }}>
                <b>{t.notifications}</b>
                <button
                  className="btn tiny secondary"
                  onClick={() => {
                    Api.post("/api/notifications/read-all").catch(()=>{});
                    setNotifs(safeNotifs.map(n => ({ ...n, read: true })));
                  }}
                >
                  {t.markAllRead}
                </button>
              </div>
              <div style={{ maxHeight: 240, overflowY: "auto", display: "flex", flexDirection: "column", gap: 6 }}>
                {safeNotifs.length === 0 ? (
                  <div style={{ fontSize: 12, color: "#93A2AF", textAlign: "center", padding: 12 }}>{t.noNotifs}</div>
                ) : (
                  safeNotifs.map(n => (
                    <div key={n.id} style={{ background: n.read ? "#F8FBFC" : "#E4F5FB", padding: "8px 10px", borderRadius: 6, fontSize: 12 }}>
                      <div style={{ fontWeight: 700, color: COLORS.primaire }}>{n.title}</div>
                      <div style={{ color: COLORS.muted, fontSize: 11.5 }}>{n.body}</div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        <div className="nav-lang">
          <button className={lang === "fr" ? "active" : ""} onClick={() => setLang("fr")}>FR</button>
          <button className={lang === "en" ? "active" : ""} onClick={() => setLang("en")}>EN</button>
        </div>

        <select
          aria-label={lang === "en" ? "Print format" : "Format d'impression"}
          title={lang === "en" ? "Print format (A4, A3…)" : "Format d'impression (A4, A3…)"}
          value={printFormat}
          onChange={event => changePrintFormat(event.target.value)}
          style={{ background: "rgba(255,255,255,0.12)", color: "white", border: "none", borderRadius: 6, padding: "5px 6px", fontSize: 11, fontWeight: 700, maxWidth: 108 }}
        >
          <option value="" style={{ color: "#111" }}>{lang === "en" ? "Doc format" : "Format doc."}</option>
          <option value="a4-portrait" style={{ color: "#111" }}>A4 portrait</option>
          <option value="a4-landscape" style={{ color: "#111" }}>A4 paysage</option>
          <option value="a3-portrait" style={{ color: "#111" }}>A3 portrait</option>
          <option value="a3-landscape" style={{ color: "#111" }}>A3 paysage</option>
          <option value="letter-portrait" style={{ color: "#111" }}>Letter</option>
        </select>

        {/* Profil utilisateur avec Avatar & Déconnexion */}
        <div className="nav-user">
          <img src={userAvatar} alt="User" className="nav-user-avatar" />
          <div className="nav-user-info">
            <div className="nav-user-name">{user.nom}</div>
            <div className="nav-user-role">{ROLE_META[user.role]?.[lang] || user.role}</div>
          </div>
          <button className="icon-btn" onClick={() => Api.logout().then(() => setUser(null))} style={{ background: "rgba(255,255,255,0.12)", color: "white" }} title={t.signout}>
            <Icon name="log-out" size={14} />
          </button>
        </div>
      </nav>

      <div>{renderActive()}</div>

      <footer className="app-credit no-print">
        GMAO CIMKO · Developed by <b>Merdi Kadima</b>
      </footer>
    </div>
  );
}

// Application installable (téléphone / ordinateur) : service worker
if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
  navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).then((registration) => {
    registration.update().catch(() => {});
    navigator.serviceWorker.addEventListener("controllerchange", () => window.location.reload(), { once: true });
  }).catch(() => {});
}

// POINT D'ENTRÉE REACT : DÉMARRE L'AFFICHAGE DANS LA PAGE
const root = ReactDOM.createRoot(document.getElementById("root"));
root.render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
