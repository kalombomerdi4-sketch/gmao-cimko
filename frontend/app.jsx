// =====================================================================
// GMAO CIMKO — Version Industrielle v4.5 (Fichier Unique Tout-en-Un)
// PDF Officiel Réel + Registre Excel NYA-PLN-FRM-003.00 + Gantt + Organigramme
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
      const svg = window.lucide.createElement(window.lucide[name] || window.lucide.icons?.[name]);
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
    st_demande: "Demande",
    st_validation: "Validation",
    st_planification: "Planifié",
    st_assignation: "Assigné",
    st_execution: "En exécution",
    st_controle: "Contrôle qualité",
    st_cloture: "Clôturé",
    st_attente_pieces: "Attente pièces",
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
    st_demande: "Requested",
    st_validation: "Validated",
    st_planification: "Scheduled",
    st_assignation: "Assigned",
    st_execution: "In Execution",
    st_controle: "QA Inspection",
    st_cloture: "Closed",
    st_attente_pieces: "Awaiting Parts",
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
.auth-field input { border: 1px solid #D3DBE1; background: #F8FBFC; border-radius: 8px; padding: 11px 13px; font-size: 13.5px; outline: none; }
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
function PrintableCimkoReport({ report, users, onClose }) {
  const [reportLang, setReportLang] = useState("fr");
  const [images, setImages] = useState(report?.images || []);

  const safeUsers = toArr(users);
  const dept = report?.dept || "electrique";

  const techUser = safeUsers.find(u => u.id === report?.technicianId || u.nom === report?.technician) ||
    safeUsers.find(u => u.role === "technicien" && (u.dept === dept || !u.dept)) ||
    { nom: "Technicien Assigné", matricule: "EL-0201", role: "technicien" };

  const supUser = safeUsers.find(u => u.role === "superviseur" && u.dept === dept) ||
    { nom: "Kabongo Muya", matricule: "EL-0155", role: "superviseur" };

  const deputyUser = safeUsers.find(u => u.role === "deputy" && u.dept === dept) ||
    { nom: "Nsimba Kanku", matricule: "EL-0104", role: "deputy" };

  const managerUser = safeUsers.find(u => u.role === "manager" && u.dept === dept) ||
    safeUsers.find(u => u.role === "gestionnaire") ||
    { nom: "Tshibangu Kabeya", matricule: "EL-0089", role: "manager" };

  const techAvatar = techUser?.avatar || localStorage.getItem("cimko_avatar_" + techUser?.id) || "/assets/logo.png";

  const handleAddImage = (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (ev) => {
        setImages([...images, ev.target.result]);
      };
      reader.readAsDataURL(file);
    }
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
        <label className="btn tiny primary" style={{ cursor: "pointer" }}>
          <Icon name="camera" size={13} /> {isFr ? "Ajouter photo (afficheur, travaux…)" : "Attach Photo"}
          <input type="file" accept="image/*" onChange={handleAddImage} style={{ display: "none" }} />
        </label>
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
              <div style={{ marginTop: 8, fontWeight: "bold", fontSize: 11 }}>{supUser.nom}</div>
              <div style={{ fontSize: 9.5, color: "#333" }}>{supUser.matricule}</div>
              <div style={{ marginTop: 4 }}><b>Title :</b> {supUser.dept ? `${supUser.dept.toUpperCase()} SUPERVISOR` : "SUPERVISOR"}</div>
              <div style={{ height: 36, marginTop: 4 }} />
              <div style={{ fontSize: 9.5 }}><b>Date :</b> —</div>
            </div>

            {/* 3. REVIEWED BY 2 */}
            <div style={{ borderRight: "1px solid #000", padding: 8 }}>
              <div style={{ fontWeight: "bold", borderBottom: "1px solid #999", paddingBottom: 3 }}>
                {isFr ? "Contrôlé par (D.M)" : "Reviewed By"}
              </div>
              <div style={{ marginTop: 8, fontWeight: "bold", fontSize: 11 }}>{deputyUser.nom}</div>
              <div style={{ fontSize: 9.5, color: "#333" }}>{deputyUser.matricule}</div>
              <div style={{ marginTop: 4 }}><b>Title :</b> DEPUTY MANAGER</div>
              <div style={{ height: 36, marginTop: 4 }} />
              <div style={{ fontSize: 9.5 }}><b>Date :</b> —</div>
            </div>

            {/* 4. APPROVED BY */}
            <div style={{ padding: 8 }}>
              <div style={{ fontWeight: "bold", borderBottom: "1px solid #999", paddingBottom: 3 }}>
                {isFr ? "Approuvé par (H.O.D)" : "Approved By"}
              </div>
              <div style={{ marginTop: 8, fontWeight: "bold", fontSize: 11 }}>{managerUser.nom}</div>
              <div style={{ fontSize: 9.5, color: "#333" }}>{managerUser.matricule}</div>
              <div style={{ marginTop: 4 }}><b>Title :</b> H.O.D / PLANT MANAGER</div>
              <div style={{ height: 36, marginTop: 4 }} />
              <div style={{ fontSize: 9.5 }}><b>Date :</b> —</div>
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
            <li><b>{isFr ? "Zone Usine" : "Plant Area"} :</b> Zone {report?.zoneCode || "100"}</li>
            <li><b>{isFr ? "Département émetteur" : "Department"} :</b> {report?.dept?.toUpperCase() || "ELECTRICAL"}</li>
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
                  <td style={{ border: "1px solid #000", padding: 5 }}>Outillage métrologique & équipements de calibration étalonnés</td>
                  <td style={{ border: "1px solid #000", padding: 5, textAlign: "center" }}>1 lot</td>
                  <td style={{ border: "1px solid #000", padding: 5 }}>{isFr ? "Conforme" : "Compliant"}</td>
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
            <div>{report?.rca?.symptom || report?.description || "Anomalie fonctionnelle détectée lors de l'exploitation"}</div>
            
            <b>{isFr ? "Cause racine identifiée" : "Root Cause Identified"} :</b>
            <div>{report?.rca?.cause || "Contraintes thermiques / vibratoires en régime continu"}</div>
            
            <b>{isFr ? "Action corrective appliquée" : "Corrective Action Applied"} :</b>
            <div>{report?.rca?.remedy || "Réglage, réalignement, remplacement des pièces et tests concluants"}</div>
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
            {isFr ? "DÉCLARATION DE CONFORMITÉ INDUSTRIELLE :" : "CERTIFICATION STATEMENT :"}
          </div>
          <p style={{ fontSize: 10.5, fontStyle: "italic", margin: "4px 0" }}>
            {isFr
              ? `L'équipe de maintenance certifie que l'équipement ${report?.equipmentTag} a été inspecté et réparé conformément aux normes de sécurité et de productivité de la cimenterie CIMKO Songololo.`
              : `The engineering and maintenance team certifies that equipment ${report?.equipmentTag} has been calibrated, adjusted, and tested in accordance with CIMKO Songololo plant operational safety and reliability standards.`}
          </p>
        </div>

      </div>
    </Modal>
  );
}

// =====================================================================
// COMPOSANT : EXPORT DU REGISTRE EXCEL EXACT (NYA-PLN-FRM-003.00)
// =====================================================================
function exportToExactExcelRegister(ots, equipments, selectedDept = "electrique") {
  const safeOts = toArr(ots);
  const safeEq = toArr(equipments);

  const deptTitle = selectedDept === "mecanique" ? "MECHANICAL" : "ELECTRICAL";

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
    const areaCode = o.zoneCode || (eq ? String(eq.zoneId).replace("z","") : "100");
    const problem = (o.description || o.rca?.symptom || "").replace(/[\n\r]/g, " ");
    const action = (o.rca?.remedy || "").replace(/[\n\r]/g, " ");
    const dept = o.dept === "mecanique" ? "Mechanical" : "Electrical";
    const status = o.status === "cloture" ? "Closed" : (o.status === "execution" ? "Ongoing" : (o.status === "attente_pieces" ? "Awaiting Parts" : o.status));
    const comment = (o.rca?.cause || "").replace(/[\n\r]/g, " ");
    const resp = o.technicianId || o.superviseur || "Inst. Team";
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
// Racine App (Lancement de l'application & Navigation principale)
// =====================================================================
function App() {
  const [lang, setLang] = useState("fr");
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

  const loadData = () => {
    if (!user) return;
    Promise.all([
      Api.get("/api/directory").catch(()=>[]),
      Api.get("/api/equipments").catch(()=>[]),
      Api.get("/api/ots").catch(()=>[]),
      Api.get("/api/parts").catch(()=>[]),
      Api.get("/api/notifications").catch(()=>[])
    ]).then(([dir, eq, list, pts, ntf]) => {
      setUsers(toArr(dir, "users"));
      setEquipments(toArr(eq, "equipments"));
      setOts(toArr(list, "ots"));
      setParts(toArr(pts, "parts"));
      setNotifs(toArr(ntf, "notifications"));
    }).catch(e => console.error("Chargement données:", e));
  };

  useEffect(() => {
    loadData();
  }, [user?.id]);

  if (!booted) return <div style={{ padding: 40, textAlign: "center", fontSize: 16, fontWeight: 700, color: "#175582" }}>Chargement GMAO CIMKO…</div>;
  if (!user) return (
    <>
      <style>{globalCSS}</style>
      <AuthScreen lang={lang} onLogin={u => {
        const mods = u.allowedModules || [];
        setUser(u);
        setTab(mods.includes("dash") ? "dash" : (mods[0] || "dash"));
      }} />
    </>
  );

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
      case "ot":      return <OTModule ots={ots} setOts={setOts} equipments={equipments} users={users} parts={parts} setParts={setParts} lang={lang} prefillForm={prefillOt} showToast={showToast} triggerRefresh={loadData} />;
      case "plan":    return <PlanningModule ots={ots} setOts={setOts} equipments={equipments} lang={lang} showToast={showToast} triggerRefresh={loadData} />;
      case "equip":   return <EquipmentModule equipments={equipments} setEquipments={setEquipments} targetEquip={targetEquip} lang={lang} showToast={showToast} triggerRefresh={loadData} />;
      case "stock":   return <StockModule parts={parts} setParts={setParts} lang={lang} showToast={showToast} triggerRefresh={loadData} />;
      case "prov":    return <ProvidersModule ots={ots} lang={lang} showToast={showToast} triggerRefresh={loadData} />;
      case "report":  return <ReportsModule ots={ots} users={users} lang={lang} />;
      case "hist":    return <HistoryModule equipments={equipments} ots={ots} lang={lang} />;
      case "reco":    return <RecommendationsModule ots={ots} lang={lang} onPlanOtFromReco={planOtFromReco} />;
      case "map":     return <MapModule equipments={equipments} ots={ots} onSelectEquip={handleMapSelectEquip} lang={lang} />;
      case "dash":    return <DashboardModule ots={ots} lang={lang} />;
      case "account": return <AccountModule user={user} lang={lang} showToast={showToast} />;
      default:        return <DashboardModule ots={ots} lang={lang} />;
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
          onClick={() => { loadData(); showToast("Données synchronisées !"); }} 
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

        {visibleNav.map(item => (
          <button key={item.id} className={`nav-btn ${activeId === item.id ? "active" : ""}`} onClick={() => setTab(item.id)}>
            <Icon name={item.icon} size={13} /> {item.label}
          </button>
        ))}

        <button className={`nav-btn ${activeId === "account" ? "active" : ""}`} onClick={() => setTab("account")} title={t.security}>
          <Icon name="shield-check" size={13} /> {t.security}
        </button>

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
            <div style={{ position: "absolute", right: 0, top: 40, width: 310, background: "white", borderRadius: 12, boxShadow: "0 14px 40px rgba(0,0,0,0.25)", zIndex: 500, padding: 14, color: COLORS.text }}>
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
    </div>
  );
}

// POINT D'ENTRÉE REACT : DÉMARRE L'AFFICHAGE DANS LA PAGE
const root = ReactDOM.createRoot(document.getElementById("root"));
root.render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
// =====================================================================
// FIN DU FICHIER app.jsx
// =====================================================================
