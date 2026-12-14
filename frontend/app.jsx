// =====================================================================
// GMAO CIMKO — Version Industrielle v4.5 (fichier complet)
// Moteur Work Order Complet (11 Types, 7 Étapes, 5 Pourquoi, Coûts, Timer)
// =====================================================================

const { useState, useEffect, useMemo, useRef } = React;

const {
  LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, Legend, ResponsiveContainer, ComposedChart
} = window.Recharts || Recharts || {};

const toArr = (v, key) => {
  if (Array.isArray(v)) return v;
  if (key && Array.isArray(v?.[key])) return v[key];
  if (Array.isArray(v?.data)) return v.data;
  if (Array.isArray(v?.items)) return v.items;
  if (Array.isArray(v?.list)) return v.list;
  return [];
};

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
    equip: "Équipements",
    stock: "Stock",
    prov: "Prestataires",
    report: "Rapports",
    hist: "Historique",
    reco: "Recommandations",
    map: "Carte",
    admin: "Administration",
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
    equip: "Equipment",
    stock: "Inventory",
    prov: "Providers",
    report: "Reports",
    hist: "History",
    reco: "Recommendations",
    map: "Plant Map",
    admin: "Administration",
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

.module { padding: 22px 28px; }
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
@media(max-width: 980px){ .chart-grid-2{ grid-template-columns: 1fr; } }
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

/* Organigramme Tree Styles */
.org-tree { display: flex; flex-direction: column; align-items: center; gap: 20px; padding: 20px; }
.org-level { display: flex; justify-content: center; gap: 16px; flex-wrap: wrap; }
.org-card { background: white; border: 1px solid #D3DBE1; border-top: 3px solid #175582; border-radius: 10px; padding: 10px 14px; width: 175px; text-align: center; box-shadow: 0 4px 12px rgba(0,0,0,0.06); }
.org-avatar { width: 44px; height: 44px; border-radius: 50%; object-fit: cover; margin-bottom: 6px; border: 2px solid #E3E8EC; }

/* Impression A4 du Rapport CIMKO */
@media print {
  body * { visibility: hidden; }
  #cimko-pdf-print-area, #cimko-pdf-print-area * { visibility: visible; }
  #cimko-pdf-print-area {
    position: absolute; left: 0; top: 0; width: 100%; margin: 0; padding: 20px;
    background: white !important; color: black !important;
  }
  .no-print { display: none !important; }
  .pdf-page-break { page-break-after: always; }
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
  #root div[style*="grid-template-columns: 1.3fr 1fr"]:not(#cimko-pdf-print-area *) { grid-template-columns: 1fr !important; }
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

// =====================================================================
// COMPOSANT : GÉNÉRATEUR QR CODE SVG LOCAL (100% Hors-Ligne)
// =====================================================================
function QrCodeDisplay({ tag, size = 120 }) {
  const containerRef = useRef(null);

  useEffect(() => {
    if (!containerRef.current) return;
    containerRef.current.innerHTML = "";

    try {
      if (window.qrcode) {
        const qr = window.qrcode(0, "M");
        qr.addData("CIMKO:" + tag);
        qr.make();
        const svgString = qr.createSvgTag({ scalable: true });
        containerRef.current.innerHTML = svgString;
        const svgEl = containerRef.current.querySelector("svg");
        if (svgEl) {
          svgEl.style.width = size + "px";
          svgEl.style.height = size + "px";
        }
        return;
      }
    } catch (_) {}

    const img = document.createElement("img");
    img.src = `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&data=${encodeURIComponent("CIMKO:" + tag)}`;
    img.style.width = size + "px";
    img.style.height = size + "px";
    containerRef.current.appendChild(img);
  }, [tag, size]);

  return (
    <div style={{ display: "inline-flex", flexDirection: "column", alignItems: "center", background: "white", padding: 8, borderRadius: 8, border: "1px solid #D3DBE1" }}>
      <div ref={containerRef} style={{ width: size, height: size, display: "flex", alignItems: "center", justifyContent: "center" }} />
      <span className="mono" style={{ fontSize: 10, fontWeight: 700, marginTop: 4, color: COLORS.primaire }}>{tag}</span>
    </div>
  );
}

// =====================================================================
// COMPOSANT : SCANNER QR CODE UNIVERSEL (HTML5-QRCODE)
// =====================================================================
function QrScannerModal({ isOpen, onClose, onDetected, lang = "fr" }) {
  const t = I18N[lang] || I18N.fr;
  const scannerRef = useRef(null);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    if (!isOpen) return;
    let html5Scanner = null;

    const startScanner = async () => {
      try {
        if (window.Html5Qrcode) {
          html5Scanner = new window.Html5Qrcode("qr-camera-feed");
          scannerRef.current = html5Scanner;
          await html5Scanner.start(
            { facingMode: "environment" },
            { fps: 10, qrbox: { width: 220, height: 220 } },
            (decodedText) => {
              const cleanTag = decodedText.replace("CIMKO:", "").trim();
              html5Scanner.stop().then(() => {
                onDetected(cleanTag);
                onClose();
              }).catch(() => {
                onDetected(cleanTag);
                onClose();
              });
            },
            () => {}
          );
        } else {
          setErrorMsg("Moteur caméra en cours de chargement…");
        }
      } catch (err) {
        setErrorMsg("Accès caméra bloqué : vérifiez les autorisations de votre navigateur.");
      }
    };

    const timer = setTimeout(startScanner, 200);

    return () => {
      clearTimeout(timer);
      if (scannerRef.current) {
        try {
          scannerRef.current.stop().catch(() => {});
        } catch (_) {}
      }
    };
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <Modal title={t.scanQr} onClose={onClose} footer={<button className="btn secondary" onClick={onClose}>{t.cancel}</button>}>
      <div style={{ textAlign: "center" }}>
        <div id="qr-camera-feed" style={{ width: "100%", minHeight: 240, background: "#082136", borderRadius: 10, overflow: "hidden" }} />
        {errorMsg && <div style={{ color: "#C0392B", fontSize: 12, marginTop: 8 }}>{errorMsg}</div>}
        <p style={{ fontSize: 12, color: "#5B6B7A", marginTop: 8 }}>Pointez l'objectif vers le QR Code riveté sur le moteur ou la machine</p>

        <div style={{ background: "#EEF2F4", padding: 10, borderRadius: 8, marginTop: 8 }}>
          <span style={{ fontSize: 11, fontWeight: 700 }}>Test immédiat sans caméra :</span>
          <div style={{ display: "flex", gap: 6, justifyContent: "center", marginTop: 6, flexWrap: "wrap" }}>
            <button className="btn tiny primary" onClick={() => { onDetected("111.AF060M01"); onClose(); }}>111.AF060M01</button>
            <button className="btn tiny primary" onClick={() => { onDetected("431.MD140M01"); onClose(); }}>431.MD140M01</button>
            <button className="btn tiny primary" onClick={() => { onDetected("212.HC100M01"); onClose(); }}>212.HC100M01</button>
          </div>
        </div>
      </div>
    </Modal>
  );
}

// =====================================================================
// COMPOSANT : RAPPORT PDF OFFICIEL CIMKO (DYNAMIQUE, BILINGUE & VRAIS NOMS)
// =====================================================================
function PrintableCimkoReport({ report, users, onClose, onSaved, canEditImages = false }) {
  const [reportLang, setReportLang] = useState("fr");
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

  const isFr = reportLang === "fr";

  return (
    <Modal title={isFr ? "Rapport d'Intervention Officiel CIMKO" : "Official CIMKO Intervention Report"} maxWidth={880} onClose={onClose}
      footer={<>
        <button className="btn secondary" onClick={onClose}>{isFr ? "Fermer" : "Close"}</button>
        <button className="btn primary" onClick={() => window.print()}><Icon name="printer" size={14} /> {isFr ? "Imprimer / Exporter PDF" : "Print / Export PDF"}</button>
      </>}>

      <div className="no-print" style={{ background: "#EEF2F4", padding: "10px 14px", borderRadius: 8, display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14, flexWrap: "wrap", gap: 10 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontSize: 12, fontWeight: 700 }}>Langue du document :</span>
          <div className="nav-lang" style={{ background: "white", border: "1px solid #D3DBE1" }}>
            <button className={reportLang === "fr" ? "active" : ""} onClick={() => setReportLang("fr")}>FR</button>
            <button className={reportLang === "en" ? "active" : ""} onClick={() => setReportLang("en")}>EN</button>
          </div>
        </div>
        {canEditImages && images.length < 2 && (
          <label className="btn tiny primary" style={{ cursor: "pointer" }}>
            <Icon name="camera" size={13} /> {isFr ? "Joindre une photo au rapport" : "Attach a report photo"}
            <input type="file" accept="image/*" onChange={handleAddImage} style={{ display: "none" }} />
          </label>
        )}
      </div>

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
        <td colspan="8" class="header-title">${deptTitle} MAINTENANCE REGISTER RECORD</td>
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
        <td class="data-cell-center">${areaCode}</td>
        <td class="data-cell"><b>${o.equipmentTag || ""}</b></td>
        <td class="data-cell">${o.equipmentName || ""}</td>
        <td class="data-cell">${problem}</td>
        <td class="data-cell">${action}</td>
        <td class="data-cell-center">${dept}</td>
        <td class="data-cell-center">${o.createdOn || ""}</td>
        <td class="data-cell-center">${o.dueDate || ""}</td>
        <td class="data-cell-center">${status}</td>
        <td class="data-cell">${comment}</td>
        <td class="data-cell">${resp}</td>
        <td class="data-cell-center">${feedbackDate}</td>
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
        <button className="btn primary" onClick={() => window.print()}><Icon name="printer" size={14} /> Imprimer l'organigramme</button>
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
function AuthScreen({ onLogin, lang = "fr", notice = "" }) {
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
  const [q, setQ] = useState("");
  const [deptF, setDeptF] = useState("all");
  const [form, setForm] = useState(null);
  const [createdSummary, setCreatedSummary] = useState(null);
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
        showToast("Compte mis à jour !");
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
      showToast("Compte supprimé !");
      triggerRefresh();
    } catch (e) { alert("Erreur : " + e.message); }
  }

  async function toggleActif(u) {
    const updated = await Api.put("/api/users/" + u.id, { ...u, actif: !u.actif });
    setUsers(safeUsers.map(x => x.id === u.id ? updated : x));
    triggerRefresh();
  }

  return (
    <div className="module">
      <div className="module-header">
        <div className="module-title-block">
          <div className="title">{t.admin}</div>
          <div className="sub">Gestion des profils et organigramme de maintenance</div>
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <button className="btn secondary" onClick={() => setShowOrgChart(true)} style={{ background: "white", color: COLORS.primaire }}>
            <Icon name="git-pull-request" size={14} /> Organigramme Départemental
          </button>
          <button className="btn primary" onClick={()=>setForm({ _new:true, nom:"", matricule:"", email:"", role:"technicien", dept:"electrique", actif:true, password:"" })}>
            <Icon name="user-plus" size={14} /> Nouveau compte
          </button>
        </div>
      </div>

      <div className="toolbar">
        <div className="search"><Icon name="search" size={14} /><input placeholder={t.search} value={q} onChange={e=>setQ(e.target.value)} /></div>
        <div className="filter-pills">
          <button className={`filter-pill ${deptF==="all"?"is-active":""}`} onClick={()=>setDeptF("all")}>Tous</button>
          <button className={`filter-pill ${deptF==="electrique"?"is-active":""}`} onClick={()=>setDeptF("electrique")}>Électrique</button>
          <button className={`filter-pill ${deptF==="mecanique"?"is-active":""}`} onClick={()=>setDeptF("mecanique")}>Mécanique</button>
        </div>
      </div>

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Agent</th>
              <th>Matricule</th>
              <th>Rôle</th>
              <th>Département</th>
              <th>Statut</th>
              <th style={{ textAlign:"right" }}>Actions</th>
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
                  <td>{u.actif ? <span className="badge ok">Actif</span> : <span className="badge danger">Suspendu</span>}</td>
                  <td style={{ textAlign:"right" }}>
                    <div style={{ display:"inline-flex", gap:6 }}>
                      <button className="btn secondary tiny" onClick={()=>setForm(u)}>Modifier</button>
                      <button className="btn secondary tiny" onClick={()=>toggleActif(u)}>{u.actif ? "Suspendre" : "Activer"}</button>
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
        <Modal title={form._new ? "Nouveau compte agent" : "Modifier " + form.nom} onClose={()=>setForm(null)} footer={<>
          <button className="btn secondary" onClick={()=>setForm(null)}>{t.cancel}</button>
          <button className="btn primary" onClick={save}>{t.save}</button>
        </>}>
          <div className="field"><span>Nom complet</span><input value={form.nom} onChange={e=>setForm({...form, nom:e.target.value})} placeholder="Jean Kalonji" required /></div>
          <div className="field-row">
            <div className="field"><span>Matricule</span><input value={form.matricule} onChange={e=>setForm({...form, matricule:e.target.value})} placeholder="EL-0410" required /></div>
            <div className="field"><span>Email</span><input value={form.email} onChange={e=>setForm({...form, email:e.target.value})} placeholder="j.kalonji@cimko.cd" required /></div>
          </div>
          {form._new && (
            <div className="field">
              <span style={{ color: COLORS.primaire, fontWeight: 700 }}>Mot de passe provisoire (facultatif) :</span>
              <input value={form.password || ""} onChange={e=>setForm({...form, password: e.target.value})} placeholder="Laisser vide : un mot de passe sécurisé sera généré" />
              <span style={{ fontSize: 11, fontWeight: 400, color: COLORS.subtle }}>L'agent devra le remplacer à sa première connexion (10 caractères minimum si vous en saisissez un).</span>
            </div>
          )}
          <div className="field-row">
            <div className="field"><span>Rôle</span>
              <select value={form.role} onChange={e=>setForm({...form, role:e.target.value})}>
                {Object.entries(ROLE_META).map(([k,v]) => <option key={k} value={k}>{v[lang] || v.fr}</option>)}
              </select>
            </div>
            {form.role !== "gestionnaire" && (
              <div className="field"><span>Département</span>
                <select value={form.dept || "electrique"} onChange={e=>setForm({...form, dept:e.target.value})}>
                  <option value="electrique">Électrique</option>
                  <option value="mecanique">Mécanique</option>
                </select>
              </div>
            )}
          </div>
        </Modal>
      )}

      {createdSummary && (
        <Modal title="Compte créé avec succès !" onClose={()=>setCreatedSummary(null)} footer={
          <button className="btn primary" onClick={()=>setCreatedSummary(null)}>J'ai bien noté les accès</button>
        }>
          <div style={{ background: "#E4F5EC", border: "1px solid #1E8E5A", borderRadius: 8, padding: 14 }}>
            <div style={{ fontSize: 13, marginBottom: 8 }}>Accès à transmettre à l'employé :</div>
            <div style={{ display: "grid", gridTemplateColumns: "90px 1fr", gap: 6, fontSize: 13 }}>
              <b>Nom :</b> <div>{createdSummary.nom}</div>
              <b>Matricule :</b> <div className="mono">{createdSummary.matricule}</div>
              <b>Email :</b> <div>{createdSummary.email}</div>
              <b>Mot de passe :</b> <div className="mono" style={{ fontSize: 17, fontWeight: 800, color: "#175582" }}>{createdSummary.password}</div>
            </div>
          </div>
        </Modal>
      )}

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
      showToast("Statut mis à jour : " + (t["st_" + targetStatus] || targetStatus));
      triggerRefresh();
    } catch (e) { showToast("Erreur : " + e.message, "error"); }
  }

  async function reopenWorkOrder(ot) {
    try {
      const updated = await Api.put("/api/ots/" + ot.id, { status: "execution" });
      setOts(safeOts.map(o => o.id === ot.id ? updated : o));
      setDetail(updated);
      showToast("OT rouvert avec succès pour intervention !");
      triggerRefresh();
    } catch (e) { showToast("Erreur : " + e.message, "error"); }
  }

  async function saveRca(ot, rcaData) {
    try {
      const payload = { rca: rcaData };
      if (ot.status === "execution") payload.status = "controle";
      const updated = await Api.put("/api/ots/" + ot.id, payload);
      setOts(safeOts.map(o => o.id === ot.id ? updated : o));
      setDetail(updated);
      showToast("Analyse 5 Pourquoi & Rapport enregistrés !");
      triggerRefresh();
    } catch (e) { showToast("Erreur : " + e.message, "error"); }
  }

  async function consumePart(ot, partId, qty) {
    try {
      const amount = Number(qty || 1);
      const targetPart = safeParts.find(p => p.id === partId);
      if (!targetPart) return alert("Pièce introuvable.");
      if (targetPart.qty < amount) return alert(`Stock insuffisant (${targetPart.qty} disponibles en magasin).`);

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
      showToast(`Pièce déduite (-${amount}) et coût ajouté à l'OT !`);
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
          { phase: "avant", label: "Consignation électrique & cadenas LOTO vérifié", checked: false },
          { phase: "avant", label: "Contrôle des EPI requis et permis de travail", checked: false },
          { phase: "pendant", label: "Inspection préliminaire et démontage sécurisé", checked: false },
          { phase: "pendant", label: "Remplacement / Graissage / Réparation", checked: false },
          { phase: "apres", label: "Contrôle d'alignement laser & vibrations", checked: false },
          { phase: "apres", label: "Nettoyage du poste et déconsignation", checked: false },
        ],
        partsUsed: [],
        rca: null,
        durationMinutes: 0
      };
      const o = await Api.post("/api/ots", payload);
      setOts([o, ...safeOts]);
      showToast("OT enregistré sous le numéro " + o.number);
      setForm(null);
      triggerRefresh();
    } catch (e) { alert("Erreur création OT : " + e.message); }
  }

  const overdueCount = safeOts.filter(o => o.dueDate && o.dueDate < todayStr && o.status !== "cloture").length;

  return (
    <div className="module">
      <div className="module-header">
        <div className="module-title-block">
          <div className="title">{t.ot}</div>
          <div className="sub">{safeOts.length} ordres de travail gérés · Usine de Songololo</div>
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
              <th>Priorité</th>
              <th>Statut</th>
              <th>Échéance</th>
              <th>Coût Total</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map(o => {
              const isOverdue = o.dueDate && o.dueDate < todayStr && o.status !== "cloture";
              const partsCost = (o.partsUsed || []).reduce((acc, p) => acc + (p.totalPrice || p.qty * (p.unitPrice || 0) || 0), 0);
              const laborCost = Math.round((Number(o.durationMinutes || 45) / 60) * 25);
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
                    ${totalCost}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {detail && (
        <OTDrawer 
          ot={detail} 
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
          onSetWaitingParts={() => updateStatus(detail, "attente_pieces")}
          onReopen={() => reopenWorkOrder(detail)}
          onSignAndClose={(signData, supervisorSign) => updateStatus(detail, "cloture", { signature_tech: signData, signature_supervisor: supervisorSign, closedAt: new Date().toISOString() })}
          onSaveRca={rcaData => saveRca(detail, rcaData)}
          onUpdateDuration={async (minutes) => {
            try {
              const updated = await Api.put("/api/ots/" + detail.id, { durationMinutes: minutes });
              setOts(safeOts.map(o => o.id === detail.id ? updated : o));
              setDetail(updated);
            } catch (e) { showToast("Durée non enregistrée : " + e.message, "error"); }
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
  const [f, setF] = useState(form);
  const [selectedTag, setSelectedTag] = useState(form?.tag || form?.equipmentTag || "");
  const [techF, setTechF] = useState("");
  const [supF, setSupF] = useState("");
  const [dueDateF, setDueDateF] = useState(form?.dueDate || new Date().toISOString().slice(0, 10));

  const safeEquips = toArr(equipments);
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
    if (!selectedTag || !f.equipmentName) return alert("Sélectionnez un équipement.");
    const sup = supF || safeUsers.find(u => u?.role === "superviseur" && u?.actif && (!f.dept || u.dept === f.dept))?.nom || "";
    onCreate({ ...f, technicianId: techF || null, superviseur: sup, dueDate: dueDateF });
  }

  return (
    <Modal title={t.newOt} onClose={onClose} footer={<>
      <button className="btn secondary" onClick={onClose}>{t.cancel}</button>
      <button className="btn primary" onClick={submit}>{t.create}</button>
    </>}>
      <div className="field-row">
        <div className="field">
          <span>Type d'intervention (11 Types)</span>
          <select value={f.type || "correctif"} onChange={e=>setF({...f, type:e.target.value})}>
            {Object.entries(OT_TYPE_META).map(([k, v]) => (
              <option key={k} value={k}>{v[lang] || v.fr}</option>
            ))}
          </select>
        </div>
        <div className="field">
          <span>Priorité</span>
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
        <textarea value={f.description || ""} rows={3} onChange={e=>setF({...f, description:e.target.value})} placeholder="Détail des anomalies constatées ou travaux à réaliser..." required />
      </div>

      <div className="field-row">
        <div className="field">
          <span>Date cible d'échéance</span>
          <input type="date" value={dueDateF} onChange={e => setDueDateF(e.target.value)} required />
        </div>
        <div className="field">
          <span>{t.assignedTech}</span>
          <select value={techF} onChange={e=>setTechF(e.target.value)}>
            <option value="">Non assigné (à attribuer plus tard)</option>
            {safeUsers.filter(u=>u?.role==="technicien" && u?.actif).map(u => <option key={u.id} value={u.id}>{u.nom} ({u.matricule})</option>)}
          </select>
        </div>
      </div>
    </Modal>
  );
}

// =====================================================================
// TIROIR OT ENRICHI : 7 ÉTAPES, TIMER, CALCUL COÛTS, 5 POURQUOI & DOUBLE SIGNATURE
// =====================================================================
function OTDrawer({ ot, users, parts, user, onReportSaved, lang = "fr", showToast = () => {}, onConsumePart, onClose, onAdvanceDirect, onSetWaitingParts, onReopen, onSignAndClose, onSaveRca, onUpdateDuration, onToggleTask }) {
  const t = I18N[lang] || I18N.fr;
  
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
  const [showPdf, setShowPdf] = useState(false);

  // Chronomètre de travail en direct
  const [timerRunning, setTimerRunning] = useState(false);
  const [elapsedMinutes, setElapsedMinutes] = useState(Number(ot.durationMinutes || 0));

  useEffect(() => {
    let interval = null;
    if (timerRunning) {
      interval = setInterval(() => {
        setElapsedMinutes(m => {
          const next = m + 1;
          onUpdateDuration(next);
          return next;
        });
      }, 60000);
    }
    return () => clearInterval(interval);
  }, [timerRunning]);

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

  // Calcul dynamique des coûts
  const partsTotalCost = (ot.partsUsed || []).reduce((acc, p) => acc + (p.totalPrice || p.qty * (p.unitPrice || 0) || 0), 0);
  const laborTotalCost = Math.round((elapsedMinutes / 60) * 25); // Taux standard 25$/h
  const grandTotalCost = partsTotalCost + laborTotalCost;

  return (
    <Drawer eyebrow={`OT · ${ot.number}`} title={ot.equipmentName} subtitle={`${ot.equipmentTag} · ${ot.zoneCode ? `Zone ${ot.zoneCode}` : "—"}`} onClose={onClose}
      footer={
        <div style={{ display: "flex", gap: 8, width: "100%", justifyContent: "space-between", flexWrap: "wrap", alignItems: "center" }}>
          <button className="btn secondary" onClick={() => setShowPdf(true)}>
            <Icon name="file-text" size={13} /> Rapport PDF CIMKO
          </button>
          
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
                <button className="btn primary" onClick={onAdvanceDirect}>
                  Étape suivante <Icon name="arrow-right" size={13} />
                </button>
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
          <div style={{ fontFamily: "Barlow", fontSize: 24, fontWeight: 800, color: "#0E3A5C", margin: "4px 0" }}>
            {Math.floor(elapsedMinutes / 60)}h {elapsedMinutes % 60}m
          </div>
          {ot.status !== "cloture" && (
            <button 
              className={`btn tiny ${timerRunning ? "danger" : "primary"}`} 
              onClick={() => setTimerRunning(!timerRunning)}
              style={{ width: "100%", justifyContent: "center" }}
            >
              <Icon name={timerRunning ? "pause" : "play"} size={12} />
              {timerRunning ? t.stopTimer : t.startTimer}
            </button>
          )}
        </div>

        {/* Boîte Coûts Réels de l'Intervention */}
        <div style={{ background: "#F8FBFC", border: "1px solid #D3DBE1", borderRadius: 10, padding: 12 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: "#5B6B7A" }}>{t.totalCost} :</div>
          <div style={{ fontFamily: "Barlow", fontSize: 24, fontWeight: 800, color: COLORS.ok, margin: "4px 0" }}>
            ${grandTotalCost}
          </div>
          <div style={{ fontSize: 10.5, color: COLORS.muted }}>
            MO: ${laborTotalCost} · Pièces: ${partsTotalCost}
          </div>
        </div>

      </div>

      <div style={{ fontSize: 13, background: "#FFF", padding: 12, borderRadius: 8, border: "1px solid #E3E8EC", margin: "10px 0" }}>
        <b>Description :</b> {ot.description || "Aucune description fournie."}
      </div>

      {/* CHECKLIST OPÉRATOIRE EN 3 PHASES */}
      <div style={{ background: "white", border: "1px solid #E3E8EC", borderRadius: 10, padding: 14, margin: "14px 0" }}>
        <div style={{ fontSize: 12.5, fontWeight: 700, color: "#0E3A5C", marginBottom: 10, display: "flex", alignItems: "center", gap: 6 }}>
          <Icon name="check-square" size={14} /> Checklists & Gammes Opératoires Terrain :
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {(ot.tasks || []).map((task, i) => {
            const isChecked = typeof task === "object" ? !!task.checked : false;
            const label = typeof task === "object" ? task.label : task;
            return (
              <label key={i} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12.5, cursor: "pointer" }}>
                <input type="checkbox" checked={isChecked} onChange={() => onToggleTask(i)} />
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
          <Icon name="shield-alert" size={14} /> Sécurité Usine & Permis LOTO :
        </div>
        <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, cursor: "pointer", fontWeight: 600 }}>
          <input type="checkbox" checked={lotoChecked} onChange={(e) => setLotoChecked(e.target.checked)} />
          <span>{t.lotoCheck} (Cadenas consignation posé)</span>
        </label>
      </div>

      {/* PIÈCES DÉJÀ CONSOMMÉES SUR CET OT */}
      {(ot.partsUsed || []).length > 0 && (
        <div style={{ background: "#EEF2F4", borderRadius: 8, padding: 10, margin: "12px 0" }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: COLORS.text, marginBottom: 4 }}>Pièces déduites du magasin :</div>
          {ot.partsUsed.map((p, i) => (
            <div key={i} style={{ fontSize: 12, display: "flex", justifyContent: "space-between", margin: "2px 0" }}>
              <span>{p.ref} - {p.name || "Article"}</span>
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
          <select value={selectedPart} onChange={e=>setSelectedPart(e.target.value)} style={{ flex: 1, padding: 7, borderRadius: 6, border: "1px solid #D3DBE1" }}>
            <option value="">-- {t.stock} ({safeParts.length} réf) --</option>
            {safeParts.map(p => <option key={p.id} value={p.id}>{p.ref} - {p.name} (Dispo: {p.qty})</option>)}
          </select>
          <input type="number" min="1" value={partQty} onChange={e=>setPartQty(e.target.value)} style={{ width: 60, padding: 7, borderRadius: 6, border: "1px solid #D3DBE1" }} />
          <button className="btn primary tiny" onClick={()=>{ if (selectedPart) onConsumePart(ot, selectedPart, partQty); }}>{t.deductStock}</button>
        </div>
      </div>

      {/* ANALYSE DES CAUSES RACINES : MÉTHODE DES 5 POURQUOI (RCA) */}
      <div style={{ background: "white", border: "1px solid #E3E8EC", borderRadius: 10, padding: 14, margin: "14px 0" }}>
        <div style={{ fontWeight: 700, fontSize: 12.5, color: "#0E3A5C", marginBottom: 8 }}>
          <Icon name="help-circle" size={14} /> Analyse Cause Racine (Les 5 Pourquoi) :
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 12 }}>
          <input value={why1} onChange={e => setWhy1(e.target.value)} placeholder="1. Pourquoi la machine s'est-elle arrêtée ?" style={{ padding: 6, borderRadius: 6, border: "1px solid #D3DBE1" }} />
          <input value={why2} onChange={e => setWhy2(e.target.value)} placeholder="2. Pourquoi ?" style={{ padding: 6, borderRadius: 6, border: "1px solid #D3DBE1" }} />
          <input value={why3} onChange={e => setWhy3(e.target.value)} placeholder="3. Pourquoi ?" style={{ padding: 6, borderRadius: 6, border: "1px solid #D3DBE1" }} />
          <input value={why4} onChange={e => setWhy4(e.target.value)} placeholder="4. Pourquoi ?" style={{ padding: 6, borderRadius: 6, border: "1px solid #D3DBE1" }} />
          <input value={why5} onChange={e => setWhy5(e.target.value)} placeholder="5. Pourquoi (Cause Racine Finale) ?" style={{ padding: 6, borderRadius: 6, border: "1px solid #D3DBE1", fontWeight: 700 }} />
          
          <div style={{ marginTop: 6, fontWeight: 700 }}>{t.remedy} :</div>
          <textarea rows={2} value={remedy} onChange={e => setRemedy(e.target.value)} placeholder="Action corrective appliquée..." style={{ padding: 6, borderRadius: 6, border: "1px solid #D3DBE1" }} />
          
          <button className="btn primary tiny" style={{ alignSelf: "flex-end", marginTop: 4 }} onClick={() => onSaveRca({ why1, why2, why3, why4, why5, cause: why5 || why1, remedy })}>
            <Icon name="save" size={12} /> {t.validateRca}
          </button>
        </div>
      </div>

      {/* DOUBLE SIGNATURE ÉLECTRONIQUE (TECHNICIEN + SUPERVISEUR) */}
      <div style={{ borderTop: "1px solid #EEF2F4", paddingTop: 14 }}>
        <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 8 }}>Validation & Double Signature :</div>
        
        {/* Signature Technicien */}
        <SignatureCanvasPad 
          title="1. Signature du Technicien Exécutant"
          lang={lang} 
          onSave={(signData) => {
            setTechSignature(signData);
            showToast("Signature technicien enregistrée !");
          }} 
        />
        
        {/* Signature Superviseur */}
        <SignatureCanvasPad 
          title="2. Signature d'Approbation du Superviseur"
          lang={lang} 
          onSave={(signData) => {
            setSupSignature(signData);
            onSignAndClose(techSignature || signData, signData);
          }} 
        />
      </div>

      {showPdf && <PrintableCimkoReport
        report={ot}
        users={users}
        onClose={() => setShowPdf(false)}
        onSaved={onReportSaved}
        canEditImages={["gestionnaire", "manager", "deputy", "assistant", "superviseur"].includes(user?.role) || ot.technicianId === user?.id}
      />}
    </Drawer>
  );
}

// =====================================================================
// 4) Module Planning avec VUE CALENDRIER & VUE GANTT
// =====================================================================
function PlanningModule({ ots, setOts, equipments, users, user, lang = "fr", showToast, triggerRefresh }) {
  const t = I18N[lang] || I18N.fr;
  const today = new Date();
  const [viewMode, setViewMode] = useState("calendar");
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth());
  const [form, setForm] = useState(null);
  const [detail, setDetail] = useState(null);
  const [planTasks, setPlanTasks] = useState([]);
  const canEditPlan = user?.permissions?.includes("plan_edit") || user?.role === "gestionnaire";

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
  
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstDay = (new Date(year, month, 1).getDay() + 6) % 7;

  const safeOts = toArr(ots);
  const monthTasks = useMemo(() => safeOts.filter(o => {
    const plannedDate = o?.dueDate || o?.createdOn;
    if (!plannedDate) return false;
    const d = new Date(plannedDate);
    return d.getFullYear() === year && d.getMonth() === month;
  }), [safeOts, year, month]);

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
        ...data, type: "preventif", status: "planification", priority: "normale",
        description: data.description || `Maintenance préventive ${data.tag || ""}`.trim(),
        zoneCode: data.zoneCode,
        dueDate: data.date, tasks: [], partsUsed: [], rca: null
      });
      createdOt = o;
      const plan = await Api.post("/api/plan", {
        otId: o.id, date: data.date, zoneCode: data.zoneCode,
        type: data.type === "vibration" ? "predictif" : data.type === "inspection" || data.type === "thermique" ? "inspection" : "preventif",
        technicianId: data.technicianId || undefined,
        title: `PM ${data.tag} · ${data.type || "preventif"}`,
        notes: `OT lié : ${o.number}`
      });

      setOts([o, ...safeOts]);
      setPlanTasks([plan, ...planTasks]);
      showToast("Intervention planifiée !");
      setForm(null);
      triggerRefresh();
    } catch (e) {
      alert(createdOt
        ? `L'OT ${createdOt.number} a été créé, mais son inscription au planning a échoué. Vérifiez les données et le statut du planning avant de réessayer. ${e.message}`
        : "La planification n'a pas pu être enregistrée. Vérifiez vos droits et réessayez. " + e.message);
      if (createdOt) setOts([createdOt, ...safeOts]);
    }
  }

  async function advancePlan(plan) {
    const nextStatus = plan.status === "brouillon" ? "approuve" : "attribue";
    try {
      const updated = await Api.post(`/api/plan/${plan.id}/status`, { status: nextStatus });
      setPlanTasks(planTasks.map(item => item.id === updated.id ? updated : item));
      showToast(nextStatus === "approuve" ? "Planning approuvé." : "Tâche attribuée.");
    } catch (e) {
      showToast(e.message, "error");
    }
  }

  return (
    <div className="module">
      <div className="module-header">
        <div className="module-title-block">
          <div className="title">{t.planTitle}</div>
          <div className="sub">{t.planSub} · {currentMonths[month]} {year}</div>
        </div>
        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <div className="nav-lang" style={{ background: "rgba(255,255,255,0.2)", padding: 2 }}>
            <button className={viewMode === "calendar" ? "active" : ""} onClick={() => setViewMode("calendar")}>
              <Icon name="calendar" size={12} /> Calendrier
            </button>
            <button className={viewMode === "gantt" ? "active" : ""} onClick={() => setViewMode("gantt")}>
              <Icon name="bar-chart-horizontal" size={12} /> Diagramme de Gantt
            </button>
          </div>
          {canEditPlan && (
            <button className="btn primary" onClick={()=>setForm({ date: new Date().toISOString().slice(0,10), type: "graissage" })}>
              <Icon name="plus" size={14} /> {t.scheduleMaint}
            </button>
          )}
        </div>
      </div>

      <div className="toolbar">
        <div style={{ display: "flex", gap: 8, alignItems: "center", background: "white", padding: 4, borderRadius: 8, border: "1px solid #E3E8EC" }}>
          <button className="icon-btn" onClick={()=>setMonth(m => m === 0 ? 11 : m - 1)}><Icon name="chevron-left" /></button>
          <b>{currentMonths[month]} {year}</b>
          <button className="icon-btn" onClick={()=>setMonth(m => m === 11 ? 0 : m + 1)}><Icon name="chevron-right" /></button>
        </div>
        <div style={{ fontSize: 12, color: COLORS.muted }}>
          <b>{monthTasks.length}</b> intervention(s) sur ce mois
        </div>
      </div>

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
                    <button key={item.id} className="cal-chip" onClick={()=>setDetail(item)}>
                      {item.equipmentTag}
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
            <div className="gantt-task-col">Tâche / Équipement</div>
            <div className="gantt-timeline-col">
              {Array.from({ length: daysInMonth }, (_, idx) => (
                <div key={idx} style={{ textAlign: "center", fontSize: 10, color: "#888", borderRight: "1px dashed #E3E8EC" }}>
                  {idx + 1}
                </div>
              ))}
            </div>
          </div>
          {monthTasks.length === 0 ? (
            <div style={{ padding: 24, textAlign: "center", color: "#888" }}>Aucune intervention planifiée sur ce mois pour le Gantt.</div>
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

      {form && <PlanTaskModal form={form} equipments={toArr(equipments)} users={toArr(users)} lang={lang} onClose={()=>setForm(null)} onCreate={createTask} />}
      {detail && (
        <Drawer eyebrow="Planning" title={detail.equipmentName} subtitle={detail.equipmentTag} onClose={()=>setDetail(null)}>
          <div style={{ marginTop: 10 }}>Date prévue : <b>{detail.dueDate || detail.createdOn}</b></div>
          <div style={{ marginTop: 10 }}>{detail.description || "Maintenance programmée."}</div>
          {(() => {
            const plan = planTasks.find(item => item.otId === detail.id);
            if (!plan) return <div style={{ marginTop: 12, color: COLORS.muted }}>Aucune approbation de planning associée.</div>;
            const assigned = toArr(users).find(item => item.id === plan.technicianId);
            const canApprove = plan.status === "brouillon" && user?.permissions?.includes("plan_sign");
            const canAssign = plan.status === "approuve" && user?.permissions?.includes("ot_assign") && !!plan.technicianId;
            return (
              <div style={{ marginTop: 12, padding: 10, background: "#F8FBFC", borderRadius: 8 }}>
                <div>Approbation : <b>{plan.status}</b></div>
                <div>Technicien : <b>{assigned?.nom || "À attribuer"}</b></div>
                {canApprove && <button className="btn primary tiny" style={{ marginTop: 8 }} onClick={() => advancePlan(plan)}>Approuver</button>}
                {plan.status === "approuve" && !plan.technicianId && <div style={{ marginTop: 8, color: COLORS.warn }}>Attribuez un technicien sur l'OT avant de confirmer l'attribution.</div>}
                {canAssign && <button className="btn primary tiny" style={{ marginTop: 8 }} onClick={() => advancePlan(plan)}>Confirmer l'attribution</button>}
                {plan.status === "attribue" && detail.status !== "cloture" && <div style={{ marginTop: 8, color: COLORS.muted }}>La réalisation sera confirmée à la clôture de l'OT et de son rapport.</div>}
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
  const [f, setF] = useState(form);
  const [selectedTag, setSelectedTag] = useState("");
  const safeEquips = toArr(equipments);
  const technicians = toArr(users).filter(u => u?.role === "technicien" && u.actif);

  function onSelectEquipment(tag) {
    setSelectedTag(tag);
    const eq = safeEquips.find(e => e.tag === tag);
    if (eq) {
      setF(prev => ({
        ...prev, tag: eq.tag, equipment: eq.tag, equipmentName: eq.name,
        zoneCode: String(eq.zoneId || "").replace("z", ""), dept: eq.subdept || ""
      }));
    }
  }

  function submit(ev) {
    if (ev) ev.preventDefault();
    if (!selectedTag || !f.equipmentName) return alert("Sélectionnez un équipement.");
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
      <div className="field"><span>Type</span>
        <select value={f.type} onChange={e=>setF({...f, type:e.target.value})}>
          <option value="graissage">Graissage</option>
          <option value="inspection">Inspection</option>
          <option value="vibration">Vibration</option>
          <option value="thermique">Thermographie</option>
        </select>
      </div>
      <div className="field"><span>Date</span>
        <input type="date" value={f.date} onChange={e=>setF({...f, date:e.target.value})} required />
      </div>
      <div className="field"><span>Technicien à attribuer (facultatif)</span>
        <select value={f.technicianId || ""} onChange={e=>setF({...f, technicianId:e.target.value || null})}>
          <option value="">À attribuer ultérieurement</option>
          {technicians.map(u => <option key={u.id} value={u.id}>{u.nom} · {u.matricule}</option>)}
        </select>
      </div>
    </Modal>
  );
}

// =====================================================================
// 5) Module Stock
// =====================================================================
function StockModule({ parts, setParts, lang = "fr", showToast, triggerRefresh }) {
  const t = I18N[lang] || I18N.fr;
  const [q, setQ] = useState("");
  const [detail, setDetail] = useState(null);
  const [form, setForm] = useState(null);
  const [moveForm, setMoveForm] = useState(null);

  const safeParts = toArr(parts);
  const filtered = safeParts.filter(p => p && ((p.ref || "") + " " + (p.name || "")).toLowerCase().includes(q.toLowerCase()));
  const lowStockCount = safeParts.filter(p => p && p.qty <= p.threshold).length;

  async function createPart() {
    if (!form.ref || !form.name) return alert("Remplissez la référence et la désignation.");
    try {
      const p = await Api.post("/api/parts", { ...form, qty: Number(form.qty || 0), price: Number(form.price || 0) });
      setParts([...safeParts, p]);
      showToast("Article créé au stock !");
      setForm(null);
      triggerRefresh();
    } catch (e) { alert("Erreur : " + e.message); }
  }

  async function registerMovement(part, type, qty, reason) {
    if (Number(qty) <= 0) return alert("Quantité invalide.");
    try {
      const updated = await Api.post("/api/parts/" + part.id + "/movement", { type, qty: Number(qty), reason });
      setParts(safeParts.map(x => x.id === updated.id ? { ...x, qty: updated.qty } : x));
      setDetail({ ...part, qty: updated.qty });
      showToast("Mouvement enregistré !");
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
          footer={<button className="btn primary" onClick={()=>setMoveForm({ type: "entree", qty: 1, reason: "Réapprovisionnement" })}><Icon name="arrow-down-circle" size={13} /> Entrée / Sortie</button>}>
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
            <div className="field"><span>Catégorie</span>
              <select value={form.category} onChange={e=>setForm({...form, category:e.target.value})}>
                <option value="roulements">Roulements</option>
                <option value="courroies">Courroies</option>
                <option value="joints">Joints</option>
                <option value="filtres">Filtres</option>
                <option value="electrique">Électrique</option>
                <option value="instrumentation">Instrumentation</option>
                <option value="lubrifiants">Lubrifiants</option>
                <option value="mecanique">Mécanique</option>
                <option value="visserie">Visserie</option>
                <option value="autre">Autre</option>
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
            <div className="field"><span>Fournisseur</span><input value={form.supplier} onChange={e=>setForm({...form, supplier:e.target.value})} /></div>
            <div className="field"><span>{t.partPrice} (USD)</span><input type="number" min="0" step="0.01" value={form.price} onChange={e=>setForm({...form, price:e.target.value})} /></div>
          </div>
          <div className="field"><span>Emplacement magasin</span><input value={form.location} onChange={e=>setForm({...form, location:e.target.value})} placeholder="Rayon / casier" /></div>
        </Modal>
      )}

      {moveForm && (
        <Modal title="Mouvement Magasin" onClose={()=>setMoveForm(null)} footer={<>
          <button className="btn secondary" onClick={()=>setMoveForm(null)}>{t.cancel}</button>
          <button className="btn primary" onClick={()=>registerMovement(detail, moveForm.type, moveForm.qty, moveForm.reason)}>{t.save}</button>
        </>}>
          <div className="field"><span>Type</span>
            <select value={moveForm.type} onChange={e=>setMoveForm({...moveForm, type:e.target.value})}>
              <option value="entree">Entrée Magasin</option>
              <option value="sortie">Sortie Magasin</option>
            </select>
          </div>
          <div className="field"><span>{t.partQty}</span>
            <input type="number" min="1" value={moveForm.qty} onChange={e=>setMoveForm({...moveForm, qty:e.target.value})} required />
          </div>
          <div className="field"><span>Motif</span>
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
    if (!form.name) return alert("Le nom est obligatoire.");
    try {
      const p = await Api.post("/api/providers", form);
      setProviders([...safeProviders, p]);
      showToast("Sous-traitant enregistré !");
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
      showToast("OT rattaché au contrat !");
      triggerRefresh();
    } catch (e) { alert("Erreur : " + e.message); }
  }

  return (
    <div className="module">
      <div className="module-header">
        <div className="module-title-block"><div className="title">{t.prov}</div><div className="sub">Suivi des contrats et des OTs délégués</div></div>
        <div className="module-stats"><div className="stat"><div className="stat-num ok">{safeProviders.filter(p=>p?.contractStatus==="actif").length}</div><div className="stat-label">{t.active}</div></div></div>
      </div>

      <div className="toolbar">
        <div className="search"><Icon name="search" size={14} /><input placeholder={t.search} value={q} onChange={e=>setQ(e.target.value)} /></div>
        <button className="btn primary" onClick={()=>setForm({ name:"", specialty:"electrique", phone:"", email:"", contractStatus:"actif", contractAmount:"", contractStart:"", contractEnd:"" })}>
          <Icon name="plus" size={14} /> Nouveau prestataire
        </button>
      </div>

      <div className="card-list">
        {filtered.map(p => (
          <div key={p.id} className="zone-card" onClick={()=>setDetail(p)}>
            <div style={{ fontWeight: 700, fontSize: 15, color: COLORS.primaire }}>{p.name}</div>
            <div style={{ fontSize: 12, color: COLORS.muted }}>{p.specialty}</div>
            <div style={{ marginTop: 8, display:"flex", justifyContent:"space-between" }}>
              <span className="badge ok">{p.contractStatus}</span>
              <span style={{ fontSize: 11, color: COLORS.subtle }}>{(p.linkedOts||[]).length} OT</span>
            </div>
          </div>
        ))}
      </div>

      {detail && (
        <Drawer eyebrow={t.prov} title={detail.name} subtitle={detail.specialty} onClose={()=>setDetail(null)}>
          <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10, marginBottom: 14 }}>
            <div><div style={{ fontSize:10, color:"#93A2AF" }}>Contact</div><b>{detail.phone || detail.email || "—"}</b></div>
            <div><div style={{ fontSize:10, color:"#93A2AF" }}>Montant</div><b className="mono">{detail.contractAmount || "—"}</b></div>
          </div>
          <div style={{ borderTop: "1px solid #EEF2F4", paddingTop: 12 }}>
            <div style={{ fontWeight: 700, fontSize: 12.5, color: COLORS.primaire, marginBottom: 8 }}>Rattacher un Ordre de Travail :</div>
            <div style={{ display: "flex", gap: 8 }}>
              <select value={selectedOt} onChange={e=>setSelectedOt(e.target.value)} style={{ flex: 1, padding: 7, borderRadius: 6, border: "1px solid #D3DBE1" }}>
                <option value="">-- Choisir un OT --</option>
                {toArr(ots).map(o => <option key={o.id} value={o.number}>{o.number} - {o.equipmentName}</option>)}
              </select>
              <button className="btn primary tiny" onClick={linkOt}><Icon name="link" size={13} /> Lier</button>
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
        <Modal title="Nouveau contrat prestataire" onClose={()=>setForm(null)} footer={<>
          <button className="btn secondary" onClick={()=>setForm(null)}>{t.cancel}</button>
          <button className="btn primary" onClick={createProvider}>{t.save}</button>
        </>}>
          <div className="field"><span>Nom entreprise</span><input value={form.name} onChange={e=>setForm({...form, name:e.target.value})} required /></div>
          <div className="field"><span>Spécialité</span>
            <select value={form.specialty} onChange={e=>setForm({...form, specialty:e.target.value})}>
              <option value="electrique">Électrique & Haute Tension</option>
              <option value="mecanique">Mécanique lourde</option>
              <option value="levage">Levage</option>
              <option value="instrumentation">Instrumentation</option>
              <option value="generateurs">Groupes électrogènes</option>
              <option value="genie_civil">Génie civil</option>
              <option value="autre">Autre</option>
            </select>
          </div>
          <div className="field-row">
            <div className="field"><span>Téléphone</span><input value={form.phone} onChange={e=>setForm({...form, phone:e.target.value})} placeholder="+243 …" /></div>
            <div className="field"><span>Email</span><input value={form.email} onChange={e=>setForm({...form, email:e.target.value})} /></div>
          </div>
          <div className="field-row">
            <div className="field"><span>Début du contrat</span><input type="date" value={form.contractStart} onChange={e=>setForm({...form, contractStart:e.target.value})} /></div>
            <div className="field"><span>Fin du contrat</span><input type="date" value={form.contractEnd} onChange={e=>setForm({...form, contractEnd:e.target.value})} /></div>
          </div>
          <div className="field-row">
            <div className="field"><span>Montant du contrat</span><input value={form.contractAmount} onChange={e=>setForm({...form, contractAmount:e.target.value})} placeholder="ex. 25 000 USD" /></div>
            <div className="field"><span>Statut du contrat</span>
              <select value={form.contractStatus} onChange={e=>setForm({...form, contractStatus:e.target.value})}>
                <option value="actif">Actif</option>
                <option value="expire">Expiré</option>
                <option value="suspendu">Suspendu</option>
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
function ReportsModule({ ots, setOts, users, user, lang = "fr", triggerRefresh }) {
  const t = I18N[lang] || I18N.fr;
  const safeOts = toArr(ots);
  const reports = safeOts.filter(ot => ot?.rca || ot?.status === "cloture");
  const [selectedReport, setSelectedReport] = useState(null);

  return (
    <div className="module">
      <div className="module-header">
        <div className="module-title-block">
          <div className="title">{t.report}</div>
          <div className="sub">{reports.length} rapports techniques d'intervention</div>
        </div>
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
              <th style={{ textAlign: "right" }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {reports.map(r => (
              <tr key={r.id}>
                <td className="mono" style={{ fontWeight: 600, color: COLORS.primaire }}>{r.number}</td>
                <td><b>{r.equipmentName}</b><div className="mono" style={{ fontSize: 11, color: COLORS.subtle }}>{r.equipmentTag}</div></td>
                <td>{r.rca?.symptom || r.description || "—"}</td>
                <td>{r.rca?.cause || "—"}</td>
                <td>{r.rca?.remedy || "—"}</td>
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
          onClose={() => setSelectedReport(null)}
          canEditImages={["gestionnaire", "manager", "deputy", "assistant", "superviseur"].includes(user?.role) || selectedReport.technicianId === user?.id}
          onSaved={updated => {
            setSelectedReport(updated);
            setOts(toArr(ots).map(item => item.id === updated.id ? updated : item));
            triggerRefresh();
          }}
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
  const [q, setQ] = useState("");
  const [detail, setDetail] = useState(null);
  const safeEquips = toArr(equipments);
  const safeOts = toArr(ots);

  const meta = safeEquips.map(e => {
    const entries = safeOts.filter(o => o && (o.equipmentTag === e.tag || o.tag === e.tag));
    const urgentCount = entries.filter(o => o && ["urgent", "correctif", "curatif"].includes(o.type)).length;
    return { ...e, entries, isRecurring: urgentCount >= 3 };
  });

  const filtered = meta.filter(e => (e.tag + " " + e.name).toLowerCase().includes(q.toLowerCase()));

  return (
    <div className="module">
      <div className="module-header">
        <div className="module-title-block">
          <div className="title">{t.hist}</div>
          <div className="sub">Registre d'historique maintenance et interventions</div>
        </div>
        <button 
          className="btn secondary" 
          onClick={() => exportToExactExcelRegister(ots, equipments, users)}
          style={{ background: "white", color: COLORS.primaire, fontWeight: 700 }}
        >
          <Icon name="download" size={14} /> Exporter Registre Excel (NYA-PLN-FRM-003.00)
        </button>
      </div>

      <div className="toolbar">
        <div className="search"><Icon name="search" size={14} /><input placeholder={t.search} value={q} onChange={e=>setQ(e.target.value)} /></div>
      </div>

      <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
        {filtered.map(eq => (
          <div key={eq.id} className="clickable" style={{ background:"white", border:"1px solid #E3E8EC", borderLeft:`4px solid ${eq.isRecurring?COLORS.danger:COLORS.primaire}`, borderRadius:10, padding:"12px 16px" }} onClick={()=>setDetail(eq)}>
            <div style={{ display:"flex", justifyContent:"space-between" }}>
              <div><b>{eq.name}</b> <span className="mono" style={{ color:COLORS.subtle }}>({eq.tag})</span></div>
              {eq.isRecurring && <span className="badge danger">⚠️ Alerte Récurrente</span>}
            </div>
            <div style={{ fontSize:12, color:COLORS.muted, marginTop:4 }}>{eq.entries.length} intervention(s)</div>
          </div>
        ))}
      </div>

      {detail && (
        <Drawer eyebrow="Historique des travaux" title={detail.name} subtitle={detail.tag} onClose={()=>setDetail(null)}>
          <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 10 }}>
            {detail.entries.length === 0 ? <div style={{ color: "#93A2AF" }}>Aucune intervention enregistrée.</div> :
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
        title: `${count} pannes récentes détectées`,
        desc: "Cet équipement dépasse le seuil critique de récurrence. Une révision préventive est recommandée."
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
              <span className="badge danger">Alerte Récurrente</span>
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
function MapModule({ equipments, ots, onSelectEquip, lang = "fr" }) {
  const t = I18N[lang] || I18N.fr;
  const ZONES = [
    { code: "100", name: "Manutention MP (Concassage)" },
    { code: "200", name: "Additifs & Charbon" },
    { code: "300", name: "Farine Crue (Raw Meal)" },
    { code: "400", name: "Clinker / Four" },
    { code: "500", name: "Broyage Ciment" },
    { code: "600", name: "Stockage & Expédition" },
  ];
  const [selected, setSelected] = useState(null);
  const safeEquips = toArr(equipments);
  const safeOts = toArr(ots);

  return (
    <div className="module">
      <div className="module-header">
        <div className="module-title-block"><div className="title">{t.map}</div><div className="sub">Usine de Songololo · Kongo Central</div></div>
      </div>
      <div className="map-flow" style={{ marginTop: 20 }}>
        {ZONES.map((z, i) => {
          const zoneEquips = safeEquips.filter(e => String(e.zoneId).replace("z","") === z.code);
          const hasAlert = zoneEquips.some(e => safeOts.some(o => (o.equipmentTag===e.tag||o.tag===e.tag) && (o.type==="urgent" || o.priority==="critique") && o.status!=="cloture"));
          return (
            <React.Fragment key={z.code}>
              <div className={`flow-box ${hasAlert ? "alert" : ""}`} onClick={()=>setSelected({ ...z, list: zoneEquips })}>
                <div className="mono" style={{ fontSize: 11, color: COLORS.subtle }}>Zone {z.code}</div>
                <div style={{ fontWeight: 700, fontSize: 13, margin: "4px 0" }}>{z.name}</div>
                <div style={{ fontSize: 11, color: COLORS.muted }}>{zoneEquips.length} machine(s)</div>
              </div>
              {i < ZONES.length - 1 && <Icon name="chevron-right" size={18} style={{ color: "#93A2AF" }} />}
            </React.Fragment>
          );
        })}
      </div>

      {selected && (
        <Drawer eyebrow={`Zone ${selected.code}`} title={selected.name} onClose={()=>setSelected(null)}>
          <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 10 }}>
            {selected.list.map(e => (
              <div 
                key={e.id} 
                className="clickable"
                style={{ background: "#F8FBFC", padding: "8px 12px", borderRadius: 6, display: "flex", justifyContent: "space-between", alignItems: "center" }}
                onClick={() => {
                  onSelectEquip(e);
                  setSelected(null);
                }}
              >
                <div><b>{e.name}</b> <div className="mono" style={{ fontSize: 11, color: COLORS.subtle }}>{e.tag}</div></div>
                <Icon name="chevron-right" size={14} style={{ color: "#93A2AF" }} />
              </div>
            ))}
          </div>
        </Drawer>
      )}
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

function DashboardModule({ ots, equipments, parts, lang = "fr" }) {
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

  return (
    <div className="module">
      <div className="module-header" style={{ marginBottom: 20 }}>
        <div className="module-title-block">
          <div className="title">{t.dashTitle}</div>
          <div className="sub">{t.dashSub} · « {t.motto} »</div>
        </div>
        <div className="module-stats">
          <div className="stat"><div className="stat-num">{stats.open}</div><div className="stat-label">{t.activeOts}</div></div>
          <div className="stat"><div className={"stat-num " + (stats.overdue > 0 ? "danger" : "ok")}>{stats.overdue}</div><div className="stat-label">{t.overdue}</div></div>
        </div>
      </div>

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
        <KPI icon="boxes" label={en ? "Parts below threshold" : "Pièces sous le seuil"} value={stats.lowStock} />
      </div>
      <div style={{ fontSize: 11, color: "#93A2AF", margin: "-6px 2px 18px" }}>
        {en
          ? "MTTR: recorded repair duration · MTBF: interval between recorded failures of the same machine · In-service rate: equipment currently marked in service · \"—\" means not enough data yet."
            : "MTTR : durée saisie des interventions correctives clôturées · MTBF : intervalle entre les pannes enregistrées d'une même machine · Parc en service : état opérationnel déclaré actuellement · « — » : pas encore assez de données."}
      </div>

      <div className="chart-grid-2">
        <div className="chart-card">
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

        <div className="chart-card">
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

        <div className="chart-card">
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

        <div className="chart-card">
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
                <Line yAxisId="right" type="monotone" dataKey="cumPct" name="% cumulé" stroke={COLORS.danger} strokeWidth={2.5} />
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
          Api.put("/api/users/" + user.id, { ...user, avatar: base64 }).catch(() => {});
          showToast("Photo de profil mise à jour !");
        };
        img.onerror = () => showToast("Image illisible.", "error");
        img.src = ev.target.result;
      };
      reader.readAsDataURL(file);
    }
  };

  async function changePassword(e) {
    e.preventDefault();
    if (newPassword !== confirmPwd) return showToast("Les mots de passe ne correspondent pas.", "error");
    setBusy(true);
    try {
      await Api.post("/api/auth/change-password", { currentPassword, oldPassword: currentPassword, newPassword });
      setCurrent(""); setNew(""); setConfirm("");
      showToast("Mot de passe mis à jour ! Reconnectez-vous.");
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
            <div className="field" style={{ marginTop: 10 }}><span>{t.newPwd}</span><input type="password" value={newPassword} onChange={e => setNew(e.target.value)} required /></div>
            <div className="field" style={{ marginTop: 10 }}><span>{t.confirmPwd}</span><input type="password" value={confirmPwd} onChange={e => setConfirm(e.target.value)} required /></div>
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
function EquipmentModule({ equipments, setEquipments, targetEquip = null, lang = "fr", showToast, triggerRefresh }) {
  const t = I18N[lang] || I18N.fr;
  const [q, setQ] = useState("");
  const [detail, setDetail] = useState(targetEquip);
  const [form, setForm] = useState(null);
  const [showScanner, setShowScanner] = useState(false);

  useEffect(() => {
    if (targetEquip) setDetail(targetEquip);
  }, [targetEquip]);

  const safeEquips = toArr(equipments);
  const filtered = safeEquips.filter(e => e && ((e.tag || "") + " " + (e.name || "")).toLowerCase().includes(q.toLowerCase()));

  async function createEquip() {
    if (!form.tag || !form.name || !form.subdept || !form.zoneId || !form.criticality || !form.status) {
      return alert("Renseignez le tag, la désignation, le département, la zone, la criticité et l'état opérationnel.");
    }
    try {
      const e = await Api.post("/api/equipments", form);
      setEquipments([e, ...safeEquips]);
      showToast("Équipement ajouté !");
      setForm(null);
      triggerRefresh();
    } catch (err) { alert("Erreur : " + err.message); }
  }

  async function updateEquipStatus(eq, newStatus) {
    try {
      const updated = await Api.put("/api/equipments/" + eq.id, { ...eq, status: newStatus });
      setEquipments(safeEquips.map(x => x.id === eq.id ? updated : x));
      setDetail(updated);
      showToast("Statut machine mis à jour !");
      triggerRefresh();
    } catch (err) { alert("Erreur : " + err.message); }
  }

  function handleScannedTag(scannedTag) {
    const found = safeEquips.find(e => e.tag.toLowerCase() === scannedTag.toLowerCase());
    if (found) {
      setDetail(found);
      showToast("Machine identifiée : " + found.name);
    } else {
      setQ(scannedTag);
      showToast("Tag scanné : " + scannedTag);
    }
  }

  return (
    <div className="module">
      <div className="module-header">
        <div className="module-title-block"><div className="title">{t.equipTitle}</div><div className="sub">{safeEquips.length} {t.equipSub}</div></div>
      </div>
      <div className="toolbar">
        <div className="search"><Icon name="search" size={14} /><input placeholder={t.search} value={q} onChange={e=>setQ(e.target.value)} /></div>
        <button className="btn secondary" onClick={() => setShowScanner(true)}>
          <Icon name="camera" size={14} /> {t.scanQr}
        </button>
        <button className="btn primary" onClick={()=>setForm({ tag:"", name:"", subdept:"", zoneId:"", criticality:"", status:"", manufacturer:"", serial:"" })}>
          <Icon name="plus" size={14} /> Nouvel équipement
        </button>
      </div>
      <div className="table-wrap">
        <table>
          <thead><tr><th>{t.tag}</th><th>{t.partName}</th><th>Zone</th><th>Statut</th><th>{t.criticality}</th><th>QR</th></tr></thead>
          <tbody>
            {filtered.map(e => (
              <tr key={e.id} className="clickable" onClick={()=>setDetail(e)}>
                <td className="mono" style={{ fontWeight: 600, color: COLORS.primaire }}>{e.tag}</td>
                <td>{e.name}</td>
                <td>Zone {String(e.zoneId).replace("z","")}</td>
                <td><span className="badge" style={{ background: e.status==="arret"?"#FBE9E7":"#E4F5EC", color: e.status==="arret"?COLORS.danger:COLORS.ok }}>{e.status || "en_service"}</span></td>
                <td><span className="badge" style={{ background: e.criticality==="critique"?"#FBE9E7":"#EEF2F4", color: e.criticality==="critique"?COLORS.danger:"inherit" }}>{e.criticality}</span></td>
                <td><Icon name="qr-code" size={16} style={{ color: COLORS.primaire }} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {detail && (
        <Drawer eyebrow="Fiche Équipement & QR Code" title={detail.name} subtitle={detail.tag} onClose={()=>setDetail(null)}>
          <div style={{ display: "grid", gridTemplateColumns: "1.3fr 1fr", gap: 14, marginBottom: 16 }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <div><div style={{ fontSize: 10, color: "#93A2AF" }}>Département</div><b>{detail.subdept}</b></div>
              <div><div style={{ fontSize: 10, color: "#93A2AF" }}>Zone usine</div><b>Zone {String(detail.zoneId).replace("z","")}</b></div>
              <div><div style={{ fontSize: 10, color: "#93A2AF" }}>Fabricant / Modèle</div><b>{detail.manufacturer || "—"}</b></div>
              <div><div style={{ fontSize: 10, color: "#93A2AF" }}>N° Série</div><b className="mono">{detail.serial || "—"}</b></div>
              <div><div style={{ fontSize: 10, color: "#93A2AF" }}>Compteur heures</div><b className="mono" style={{ color: COLORS.muted }}>—</b></div>
              <div><div style={{ fontSize: 10, color: "#93A2AF" }}>État actuel</div><b>{detail.status || "en_service"}</b></div>
            </div>

            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
              <QrCodeDisplay tag={detail.tag} size={120} />
              <button 
                className="btn tiny secondary" 
                style={{ marginTop: 8 }}
                onClick={() => window.print()}
              >
                <Icon name="printer" size={12} /> Imprimer étiquette
              </button>
            </div>
          </div>

          <div style={{ borderTop: "1px solid #EEF2F4", paddingTop: 12 }}>
            <div style={{ fontSize: 11, fontWeight: 700, marginBottom: 8 }}>Changer l'état opérationnel :</div>
            <div style={{ display: "flex", gap: 8 }}>
              <button className="btn tiny ok" onClick={()=>updateEquipStatus(detail, "en_service")}>En service</button>
              <button className="btn tiny secondary" onClick={()=>updateEquipStatus(detail, "maintenance")}>En maintenance</button>
              <button className="btn tiny danger" onClick={()=>updateEquipStatus(detail, "arret")}>Arrêt panne</button>
            </div>
          </div>
        </Drawer>
      )}

      {form && (
        <Modal title="Ajouter un équipement" onClose={()=>setForm(null)} footer={<>
          <button className="btn secondary" onClick={()=>setForm(null)}>{t.cancel}</button>
          <button className="btn primary" onClick={createEquip}>{t.save}</button>
        </>}>
          <div className="field"><span>{t.tag}</span><input value={form.tag} onChange={e=>setForm({...form, tag:e.target.value})} placeholder="111.AF060M01" required /></div>
          <div className="field"><span>{t.partName}</span><input value={form.name} onChange={e=>setForm({...form, name:e.target.value})} placeholder="Moteur broyeur" required /></div>
          <div className="field-row">
            <div className="field"><span>Département</span>
              <select required value={form.subdept} onChange={e=>setForm({...form, subdept:e.target.value})}>
                <option value="">Sélectionner un département</option>
                <option value="electrique">Électrique & Instrumentation</option>
                <option value="mecanique">Mécanique</option>
              </select>
            </div>
            <div className="field"><span>Zone</span>
              <select required value={form.zoneId} onChange={e=>setForm({...form, zoneId:e.target.value})}>
                <option value="">Sélectionner une zone</option>
                <option value="z100">Zone 100 — Manutention MP (Concassage)</option>
                <option value="z200">Zone 200 — Additifs & Charbon</option>
                <option value="z300">Zone 300 — Farine Crue (Raw Meal)</option>
                <option value="z400">Zone 400 — Clinker / Four</option>
                <option value="z500">Zone 500 — Broyage Ciment</option>
                <option value="z600">Zone 600 — Stockage & Expédition</option>
              </select>
            </div>
          </div>
          <div className="field-row">
            <div className="field"><span>{t.criticality}</span>
              <select required value={form.criticality} onChange={e=>setForm({...form, criticality:e.target.value})}>
                <option value="">Sélectionner une criticité</option>
                <option value="faible">Faible</option>
                <option value="moyen">Moyenne</option>
                <option value="critique">Critique</option>
              </select>
            </div>
            <div className="field"><span>Fabricant</span>
              <input value={form.manufacturer} onChange={e=>setForm({...form, manufacturer:e.target.value})} placeholder="Fabricant / modèle" />
            </div>
          </div>
          <div className="field"><span>N° de série</span>
            <input value={form.serial} onChange={e=>setForm({...form, serial:e.target.value})} />
          </div>
          <div className="field"><span>État opérationnel</span>
            <select required value={form.status} onChange={e=>setForm({...form, status:e.target.value})}>
              <option value="">Sélectionner un état</option>
              <option value="en_service">En service</option>
              <option value="arret">À l'arrêt</option>
              <option value="maintenance">En maintenance</option>
              <option value="hors_service">Hors service</option>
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
  const [menuOpen, setMenuOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const [installEvt, setInstallEvt] = useState(null);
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
  const [isOnline, setIsOnline] = useState(navigator.onLine);

  const showToast = (text, kind = "ok") => { setToast({ text, kind }); setTimeout(() => setToast(null), 3000); };
  const t = I18N[lang] || I18N.fr;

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
    if (!installEvt) return;
    installEvt.prompt();
    try { await installEvt.userChoice; } catch (_) {}
    setInstallEvt(null);
  }

  useEffect(() => {
    const handleOnline = () => { setIsOnline(true); showToast("Réseau rétabli — Synchronisation active", "ok"); };
    const handleOffline = () => { setIsOnline(false); showToast("Mode hors-ligne activé", "warn"); };
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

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

  const loadData = async () => {
    if (!user) return;
    try {
      const allowed = user.allowedModules || [];
      const [dir, eq, list, pts, ntf] = await Promise.all([
        Api.get("/api/directory"),
        Api.get("/api/equipments"),
        allowed.includes("ot") ? Api.get("/api/ots") : Promise.resolve([]),
        allowed.includes("stock") ? Api.get("/api/parts") : Promise.resolve([]),
        Api.get("/api/notifications")
      ]);
      setUsers(toArr(dir, "users"));
      setEquipments(toArr(eq, "equipments"));
      setOts(toArr(list, "ots"));
      setParts(toArr(pts, "parts"));
      setNotifs(toArr(ntf, "notifications"));
      return true;
    } catch (e) {
      console.error("Chargement données:", e);
      return false;
    }
  };

  useEffect(() => {
    loadData();
  }, [user?.id]);

  useEffect(() => {
    if (!user) return undefined;
    const syncWhenVisible = () => {
      if (document.visibilityState === "visible") loadData();
    };
    const timer = setInterval(syncWhenVisible, 30_000);
    window.addEventListener("focus", syncWhenVisible);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", syncWhenVisible);
    };
  }, [user?.id]);

  if (!booted) return <div style={{ padding: 40, textAlign: "center", fontSize: 16, fontWeight: 700, color: "#175582" }}>Chargement GMAO CIMKO…</div>;
  if (!user) return (
    <>
      <style>{globalCSS}</style>
      <AuthScreen lang={lang} notice={notice} onLogin={u => {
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
  const activeId = (tab === "account" || allowed.includes(tab)) ? tab : (visibleNav[0]?.id || "dash");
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
      case "equip":   return <EquipmentModule equipments={equipments} setEquipments={setEquipments} targetEquip={targetEquip} lang={lang} showToast={showToast} triggerRefresh={loadData} />;
      case "stock":   return <StockModule parts={parts} setParts={setParts} lang={lang} showToast={showToast} triggerRefresh={loadData} />;
      case "prov":    return <ProvidersModule ots={ots} lang={lang} showToast={showToast} triggerRefresh={loadData} />;
      case "report":  return <ReportsModule ots={ots} setOts={setOts} users={users} user={user} lang={lang} triggerRefresh={loadData} />;
      case "hist":    return <HistoryModule equipments={equipments} ots={ots} users={users} lang={lang} />;
      case "reco":    return <RecommendationsModule ots={ots} lang={lang} onPlanOtFromReco={planOtFromReco} />;
      case "map":     return <MapModule equipments={equipments} ots={ots} onSelectEquip={handleMapSelectEquip} lang={lang} />;
      case "dash":    return <DashboardModule ots={ots} equipments={equipments} parts={parts} lang={lang} />;
      case "account": return <AccountModule user={user} lang={lang} showToast={showToast} onPasswordChanged={() => { Api.logout().finally(() => { setUser(null); setNotice(lang === "en" ? "Password updated. Please sign in again." : "Mot de passe mis à jour. Reconnectez-vous."); }); }} />;
      default:        return <DashboardModule ots={ots} equipments={equipments} parts={parts} lang={lang} />;
    }
  }

  return (
    <div>
      <style>{globalCSS}</style>
      <ToastArea msg={toast} onClear={() => setToast(null)} />

      {/* BANDEAU PERMANENT DE SYNCHRONISATION */}
      <div className="sync-bar" style={{ background: !isOnline ? "#C0392B" : "#0E3A5C" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <Icon name={isOnline ? "wifi" : "wifi-off"} size={13} />
          <span>{isOnline ? "Connecté au réseau de l'usine (Songololo)" : "Mode hors-ligne — Données sécurisées localement"}</span>
        </div>
        <button
          onClick={async () => {
            if (await loadData()) showToast("Données synchronisées !");
            else showToast("Synchronisation impossible. Vérifiez votre connexion et vos accès.", "error");
          }}
          style={{ background: "rgba(255,255,255,0.18)", color: "white", border: "none", padding: "3px 10px", borderRadius: 4, fontSize: 11, cursor: "pointer", fontWeight: 700 }}
        >
          <Icon name="refresh-cw" size={11} /> Synchroniser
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

          {installEvt && (
            <button className="nav-btn" onClick={installApp}>
              <Icon name="download" size={13} /> {lang === "en" ? "Install app" : "Installer l'app"}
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
  navigator.serviceWorker.register("/sw.js").catch(() => {});
}

// POINT D'ENTRÉE REACT : DÉMARRE L'AFFICHAGE DANS LA PAGE
const root = ReactDOM.createRoot(document.getElementById("root"));
root.render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
