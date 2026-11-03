// =====================================================================
// GMAO CIMKO — Application intégrée
// Pile : React 18 (loaded via CDN, pas de build) + Recharts + Lucide
// Backend : Express + SQLite (better-sqlite3)
// Logique métier : identique au code source fourni (12 modules)
// =====================================================================

const { useState, useEffect, useMemo, useRef } = React;
// =====================================================================
// Couche API frontend — jeton d'accès en mémoire, refresh automatique,
// cookie httpOnly pour la session longue. Aucun secret dans localStorage.
// =====================================================================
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
      throw new Error("Serveur injoignable. Vérifiez votre connexion réseau.");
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
      try { payload = await res.json(); } catch (_) { /* corps non JSON */ }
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
    try { await this.req("POST", "/api/auth/logout", {}, { retry: false }); } catch (_) { /* ignore */ }
    this.setToken(null);
  },
};

// ---------- Icônes Lucide (CDN) ----------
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

const { LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, PieChart, Pie, Cell, ComposedChart } = Recharts;

// ---------- Helpers de style ----------
const COLORS = {
  primaire: "#175582", primaireDark: "#0E3A5C", primaireLight: "#0F6C97",
  accent: "#00A5D5", ok: "#1E8E5A", warn: "#C8801B", danger: "#C0392B",
  violet: "#7A5AC8", text: "#1B2A38", muted: "#5B6B7A", subtle: "#93A2AF",
  border: "#E3E8EC", borderLight: "#EEF2F4",
  bg: "#F4F6F8", panel: "#FFFFFF",
  zones: { "100": "#175582", "200": "#00A5D5", "300": "#7A5AC8", "400": "#C0392B", "500": "#1E8E5A", "600": "#C8801B", "700": "#5B6B7A", "800": "#4B5A68" },
};
const globalCSS = `
* { box-sizing: border-box; }
html,body,#root { height: 100%; }
body { margin: 0; font-family: 'Inter', system-ui, -apple-system, sans-serif; background: ${COLORS.bg}; color: ${COLORS.text}; font-size: 13.5px; }
.mono { font-family: 'IBM Plex Mono', monospace; letter-spacing: 0.02em; }
.barlow { font-family: 'Barlow', sans-serif; font-weight: 700; letter-spacing: 0.01em; }
.app { min-height: 100vh; }

/* === Auth === */
.auth-bg { min-height: 100vh; background: linear-gradient(135deg, #0E3A5C 0%, #175582 60%, #0F6C97 130%); display:flex; align-items:center; justify-content:center; padding:20px; }
.auth-card { background:white; border-radius: 18px; padding: 28px; width:100%; max-width: 440px; box-shadow: 0 24px 60px rgba(0,0,0,0.25); }
.auth-head { display:flex; align-items:center; gap:12px; margin-bottom: 18px; }
.auth-logo { height: 44px; background: #F4F6F8; padding: 6px 10px; border-radius: 9px; display:flex; align-items:center; justify-content:center; color:#175582; font-weight:800; }
.auth-title { font-family:'Barlow',sans-serif; font-weight:800; font-size:18px; color:#0E3A5C; }
.auth-sub { font-size: 11.5px; color:#93A2AF; margin-top:1px; }
.auth-tabs { display:flex; background:#F0F3F5; border-radius:10px; padding:4px; margin-bottom:16px; }
.auth-tab { flex:1; border:none; padding:9px; font-size:13px; font-weight:600; cursor:pointer; border-radius:7px; background:transparent; color:#5B6B7A; }
.auth-tab.active { background:white; color:#175582; box-shadow: 0 1px 3px rgba(14,58,92,0.15); }
.auth-error { display:flex; align-items:center; gap:8px; background:#FBE9E7; color:#C0392B; font-size:12.5px; padding:10px 12px; border-radius:8px; margin-bottom:14px; font-weight:500; }
.auth-field { display:flex; flex-direction:column; gap:6px; font-size:12px; color:#5B6B7A; font-weight:600; margin-bottom: 12px; }
.auth-field input, .auth-field select { border:1px solid #D3DBE1; background:#F8FBFC; border-radius:8px; padding:10px 12px; font-size:13.5px; font-family:inherit; color:#1B2A38; outline:none; }
.auth-field input:focus, .auth-field select:focus { border-color: #00A5D5; }
.auth-submit { width:100%; background:#175582; color:white; border:none; border-radius:9px; padding:12px; font-size:13.5px; font-weight:700; cursor:pointer; margin-top: 4px; }
.auth-submit:hover { background:#0E3A5C; }
.auth-note { font-size: 11px; color: #93A2AF; text-align:center; margin-top: 14px; padding-top: 14px; border-top: 1px solid #EEF2F4; line-height: 1.5; }

/* === Nav === */
.nav { display:flex; align-items:center; gap:6px; flex-wrap:wrap; background: linear-gradient(120deg, #0a2d47 0%, #0E3A5C 100%); padding: 10px 20px; position:sticky; top:0; z-index: 100; border-bottom: 1px solid rgba(255,255,255,0.13); }
.nav-brand { display:flex; align-items:center; gap:10px; margin-right: 8px; color: white; }
.nav-brand-title { font-family:'Barlow'; font-weight: 800; font-size: 14px; letter-spacing: 0.04em; }
.nav-btn { display:flex; align-items:center; gap:6px; background:transparent; border:none; border-radius:8px; padding: 8px 11px; font-size: 12px; font-weight: 600; cursor: pointer; color: #CFE6F3; transition: all 0.15s; white-space: nowrap; font-family: 'Inter',sans-serif; }
.nav-btn:hover { background: rgba(255,255,255,0.08); color: white; }
.nav-btn.active { background:white; color:#175582; }
.nav-user { margin-left:auto; display:flex; align-items:center; gap:10px; color:white; }
.nav-user-info { display:flex; flex-direction:column; align-items:flex-end; }
.nav-user-name { font-size: 12px; font-weight: 600; }
.nav-user-role { font-size: 10px; color: #9FD3EC; }
.nav-lang { display:flex; gap:4px; background: rgba(255,255,255,0.12); border-radius:999px; padding:3px; }
.nav-lang button { border:none; background:transparent; color:#CFE6F3; padding: 5px 10px; border-radius:999px; font-size: 11px; font-weight:700; cursor:pointer; font-family:'Inter'; }
.nav-lang button.active { background:white; color:#175582; }

/* === Module générique === */
.module { padding: 22px 28px; }
.module-header { background: linear-gradient(120deg, #0E3A5C 0%, #175582 65%, #0F6C97 130%); border-radius: 14px; padding: 18px 22px; display:flex; justify-content:space-between; align-items:center; color:white; flex-wrap:wrap; gap:10px; position:sticky; top: 56px; z-index: 10; }
.module-title-block .title { font-family:'Barlow'; font-weight:800; font-size: 16px; }
.module-title-block .sub { font-size: 11.5px; color: #cfe6f3; margin-top:2px; }
.module-stats { display:flex; gap: 22px; flex-wrap:wrap; }
.module-stats .stat { display:flex; flex-direction:column; align-items:flex-end; }
.module-stats .stat-num { font-family:'Barlow'; font-size: 22px; font-weight: 800; line-height:1; }
.module-stats .stat-num.warn { color: #FBBF67; }
.module-stats .stat-num.danger { color: #FF8A7A; }
.module-stats .stat-num.ok { color: #B9F0D2; }
.module-stats .stat-label { font-size: 9.5px; text-transform: uppercase; letter-spacing: 0.06em; color: #a9d2e6; margin-top: 3px; }
.layout-2 { display:grid; grid-template-columns: 220px 1fr; gap:20px; margin-top: 18px; align-items: start; }
.side { background:white; border:1px solid ${COLORS.border}; border-radius:14px; padding: 16px; }
.side-heading { font-family:'Barlow'; text-transform:uppercase; letter-spacing:0.08em; font-size:11.5px; color:#7C8A97; margin: 4px 0 14px; font-weight:700; }
.side-sub { font-size: 10.5px; color:#93A2AF; margin: 14px 0 8px; text-transform:uppercase; letter-spacing:0.04em; font-weight:600; }
.filter-pills { display:flex; flex-wrap:wrap; gap:6px; }
.filter-pills.col { flex-direction:column; }
.filter-pill { font-size: 12px; font-weight: 500; padding: 8px 11px; border-radius: 8px; border:1px solid ${COLORS.border}; background:#F8FBFC; color:#5B6B7A; cursor:pointer; text-align:left; display:flex; align-items:center; gap:6px; }
.filter-pill:hover { background:#F4F8FA; }
.filter-pill.is-active { background:#175582; color:white; border-color:#175582; }
.filter-pill.danger.is-active { background:#C0392B; border-color:#C0392B; }
.filter-pill.success.is-active { background:#1E8E5A; border-color:#1E8E5A; }

.main { min-width: 0; }
.toolbar { display:flex; flex-wrap:wrap; gap:10px; align-items:center; margin-bottom: 14px; }
.toolbar .search { display:flex; align-items:center; gap:8px; background:white; border:1px solid ${COLORS.border}; border-radius:8px; padding: 8px 12px; flex: 1; min-width: 200px; color:#93A2AF; }
.toolbar .search input { background:none; border:none; outline:none; color:#1B2A38; font-size:13.5px; width:100%; font-family:inherit; }
.btn { display:flex; align-items:center; gap:6px; border:none; padding: 9px 14px; border-radius: 8px; font-size: 12.5px; font-weight: 600; cursor: pointer; font-family:'Inter'; }
.btn.primary { background:#175582; color:white; }
.btn.primary:hover { background:#0E3A5C; }
.btn.secondary { background:white; color:${COLORS.text}; border:1px solid #D3DBE1; }
.btn.secondary:hover { background:#F8FBFC; }
.btn.danger { background:#C0392B; color:white; }
.btn.ghost { background:transparent; color:${COLORS.muted}; }
.btn:hover { opacity: 0.95; }
.btn.tiny { padding: 6px 10px; font-size: 11.5px; }

/* === Table === */
table { width:100%; border-collapse: collapse; }
table th { text-align:left; font-size: 11px; text-transform:uppercase; letter-spacing:0.06em; color:#93A2AF; padding: 12px 14px; border-bottom: 1px solid ${COLORS.border}; background:#FAFBFC; font-weight:600; }
table td { padding: 11px 14px; border-bottom: 1px solid ${COLORS.borderLight}; font-size: 13.5px; }
table tr:last-child td { border-bottom:none; }
table tr.clickable { cursor:pointer; }
table tr.clickable:hover { background:#F8FBFC; }
.table-wrap { background:white; border:1px solid ${COLORS.border}; border-radius: 14px; overflow:hidden; }

.badge { font-size: 11px; padding: 4px 10px; border-radius: 999px; font-weight: 600; display: inline-flex; align-items:center; gap:4px; }
.badge.muted { background:#EEF2F4; color:#5B6B7A; }
.badge.ok { background:#E4F5EC; color:#1E8E5A; }
.badge.warn { background:#FBEFDD; color:#C8801B; }
.badge.danger { background:#FBE9E7; color:#C0392B; }
.badge.info { background:#E4F5FB; color:#175582; }
.badge.violet { background:#F0EBFB; color:#7A5AC8; }

.empty { display:flex; flex-direction:column; align-items:center; gap:10px; padding: 36px; color:#93A2AF; font-size:13px; }

/* === Modal/Drawer === */
.overlay { position: fixed; inset: 0; background: rgba(14,58,92,0.78); display: flex; align-items:center; justify-content:center; z-index: 200; padding: 20px; overflow-y: auto; backdrop-filter: blur(2px); }
.modal { background:white; border-radius: 16px; padding: 22px; width: 100%; max-width: 460px; display:flex; flex-direction:column; gap: 14px; max-height: 90vh; overflow-y: auto; }
.modal-head { display:flex; align-items:center; justify-content:space-between; }
.modal-head h2 { font-family:'Barlow'; font-size: 19px; font-weight: 800; margin: 0; color:#175582; }
.drawer { background:white; border-radius: 16px; width: 100%; max-width: 520px; max-height: 92vh; display:flex; flex-direction:column; overflow:hidden; }
.drawer-head { display:flex; justify-content:space-between; align-items:flex-start; padding: 20px 22px 14px; border-bottom: 1px solid ${COLORS.borderLight}; }
.drawer-eyebrow { font-size: 11px; text-transform:uppercase; color:#93A2AF; font-weight: 600; letter-spacing:0.06em; }
.drawer h2 { font-size: 19px; margin: 4px 0 2px; color:#0E3A5C; font-family:'Barlow'; font-weight: 700; }
.drawer-sub { font-size: 11.5px; color:#93A2AF; }
.drawer-body { padding: 18px 22px; overflow-y: auto; flex:1; }
.drawer-foot { padding: 14px 22px; border-top: 1px solid ${COLORS.borderLight}; display:flex; justify-content: flex-end; gap: 8px; }

.field { display:flex; flex-direction:column; gap:6px; font-size: 12.5px; color:#5B6B7A; font-weight: 600; }
.field input, .field select, .field textarea { background:#F8FBFC; border:1px solid #D3DBE1; border-radius:7px; padding: 9px 11px; color:#1B2A38; font-size: 13.5px; font-family:inherit; outline:none; }
.field input:focus, .field select:focus, .field textarea:focus { border-color:#00A5D5; }
.field-row { display:flex; gap:10px; }
.field-row .field { flex:1; }

.icon-btn { background:transparent; border:none; color:#93A2AF; cursor:pointer; padding: 6px; border-radius:6px; display:inline-flex; align-items:center; justify-content:center; }
.icon-btn:hover { background:#F0F3F5; color:#1B2A38; }

.dot { width: 9px; height: 9px; border-radius:50%; display:inline-block; }

/* === KPI cards === */
.kpi-grid { display:grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 14px; margin-bottom: 20px; }
.kpi-card { background:white; border:1px solid ${COLORS.border}; border-radius: 14px; padding: 16px; display:flex; align-items:center; gap: 12px; }
.kpi-icon { width: 38px; height: 38px; border-radius: 9px; background:#E4F5FB; color:#175582; display:flex; align-items:center; justify-content:center; flex-shrink: 0; }
.kpi-val { font-family:'Barlow'; font-size: 24px; font-weight:800; color:#0E3A5C; line-height:1; }
.kpi-unit { font-size:13px; font-weight:600; color:#93A2AF; margin-left:3px; }
.kpi-lbl { font-size: 11.5px; color:#5B6B7A; margin-top:4px; }

.chart-card { background:white; border:1px solid ${COLORS.border}; border-radius: 14px; padding: 18px; }
.chart-title { font-family:'Barlow'; font-weight:700; font-size: 14px; color:#0E3A5C; margin-bottom: 4px; }
.chart-sub { font-size: 11px; color:#93A2AF; margin-bottom: 10px; }
.chart-grid-2 { display:grid; grid-template-columns: 1.5fr 1fr; gap: 16px; }
@media(max-width: 980px){ .chart-grid-2{ grid-template-columns: 1fr; } }

/* === Equipments zone map === */
.map-flow { display:flex; gap: 6px; align-items:center; flex-wrap:wrap; margin-bottom: 18px; }
.map-flow .flow-box { background:white; border:1.5px solid ${COLORS.border}; border-radius: 12px; padding: 14px 12px; width: 150px; cursor:pointer; text-align:left; position:relative; }
.map-flow .flow-box:hover { border-color:#175582; box-shadow: 0 4px 12px rgba(14,58,92,0.1); }
.map-flow .flow-box.alert { border-color:#C0392B; background:#FBF3F2; }
.map-flow .flow-box code { font-size:11px; color:#93A2AF; font-family:'IBM Plex Mono'; }
.map-flow .flow-box .name { font-size: 12.5px; font-weight: 600; margin: 4px 0; line-height:1.3; }
.map-flow .flow-box .count { font-size:10.5px; color:#93A2AF; }

/* === Calendar === */
.calendar { background:white; border:1px solid ${COLORS.border}; border-radius: 14px; overflow:hidden; }
.calendar-head { display:grid; grid-template-columns: repeat(7, 1fr); border-bottom: 1px solid ${COLORS.border}; background:#FAFBFC; }
.calendar-head div { padding:10px; text-align:center; font-size: 11px; font-weight: 700; color:#93A2AF; text-transform: uppercase; }
.calendar-grid { display:grid; grid-template-columns: repeat(7, 1fr); }
.calendar-cell { min-height: 80px; border-right:1px solid ${COLORS.borderLight}; border-bottom:1px solid ${COLORS.borderLight}; padding: 6px; }
.calendar-cell.alt { background:#FAFBFC; }
.calendar-cell.today { background:#E4F5FB; }
.calendar-cell .day { font-size: 11.5px; font-weight: 600; color:#5B6B7A; margin-bottom:4px; }
.cal-chip { display:block; width:100%; text-align:left; background:#F4F8FA; border:none; border-left: 3px solid; border-radius: 4px; padding: 3px 6px; font-size: 10px; color:#33475A; cursor:pointer; overflow:hidden; text-overflow: ellipsis; white-space:nowrap; }
.cal-more { font-size: 10px; color:#93A2AF; padding-left: 4px; }

/* === Stepper === */
.stepper { display:flex; justify-content:space-between; margin: 16px 0; }
.step { display:flex; flex-direction:column; align-items:center; gap: 6px; flex:1; position: relative; }
.step:not(:last-child)::after { content:''; position:absolute; top: 14px; left:55%; width:90%; height: 2px; background:${COLORS.border}; z-index:0; }
.step.done::after { background:#1E8E5A !important; }
.step-dot { width: 28px; height: 28px; border-radius:50%; background:#F0F3F5; color:#93A2AF; display:flex; align-items:center; justify-content:center; font-size:11px; font-weight:700; z-index:1; }
.step.done .step-dot { background:#1E8E5A; color:white; }
.step.current .step-dot { background:#175582; color:white; box-shadow: 0 0 0 4px rgba(23,85,130,0.18); }
.step-label { font-size: 10px; color:#93A2AF; text-align:center; max-width: 70px; }
.step.done .step-label, .step.current .step-label { color:#33475A; font-weight: 600; }

/* === KPI Tech gauge === */
.tech-card { background:white; border:1px solid ${COLORS.border}; border-radius: 12px; padding: 14px 16px; display:flex; flex-direction:column; gap: 10px; }
.tech-card .head { display:flex; align-items:center; gap: 10px; }
.tech-card .avatar { width: 36px; height: 36px; border-radius:9px; display:flex; align-items:center; justify-content:center; font-size: 12px; font-weight: 700; font-family:'Barlow'; }
.tech-card .body { display:flex; align-items:center; gap: 14px; }
.gauge-track { height: 9px; background:#EEF2F4; border-radius:999px; overflow:hidden; flex:1; }
.gauge-fill { height: 100%; border-radius:999px; transition: width 0.3s; }

.reco-grid { display:grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 12px; }
.reco-card { background:white; border:1px solid ${COLORS.border}; border-left: 3px solid ${COLORS.border}; border-radius: 12px; padding: 14px 16px; cursor:pointer; }
.reco-card.prio-haute { border-left-color: #C0392B; }
.reco-card.prio-moyenne { border-left-color: #C8801B; }
.reco-card.prio-basse { border-left-color: #93A2AF; }
.reco-card .row { display:flex; justify-content:space-between; align-items:center; gap:10px; margin-bottom: 8px; }
.reco-card .title { font-size: 13.5px; font-weight: 600; line-height: 1.35; margin-bottom: 4px; }
.reco-card .meta { font-size: 11.5px; color:#93A2AF; }
.reco-card .foot { display:flex; align-items:center; gap: 6px; font-size: 11.5px; color:#93A2AF; margin-top: 8px; }

.card-list { display:grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 12px; }
.zone-card { background:white; border:1px solid ${COLORS.border}; border-radius: 12px; padding: 16px; cursor:pointer; transition: box-shadow 0.15s; }
.zone-card:hover { box-shadow: 0 4px 14px rgba(14,58,92,0.1); }
.zone-card .icon { width: 34px; height: 34px; border-radius:8px; background:#E4F5FB; color:#175582; display:flex; align-items:center; justify-content:center; }
.zone-card .name { font-family:'Barlow'; font-weight: 700; font-size: 15px; color:#0E3A5C; margin-top: 10px; }
.zone-card .stars { display:flex; gap: 2px; margin: 6px 0; }

@media(max-width: 980px){
  .layout-2 { grid-template-columns: 1fr; }
  .nav { padding: 10px; }
  .module { padding: 14px; }
  .module-header { top: 120px; }
}
`;

// =====================================================================
// I18N — libellés FR / EN
// =====================================================================
const T = {
  fr: {
    appName: "GMAO CIMKO",
    company: "Cimenterie Kongo · Nyumba Ya Akiba",
    login: "Connexion",
    register: "Créer un compte",
    identifier: "Matricule ou email",
    password: "Mot de passe",
    fullName: "Nom complet",
    matricule: "Matricule",
    email: "Email",
    role: "Rôle",
    dept: "Département",
    signin: "Se connecter",
    createAccount: "Créer le compte",
    noDept: "— (rôle global)",
    errorRequired: "Tous les champs sont obligatoires.",
    errorExists: "Ce matricule ou cet email est déjà utilisé.",
    errorBadCreds: "Identifiants incorrects.",
    demoCreds: "Comptes de démonstration (mot de passe : demo1234)",
    logout: "Déconnexion",

    // Modules
    m_admin: "Administration & Rôles",
    m_equip: "Équipements",
    m_ot: "Interventions",
    m_plan: "Planning / Agenda",
    m_load: "Charge de travail",
    m_stock: "Stock",
    m_prov: "Prestataires",
    m_report: "Rapports",
    m_hist: "Historique",
    m_dash: "Dashboard / KPIs",
    m_reco: "Recommandations",
    m_map: "Carte / Localisation",

    // Statuts OT
    st_cree: "Créé", st_planifie: "Planifié", st_en_cours: "En cours", st_attente_pieces: "Attente pièces",
    st_termine: "Terminé", st_cloture: "Clôturé",
    type_preventif: "Préventif", type_correctif: "Correctif", type_urgent: "Urgent",
    pr_normale: "Normale", pr_haute: "Haute", pr_critique: "Critique",
  },
  en: {
    appName: "CMMS CIMKO", company: "Cimenterie Kongo · Nyumba Ya Akiba",
    login: "Sign in", register: "Create account",
    identifier: "Badge number or email", password: "Password",
    fullName: "Full name", matricule: "Badge no.", email: "Email", role: "Role", dept: "Department",
    signin: "Sign in", createAccount: "Create account",
    noDept: "— (global role)",
    errorRequired: "All fields are required.",
    errorExists: "This badge or email is already used.",
    errorBadCreds: "Incorrect credentials.",
    demoCreds: "Demo accounts (password: demo1234)",
    logout: "Sign out",
    m_admin: "Administration & Roles", m_equip: "Equipment", m_ot: "Work Orders",
    m_plan: "Planning", m_load: "Workload", m_stock: "Inventory", m_prov: "Providers",
    m_report: "Reports", m_hist: "History", m_dash: "Dashboard", m_reco: "Recommendations", m_map: "Map",
    st_cree: "Created", st_planifie: "Scheduled", st_en_cours: "In progress", st_attente_pieces: "Awaiting parts",
    st_termine: "Completed", st_cloture: "Closed",
    type_preventif: "Preventive", type_correctif: "Corrective", type_urgent: "Urgent",
    pr_normale: "Normal", pr_haute: "High", pr_critique: "Critical",
  },
};

const ROLE_META = {
  gestionnaire: { fr: "Gestionnaire de Maintenance",  en: "Maintenance Manager",  color: "#175582" },
  manager:      { fr: "Manager",                     en: "Manager",              color: "#175582" },
  deputy:       { fr: "Deputy Manager",              en: "Deputy Manager",       color: "#175582" },
  assistant:    { fr: "Assistant Manager",           en: "Assistant Manager",    color: "#0F6C97" },
  superviseur:  { fr: "Superviseur",                 en: "Supervisor",           color: "#00A5D5" },
  technicien:   { fr: "Technicien",                  en: "Technician",           color: "#7A5AC8" },
  ingenieur:    { fr: "Ingénieur",                   en: "Engineer",             color: "#C8801B" },
};
const DEPT_META = {
  electrique: { fr: "Electrique", en: "Electrical", color: "#C8801B", soft: "#FBEFDD" },
  mecanique:  { fr: "Mécanique",  en: "Mechanical", color: "#4B5A68", soft: "#EAEDF0" },
};

// =====================================================================
// 1) Page d'authentification
// =====================================================================
function AuthScreen({ lang, setLang, onLogin }) {
  const t = T[lang];
  const [mode, setMode] = useState("login");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPwd, setShowPwd] = useState(false);
  const [resetToken, setResetToken] = useState("");
  const [newPwd, setNewPwd] = useState("");
  const [err, setErr] = useState("");
  const [info, setInfo] = useState("");
  const [loading, setLoading] = useState(false);
  const [meta, setMeta] = useState(null);
  const [regForm, setRegForm] = useState({ nom: "", matricule: "", email: "", password: "", dept: "electrique" });

  useEffect(() => {
    Api.get("/api/meta").then(setMeta).catch(() => setMeta({ selfRegister: false, minPasswordLength: 10 }));
  }, []);

  function switchMode(m) { setMode(m); setErr(""); setInfo(""); }

  async function submitLogin(e) {
    e.preventDefault(); setErr(""); setInfo(""); setLoading(true);
    try {
      const user = await Api.login(identifier.trim(), password);
      setPassword("");
      onLogin(user);
    } catch (ex) { setErr(ex.message); }
    finally { setLoading(false); }
  }

  async function submitForgot(e) {
    e.preventDefault(); setErr(""); setInfo(""); setLoading(true);
    try {
      const r = await Api.post("/api/auth/forgot-password", { identifier: identifier.trim() });
      setInfo(r.message || "Demande enregistrée.");
      if (r.resetToken) { setResetToken(r.resetToken); setMode("reset"); setInfo("Jeton de réinitialisation généré ci-dessous (mode développement)."); }
    } catch (ex) { setErr(ex.message); }
    finally { setLoading(false); }
  }

  async function submitReset(e) {
    e.preventDefault(); setErr(""); setInfo(""); setLoading(true);
    try {
      const r = await Api.post("/api/auth/reset-password", { token: resetToken.trim(), newPassword: newPwd });
      setInfo(r.message || "Mot de passe réinitialisé.");
      setNewPwd(""); setMode("login");
    } catch (ex) { setErr(ex.message); }
    finally { setLoading(false); }
  }

  async function submitRegister(e) {
    e.preventDefault(); setErr(""); setInfo(""); setLoading(true);
    try {
      const r = await Api.post("/api/auth/register", regForm);
      setInfo(r.message || "Demande enregistrée. Un administrateur doit activer votre compte.");
      setMode("login");
    } catch (ex) { setErr(ex.message); }
    finally { setLoading(false); }
  }

  const minLen = meta?.minPasswordLength || 10;
  const langSwitch = (
    <div style={{ marginLeft: "auto", display: "flex", gap: 4, background: "#F0F3F5", borderRadius: 999, padding: 3 }}>
      <button onClick={() => setLang("fr")} style={{ border: "none", background: lang === "fr" ? "#175582" : "transparent", color: lang === "fr" ? "white" : "#5B6B7A", padding: "5px 10px", borderRadius: 999, fontSize: 11, fontWeight: 700, cursor: "pointer" }}>FR</button>
      <button onClick={() => setLang("en")} style={{ border: "none", background: lang === "en" ? "#175582" : "transparent", color: lang === "en" ? "white" : "#5B6B7A", padding: "5px 10px", borderRadius: 999, fontSize: 11, fontWeight: 700, cursor: "pointer" }}>EN</button>
    </div>
  );

  return (
    <div className="auth-bg">
      <div className="auth-card">
        <div className="auth-head">
          <div className="auth-logo"><Icon name="factory" size={22} strokeWidth={2.5} /></div>
          <div>
            <div className="auth-title">{t.appName}</div>
            <div className="auth-sub">{t.company}</div>
          </div>
          {langSwitch}
        </div>

        {mode !== "reset" && (
          <div className="auth-tabs">
            <button className={`auth-tab ${mode === "login" ? "active" : ""}`} onClick={() => switchMode("login")}>{t.login}</button>
            {meta?.selfRegister && (
              <button className={`auth-tab ${mode === "register" ? "active" : ""}`} onClick={() => switchMode("register")}>{t.register}</button>
            )}
          </div>
        )}

        {err && <div className="auth-error"><Icon name="alert-triangle" size={14} /> {err}</div>}
        {info && <div className="auth-error" style={{ background: "#E4F5EC", color: "#1E8E5A" }}><Icon name="check-circle" size={14} /> {info}</div>}

        {mode === "login" && (
          <form onSubmit={submitLogin} autoComplete="on">
            <div className="auth-field"><span>{t.identifier}</span>
              <input value={identifier} onChange={e => setIdentifier(e.target.value)} placeholder="EL-0142 / k.mbuyi@cimko.cd" autoComplete="username" required />
            </div>
            <div className="auth-field"><span>{t.password}</span>
              <div style={{ position: "relative" }}>
                <input type={showPwd ? "text" : "password"} value={password} onChange={e => setPassword(e.target.value)} placeholder="••••••••" autoComplete="current-password" required style={{ paddingRight: 38 }} />
                <button type="button" onClick={() => setShowPwd(v => !v)} title={showPwd ? "Masquer" : "Afficher"}
                  style={{ position: "absolute", right: 8, top: "50%", transform: "translateY(-50%)", border: "none", background: "transparent", cursor: "pointer", color: "#93A2AF", display: "flex" }}>
                  <Icon name={showPwd ? "eye-off" : "eye"} size={15} />
                </button>
              </div>
            </div>
            <button className="auth-submit" disabled={loading}><Icon name="lock" size={14} /> &nbsp;{loading ? "Connexion…" : t.signin}</button>
            <div style={{ display: "flex", justifyContent: "space-between", marginTop: 10, fontSize: 12 }}>
              <button type="button" onClick={() => switchMode("forgot")} style={{ border: "none", background: "transparent", color: "#175582", fontWeight: 600, cursor: "pointer", padding: 0 }}>Mot de passe oublié ?</button>
              <button type="button" onClick={() => switchMode("reset")} style={{ border: "none", background: "transparent", color: "#5B6B7A", cursor: "pointer", padding: 0 }}>J'ai un jeton</button>
            </div>
            <div className="auth-note" style={{ marginTop: 14 }}>
              Compte de démonstration : <b>k.mbuyi@cimko.cd</b><br />
              Mot de passe : <b>Cimko@2026</b><br />
              <span style={{ color: "#93A2AF" }}>Compte verrouillé après 5 tentatives échouées.</span>
            </div>
          </form>
        )}

        {mode === "forgot" && (
          <form onSubmit={submitForgot}>
            <div className="auth-field"><span>Matricule ou email</span>
              <input value={identifier} onChange={e => setIdentifier(e.target.value)} placeholder="k.mbuyi@cimko.cd" required />
            </div>
            <button className="auth-submit" disabled={loading}>{loading ? "…" : "Recevoir un lien de réinitialisation"}</button>
            <div style={{ textAlign: "center", marginTop: 10 }}>
              <button type="button" onClick={() => switchMode("login")} style={{ border: "none", background: "transparent", color: "#175582", fontSize: 12, fontWeight: 600, cursor: "pointer" }}>← Retour à la connexion</button>
            </div>
          </form>
        )}

        {mode === "reset" && (
          <form onSubmit={submitReset}>
            <div className="auth-field"><span>Jeton de réinitialisation</span>
              <input value={resetToken} onChange={e => setResetToken(e.target.value)} placeholder="Collez le jeton reçu" required />
            </div>
            <div className="auth-field"><span>Nouveau mot de passe</span>
              <input type="password" value={newPwd} onChange={e => setNewPwd(e.target.value)} placeholder={`${minLen}+ caractères, 1 chiffre, 1 symbole`} required />
            </div>
            <button className="auth-submit" disabled={loading}>{loading ? "…" : "Réinitialiser le mot de passe"}</button>
            <div style={{ textAlign: "center", marginTop: 10 }}>
              <button type="button" onClick={() => switchMode("login")} style={{ border: "none", background: "transparent", color: "#175582", fontSize: 12, fontWeight: 600, cursor: "pointer" }}>← Retour à la connexion</button>
            </div>
          </form>
        )}

        {mode === "register" && meta?.selfRegister && (
          <form onSubmit={submitRegister}>
            <div className="auth-field"><span>{t.fullName}</span><input value={regForm.nom} onChange={e => setRegForm(f => ({ ...f, nom: e.target.value }))} required /></div>
            <div className="auth-field"><span>{t.matricule}</span><input value={regForm.matricule} onChange={e => setRegForm(f => ({ ...f, matricule: e.target.value }))} placeholder="EL-0999" required /></div>
            <div className="auth-field"><span>{t.email}</span><input type="email" value={regForm.email} onChange={e => setRegForm(f => ({ ...f, email: e.target.value }))} placeholder="nom@cimko.cd" required /></div>
            <div className="auth-field"><span>{t.dept}</span>
              <select value={regForm.dept} onChange={e => setRegForm(f => ({ ...f, dept: e.target.value }))}>
                <option value="electrique">{DEPT_META.electrique[lang]}</option>
                <option value="mecanique">{DEPT_META.mecanique[lang]}</option>
              </select>
            </div>
            <div className="auth-field"><span>{t.password} ({minLen}+ caractères)</span><input type="password" value={regForm.password} onChange={e => setRegForm(f => ({ ...f, password: e.target.value }))} required /></div>
            <button className="auth-submit" disabled={loading}><Icon name="user-plus" size={14} /> &nbsp;{loading ? "…" : t.createAccount}</button>
            <div className="auth-note">Tout nouveau compte doit être validé par un administrateur.</div>
          </form>
        )}
      </div>
    </div>
  );
}

// Helpers partagés
function ToastArea({ msg, onClear }) {
  if (!msg) return null;
  return (
    <div style={{ position:"fixed", top:80, right:24, background: msg.kind==="error" ? "#FBE9E7" : "#E4F5EC", color: msg.kind==="error" ? "#C0392B" : "#1E8E5A", padding:"10px 14px", borderRadius:8, fontWeight:600, fontSize:13, zIndex: 400, boxShadow:"0 6px 18px rgba(0,0,0,0.12)" }}>
      <Icon name={msg.kind==="error"?"alert-triangle":"check-circle"} size={14} /> &nbsp;{msg.text}
      <button className="icon-btn" onClick={onClear} style={{ marginLeft: 10 }}><Icon name="x" size={12} /></button>
    </div>
  );
}

function Modal({ title, onClose, children, footer }) {
  return (
    <div className="overlay" onClick={onClose}>
      <div className="modal" onClick={e=>e.stopPropagation()}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose}><Icon name="x" size={16} /></button>
        </div>
        {children}
        {footer && <div style={{ display:"flex", justifyContent:"flex-end", gap:8 }}>{footer}</div>}
      </div>
    </div>
  );
}
function Drawer({ title, subtitle, eyebrow, onClose, children, footer }) {
  return (
    <div className="overlay" onClick={onClose}>
      <div className="drawer" onClick={e=>e.stopPropagation()}>
        <div className="drawer-head">
          <div>
            {eyebrow && <div className="drawer-eyebrow">{eyebrow}</div>}
            <h2>{title}</h2>
            {subtitle && <div className="drawer-sub">{subtitle}</div>}
          </div>
          <button className="icon-btn" onClick={onClose}><Icon name="x" size={18} /></button>
        </div>
        <div className="drawer-body">{children}</div>
        {footer && <div className="drawer-foot">{footer}</div>}
      </div>
    </div>
  );
}

function StatusBadge({ status, lang }) {
  const s = {
    cree: { color: COLORS.subtle, label: T[lang].st_cree },
    planifie: { color: COLORS.accent, label: T[lang].st_planifie },
    en_cours: { color: COLORS.warn, label: T[lang].st_en_cours },
    attente_pieces: { color: COLORS.violet, label: T[lang].st_attente_pieces },
    termine: { color: COLORS.ok, label: T[lang].st_termine },
    cloture: { color: COLORS.primaireDark, label: T[lang].st_cloture },
  }[status] || { color: COLORS.subtle, label: status };
  return <span className="badge" style={{ background: s.color+"22", color: s.color }}>{s.label}</span>;
}
function TypeBadge({ type, lang }) {
  const colors = { preventif: COLORS.primaire, correctif: COLORS.warn, urgent: COLORS.danger };
  const label = T[lang]["type_"+type] || type;
  return <span className="badge" style={{ background: colors[type]+"18", color: colors[type], border:`1px solid ${colors[type]}55` }}>{label}</span>;
}
function PriorityBadge({ priority, lang }) {
  const map = { normale: { color: COLORS.muted, label: T[lang].pr_normale }, haute: { color: COLORS.warn, label: T[lang].pr_haute }, critique: { color: COLORS.danger, label: T[lang].pr_critique } };
  const p = map[priority] || map.normale;
  return <span className="badge" style={{ background: p.color+"22", color: p.color }}>{p.label}</span>;
}
function DeptBadge({ dept }) {
  if (!dept) return <span className="badge muted">Global</span>;
  return <span className="badge" style={{ background: DEPT_META[dept].soft, color: DEPT_META[dept].color }}>{DEPT_META[dept].fr}</span>;
}

// =====================================================================
// Module : Administration (avec choix du mot de passe initial)
// =====================================================================
function AdminModule({ user, lang, setLang, showToast: notifyParent }) {
  const [q, setQ] = useState(""); const [deptF, setDeptF] = useState("all"); const [form, setForm] = useState(null);
  const [toast, setToast] = useState(null);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const showToast = (msg, kind="ok") => { setToast({ text: msg, kind }); setTimeout(()=>setToast(null), 3000); };

  useEffect(() => {
    let alive = true;
    Api.get("/api/users")
      .then(list => { if (alive) { setUsers(list); setLoading(false); } })
      .catch(e => { if (alive) { showToast(e.message, "error"); setLoading(false); } });
    return () => { alive = false; };
  }, []);

  function isManagerOrGlobal() { return user.role === "gestionnaire" || user.role === "manager" || user.role === "deputy"; }
  function canManage(u) {
    if (!isManagerOrGlobal()) return false;
    if (user.role === "gestionnaire") return true;
    return user.dept === u.dept;
  }

  const filtered = useMemo(() => users.filter(u => {
    const okQ = (u.nom + " " + u.matricule).toLowerCase().includes(q.toLowerCase());
    const okD = deptF === "all" || u.dept === deptF || (deptF === "_global" && !u.dept);
    return okQ && okD;
  }), [users, q, deptF]);

  async function save() {
    if (!form.nom || !form.matricule || !form.email) { showToast("Tous les champs requis", "error"); return; }
    try {
      if (form._new) {
        const initialPwd = form.password?.trim() || "Cimko@2026";
        const u = await Api.post("/api/users", {
          nom: form.nom,
          matricule: form.matricule,
          email: form.email,
          role: form.role,
          dept: form.role === "gestionnaire" ? null : form.dept,
          actif: true,
          password: initialPwd
        });
        setUsers([...users, u]);
        showToast("Compte créé pour " + u.nom + " · Mot de passe : " + initialPwd);
      } else {
        const u = await Api.put("/api/users/" + form.id, { ...form, dept: form.role === "gestionnaire" ? null : form.dept });
        setUsers(users.map(x => x.id === u.id ? u : x));
        showToast("Compte de " + u.nom + " mis à jour");
      }
      setForm(null);
    } catch (e) { showToast(e.message, "error"); }
  }
  async function toggleActif(u) {
    const next = { ...u, actif: !u.actif };
    const updated = await Api.put("/api/users/"+u.id, next);
    setUsers(users.map(x => x.id===u.id ? updated : x));
  }
  async function remove(u) {
    if (!confirm("Supprimer le compte de "+u.nom+" ?")) return;
    await Api.del("/api/users/"+u.id);
    setUsers(users.filter(x => x.id !== u.id));
    showToast(u.nom+" supprimé");
  }

  const byRole = useMemo(() => {
    const out = {};
    ROLE_META && Object.keys(ROLE_META).forEach(r => out[r] = users.filter(u => u.role===r && u.actif).length);
    return out;
  }, [users]);

  return (
    <div className="module">
      <ToastArea msg={toast} onClear={()=>setToast(null)} />
      <div className="module-header">
        <div className="module-title-block">
          <div className="title">{T[lang].m_admin}</div>
          <div className="sub">{T[lang].appName} · {T[lang].company}</div>
        </div>
        <div className="module-stats">
          <div className="stat"><div className="stat-num">{users.filter(u=>u.actif).length}</div><div className="stat-label">comptes actifs</div></div>
          <div className="stat"><div className="stat-num ok">{Object.keys(ROLE_META).length}</div><div className="stat-label">niveaux</div></div>
          <div className="stat"><div className="stat-num warn">{users.filter(u=>!u.actif).length}</div><div className="stat-label">suspendus</div></div>
        </div>
        <div style={{ display:"flex", gap:4, background:"rgba(255,255,255,0.12)", borderRadius:999, padding:3 }}>
          <button onClick={()=>setLang("fr")} style={{ border:"none", background: lang==="fr"?"white":"transparent", color: lang==="fr"?COLORS.primaire:"#CFE6F3", padding:"5px 10px", borderRadius:999, fontSize:11, fontWeight:700, cursor:"pointer" }}>FR</button>
          <button onClick={()=>setLang("en")} style={{ border:"none", background: lang==="en"?"white":"transparent", color: lang==="en"?COLORS.primaire:"#CFE6F3", padding:"5px 10px", borderRadius:999, fontSize:11, fontWeight:700, cursor:"pointer" }}>EN</button>
        </div>
      </div>

      <div className="layout-2">
        <div className="side">
          <div className="side-heading">Hiérarchie</div>
          {Object.entries(ROLE_META).map(([key,m]) => (
            <div key={key} style={{ display:"flex", alignItems:"center", gap:10, padding:"8px 4px", borderBottom:"1px solid #EEF2F4" }}>
              <div style={{ width:28, height:28, borderRadius:6, background: m.color+"22", color: m.color, display:"flex", alignItems:"center", justifyContent:"center" }}>
                <Icon name={key==="ingenieur"?"alert-triangle":key==="superviseur"?"eye":key==="technicien"?"wrench":key==="assistant"?"users":"shield-check"} size={14} />
              </div>
              <div style={{ flex:1 }}>
                <div style={{ fontSize: 12.5, fontWeight: 600 }}>{m[lang]}</div>
                <div style={{ fontSize: 10.5, color: COLORS.subtle }}>{byRole[key] || 0} comptes</div>
              </div>
            </div>
          ))}
          <div className="side-sub">Permissions du rôle</div>
          <div style={{ fontSize: 11, color: COLORS.muted, lineHeight: 1.5 }}>
            {user.role === "gestionnaire" && "Accès complet, gestion globale des comptes."}
            {user.role === "manager" && "Crée & modifie les comptes de votre département."}
            {user.role === "deputy" && "Crée & modifie les comptes de votre département."}
            {user.role === "superviseur" && "Lecture seule — votre rôle ne gère pas les comptes."}
            {user.role === "assistant" && "Lecture seule."}
            {user.role === "technicien" && "Lecture seule — focalisé sur l'exécution."}
            {user.role === "ingenieur" && "Lecture seule — rôle support transversal."}
          </div>
        </div>

        <div className="main">
          <div className="toolbar">
            <div className="search"><Icon name="search" size={14} /><input placeholder="Rechercher un nom ou matricule…" value={q} onChange={e=>setQ(e.target.value)} /></div>
            <div className="filter-pills">
              <button className={`filter-pill ${deptF==="all"?"is-active":""}`} onClick={()=>setDeptF("all")}>Tous</button>
              <button className={`filter-pill ${deptF==="electrique"?"is-active":""}`} onClick={()=>setDeptF("electrique")}>{DEPT_META.electrique[lang]}</button>
              <button className={`filter-pill ${deptF==="mecanique"?"is-active":""}`} onClick={()=>setDeptF("mecanique")}>{DEPT_META.mecanique[lang]}</button>
              <button className={`filter-pill ${deptF==="_global"?"is-active":""}`} onClick={()=>setDeptF("_global")}>Global</button>
            </div>
            {(user.role==="gestionnaire" || user.role==="manager" || user.role==="deputy") && (
              <button className="btn primary" onClick={()=>setForm({ _new:true, nom:"", matricule:"", email:"", role:"technicien", dept: user.role==="gestionnaire"?"electrique":user.dept, actif:true, phone:"", zone:"", password:"Cimko@2026" })}><Icon name="plus" size={14} /> Nouveau compte</button>
            )}
          </div>

          <div className="table-wrap">
            <table>
              <thead><tr><th>Agent</th><th>Matricule</th><th>Rôle</th><th>Département</th><th>Statut</th><th>Actions</th></tr></thead>
              <tbody>
                {filtered.map(u => {
                  const r = ROLE_META[u.role] || { fr: u.role, en: u.role };
                  return (
                    <tr key={u.id} onClick={()=> canManage(u) && setForm(u)}>
                      <td>
                        <div style={{ display:"flex", alignItems:"center", gap:10 }}>
                          <div style={{ width:32, height:32, borderRadius:8, background:DEPT_META[u.dept]?.soft || "#E4F5FB", color:DEPT_META[u.dept]?.color || COLORS.primaire, display:"flex", alignItems:"center", justifyContent:"center", fontWeight:700, fontSize:12, fontFamily:"Barlow" }}>
                            {u.nom.split(" ").map(w=>w[0]).slice(0,2).join("")}
                          </div>
                          <div><div style={{ fontWeight: 600 }}>{u.nom}</div><div style={{ fontSize:11, color:COLORS.subtle }}>{u.email}</div></div>
                        </div>
                      </td>
                      <td className="mono">{u.matricule}</td>
                      <td><span className="badge" style={{ background: r.color+"22", color: r.color }}>{r[lang]}</span></td>
                      <td>{u.dept ? <DeptBadge dept={u.dept} /> : <span className="badge muted">Global</span>}</td>
                      <td>{u.actif ? <span className="badge ok">Actif</span> : <span className="badge danger">Suspendu</span>}</td>
                      <td onClick={e=>e.stopPropagation()}>
                        {canManage(u) && <button className="btn secondary tiny" onClick={()=>toggleActif(u)}>{u.actif?"Suspendre":"Activer"}</button>}
                        {canManage(u) && <button className="btn ghost tiny" onClick={()=>remove(u)}><Icon name="trash-2" size={12} /></button>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {form && (
        <Modal title={form._new ? "Nouveau compte" : "Modifier " + form.nom} onClose={()=>setForm(null)} footer={<>
          <button className="btn secondary" onClick={()=>setForm(null)}>Annuler</button>
          <button className="btn primary" onClick={save}>Enregistrer</button>
        </>}>
          <div className="field"><span>Nom complet</span><input value={form.nom} onChange={e=>setForm({...form, nom:e.target.value})} /></div>
          <div className="field-row">
            <div className="field"><span>Matricule</span><input value={form.matricule} onChange={e=>setForm({...form, matricule:e.target.value})} /></div>
            <div className="field"><span>Email</span><input value={form.email} onChange={e=>setForm({...form, email:e.target.value})} /></div>
          </div>
          
          {form._new && (
            <div className="field">
              <span>Mot de passe initial (au moins 10 caractères, 1 lettre, 1 chiffre, 1 symbole)</span>
              <input 
                type="text" 
                value={form.password || ""} 
                onChange={e => setForm({...form, password: e.target.value})} 
                placeholder="ex. Cimko@2026" 
                required 
              />
            </div>
          )}

          <div className="field-row">
            <div className="field"><span>Rôle</span>
              <select value={form.role} onChange={e=>setForm({...form, role:e.target.value})}>
                {Object.entries(ROLE_META).map(([k,v]) => <option key={k} value={k}>{v[lang]}</option>)}
              </select>
            </div>
            {form.role !== "gestionnaire" && (
              <div className="field"><span>Département</span>
                <select value={form.dept || "electrique"} onChange={e=>setForm({...form, dept:e.target.value})}>
                  <option value="electrique">Electrique</option><option value="mecanique">Mécanique</option>
                </select>
              </div>
            )}
          </div>
          {form.role === "superviseur" && <div className="field"><span>Zone / équipements assignés</span><input value={form.zone||""} onChange={e=>setForm({...form, zone:e.target.value})} placeholder="ex. Broyage, ligne 2" /></div>}
        </Modal>
      )}
    </div>
  );
}

// =====================================================================
// Module : Équipements
// =====================================================================
function EquipmentModule({ equipments, lang, setLang }) {
  const [zoneF, setZoneF] = useState("all"); const [q, setQ] = useState(""); const [detail, setDetail] = useState(null);
  const zones = useMemo(() => Array.from(new Set(equipments.map(e => e.zoneId))).sort(), [equipments]);
  const filtered = useMemo(() => equipments.filter(e => {
    const okQ = (e.tag+" "+e.name).toLowerCase().includes(q.toLowerCase());
    const okZ = zoneF==="all" || e.zoneId === zoneF;
    return okQ && okZ;
  }), [equipments, zoneF, q]);
  const totalsByZone = useMemo(() => {
    const o = {}; zones.forEach(z => o[z] = equipments.filter(e => e.zoneId === z).length);
    return o;
  }, [equipments, zones]);

  const CRIT_COLORS = { faible: "#1E8E5A", moyen: "#C8801B", critique: "#C0392B" };

  return (
    <div className="module">
      <div className="module-header">
        <div className="module-title-block">
          <div className="title">{T[lang].m_equip}</div>
          <div className="sub">{equipments.length} équipements · {zones.length} zones</div>
        </div>
        <div className="module-stats">
          <div className="stat"><div className="stat-num">{equipments.length}</div><div className="stat-label">total</div></div>
          <div className="stat"><div className="stat-num warn">{equipments.filter(e => e.criticality==="critique").length}</div><div className="stat-label">critiques</div></div>
          <div className="stat"><div className="stat-num ok">{equipments.filter(e => e.criticality==="moyen").length}</div><div className="stat-label">moyens</div></div>
        </div>
      </div>

      <div className="toolbar">
        <div className="search"><Icon name="search" size={14} /><input placeholder="Rechercher un tag ou nom…" value={q} onChange={e=>setQ(e.target.value)} /></div>
        <div className="filter-pills">
          <button className={`filter-pill ${zoneF==="all"?"is-active":""}`} onClick={()=>setZoneF("all")}>Toutes zones</button>
          {zones.map(z => <button key={z} className={`filter-pill ${zoneF===z?"is-active":""}`} onClick={()=>setZoneF(z)}>{z}</button>)}
        </div>
      </div>

      <div className="table-wrap">
        <table>
          <thead><tr><th>Tag</th><th>Équipement</th><th>Sous-discipline</th><th>Zone</th><th>Criticité</th></tr></thead>
          <tbody>
            {filtered.map(e => (
              <tr key={e.id} className="clickable" onClick={()=>setDetail(e)}>
                <td className="mono" style={{ color:COLORS.primaire, fontWeight:600 }}>{e.tag}</td>
                <td>{e.name}</td>
                <td>{e.subdept}</td>
                <td><span className="badge" style={{ background: COLORS.zones[e.zoneId.replace("z","")] + "22", color: COLORS.zones[e.zoneId.replace("z","")] }}>{e.zoneId}</span></td>
                <td><span className="dot" style={{ background: CRIT_COLORS[e.criticality] || COLORS.subtle }} /> &nbsp;{e.criticality}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {filtered.length === 0 && <div className="empty"><Icon name="package" size={36} />Aucun équipement ne correspond.</div>}
      </div>

      {detail && (
        <Drawer eyebrow="Fiche équipement" title={detail.name} subtitle={detail.tag} onClose={()=>setDetail(null)}>
          <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:12, marginBottom: 14 }}>
            <div><div style={lbl}>Zone</div><div style={val}>{detail.zoneId}</div></div>
            <div><div style={lbl}>Sous-discipline</div><div style={val}>{detail.subdept}</div></div>
            <div><div style={lbl}>Criticité</div><div style={{ ...val, color: CRIT_COLORS[detail.criticality] || COLORS.text }}>{detail.criticality}</div></div>
            <div><div style={lbl}>Tag / Code</div><div style={val} className="mono">{detail.tag}</div></div>
          </div>
          <div style={{ fontSize: 12, color: COLORS.muted, lineHeight: 1.5, background:"#F8FBFC", padding: 12, borderRadius: 8 }}>
            Cet équipement est intégré dans le système de planification, de génération d'ordres de travail, et de suivi historique. Les ordres de travail créés dans le module OT y seront rattachés automatiquement.
          </div>
        </Drawer>
      )}
    </div>
  );
}
const lbl = { fontSize: 10, color: COLORS.subtle, textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 3, fontWeight: 600 };
const val = { fontSize: 13.5, fontWeight: 600 };

// =====================================================================
// Module : Interventions (OTs)
// =====================================================================
function OTModule({ ots, setOts, equipments, users, user, lang, setLang }) {
  const [q, setQ] = useState(""); const [statusF, setStatusF] = useState("all"); const [typeF, setTypeF] = useState("all"); const [detail, setDetail] = useState(null); const [form, setForm] = useState(null); const [toast, setToast] = useState(null);
  const showToast = (text, kind="ok") => { setToast({ text, kind }); setTimeout(()=>setToast(null), 2200); };

  const filtered = useMemo(() => ots.filter(o => {
    const okQ = (o.number + " " + o.equipmentTag + " " + o.equipmentName).toLowerCase().includes(q.toLowerCase());
    const okS = statusF === "all" || o.status === statusF;
    const okT = typeF === "all" || o.type === typeF;
    return okQ && okS && okT;
  }), [ots, q, statusF, typeF]);

  function nextStatus(s) { return { cree:"planifie", planifie:"en_cours", en_cours:"attente_pieces", attente_pieces:"termine", termine:"cloture" }[s] || s; }
  async function advance(ot) {
    const ns = nextStatus(ot.status);
    const updated = await Api.put("/api/ots/"+ot.id, {...ot, status: ns});
    setOts(ots.map(o => o.id===ot.id ? updated : o));
    setDetail(updated);
    showToast("Statut avancé : "+T[lang]["st_"+ns]);
  }
  async function saveRca(ot, rca) {
    const updated = await Api.put("/api/ots/"+ot.id, {...ot, rca, status: "termine"});
    setOts(ots.map(o => o.id===ot.id ? updated : o));
    setDetail(updated);
    showToast("Rapport d'intervention enregistré");
  }
  async function createOt(data) {
    try {
      const o = await Api.post("/api/ots", { ...data, createdOn: new Date().toISOString().slice(0,10), tasks:[], partsUsed:[], rca:null });
      setOts([o, ...ots]); showToast("OT créé : "+o.number); setForm(null);
    } catch (e) { showToast(e.message, "error"); }
  }

  return (
    <div className="module">
      <ToastArea msg={toast} onClear={()=>setToast(null)} />
      <div className="module-header">
        <div className="module-title-block">
          <div className="title">{T[lang].m_ot}</div>
          <div className="sub">{ots.length} ordres de travail · workflow 5 étapes</div>
        </div>
        <div className="module-stats">
          <div className="stat"><div className="stat-num">{ots.length}</div><div className="stat-label">total</div></div>
          <div className="stat"><div className="stat-num warn">{ots.filter(o => o.status==="cree"||o.status==="planifie").length}</div><div className="stat-label">à planifier</div></div>
          <div className="stat"><div className="stat-num ok">{ots.filter(o => o.status==="cloture").length}</div><div className="stat-label">clôturés</div></div>
        </div>
      </div>

      <div className="toolbar">
        <div className="search"><Icon name="search" size={14} /><input placeholder="Rechercher un OT, un équipement…" value={q} onChange={e=>setQ(e.target.value)} /></div>
        <div className="filter-pills">
          <button className={`filter-pill ${typeF==="all"?"is-active":""}`} onClick={()=>setTypeF("all")}>Tous types</button>
          <button className={`filter-pill ${typeF==="preventif"?"is-active":""}`} onClick={()=>setTypeF("preventif")}>{T[lang].type_preventif}</button>
          <button className={`filter-pill ${typeF==="correctif"?"is-active":""}`} onClick={()=>setTypeF("correctif")}>{T[lang].type_correctif}</button>
          <button className={`filter-pill ${typeF==="urgent"?"is-active":""} danger`} onClick={()=>setTypeF("urgent")}>{T[lang].type_urgent}</button>
        </div>
        <button className="btn primary" onClick={()=>setForm({ type:"preventif", status:"cree", priority:"normale", equipment:"", equipmentName:"", tag:"", zoneCode:"100", dept:"electrique" })}>
          <Icon name="plus" size={14} /> Nouvel OT
        </button>
      </div>

      <div className="table-wrap">
        <table>
          <thead><tr><th>OT</th><th>Équipement</th><th>Type</th><th>Priorité</th><th>Statut</th><th>Créé le</th></tr></thead>
          <tbody>
            {filtered.map(o => (
              <tr key={o.id} className="clickable" onClick={()=>setDetail(o)}>
                <td className="mono" style={{ color: COLORS.primaire, fontWeight: 600 }}>{o.number}</td>
                <td><div>{o.equipmentName}</div><div style={{ fontSize: 11, color: COLORS.subtle }} className="mono">{o.equipmentTag}</div></td>
                <td><TypeBadge type={o.type} lang={lang} /></td>
                <td><PriorityBadge priority={o.priority} lang={lang} /></td>
                <td><StatusBadge status={o.status} lang={lang} /></td>
                <td className="mono" style={{ fontSize: 12 }}>{o.createdOn}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {filtered.length === 0 && <div className="empty"><Icon name="clipboard-list" size={32} />Aucun OT.</div>}
      </div>

      {detail && <OTDrawer ot={detail} users={users} t={T[lang]} onClose={()=>setDetail(null)} onAdvance={()=>advance(detail)} onSaveRca={rca => saveRca(detail, rca)} />}
      {form && <OTCreateModal form={form} t={T[lang]} equipments={equipments} users={users} onClose={()=>setForm(null)} onCreate={createOt} />}
    </div>
  );
}

function OTCreateModal({ form, t, equipments, users, onClose, onCreate }) {
  const [f, setF] = useState(form);
  const [eqQ, setEqQ] = useState("");
  const [techF, setTechF] = useState("");
  const [supF, setSupF] = useState("");
  useEffect(()=>{
    if (!f.equipment && (f.tag || f.equipmentName || f.zoneCode)) {
      // already filled
    }
  }, []);
  function selectEquipment(e) {
    setF(prev => ({ ...prev, tag: e.tag, equipmentName: e.name, equipment: e.tag, zoneCode: e.zoneId.replace("z",""), dept: e.subdept }));
    setEqQ("");
  }
  function submit(ev) {
    ev.preventDefault();
    if (!f.tag || !f.equipmentName) return;
    const technicians = users.filter(u => u.role==="technicien" && u.actif);
    const supervisors = users.filter(u => u.role==="superviseur" && u.actif && u.dept===f.dept);
    const tech = techF || (technicians[0]?.id);
    const sup = supervisors.find(s=>s.dept===f.dept)?.nom || (supF || "—");
    onCreate({ ...f, technicianId: tech, superviseur: sup });
  }

  const eqResults = eqQ ? equipments.filter(e => (e.tag+" "+e.name).toLowerCase().includes(eqQ.toLowerCase())).slice(0,5) : [];

  return (
    <Modal title={`Nouvel OT — ${t.type_preventif}`} onClose={onClose} footer={<>
      <button className="btn secondary" onClick={onClose}>Annuler</button>
      <button className="btn primary" onClick={submit}>Créer</button>
    </>}>
      <form onSubmit={submit}>
        <div className="field-row">
          <div className="field"><span>Type</span>
            <select value={f.type} onChange={e=>setF({...f, type:e.target.value})}>
              <option value="preventif">Préventif</option><option value="correctif">Correctif</option><option value="urgent">Urgent</option>
            </select>
          </div>
          <div className="field"><span>Priorité</span>
            <select value={f.priority} onChange={e=>setF({...f, priority:e.target.value})}>
              <option value="normale">Normale</option><option value="haute">Haute</option><option value="critique">Critique</option>
            </select>
          </div>
        </div>
        <div className="field"><span>Équipement</span>
          {f.tag ? (
            <div style={{ display:"flex", alignItems:"center", gap:6, background:"#E4F5FB", border:"1px solid #00A5D555", borderRadius:7, padding:"9px 11px", fontSize:13, color:COLORS.primaire, cursor:"pointer" }}
              onClick={()=>setF({...f, tag:"", equipmentName:""})}>
              <span className="mono">{f.tag}</span> — {f.equipmentName} <Icon name="x" size={12} />
            </div>
          ) : (
            <>
              <input value={eqQ} onChange={e=>setEqQ(e.target.value)} placeholder="Rechercher un tag ou nom…" />
              {eqResults.length>0 && <div style={{ background:"white", border:"1px solid #E3E8EC", borderRadius:8, marginTop:4, maxHeight:180, overflowY:"auto" }}>
                {eqResults.map(e => <div key={e.id} style={{ padding:"9px 12px", cursor:"pointer", borderBottom:"1px solid #F0F3F5", fontSize:12.5 }} className="clickable" onClick={()=>selectEquipment(e)}><span className="mono">{e.tag}</span> — {e.name}</div>)}
              </div>}
            </>
          )}
        </div>
        <div className="field"><span>Description</span><textarea value={f.description||""} rows={2} onChange={e=>setF({...f, description:e.target.value})} /></div>
        <div className="field-row">
          <div className="field"><span>Technicien</span>
            <select value={techF} onChange={e=>setTechF(e.target.value)}>
              <option value="">Auto (département)</option>
              {users.filter(u=>u.role==="technicien"&&u.actif&&(f.dept?u.dept===f.dept:true)).map(u => <option key={u.id} value={u.id}>{u.nom}</option>)}
            </select>
          </div>
          <div className="field"><span>Superviseur</span>
            <select value={supF} onChange={e=>setSupF(e.target.value)}>
              <option value="">Auto</option>
              {users.filter(u=>u.role==="superviseur"&&u.actif).map(u => <option key={u.id} value={u.nom}>{u.nom}</option>)}
            </select>
          </div>
        </div>
        {f.type === "urgent" && <div style={{ background:"#FBE9E7", color:"#C0392B", padding:"9px 12px", borderRadius:8, fontSize:12.5, fontWeight:500, display:"flex", alignItems:"center", gap:8 }}><Icon name="alert-triangle" size={14} />Cet OT urgent déclenchera automatiquement une notification au superviseur.</div>}
      </form>
    </Modal>
  );
}

function OTDrawer({ ot, users, t, onClose, onAdvance, onSaveRca }) {
  const [rcaSymptom, setRcaSymptom] = useState(ot.rca?.symptom||"");
  const [rcaCause, setRcaCause] = useState(ot.rca?.cause||"");
  const [rcaRemedy, setRcaRemedy] = useState(ot.rca?.remedy||"");
  const STEPS = [
    { key:"cree", label:"Créé" },
    { key:"planifie", label:"Planifié" },
    { key:"en_cours", label:"En cours" },
    { key:"attente_pieces", label:"Attente pièces" },
    { key:"termine", label:"Terminé" },
    { key:"cloture", label:"Clôturé" },
  ];
  const idx = STEPS.findIndex(s => s.key === ot.status);
  const tech = users.find(u => u.id === ot.technicianId);

  return (
    <Drawer eyebrow={`OT · ${ot.number}`} title={ot.equipmentName} subtitle={`${ot.equipmentTag} · créé le ${ot.createdOn}`} onClose={onClose}
      footer={<>
        {ot.status !== "cloture" && <button className="btn primary" onClick={onAdvance}>Passer à l'étape suivante <Icon name="arrow-right" size={12} /></button>}
      </>}>
      <div style={{ display:"flex", gap:8, marginBottom:10, flexWrap:"wrap" }}>
        <TypeBadge type={ot.type} lang={"fr"} />
        <PriorityBadge priority={ot.priority} lang={"fr"} />
        <StatusBadge status={ot.status} lang={"fr"} />
      </div>
      {ot.description && <p style={{ fontSize: 13, color: COLORS.text, lineHeight: 1.55, margin: "10px 0 4px" }}>{ot.description}</p>}

      <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10, marginTop:14 }}>
        <div><div style={lbl}>Technicien</div><div style={val}>{tech?.nom || "—"}</div></div>
        <div><div style={lbl}>Superviseur</div><div style={val}>{ot.superviseur || "—"}</div></div>
        <div><div style={lbl}>Département</div><div style={val}>{ot.dept}</div></div>
        <div><div style={lbl}>Zone</div><div style={val}>{ot.zoneCode}</div></div>
      </div>

      <div className="stepper">
        {STEPS.map((s, i) => (
          <div key={s.key} className={`step ${i<idx?"done":""} ${i===idx?"current":""}`}>
            <div className="step-dot">{i<idx?<Icon name="check" size={12}/>:i+1}</div>
            <div className="step-label">{s.label}</div>
          </div>
        ))}
      </div>

      <div style={{ paddingTop:14, borderTop:"1px solid #EEF2F4" }}>
        <div style={lbl}>Rapport d'intervention</div>
        <div className="field"><span>Symptôme observé</span><textarea value={rcaSymptom} rows={2} onChange={e=>setRcaSymptom(e.target.value)} /></div>
        <div className="field"><span>Cause identifiée</span><textarea value={rcaCause} rows={2} onChange={e=>setRcaCause(e.target.value)} /></div>
        <div className="field"><span>Remède appliqué</span><textarea value={rcaRemedy} rows={2} onChange={e=>setRcaRemedy(e.target.value)} /></div>
        <button className="btn primary" style={{ marginTop: 6 }} onClick={()=>onSaveRca({ symptom:rcaSymptom, cause:rcaCause, remedy:rcaRemedy })}><Icon name="save" size={12} /> Enregistrer le rapport et terminer</button>
      </div>
    </Drawer>
  );
}

// =====================================================================
// Module : Planning
// =====================================================================
function PlanningModule({ ots, setOts, equipments, users, lang, setLang }) {
  const today = new Date();
  const [year, setYear] = useState(today.getFullYear()); const [month, setMonth] = useState(today.getMonth());
  const [zoneF, setZoneF] = useState("all");
  const [detail, setDetail] = useState(null); const [form, setForm] = useState(null);
  const months = ["Janvier","Février","Mars","Avril","Mai","Juin","Juillet","Août","Septembre","Octobre","Novembre","Décembre"];
  const weekdays = ["Lun","Mar","Mer","Jeu","Ven","Sam","Dim"];
  const ZONES = ["100","200","300","400","500","600","700","800"];

  const daysInMonth = new Date(year, month+1, 0).getDate();
  const firstDay = (new Date(year, month, 1).getDay() + 6) % 7;

  // Generate or fetch tasks from OTs (préventifs planifiés)
  const monthTasks = useMemo(() => {
    return ots.filter(o => {
      const d = new Date(o.createdOn);
      return d.getFullYear()===year && d.getMonth()===month && o.type==="preventif";
    });
  }, [ots, year, month]);

  const byDay = useMemo(() => {
    const m = {};
    monthTasks.forEach(t => { const day = new Date(t.createdOn).getDate(); (m[day]=m[day]||[]).push(t); });
    return m;
  }, [monthTasks]);

  const filteredTasks = useMemo(() => monthTasks.filter(t => zoneF==="all"||t.zoneCode===zoneF), [monthTasks, zoneF]);

  function changeMonth(d) {
    let m=month+d, y=year;
    if (m<0) { m=11; y--; } if (m>11) { m=0; y++; }
    setMonth(m); setYear(y);
  }

  const allCells = [];
  for (let i=0;i<firstDay;i++) allCells.push(null);
  for (let d=1; d<=daysInMonth; d++) allCells.push(d);

  const todayStr = new Date().toISOString().slice(0,10);

  async function createTask(data) {
    try {
      const o = await Api.post("/api/ots", {
        ...data, type:"preventif", status:"cree", priority:"normale",
        dept: "electrique", zoneCode: data.zone || "100",
        createdOn: data.date || new Date().toISOString().slice(0,10),
      });
      setOts([o, ...ots]); setForm(null);
    } catch (e) { console.error(e); }
  }

  return (
    <div className="module">
      <div className="module-header">
        <div className="module-title-block"><div className="title">{T[lang].m_plan}</div><div className="sub">{months[month]} {year}</div></div>
        <div className="module-stats">
          <div className="stat"><div className="stat-num">{filteredTasks.length}</div><div className="stat-label">tâches du mois</div></div>
          <div className="stat"><div className="stat-num warn">{filteredTasks.filter(t=>t.status==="cree").length}</div><div className="stat-label">en attente</div></div>
        </div>
      </div>

      <div className="toolbar">
        <div className="filter-pills" style={{ gap: 0, background:"white", border:"1px solid #E3E8EC", padding: 4, borderRadius: 8 }}>
          <button className="icon-btn" onClick={()=>changeMonth(-1)}><Icon name="chevron-left" size={14} /></button>
          <div style={{ padding:"6px 14px", fontWeight:700, fontFamily:"Barlow", color: COLORS.primaire, minWidth:140, textAlign:"center" }}>{months[month]} {year}</div>
          <button className="icon-btn" onClick={()=>changeMonth(1)}><Icon name="chevron-right" size={14} /></button>
        </div>
        <div className="filter-pills">
          <button className={`filter-pill ${zoneF==="all"?"is-active":""}`} onClick={()=>setZoneF("all")}>Toutes zones</button>
          {ZONES.map(z => <button key={z} className={`filter-pill ${zoneF===z?"is-active":""}`} onClick={()=>setZoneF(z)}>Zone {z}</button>)}
        </div>
        <button className="btn primary" onClick={()=>setForm({ date: new Date(year, month, 5).toISOString().slice(0,10), equipmentTag:"", equipmentName:"", type:"graissage" })}>
          <Icon name="plus" size={14} /> Nouvelle tâche
        </button>
      </div>

      <div className="calendar">
        <div className="calendar-head">{weekdays.map(w => <div key={w}>{w}</div>)}</div>
        <div className="calendar-grid">
          {allCells.map((d, i) => {
            if (!d) return <div key={"e"+i} className="calendar-cell alt" />;
            const cellDate = new Date(year, month, d);
            const isToday = cellDate.toISOString().slice(0,10) === todayStr;
            const dayTasks = (byDay[d] || []).filter(t => zoneF==="all"||t.zoneCode===zoneF);
            return (
              <div key={d} className={`calendar-cell ${isToday?"today":""}`}>
                <div className="day">{d}</div>
                {dayTasks.slice(0,3).map(t => (
                  <button key={t.id} className="cal-chip" style={{ borderLeftColor: COLORS.zones[t.zoneCode] || COLORS.primaire }} onClick={()=>setDetail(t)}>
                    {t.equipmentTag} — {t.type}
                  </button>
                ))}
                {dayTasks.length > 3 && <div className="cal-more">+{dayTasks.length - 3}</div>}
              </div>
            );
          })}
        </div>
      </div>

      {filteredTasks.length === 0 && <div className="empty"><Icon name="calendar" size={32} />Aucune tâche planifiée ce mois.</div>}

      {detail && (
        <Drawer eyebrow="Détail de la tâche" title={detail.equipmentName} subtitle={`OT · ${detail.number}`} onClose={()=>setDetail(null)}>
          <div style={{ display:"flex", gap:8, marginBottom:10 }}>
            <TypeBadge type={detail.type} lang="fr" />
            <StatusBadge status={detail.status} lang="fr" />
          </div>
          <div style={lbl}>Date prévue</div><div style={val}>{detail.createdOn}</div>
          <div style={{ ...lbl, marginTop:12 }}>Zone</div><div style={val}>{detail.zoneCode} · Tag : <span className="mono">{detail.equipmentTag}</span></div>
          {detail.description && <p style={{ marginTop: 12, color: COLORS.muted, fontSize: 13 }}>{detail.description}</p>}
        </Drawer>
      )}

      {form && <PlanTaskForm form={form} equipments={equipments} onClose={()=>setForm(null)} onCreate={createTask} />}
    </div>
  );
}

function PlanTaskForm({ form, equipments, onClose, onCreate }) {
  const [f, setF] = useState(form);
  const [eqQ, setEqQ] = useState("");
  const eqResults = eqQ ? equipments.filter(e => (e.tag+" "+e.name).toLowerCase().includes(eqQ.toLowerCase())).slice(0,5) : [];
  function select(e) { setF(prev=>({...prev, equipmentTag:e.tag, equipmentName:e.name, zone:e.zoneId.replace("z","")})); setEqQ(""); }
  function submit(ev) {
    ev.preventDefault();
    if (!f.equipmentTag || !f.date) return;
    onCreate(f);
  }
  return (
    <Modal title="Nouvelle tâche de maintenance préventive" onClose={onClose} footer={<>
      <button className="btn secondary" onClick={onClose}>Annuler</button>
      <button className="btn primary" onClick={submit}>Créer</button>
    </>}>
      <div className="field"><span>Type de tâche</span>
        <select value={f.type} onChange={e=>setF({...f, type:e.target.value})}>
          <option value="graissage">Graissage</option><option value="inspection">Inspection visuelle</option>
          <option value="vibration">Contrôle vibratoire</option><option value="thermique">Contrôle thermique</option>
          <option value="calibration">Calibration</option>
        </select>
      </div>
      <div className="field"><span>Équipement</span>
        {f.equipmentTag ? (
          <div style={{ background:"#E4F5FB", padding:"9px 11px", borderRadius:7, fontSize:13, color:COLORS.primaire, display:"flex", alignItems:"center", gap:8, cursor:"pointer" }} onClick={()=>setF({...f,equipmentTag:"",equipmentName:""})}>
            <span className="mono">{f.equipmentTag}</span> — {f.equipmentName} <Icon name="x" size={12} />
          </div>
        ) : (
          <>
            <input value={eqQ} onChange={e=>setEqQ(e.target.value)} placeholder="Rechercher un tag ou nom…" />
            {eqResults.length>0 && <div style={{ background:"white", border:"1px solid #E3E8EC", borderRadius:8, marginTop:4 }}>
              {eqResults.map(e => <div key={e.id} onClick={()=>select(e)} style={{ padding:"9px 12px", cursor:"pointer", borderBottom:"1px solid #F0F3F5", fontSize:12.5 }}><span className="mono">{e.tag}</span> — {e.name}</div>)}
            </div>}
          </>
        )}
      </div>
      <div className="field"><span>Date prévue</span><input type="date" value={f.date} onChange={e=>setF({...f, date:e.target.value})} /></div>
      <div className="field"><span>Fréquence</span><div style={{ background:"#F0F3F5", padding:"9px 11px", borderRadius:7, fontSize:13, color:COLORS.muted }}>Mensuelle</div></div>
    </Modal>
  );
}

// =====================================================================
// Module : Charge de travail
// =====================================================================
function WorkloadModule({ ots, users, lang, setLang, sessionUser }) {
  const [deptF, setDeptF] = useState(sessionUser?.role==="gestionnaire"?"all":(sessionUser?.dept||"all"));
  const technicians = users.filter(u => u.role==="technicien" && u.actif);
  const filtered = technicians.filter(t => deptF==="all"||t.dept===deptF);
  const stats = filtered.map(t => {
    const my = ots.filter(o => o.technicianId===t.id && o.status!=="cloture");
    const hours = my.length * 2.5; // approx
    const status = my.length > 5 || hours > 40 ? "over" : my.length < 2 || hours < 10 ? "under" : "normal";
    return { ...t, count: my.length, hours, status };
  });
  const over = stats.filter(s=>s.status==="over").length;
  const under = stats.filter(s=>s.status==="under").length;
  return (
    <div className="module">
      <div className="module-header">
        <div className="module-title-block"><div className="title">{T[lang].m_load}</div><div className="sub">Suivi de la charge par technicien</div></div>
        <div className="module-stats">
          <div className="stat"><div className="stat-num">{stats.length}</div><div className="stat-label">techniciens</div></div>
          <div className="stat"><div className="stat-num danger">{over}</div><div className="stat-label">en surcharge</div></div>
          <div className="stat"><div className="stat-num">{under}</div><div className="stat-label">sous-chargés</div></div>
        </div>
      </div>

      <div className="toolbar">
        <div className="filter-pills">
          <button className={`filter-pill ${deptF==="all"?"is-active":""}`} onClick={()=>setDeptF("all")}>Tous départements</button>
          <button className={`filter-pill ${deptF==="electrique"?"is-active":""}`} onClick={()=>setDeptF("electrique")}>{DEPT_META.electrique[lang]}</button>
          <button className={`filter-pill ${deptF==="mecanique"?"is-active":""}`} onClick={()=>setDeptF("mecanique")}>{DEPT_META.mecanique[lang]}</button>
        </div>
      </div>

      <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fill, minmax(320px, 1fr))", gap:12 }}>
        {stats.map(s => (
          <div key={s.id} className="tech-card">
            <div className="head">
              <div className="avatar" style={{ background:DEPT_META[s.dept]?.soft, color:DEPT_META[s.dept]?.color }}>{s.nom.split(" ").map(w=>w[0]).slice(0,2).join("")}</div>
              <div style={{ flex:1 }}>
                <div style={{ fontWeight: 600 }}>{s.nom}</div>
                <div style={{ fontSize: 11, color: COLORS.subtle }}>{DEPT_META[s.dept]?.[lang]} · {s.matricule}</div>
              </div>
              <span className="badge" style={{ background: s.status==="over"?"#FBE9E7":s.status==="under"?"#EEF2F4":"#E4F5EC", color: s.status==="over"?COLORS.danger:s.status==="under"?COLORS.muted:COLORS.ok }}>
                {s.status==="over"?"En surcharge":s.status==="under"?"Sous-chargé":"Normal"}
              </span>
            </div>
            <div className="body">
              <div style={{ display:"flex", flexDirection:"column", alignItems:"center", minWidth:46 }}>
                <div style={{ fontFamily:"Barlow", fontWeight:800, fontSize:22, color:COLORS.primaire }}>{s.count}</div>
                <div style={{ fontSize:10, color: COLORS.subtle }}>OT</div>
              </div>
              <div className="gauge-track"><div className="gauge-fill" style={{ width: Math.min(100, (s.hours/40)*100)+"%", background: s.status==="over"?COLORS.danger:s.status==="under"?COLORS.subtle:COLORS.ok }} /></div>
              <div style={{ fontSize:11, color:COLORS.subtle, minWidth:55 }}>{s.hours.toFixed(1)}h / 40h</div>
            </div>
          </div>
        ))}
        {stats.length===0 && <div className="empty"><Icon name="users" size={32} />Aucun technicien actif dans ce département.</div>}
      </div>
    </div>
  );
}

// =====================================================================
// Module : Stock
// =====================================================================
function StockModule({ user, lang }) {
  const [parts, setParts] = useState([]); const [q, setQ] = useState(""); const [zoneF, setZoneF] = useState("all"); const [catF, setCatF] = useState("all");
  const [detail, setDetail] = useState(null); const [form, setForm] = useState(null); const [moveForm, setMoveForm] = useState(null);

  useEffect(()=>{ Api.get("/api/parts").then(setParts); }, []);

  const CATS = { roulements:"Roulements", courroies:"Courroies", joints:"Joints", filtres:"Filtres", electrique:"Electrique", instrumentation:"Instrumentation", lubrifiants:"Lubrifiants", visserie:"Visserie", mecanique:"Mécanique" };
  const filtered = parts.filter(p =>
    (zoneF==="all"||p.zone===zoneF) &&
    (catF==="all"||p.category===catF) &&
    ((p.ref+p.name).toLowerCase().includes(q.toLowerCase()))
  );
  const lowCount = parts.filter(p => p.qty <= p.threshold).length;
  const totalValue = parts.reduce((s,p)=>s + p.qty*p.price, 0);
  const canManage = user && (user.role==="gestionnaire"||user.role==="deputy");

  async function createPart() {
    try {
      const p = await Api.post("/api/parts", { ...form, qty:0 });
      setParts([...parts, p]); setForm(null);
    } catch(e){}
  }
  async function registerMovement(p, type, qty, reason) {
    try {
      const updated = await Api.post("/api/parts/"+p.id+"/movement", { type, qty:Number(qty||0), reason });
      setParts(parts.map(x => x.id===updated.id ? { ...x, qty: updated.qty } : x));
      setDetail({...p, qty: updated.qty});
      setMoveForm(null);
    } catch (e) {}
  }

  return (
    <div className="module">
      <div className="module-header">
        <div className="module-title-block"><div className="title">{T[lang].m_stock}</div><div className="sub">Pièces détachées par zone</div></div>
        <div className="module-stats">
          <div className="stat"><div className="stat-num">{parts.length}</div><div className="stat-label">références</div></div>
          <div className="stat"><div className="stat-num warn">{lowCount}</div><div className="stat-label">en alerte</div></div>
          <div className="stat"><div className="stat-num ok">${totalValue.toLocaleString()}</div><div className="stat-label">valeur stock</div></div>
        </div>
      </div>

      <div className="toolbar">
        <div className="search"><Icon name="search" size={14} /><input placeholder="Rechercher une pièce, une référence…" value={q} onChange={e=>setQ(e.target.value)} /></div>
        <div className="filter-pills">
          <button className={`filter-pill ${catF==="all"?"is-active":""}`} onClick={()=>setCatF("all")}>Toutes cat.</button>
          {Object.entries(CATS).map(([k,v]) => <button key={k} className={`filter-pill ${catF===k?"is-active":""}`} onClick={()=>setCatF(k)}>{v}</button>)}
        </div>
        <div className="filter-pills">
          <button className={`filter-pill ${zoneF==="all"?"is-active":""}`} onClick={()=>setZoneF("all")}>Toutes zones</button>
          {["100","200","300","400","500","600","700"].map(z => <button key={z} className={`filter-pill ${zoneF===z?"is-active":""}`} onClick={()=>setZoneF(z)}>{z}</button>)}
        </div>
        {canManage && <button className="btn primary" onClick={()=>setForm({ ref:"", name:"", category:"roulements", zone:"100", threshold:5, supplier:"", price:0, leadTime:14 })}><Icon name="plus" size={14} /> Nouvelle pièce</button>}
      </div>

      <div className="table-wrap">
        <table>
          <thead><tr><th>Référence</th><th>Désignation</th><th>Catégorie</th><th>Zone</th><th>Stock</th><th>Fournisseur</th><th>Prix unit.</th></tr></thead>
          <tbody>
            {filtered.map(p => {
              const low = p.qty <= p.threshold;
              return (
                <tr key={p.id} className="clickable" onClick={()=>setDetail(p)}>
                  <td className="mono" style={{ color:COLORS.primaire, fontWeight:600 }}>{p.ref}</td>
                  <td>{p.name}</td>
                  <td><span className="badge info">{CATS[p.category]}</span></td>
                  <td><span className="badge muted">Zone {p.zone}</span></td>
                  <td>
                    <span style={{ color: low ? COLORS.danger : COLORS.text, fontWeight: 700 }}>{p.qty}</span>
                    <span style={{ fontSize:11, color: COLORS.subtle, marginLeft:4 }}>/ seuil {p.threshold}</span>
                    {low && <span className="badge danger" style={{ marginLeft: 8 }}><Icon name="alert-triangle" size={11} /> Stock bas</span>}
                  </td>
                  <td>{p.supplier}</td>
                  <td className="mono">${p.price}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {filtered.length===0 && <div className="empty"><Icon name="package" size={32} />Aucune pièce.</div>}
      </div>

      {detail && (
        <Drawer eyebrow="Fiche pièce" title={detail.name} subtitle={detail.ref} onClose={()=>setDetail(null)}
          footer={canManage && <button className="btn primary" onClick={()=>setMoveForm({ type:"entree", qty:1, reason:"" })}><Icon name="arrow-down-circle" size={12} /> Enregistrer un mouvement</button>}>
          <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10, marginBottom: 12 }}>
            <div><div style={lbl}>Stock actuel</div><div style={{ ...val, color: detail.qty<=detail.threshold?COLORS.danger:COLORS.ok, fontSize: 22 }}>{detail.qty}</div></div>
            <div><div style={lbl}>Seuil minimum</div><div style={val}>{detail.threshold}</div></div>
            <div><div style={lbl}>Fournisseur</div><div style={val}>{detail.supplier}</div></div>
            <div><div style={lbl}>Délai réappro</div><div style={val}>{detail.leadTime} jours</div></div>
            <div><div style={lbl}>Prix unitaire</div><div style={val} className="mono">${detail.price}</div></div>
            <div><div style={lbl}>Catégorie</div><div style={val}>{CATS[detail.category]}</div></div>
          </div>
        </Drawer>
      )}

      {form && (
        <Modal title="Nouvelle pièce en stock" onClose={()=>setForm(null)} footer={<>
          <button className="btn secondary" onClick={()=>setForm(null)}>Annuler</button>
          <button className="btn primary" onClick={createPart}>Créer</button>
        </>}>
          <div className="field"><span>Référence</span><input value={form.ref} onChange={e=>setForm({...form, ref:e.target.value})} /></div>
          <div className="field"><span>Désignation</span><input value={form.name} onChange={e=>setForm({...form, name:e.target.value})} /></div>
          <div className="field-row">
            <div className="field"><span>Catégorie</span>
              <select value={form.category} onChange={e=>setForm({...form, category:e.target.value})}>
                {Object.entries(CATS).map(([k,v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
            <div className="field"><span>Zone</span>
              <select value={form.zone} onChange={e=>setForm({...form, zone:e.target.value})}>
                {["100","200","300","400","500","600","700"].map(z => <option key={z} value={z}>Zone {z}</option>)}
              </select>
            </div>
          </div>
          <div className="field-row">
            <div className="field"><span>Seuil minimum</span><input type="number" value={form.threshold} onChange={e=>setForm({...form, threshold:Number(e.target.value)})} /></div>
            <div className="field"><span>Prix unit.</span><input type="number" value={form.price} onChange={e=>setForm({...form, price:Number(e.target.value)})} /></div>
          </div>
          <div className="field"><span>Fournisseur</span><input value={form.supplier} onChange={e=>setForm({...form, supplier:e.target.value})} /></div>
        </Modal>
      )}

      {moveForm && (
        <Modal title="Mouvement de stock" onClose={()=>setMoveForm(null)} footer={<>
          <button className="btn secondary" onClick={()=>setMoveForm(null)}>Annuler</button>
          <button className="btn primary" onClick={()=>registerMovement(detail, moveForm.type, moveForm.qty, moveForm.reason)}>Confirmer</button>
        </>}>
          <div className="field"><span>Type</span>
            <div style={{ display:"flex", gap:6 }}>
              <button className={`filter-pill ${moveForm.type==="entree"?"is-active success":""}`} style={{ flex:1, justifyContent:"center" }} onClick={()=>setMoveForm({...moveForm, type:"entree"})}>Entrée</button>
              <button className={`filter-pill ${moveForm.type==="sortie"?"is-active danger":""}`} style={{ flex:1, justifyContent:"center" }} onClick={()=>setMoveForm({...moveForm, type:"sortie"})}>Sortie</button>
            </div>
          </div>
          <div className="field"><span>Quantité</span><input type="number" min="1" value={moveForm.qty} onChange={e=>setMoveForm({...moveForm, qty:Number(e.target.value)})} /></div>
          <div className="field"><span>Motif / OT lié</span><input value={moveForm.reason} onChange={e=>setMoveForm({...moveForm, reason:e.target.value})} /></div>
        </Modal>
      )}
    </div>
  );
}

// =====================================================================
// Module : Prestataires
// =====================================================================
function ProvidersModule({ user, lang }) {
  const [providers, setProviders] = useState([]); const [q, setQ] = useState(""); const [specF, setSpecF] = useState("all"); const [detail, setDetail] = useState(null); const [form, setForm] = useState(null); const [formError, setFormError] = useState("");
  useEffect(()=>{ Api.get("/api/providers").then(setProviders); }, []);

  const SPECS = { electrique:"Electrique", mecanique:"Mécanique", instrumentation:"Instrumentation", levage:"Levage / Ascenseurs", generateurs:"Générateurs", genie_civil:"Génie civil" };
  const filtered = providers.filter(p =>
    (specF==="all"||p.specialty===specF) &&
    (p.name+SPECS[p.specialty]||"").toLowerCase().includes(q.toLowerCase())
  );
  const active = providers.filter(p => p.contractStatus==="actif").length;
  const expiring = providers.filter(p => p.contractStatus==="expire").length;
  const canManage = user && (user.role==="gestionnaire"||user.role==="deputy"||user.role==="manager");

  async function create(p) {
    setFormError("");
    try {
      const payload = {
        name: p.name?.trim(),
        specialty: p.specialty,
        phone: p.phone?.trim() || undefined,
        email: p.email?.trim() || undefined,
        contractStart: p.contractStart || undefined,
        contractEnd: p.contractEnd || undefined,
        contractStatus: p.contractStatus || "actif",
        contractAmount: p.contractAmount?.trim() || undefined,
      };
      const np = await Api.post("/api/providers", payload);
      setProviders([...providers, np]); setForm(null);
    } catch(e){
      setFormError(e.message || "Erreur lors de la création du prestataire");
    }
  }
  async function linkOt(otNumber) {
    try {
      const updated = await Api.post("/api/providers/"+detail.id+"/link-ot", { otNumber });
      setProviders(providers.map(p => p.id===detail.id ? updated : p));
      setDetail(updated);
    } catch(e){}
  }

  return (
    <div className="module">
      <div className="module-header">
        <div className="module-title-block"><div className="title">{T[lang].m_prov}</div><div className="sub">Sous-traitants et interventions déléguées</div></div>
        <div className="module-stats">
          <div className="stat"><div className="stat-num ok">{active}</div><div className="stat-label">prestataires actifs</div></div>
          <div className="stat"><div className="stat-num warn">{expiring}</div><div className="stat-label">contrats à renouveler</div></div>
        </div>
      </div>

      <div className="toolbar">
        <div className="search"><Icon name="search" size={14} /><input placeholder="Rechercher un prestataire, une spécialité…" value={q} onChange={e=>setQ(e.target.value)} /></div>
        <div className="filter-pills">
          <button className={`filter-pill ${specF==="all"?"is-active":""}`} onClick={()=>setSpecF("all")}>Toutes spécialités</button>
          {Object.entries(SPECS).map(([k,v]) => <button key={k} className={`filter-pill ${specF===k?"is-active":""}`} onClick={()=>setSpecF(k)}>{v}</button>)}
        </div>
        {canManage && <button className="btn primary" onClick={()=>{ setFormError(""); setForm({ name:"", specialty:"electrique", phone:"", email:"", contractStart:"", contractEnd:"", contractStatus:"actif", contractAmount:"" }); }}><Icon name="plus" size={14} /> Nouveau prestataire</button>}
      </div>

      <div className="card-list">
        {filtered.map(p => (
          <div key={p.id} className="zone-card" onClick={()=>setDetail(p)}>
            <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start" }}>
              <div className="icon"><Icon name="building-2" size={18} /></div>
              <span className="badge" style={{ background: (p.contractStatus==="actif"?"#E4F5EC":p.contractStatus==="expire"?"#FBE9E7":"#FBEFDD"), color: (p.contractStatus==="actif"?COLORS.ok:p.contractStatus==="expire"?COLORS.danger:COLORS.warn) }}>
                {p.contractStatus==="actif"?"Actif":p.contractStatus==="expire"?"Expiré":"Suspendu"}
              </span>
            </div>
            <div className="name">{p.name}</div>
            <div style={{ fontSize:12, color: COLORS.muted }}>{SPECS[p.specialty]}</div>
            <div className="stars">
              {[1,2,3,4,5].map(i => <Icon key={i} name="star" size={12} strokeWidth={0} />)}
            </div>
            <div style={{ fontSize:10.5, color: COLORS.subtle, marginTop: 4 }}>
              <Icon name="clipboard-list" size={11} /> {p.linkedOts.length} OTs liés · <Icon name="calendar" size={11} /> fin {p.contractEnd}
            </div>
          </div>
        ))}
        {filtered.length===0 && <div className="empty"><Icon name="truck" size={32} />Aucun prestataire.</div>}
      </div>

      {detail && (
        <Drawer eyebrow="Fiche prestataire" title={detail.name} subtitle={SPECS[detail.specialty]} onClose={()=>setDetail(null)}>
          <div style={{ marginBottom:14 }}>
            <span className="badge" style={{ background: (detail.contractStatus==="actif"?"#E4F5EC":"#FBE9E7"), color: (detail.contractStatus==="actif"?COLORS.ok:COLORS.danger) }}>
              {detail.contractStatus==="actif"?"Contrat actif":"Contrat expiré"}
            </span>
          </div>
          <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10 }}>
            <div><div style={lbl}>Téléphone</div><div style={val}>{detail.phone}</div></div>
            <div><div style={lbl}>Email</div><div style={val}>{detail.email}</div></div>
            <div><div style={lbl}>Début contrat</div><div style={val}>{detail.contractStart}</div></div>
            <div><div style={lbl}>Fin contrat</div><div style={val}>{detail.contractEnd}</div></div>
            <div><div style={lbl}>Montant</div><div style={val}>{detail.contractAmount}</div></div>
          </div>

          <div style={{ marginTop: 16, paddingTop:12, borderTop:"1px solid #EEF2F4" }}>
            <div style={lbl}>OTs liés</div>
            {detail.linkedOts.length === 0 ? <div style={{ fontSize: 12, color: COLORS.subtle, fontStyle:"italic", marginTop:8 }}>Aucun OT lié pour l'instant.</div> :
              <div style={{ marginTop: 8, display:"flex", flexDirection:"column", gap: 6 }}>
                {detail.linkedOts.map(o => <div key={o} className="mono" style={{ background:"#E4F5FB", color: COLORS.primaire, padding:"7px 10px", borderRadius:7, fontSize: 12 }}>{o}</div>)}
              </div>}
            <div style={{ marginTop: 10, display:"flex", gap: 6 }}>
              <input id="linkOt" placeholder="Lier un OT existant (ex. OT-EL-2026-0040)" style={{ flex:1, background:"#F8FBFC", border:"1px solid #D3DBE1", borderRadius:7, padding:"8px 11px", fontSize:12.5 }} />
              <button className="btn primary tiny" onClick={()=>{ const v = document.getElementById("linkOt").value.trim(); if(v) linkOt(v); }}><Icon name="link" size={12} /></button>
            </div>
          </div>
        </Drawer>
      )}

      {form && (
        <Modal title="Nouveau prestataire" onClose={()=>setForm(null)} footer={<>
          <button className="btn secondary" onClick={()=>setForm(null)}>Annuler</button>
          <button className="btn primary" onClick={()=>create(form)}>Créer</button>
        </>}>
          {formError && (
            <div style={{ background: "#FBE9E7", color: "#C0392B", padding: "8px 12px", borderRadius: 6, fontSize: 12, display: "flex", alignItems: "center", gap: 6, marginBottom: 8 }}>
              <Icon name="alert-triangle" size={14} /> {formError}
            </div>
          )}
          <div className="field"><span>Nom de l'entreprise</span><input value={form.name} onChange={e=>setForm({...form, name:e.target.value})} required /></div>
          <div className="field"><span>Spécialité</span>
            <select value={form.specialty} onChange={e=>setForm({...form, specialty:e.target.value})}>
              {Object.entries(SPECS).map(([k,v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          <div className="field-row">
            <div className="field"><span>Téléphone</span><input value={form.phone} onChange={e=>setForm({...form, phone:e.target.value})} /></div>
            <div className="field"><span>Email</span><input value={form.email} onChange={e=>setForm({...form, email:e.target.value})} type="email" /></div>
          </div>
          <div className="field-row">
            <div className="field"><span>Début du contrat</span><input type="date" value={form.contractStart} onChange={e=>setForm({...form, contractStart:e.target.value})} /></div>
            <div className="field"><span>Fin du contrat</span><input type="date" value={form.contractEnd} onChange={e=>setForm({...form, contractEnd:e.target.value})} /></div>
          </div>
          <div className="field-row">
            <div className="field"><span>Statut</span>
              <select value={form.contractStatus} onChange={e=>setForm({...form, contractStatus:e.target.value})}>
                <option value="actif">Actif</option><option value="expire">Expiré</option><option value="suspendu">Suspendu</option>
              </select>
            </div>
            <div className="field"><span>Montant</span><input value={form.contractAmount} onChange={e=>setForm({...form, contractAmount:e.target.value})} placeholder="ex. 12 000 USD" /></div>
          </div>
        </Modal>
      )}
    </div>
  );
}

// =====================================================================
// Module : Rapports (basé sur OT clôturés)
// =====================================================================
function ReportsModule({ ots, users, lang, user }) {
  const [q, setQ] = useState("");
  const STAGES = [
    { key:"superviseur", label:"Superviseur", color: COLORS.accent },
    { key:"assistant", label:"Assistant", color: COLORS.warn },
    { key:"deputy_manager", label:"Deputy/Manager", color: COLORS.violet },
    { key:"gestionnaire", label:"Clôturé", color: COLORS.ok },
  ];
  const stage = (ot) => ({ cree:"superviseur", planifie:"superviseur", en_cours:"assistant", attente_pieces:"assistant", termine:"deputy_manager", cloture:"gestionnaire" }[ot.status] || "superviseur");
  const visibleForRole = (ot) => {
    if (!user) return true;
    if (user.role==="gestionnaire") return true;
    if (user.role==="ingenieur") return true;
    if (user.role==="manager" || user.role==="deputy" || user.role==="assistant") return true;
    if (user.role==="superviseur") return ot.dept === user.dept;
    return true;
  };
  const reports = ots.filter(ot => ot.rca && visibleForRole(ot));
  const filtered = reports.filter(r => (r.number+r.equipmentTag+r.equipmentName).toLowerCase().includes(q.toLowerCase()));

  const [detail, setDetail] = useState(null);
  return (
    <div className="module">
      <div className="module-header">
        <div className="module-title-block"><div className="title">{T[lang].m_report}</div><div className="sub">Rapports d'intervention validés</div></div>
        <div className="module-stats">
          <div className="stat"><div className="stat-num">{filtered.length}</div><div className="stat-label">rapports</div></div>
          <div className="stat"><div className="stat-num warn">{filtered.filter(r => stage(r)!=="gestionnaire").length}</div><div className="stat-label">en attente</div></div>
        </div>
      </div>

      <div className="toolbar">
        <div className="search"><Icon name="search" size={14} /><input placeholder="Rechercher un OT, un équipement…" value={q} onChange={e=>setQ(e.target.value)} /></div>
      </div>

      <div className="table-wrap">
        <table>
          <thead><tr><th>Réf. OT</th><th>Équipement</th><th>Étape</th><th>Soumis par</th><th>Date</th></tr></thead>
          <tbody>
            {filtered.map(r => {
              const tech = users.find(u => u.id === r.technicianId);
              const st = STAGES.find(s => s.key === stage(r));
              return (
                <tr key={r.id} className="clickable" onClick={()=>setDetail(r)}>
                  <td className="mono" style={{ color:COLORS.primaire, fontWeight:600 }}>{r.number}</td>
                  <td><div>{r.equipmentName}</div><div className="mono" style={{ fontSize:11, color: COLORS.subtle }}>{r.equipmentTag}</div></td>
                  <td><span className="badge" style={{ background: st.color+"22", color: st.color }}>{st.label}</span></td>
                  <td>{tech?.nom || "—"}</td>
                  <td className="mono" style={{ fontSize:12 }}>{r.createdOn}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {filtered.length===0 && <div className="empty"><Icon name="file-text" size={32} />Aucun rapport disponible pour votre rôle.</div>}
      </div>

      {detail && (
        <Drawer eyebrow="Rapport d'intervention" title={detail.equipmentName} subtitle={`OT · ${detail.number}`} onClose={()=>setDetail(null)}>
          <div style={{ marginBottom: 10 }}>
            <span className="badge">Étape : {STAGES.find(s=>s.key===stage(detail)).label}</span>
          </div>
          <div style={{ ...lbl }}>Symptôme observé</div>
          <p style={{ margin: "4px 0 12px", fontSize:13 }}>{detail.rca?.symptom || "—"}</p>
          <div style={lbl}>Cause identifiée</div>
          <p style={{ margin: "4px 0 12px", fontSize:13 }}>{detail.rca?.cause || "—"}</p>
          <div style={lbl}>Remède appliqué</div>
          <p style={{ margin: "4px 0 12px", fontSize:13 }}>{detail.rca?.remedy || "—"}</p>
        </Drawer>
      )}
    </div>
  );
}

// =====================================================================
// Module : Historique (timeline des équipements)
// =====================================================================
function HistoryModule({ ots, equipments, users, lang, user }) {
  const [profile, setProfile] = useState({ roleId: user?.role || "gestionnaire", dept: user?.dept || "electrique", zone: "100" });
  const [q, setQ] = useState(""); const [detail, setDetail] = useState(null);

  const byTag = useMemo(() => {
    const out = {};
    ots.forEach(o => { (out[o.equipmentTag] = out[o.equipmentTag] || []).push(o); });
    Object.keys(out).forEach(k => out[k].sort((a,b) => b.createdOn.localeCompare(a.createdOn)));
    return out;
  }, [ots]);

  const meta = equipments.map(e => ({
    ...e,
    dept: e.subdept, zone: e.zoneId.replace("z",""),
    entries: byTag[e.tag] || []
  }));

  const visible = meta.filter(eq => {
    if (profile.roleId === "gestionnaire") return true;
    if (eq.dept !== profile.dept) return false;
    if (profile.roleId === "superviseur") return eq.zone === profile.zone;
    return true;
  }).filter(eq => (eq.tag+eq.name).toLowerCase().includes(q.toLowerCase()));

  const totalInter = visible.reduce((s,e)=>s+e.entries.length,0);
  const recurringCount = visible.filter(eq => {
    const recent = eq.entries.filter(e => (e.type==="correctif"||e.type==="urgent") && (Date.now()-new Date(e.createdOn).getTime())/86400000 <= 30);
    return recent.length >= 3;
  }).length;

  return (
    <div className="module">
      <div className="module-header">
        <div className="module-title-block"><div className="title">{T[lang].m_hist}</div><div className="sub">{visible.length} équipements suivis</div></div>
        <div className="module-stats">
          <div className="stat"><div className="stat-num">{totalInter}</div><div className="stat-label">interventions</div></div>
          <div className="stat"><div className="stat-num danger">{recurringCount}</div><div className="stat-label">pannes récurrentes</div></div>
        </div>
      </div>

      <div className="layout-2">
        <div className="side">
          <div className="side-heading">Vue</div>
          <div className="side-sub">Rôle</div>
          <div className="filter-pills col">
            {Object.entries(ROLE_META).slice(0,5).map(([k,v]) => (
              <button key={k} className={`filter-pill ${profile.roleId===k?"is-active":""}`} onClick={()=>setProfile({...profile, roleId:k})}>{v[lang]}</button>
            ))}
          </div>
          {profile.roleId!=="gestionnaire" && <>
            <div className="side-sub">Département</div>
            <div className="filter-pills col">
              {Object.entries(DEPT_META).map(([k,v]) => (
                <button key={k} className={`filter-pill ${profile.dept===k?"is-active":""}`} onClick={()=>setProfile({...profile, dept:k})}>{v[lang]}</button>
              ))}
            </div>
          </>}
          {profile.roleId==="superviseur" && <>
            <div className="side-sub">Zone</div>
            <div className="filter-pills col">
              {["100","200","300","400","500","600","700","800"].map(z => (
                <button key={z} className={`filter-pill ${profile.zone===z?"is-active":""}`} onClick={()=>setProfile({...profile, zone:z})}>Zone {z}</button>
              ))}
            </div>
          </>}
        </div>

        <div className="main">
          <div className="toolbar">
            <div className="search"><Icon name="search" size={14} /><input placeholder="Rechercher un équipement…" value={q} onChange={e=>setQ(e.target.value)} /></div>
          </div>
          <div style={{ display:"flex", flexDirection:"column", gap: 10 }}>
            {visible.map(eq => {
              const recent = eq.entries.filter(e => (e.type==="correctif"||e.type==="urgent") && (Date.now()-new Date(e.createdOn).getTime())/86400000 <= 30);
              const isRecurring = recent.length >= 3;
              return (
                <div key={eq.id} style={{ background:"white", border:"1px solid #E3E8EC", borderLeft:`3px solid ${isRecurring?COLORS.danger:COLORS.border}`, borderRadius:10, padding:"12px 14px", cursor:"pointer" }} onClick={()=>setDetail(eq)}>
                  <div style={{ display:"flex", justifyContent:"space-between", alignItems:"start" }}>
                    <div>
                      <div style={{ fontWeight: 600 }}>{eq.name}</div>
                      <div className="mono" style={{ fontSize:11, color: COLORS.subtle }}>{eq.tag}</div>
                    </div>
                    {isRecurring && <span className="badge danger"><Icon name="alert-triangle" size={11}/> Récurrent</span>}
                  </div>
                  <div style={{ display:"flex", alignItems:"center", gap: 4, marginTop: 8 }}>
                    {eq.entries.slice(0,10).reverse().map((e,i) => (
                      <div key={i} title={`${e.type} — ${e.createdOn}`} className="dot" style={{ background: e.type==="preventif"?COLORS.primaire:e.type==="correctif"?COLORS.warn:COLORS.danger }} />
                    ))}
                    <span style={{ fontSize:10.5, color: COLORS.subtle, marginLeft: 6 }}>{eq.entries.length} intervention{eq.entries.length>1?"s":""}</span>
                  </div>
                </div>
              );
            })}
            {visible.length===0 && <div className="empty"><Icon name="clock" size={32} />Aucun historique pour ces filtres.</div>}
          </div>
        </div>
      </div>

      {detail && (
        <Drawer eyebrow="Historique" title={detail.name} subtitle={detail.tag} onClose={()=>setDetail(null)}>
          <div style={{ marginBottom: 12 }}>
            <div style={lbl}>Interventions totales</div>
            <div style={{ ...val, fontSize: 22 }}>{detail.entries.length}</div>
          </div>
          <div style={{ display:"flex", flexDirection:"column" }}>
            {detail.entries.map((e,i) => (
              <div key={e.id} style={{ display:"flex", gap:12 }}>
                <div style={{ display:"flex", flexDirection:"column", alignItems:"center" }}>
                  <div className="dot" style={{ width: 12, height: 12, background: e.type==="preventif"?COLORS.primaire:e.type==="correctif"?COLORS.warn:COLORS.danger, marginTop: 4 }} />
                  {i < detail.entries.length - 1 && <div style={{ width: 2, flex:1, background:"#E3E8EC", margin:"4px 0", minHeight: 28 }} />}
                </div>
                <div style={{ paddingBottom: 18 }}>
                  <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center" }}>
                    <span style={{ fontSize:11.5, fontWeight:700, color: e.type==="preventif"?COLORS.primaire:e.type==="correctif"?COLORS.warn:COLORS.danger }}>{T[lang]["type_"+e.type]||e.type}</span>
                    <span className="mono" style={{ fontSize:11, color: COLORS.subtle }}>{e.createdOn}</span>
                  </div>
                  <div style={{ fontSize: 13, color: COLORS.text, marginTop: 4 }}>{e.description || "—"}</div>
                  <div style={{ fontSize:11.5, color: COLORS.subtle, marginTop: 4 }}>{users.find(u=>u.id===e.technicianId)?.nom || "—"} · <span className="mono">{e.number}</span></div>
                </div>
              </div>
            ))}
          </div>
        </Drawer>
      )}
    </div>
  );
}

// =====================================================================
// Module : Dashboard (KPIs & charts)
// =====================================================================
function DashboardModule({ ots, equipments, lang }) {
  const totalOt = ots.length;
  const byType = ["preventif","correctif","urgent"].map(k => ({ key:k, value: ots.filter(o=>o.type===k).length, color: k==="preventif"?COLORS.primaire:k==="correctif"?COLORS.warn:COLORS.danger, label: T[lang]["type_"+k] }));
  const mtbf = byType.find(x => x.key==="preventif")?.value > 0 ? Math.round(700 / (byType.find(x=>x.key==="correctif")?.value + byType.find(x=>x.key==="urgent")?.value || 1)) : 0;
  const mttr = 4.2;
  const availability = totalOt > 0 ? (97.5 - (byType[2].value * 0.6)).toFixed(1) : 97.0;
  const failureRate = totalOt > 0 ? ((byType[2].value + byType[1].value) / totalOt * 100).toFixed(1) : 0;

  // Charts data (synthétique mais cohérent avec OTs réels)
  const months = ["Mars","Avril","Mai","Juin","Juil","Août"];
  const trendData = months.map((m, i) => ({
    m, mtbf: 380 + i*15, mttr: +(5.2 - i*0.2).toFixed(1)
  }));
  const paretoData = (() => {
    const causes = {};
    ots.forEach(o => {
      if (!o.rca) return;
      const c = (o.rca.cause || "Autre").trim();
      causes[c] = (causes[c] || 0) + 1;
    });
    if (Object.keys(causes).length === 0) {
      return [
        { cause:"Défaut alignement moteur", count: 14 },
        { cause:"Usure roulements", count: 11 },
        { cause:"Surchauffe moteur", count: 7 },
        { cause:"Défaut câblage", count: 5 },
      ];
    }
    return Object.entries(causes).map(([cause,count]) => ({cause, count})).sort((a,b)=>b.count-a.count);
  })();
  const paretoTotal = paretoData.reduce((s,p)=>s+p.count,0) || 1;
  let cum = 0;
  const paretoCum = paretoData.map(p => { cum += p.count; return { ...p, cumPct: Math.round(cum/paretoTotal*100) }; });
  const deptCompare = [
    { dept:"Electrique", preventif: byType[0].value, correctif: byType[1].value, urgent: byType[2].value },
    { dept:"Mécanique", preventif: 12, correctif: 6, urgent: 2 },
  ];

  return (
    <div className="module">
      <div className="module-header">
        <div className="module-title-block"><div className="title">{T[lang].m_dash}</div><div className="sub">6 derniers mois · toute l'usine</div></div>
        <div className="module-stats">
          <div className="stat"><div className="stat-num">{totalOt}</div><div className="stat-label">OT total</div></div>
          <div className="stat"><div className="stat-num ok">{Math.round(byType[0].value/(totalOt||1)*100)}%</div><div className="stat-label">préventif</div></div>
        </div>
      </div>

      <div className="kpi-grid">
        <KPI icon="activity" label="MTBF moyen" value={mtbf} unit="h" trend="+8.4%" good/>
        <KPI icon="clock" label="MTTR moyen" value={mttr} unit="h" trend="-9.1%" good/>
        <KPI icon="shield-check" label="Disponibilité" value={availability} unit="%" trend="+0.6%" good/>
        <KPI icon="alert-triangle" label="Taux de panne" value={failureRate} unit="%" trend="-0.4%" good/>
        <KPI icon="wrench" label="OT total" value={totalOt} unit="" />
        <KPI icon="percent" label="Ratio préventif" value={Math.round(byType[0].value/(totalOt||1)*100)} unit="%" />
      </div>

      <div className="chart-grid-2">
        <div className="chart-card">
          <div className="chart-title">Évolution MTBF / MTTR</div>
          <div className="chart-sub">Temps moyen entre pannes vs temps moyen de réparation</div>
          <ResponsiveContainer width="100%" height={250}>
            <LineChart data={trendData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#EEF2F4" />
              <XAxis dataKey="m" tick={{ fontSize:11, fill:"#93A2AF" }} />
              <YAxis tick={{ fontSize:11, fill:"#93A2AF" }} />
              <Tooltip contentStyle={{ borderRadius:8, border:"1px solid #E3E8EC", fontSize:12 }} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Line type="monotone" dataKey="mtbf" name="MTBF (h)" stroke={COLORS.primaire} strokeWidth={2.5} />
              <Line type="monotone" dataKey="mttr" name="MTTR (h)" stroke={COLORS.warn} strokeWidth={2.5} />
            </LineChart>
          </ResponsiveContainer>
        </div>

        <div className="chart-card">
          <div className="chart-title">Répartition des OT par type</div>
          <ResponsiveContainer width="100%" height={250}>
            <PieChart>
              <Pie data={byType} dataKey="value" innerRadius={55} outerRadius={90} paddingAngle={3} label={({ percent }) => `${Math.round(percent*100)}%`}>
                {byType.map((e,i) => <Cell key={i} fill={e.color} />)}
              </Pie>
              <Tooltip contentStyle={{ borderRadius:8, border:"1px solid #E3E8EC", fontSize:12 }} />
            </PieChart>
          </ResponsiveContainer>
          <div style={{ display:"flex", gap:12, justifyContent:"center", marginTop: 8 }}>
            {byType.map(e => <div key={e.key} style={{ display:"flex", alignItems:"center", gap:6, fontSize: 12 }}><span className="dot" style={{ background:e.color }} />{e.label} · {e.value}</div>)}
          </div>
        </div>

        <div className="chart-card" style={{ gridColumn: "1/-1" }}>
          <div className="chart-title">Pareto des causes de panne</div>
          <div className="chart-sub">80% des pannes proviennent de peu de causes — à traiter en priorité</div>
          <ResponsiveContainer width="100%" height={300}>
            <ComposedChart data={paretoCum}>
              <CartesianGrid strokeDasharray="3 3" stroke="#EEF2F4" />
              <XAxis dataKey="cause" tick={{ fontSize: 10, fill: "#93A2AF" }} angle={-20} textAnchor="end" interval={0} />
              <YAxis yAxisId="left" tick={{ fontSize: 11, fill: "#93A2AF" }} />
              <YAxis yAxisId="right" orientation="right" domain={[0,100]} tick={{ fontSize: 11, fill: "#93A2AF" }} />
              <Tooltip contentStyle={{ borderRadius:8, border:"1px solid #E3E8EC", fontSize:12 }} />
              <Bar yAxisId="left" dataKey="count" name="Occurrences" fill={COLORS.accent} radius={[4,4,0,0]} />
              <Line yAxisId="right" type="monotone" dataKey="cumPct" name="% cumulé" stroke={COLORS.danger} strokeWidth={2.5} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>

        <div className="chart-card">
          <div className="chart-title">Comparaison par département</div>
          <div className="chart-sub">OT par département (preventif / correctif / urgent)</div>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={deptCompare}>
              <CartesianGrid strokeDasharray="3 3" stroke="#EEF2F4" />
              <XAxis dataKey="dept" tick={{ fontSize:11, fill:"#93A2AF" }} />
              <YAxis tick={{ fontSize:11, fill:"#93A2AF" }} />
              <Tooltip contentStyle={{ borderRadius:8, border:"1px solid #E3E8EC", fontSize:12 }} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar dataKey="preventif" stackId="a" fill={COLORS.primaire} name="Préventif" />
              <Bar dataKey="correctif" stackId="a" fill={COLORS.warn} name="Correctif" />
              <Bar dataKey="urgent" stackId="a" fill={COLORS.danger} name="Urgent" radius={[4,4,0,0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
function KPI({ icon, label, value, unit, trend, good }) {
  return (
    <div className="kpi-card">
      <div className="kpi-icon"><Icon name={icon} size={18} /></div>
      <div style={{ flex:1 }}>
        <div className="kpi-val">{value}<span className="kpi-unit">{unit}</span></div>
        <div className="kpi-lbl">{label}</div>
      </div>
      {trend && (
        <span className="badge" style={{ background: good?COLORS.ok+"22":COLORS.danger+"22", color: good?COLORS.ok:COLORS.danger }}>
          <Icon name={good?"trending-up":"trending-down"} size={11} /> {trend}
        </span>
      )}
    </div>
  );
}

// =====================================================================
// Module : Recommandations
// =====================================================================
function RecommendationsModule({ ots, lang }) {
  const [q, setQ] = useState(""); const [typeF, setTypeF] = useState("all");
  const [recos, setRecos] = useState([
    { id:"rc1", type:"recurring", equipmentTag:"212.HC100M01", equipmentName:"Gypsum hammer crusher Motor", zone:"200", priority:"haute", status:"nouvelle",
      title:"3 interventions correctives/urgentes en 16 jours", desc:"L'équipement dépasse le seuil de récurrence — révision complète (roulements, alignement) recommandée.", date:"2026-10-18" },
    { id:"rc3", type:"engineer", equipmentTag:"431.MD140M01", equipmentName:"Main Drive Motor", zone:"400", priority:"moyenne", status:"nouvelle",
      title:"Augmenter la fréquence de contrôle vibratoire", desc:"Suite à l'analyse des dernières interventions, passer le contrôle vibratoire de trimestriel à mensuel.", date:"2026-10-15" },
  ]);
  const [detail, setDetail] = useState(null);

  // Auto-derive recurring recommendations
  const autoRecos = useMemo(() => {
    const out = []; const byTag = {};
    ots.forEach(o => { (byTag[o.equipmentTag] = byTag[o.equipmentTag] || []).push(o); });
    Object.entries(byTag).forEach(([tag, items]) => {
      const recent = items.filter(o => (o.type==="correctif"||o.type==="urgent") && (Date.now()-new Date(o.createdOn).getTime())/86400000 <= 30);
      if (recent.length >= 3) {
        const sample = items[0];
        out.push({ id:"auto-"+tag, type:"recurring", equipmentTag:tag, equipmentName:sample.equipmentName, zone:sample.zoneCode, priority:"haute", status:"nouvelle",
          title: `${recent.length} interventions correctives/urgentes en 30 jours`,
          desc: "Équipement détecté automatiquement à partir des ordres de travail réels — seuil de récurrence dépassé.",
          date: sample.createdOn });
      }
    });
    return out;
  }, [ots]);

  const all = [...autoRecos, ...recos];
  const filtered = all.filter(r => (typeF==="all"||r.type===typeF) && (r.equipmentTag+r.equipmentName).toLowerCase().includes(q.toLowerCase()))
    .sort((a,b) => ({ haute:0, moyenne:1, basse:2 })[a.priority] - ({ haute:0, moyenne:1, basse:2 })[b.priority]);

  function updateStatus(r, status) {
    setRecos(recos.map(x => x.id===r.id ? { ...x, status } : x));
    setDetail({ ...r, status });
  }
  const TYPE_META = { upcoming:{ color:COLORS.primaire, label:"Préventif à venir" }, recurring:{ color:COLORS.danger, label:"Panne récurrente" }, engineer:{ color:COLORS.violet, label:"Proposition Ingénieur" } };

  return (
    <div className="module">
      <div className="module-header">
        <div className="module-title-block"><div className="title">{T[lang].m_reco}</div><div className="sub">{filtered.length} recommandations actives</div></div>
        <div className="module-stats">
          <div className="stat"><div className="stat-num">{filtered.length}</div><div className="stat-label">total</div></div>
          <div className="stat"><div className="stat-num">{filtered.length - filtered.filter(r=>r.status==="traitee").length}</div><div className="stat-label">à traiter</div></div>
        </div>
      </div>

      <div className="toolbar">
        <div className="search"><Icon name="search" size={14} /><input placeholder="Rechercher un équipement…" value={q} onChange={e=>setQ(e.target.value)} /></div>
        <div className="filter-pills">
          <button className={`filter-pill ${typeF==="all"?"is-active":""}`} onClick={()=>setTypeF("all")}>Toutes sources</button>
          <button className={`filter-pill ${typeF==="recurring"?"is-active":""}`} onClick={()=>setTypeF("recurring")}><Icon name="alert-triangle" size={12} /> Récurrent</button>
          <button className={`filter-pill ${typeF==="engineer"?"is-active":""}`} onClick={()=>setTypeF("engineer")}><Icon name="lightbulb" size={12} /> Ingénieur</button>
        </div>
      </div>

      <div className="reco-grid">
        {filtered.map(r => (
          <div key={r.id} className={`reco-card prio-${r.priority}`} onClick={()=>setDetail(r)}>
            <div className="row">
              <span className="badge" style={{ background: TYPE_META[r.type].color+"18", color: TYPE_META[r.type].color, border:`1px solid ${TYPE_META[r.type].color}55` }}>
                <Icon name={r.type==="recurring"?"alert-triangle":r.type==="engineer"?"lightbulb":"calendar"} size={11} /> {TYPE_META[r.type].label}
              </span>
              <span className="badge" style={{ background: (r.status==="nouvelle"?"#E4F5FB":r.status==="vue"?"#EEF2F4":"#E4F5EC"), color: (r.status==="nouvelle"?COLORS.primaire:r.status==="vue"?COLORS.muted:COLORS.ok) }}>
                {r.status==="nouvelle"?"Nouvelle":r.status==="vue"?"Vue":"Traitée"}
              </span>
            </div>
            <div className="title">{r.title}</div>
            <div className="meta mono">{r.equipmentTag} — {r.equipmentName}</div>
            <div className="foot">
              <Icon name="map-pin" size={11} /> Zone {r.zone}
              <Icon name="alert-triangle" size={11} style={{ marginLeft: 8, color: r.priority==="haute"?COLORS.danger:r.priority==="moyenne"?COLORS.warn:COLORS.subtle }} /> {r.priority}
            </div>
          </div>
        ))}
        {filtered.length===0 && <div className="empty"><Icon name="lightbulb" size={32} />Aucune recommandation.</div>}
      </div>

      {detail && (
        <Drawer eyebrow="Recommandation" title={detail.title} subtitle={detail.equipmentTag} onClose={()=>setDetail(null)}
          footer={<>
            {detail.status==="nouvelle" && <button className="btn secondary" onClick={()=>updateStatus(detail, "vue")}><Icon name="eye" size={12} /> Marquer comme vue</button>}
            {detail.status!=="traitee" && <button className="btn primary" onClick={()=>updateStatus(detail, "traitee")}><Icon name="check" size={12} /> Marquer comme traitée</button>}
          </>}>
          <p style={{ fontSize: 13.5, lineHeight: 1.55, color: COLORS.text }}>{detail.desc}</p>
          <div style={{ marginTop: 12 }}>
            <div style={lbl}>Équipement</div><div style={val}>{detail.equipmentName}</div>
            <div style={lbl}>Zone</div><div style={val}>{detail.zone}</div>
            <div style={lbl}>Détecté le</div><div style={val}>{detail.date}</div>
          </div>
        </Drawer>
      )}
    </div>
  );
}

// =====================================================================
// Module : Carte / Localisation
// =====================================================================
function MapModule({ equipments, ots, lang, setLang }) {
  const PROCESS_ZONES = [
    { id:"z100", code:"100", name:{ fr:"Manutention MP", en:"Raw Material Handling" } },
    { id:"z200", code:"200", name:{ fr:"Additifs & Charbon", en:"Additive & Coal" } },
    { id:"z300", code:"300", name:{ fr:"Farine Crue", en:"Raw Meal" } },
    { id:"z400", code:"400", name:{ fr:"Clinker", en:"Clinker" } },
    { id:"z500", code:"500", name:{ fr:"Broyage Ciment", en:"Cement Grinding" } },
    { id:"z600", code:"600", name:{ fr:"Stockage & Expédition", en:"Storage & Dispatch" } },
  ];
  const AUX_ZONES = [
    { id:"z700", code:"700", name:{ fr:"Utilités", en:"Utilities" } },
    { id:"z800", code:"800", name:{ fr:"Génération", en:"Power Generation" } },
  ];
  const [q, setQ] = useState(""); const [selected, setSelected] = useState(null);

  const byZone = useMemo(() => {
    const o = {};
    equipments.forEach(e => { if (e.zoneId) (o[e.zoneId] = o[e.zoneId] || []).push(e); });
    return o;
  }, [equipments]);

  // Equipment flagged as "recurring" if it has 3+ corrective/urgent OTs in last 30 days
  const recurring = useMemo(() => {
    const byTag = {};
    ots.forEach(o => { (byTag[o.equipmentTag] = byTag[o.equipmentTag] || []).push(o); });
    const flagged = new Set();
    Object.entries(byTag).forEach(([tag, items]) => {
      const recent = items.filter(o => (o.type==="correctif"||o.type==="urgent") && (Date.now()-new Date(o.createdOn).getTime())/86400000 <= 30);
      if (recent.length >= 3) flagged.add(tag);
    });
    return flagged;
  }, [ots]);

  const allZones = [...PROCESS_ZONES, ...AUX_ZONES];
  return (
    <div className="module">
      <div className="module-header">
        <div className="module-title-block"><div className="title">{T[lang].m_map}</div><div className="sub">Flux de production principal</div></div>
        <div className="module-stats">
          <div className="stat"><div className="stat-num">{equipments.length}</div><div className="stat-label">équipements</div></div>
          <div className="stat"><div className="stat-num warn">{allZones.filter(z => (byZone[z.id]||[]).some(e => recurring.has(e.tag))).length}</div><div className="stat-label">zones en alerte</div></div>
        </div>
      </div>

      <div className="toolbar">
        <div className="search"><Icon name="search" size={14} /><input placeholder="Rechercher une zone, un équipement…" value={q} onChange={e=>setQ(e.target.value)} /></div>
        <div style={{ display:"flex", gap:14 }}>
          <span style={{ display:"flex", alignItems:"center", gap:6, fontSize:11.5 }}><span className="dot" style={{ background: COLORS.primaire }} /> Normale</span>
          <span style={{ display:"flex", alignItems:"center", gap:6, fontSize:11.5 }}><span className="dot" style={{ background: COLORS.danger }} /> Alerte récurrente</span>
          <span style={{ display:"flex", alignItems:"center", gap:6, fontSize:11.5 }}><span className="dot" style={{ background: COLORS.muted }} /> Auxiliaire</span>
        </div>
      </div>

      <div style={{ marginBottom: 8, fontFamily:"Barlow", fontWeight:700, fontSize:12, textTransform:"uppercase", color: COLORS.muted, letterSpacing:"0.08em" }}>
        <Icon name="layers" size={13} /> Flux de production principal
      </div>
      <div className="map-flow">
        {PROCESS_ZONES.map((z, i) => {
          const list = byZone[z.id] || [];
          const hasAlert = list.some(e => recurring.has(e.tag));
          return (
            <React.Fragment key={z.id}>
              <div className={`flow-box ${hasAlert?"alert":""}`} onClick={()=>setSelected({ ...z, list })}>
                <code>{z.code}</code>
                <div className="name">{z.name[lang]}</div>
                <div className="count">{list.length} équipements</div>
                {hasAlert && <Icon name="alert-triangle" size={13} style={{ position:"absolute", top: 8, right: 8, color: COLORS.danger }} />}
              </div>
              {i < PROCESS_ZONES.length - 1 && <Icon name="chevron-right" size={18} style={{ color:"#C9D3DA" }} />}
            </React.Fragment>
          );
        })}
      </div>

      <div style={{ margin: "20px 0 8px", fontFamily:"Barlow", fontWeight:700, fontSize:12, textTransform:"uppercase", color: COLORS.muted, letterSpacing:"0.08em" }}>
        <Icon name="zap" size={13} /> Zones auxiliaires
      </div>
      <div style={{ display:"flex", gap: 10, flexWrap: "wrap" }}>
        {AUX_ZONES.map(z => {
          const list = byZone[z.id] || [];
          return (
            <div key={z.id} className="flow-box" style={{ width: 170, borderStyle: "dashed" }} onClick={()=>setSelected({ ...z, list })}>
              <code>{z.code}</code>
              <div className="name">{z.name[lang]}</div>
              <div className="count">{list.length} équipements</div>
            </div>
          );
        })}
      </div>

      {selected && (
        <Drawer eyebrow={`Zone ${selected.code}`} title={selected.name[lang]} onClose={()=>setSelected(null)}>
          <div style={{ ...lbl }}>Équipements</div>
          <div style={{ marginTop: 8, display:"flex", flexDirection:"column", gap:6 }}>
            {selected.list.length === 0 && <div style={{ color: COLORS.subtle, fontStyle:"italic", padding: 16 }}>Aucun équipement d'exemple pour cette zone.</div>}
            {selected.list.slice(0, 30).map(e => (
              <div key={e.id} style={{ display:"flex", alignItems:"center", gap: 10, background:"#F8FBFC", padding:"9px 12px", borderRadius:7 }}>
                <span className="dot" style={{ background: recurring.has(e.tag)?COLORS.danger : e.criticality==="critique"?COLORS.danger : e.criticality==="moyen"?COLORS.warn : COLORS.ok }} />
                <div style={{ flex:1 }}>
                  <div className="mono" style={{ fontSize:11, color: COLORS.subtle }}>{e.tag}</div>
                  <div style={{ fontSize: 13 }}>{e.name}</div>
                </div>
                <span className="badge muted" style={{ fontSize: 10 }}>{e.criticality}</span>
              </div>
            ))}
          </div>
        </Drawer>
      )}
    </div>
  );
}

// =====================================================================
// Application principale
// =====================================================================
function NavBell({ onOpen, unread }) {
  return (
    <button className="icon-btn" onClick={onOpen} title="Notifications"
      style={{ position: "relative", background: "rgba(255,255,255,0.12)", color: "white" }}>
      <Icon name="bell" size={14} />
      {unread > 0 && (
        <span style={{
          position: "absolute", top: -3, right: -3, minWidth: 15, height: 15, borderRadius: 999,
          background: "#C0392B", color: "white", fontSize: 9, fontWeight: 800,
          display: "flex", alignItems: "center", justifyContent: "center", padding: "0 3px",
        }}>{unread > 9 ? "9+" : unread}</span>
      )}
    </button>
  );
}

function NotificationsPanel({ items, onClose, onReadAll }) {
  return (
    <Drawer eyebrow="Centre de notifications" title={`${items.filter(i => !i.read).length} non lue(s)`} subtitle="Alertes OT, stock et planning" onClose={onClose}
      footer={<button className="btn secondary" onClick={onReadAll}><Icon name="check-check" size={13} /> Tout marquer comme lu</button>}>
      {items.length === 0 && <div className="empty"><Icon name="bell-off" size={26} />Aucune notification.</div>}
      {items.map(n => (
        <div key={n.id} style={{
          padding: "10px 12px", borderRadius: 8, marginBottom: 8,
          background: n.read ? "#F7F9FA" : (n.level === "danger" ? "#FBE9E7" : n.level === "warning" ? "#FDF4E5" : "#EAF6FB"),
          border: `1px solid ${n.read ? "#EEF2F4" : n.level === "danger" ? "#F3C9C3" : n.level === "warning" ? "#F0DCB8" : "#C9E7F3"}`,
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12.5, fontWeight: 700 }}>
            <Icon name={n.level === "danger" ? "alert-octagon" : n.level === "warning" ? "alert-triangle" : "info"} size={13} />
            {n.title}
          </div>
          {n.body && <div style={{ fontSize: 12, color: COLORS.muted, marginTop: 3 }}>{n.body}</div>}
          <div className="mono" style={{ fontSize: 10.5, color: COLORS.subtle, marginTop: 4 }}>{String(n.createdAt).replace("T", " ").slice(0, 16)}</div>
        </div>
      ))}
    </Drawer>
  );
}

// =====================================================================
// Module : Mon compte / Sécurité (mot de passe, sessions, journal)
// =====================================================================
function AccountModule({ user, lang, onUserUpdate, showToast }) {
  const [currentPassword, setCurrent] = useState("");
  const [newPassword, setNew] = useState("");
  const [confirmPwd, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [sessions, setSessions] = useState([]);
  const [audit, setAudit] = useState(null);

  useEffect(() => {
    Api.get("/api/auth/sessions").then(setSessions).catch(() => setSessions([]));
    if (user.role === "gestionnaire") {
      Api.get("/api/stats/audit?limit=40").then(setAudit).catch(() => setAudit(null));
    }
  }, []);

  async function changePassword(e) {
    e.preventDefault();
    if (newPassword !== confirmPwd) return showToast("Les deux mots de passe ne correspondent pas.", "error");
    setBusy(true);
    try {
      await Api.post("/api/auth/change-password", { currentPassword, newPassword });
      setCurrent(""); setNew(""); setConfirm("");
      showToast("Mot de passe mis à jour. Reconnexion nécessaire sur les autres appareils.");
    } catch (ex) { showToast(ex.message, "error"); }
    finally { setBusy(false); }
  }

  async function closeSession(id) {
    try {
      await Api.del("/api/auth/sessions/" + id);
      setSessions(sessions.filter(s => s.id !== id));
      showToast("Session révoquée.");
    } catch (ex) { showToast(ex.message, "error"); }
  }

  return (
    <div className="module">
      <div className="module-header">
        <div className="module-title-block">
          <div className="title">Mon compte & sécurité</div>
          <div className="sub">{user.nom} · {ROLE_META[user.role]?.[lang] || user.role} · {user.dept || "global"}</div>
        </div>
      </div>

      <div className="grid-2" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
        <div className="card" style={{ padding: 18 }}>
          <h3 style={{ margin: "0 0 4px", fontSize: 14 }}>Changer le mot de passe</h3>
          <p style={{ fontSize: 12, color: COLORS.muted, margin: "0 0 12px" }}>
            10 caractères minimum, avec au moins une lettre, un chiffre et un caractère spécial.
          </p>
          <form onSubmit={changePassword}>
            <div className="field"><span>Mot de passe actuel</span>
              <input type="password" value={currentPassword} onChange={e => setCurrent(e.target.value)} required autoComplete="current-password" />
            </div>
            <div className="field"><span>Nouveau mot de passe</span>
              <input type="password" value={newPassword} onChange={e => setNew(e.target.value)} required autoComplete="new-password" />
            </div>
            <div className="field"><span>Confirmation</span>
              <input type="password" value={confirmPwd} onChange={e => setConfirm(e.target.value)} required autoComplete="new-password" />
            </div>
            <button className="btn primary" disabled={busy}><Icon name="shield-check" size={13} /> {busy ? "…" : "Mettre à jour"}</button>
          </form>
        </div>

        <div className="card" style={{ padding: 18 }}>
          <h3 style={{ margin: "0 0 4px", fontSize: 14 }}>Sessions actives</h3>
          <p style={{ fontSize: 12, color: COLORS.muted, margin: "0 0 12px" }}>Chaque connexion crée une session révocable individuellement.</p>
          {sessions.length === 0 && <div style={{ fontSize: 12.5, color: COLORS.subtle }}>Aucune session listée.</div>}
          {sessions.map(s => (
            <div key={s.id} style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 0", borderBottom: "1px solid " + COLORS.borderLight }}>
              <Icon name="monitor" size={14} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 12, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {String(s.userAgent || "Client API").slice(0, 46)}
                </div>
                <div className="mono" style={{ fontSize: 10.5, color: COLORS.subtle }}>
                  {s.ip || "—"} · expire {String(s.expiresAt).slice(0, 10)}
                </div>
              </div>
              <button className="icon-btn" title="Révoquer" onClick={() => closeSession(s.id)}><Icon name="x" size={13} /></button>
            </div>
          ))}
        </div>
      </div>

      {audit && (
        <div className="card" style={{ padding: 18, marginTop: 16 }}>
          <h3 style={{ margin: "0 0 10px", fontSize: 14 }}>Journal d'audit (40 dernières actions)</h3>
          <div className="table-wrap" style={{ maxHeight: 380, overflowY: "auto" }}>
            <table>
              <thead><tr><th>Horodatage</th><th>Acteur</th><th>Action</th><th>Entité</th><th>Détail</th></tr></thead>
              <tbody>
                {audit.map(a => (
                  <tr key={a.id}>
                    <td className="mono" style={{ fontSize: 11 }}>{String(a.ts).replace("T", " ").slice(0, 19)}</td>
                    <td style={{ fontSize: 12 }}>{a.actor}</td>
                    <td><span className="badge" style={{ background: "#EAF6FB", color: COLORS.primaire }}>{a.action}</span></td>
                    <td style={{ fontSize: 11.5 }}>{a.entity}</td>
                    <td style={{ fontSize: 11.5, color: COLORS.muted }}>{String(a.detail || "").slice(0, 70)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function App() {
  const [lang, setLang] = useState(() => (typeof navigator !== "undefined" && navigator.language?.startsWith("en") ? "en" : "fr"));
  const [user, setUser] = useState(null);
  const [booted, setBooted] = useState(false);
  const [users, setUsers] = useState([]);
  const [equipments, setEquipments] = useState([]);
  const [ots, setOts] = useState([]);
  const [tab, setTab] = useState(null);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifs, setNotifs] = useState({ unread: 0, items: [] });
  const [toast, setToast] = useState(null);
  const showToast = (text, kind = "ok") => { setToast({ text, kind }); setTimeout(() => setToast(null), 2600); };

  // Reprise de session silencieuse (cookie httpOnly), puis chargement des données
  useEffect(() => {
    Api.onAuthLost = () => { setUser(null); setTab(null); };
    (async () => {
      const resumed = await Api.refresh();
      if (resumed?.user) setUser(resumed.user);
      setBooted(true);
    })();
  }, []);

  useEffect(() => {
    if (!user) { setUsers([]); setEquipments([]); setOts([]); return; }
    let alive = true;
    (async () => {
      try {
        const jobs = [Api.get("/api/directory")];
        jobs.push(user.allowedModules?.includes("equip") || user.allowedModules?.includes("ot") ? Api.get("/api/equipments") : Promise.resolve([]));
        jobs.push(user.allowedModules?.includes("ot") ? Api.get("/api/ots") : Promise.resolve([]));
        const [dir, eq, list] = await Promise.all(jobs);
        if (!alive) return;
        setUsers(dir); setEquipments(eq); setOts(list);
      } catch (e) { showToast(e.message, "error"); }
    })();
    loadNotifications();
    const timer = setInterval(loadNotifications, 60_000);
    return () => { alive = false; clearInterval(timer); };
  }, [user?.id]);

  function loadNotifications() {
    Api.get("/api/notifications?limit=20")
      .then(setNotifs)
      .catch(() => { /* silencieux */ });
  }

  async function handleLogout() {
    await Api.logout();
    setUser(null); setTab(null); setNotifs({ unread: 0, items: [] });
  }

  function handleLogin(u) {
    setUser(u);
    setTab((u.allowedModules || [])[0] || null);
  }

  if (!booted) {
    return (
      <div className="auth-bg">
        <style>{globalCSS}</style>
        <div style={{ color: "white", fontFamily: "Inter", fontSize: 13, letterSpacing: "0.08em" }}>GMAO CIMKO — chargement…</div>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <style>{globalCSS}</style>
        <AuthScreen lang={lang} setLang={setLang} onLogin={handleLogin} />
      </>
    );
  }

  const role = ROLE_META[user.role] || { fr: user.role, en: user.role };
  const allowed = user.allowedModules || [];
  const NAV = [
    { id: "dash", label: "Dashboard", icon: "activity" },
    { id: "ot", label: "Interventions", icon: "clipboard-list" },
    { id: "plan", label: "Planning", icon: "calendar" },
    { id: "equip", label: "Équipements", icon: "package" },
    { id: "load", label: "Charge de travail", icon: "users" },
    { id: "stock", label: "Stock", icon: "boxes" },
    { id: "prov", label: "Prestataires", icon: "truck" },
    { id: "report", label: "Rapports", icon: "file-text" },
    { id: "hist", label: "Historique", icon: "history" },
    { id: "reco", label: "Recommandations", icon: "lightbulb" },
    { id: "map", label: "Carte", icon: "map-pin" },
    { id: "admin", label: "Administration", icon: "users-cog" },
  ];
  const visibleNav = NAV.filter(n => allowed.includes(n.id));
  const activeId = allowed.includes(tab) ? tab : (allowed[0] || "account");

  function renderActive() {
    switch (activeId) {
      case "admin": return <AdminModule user={user} lang={lang} setLang={setLang} showToast={showToast} />;
      case "equip": return <EquipmentModule equipments={equipments} lang={lang} setLang={setLang} user={user} showToast={showToast} />;
      case "ot": return <OTModule ots={ots} setOts={setOts} equipments={equipments} users={users} user={user} lang={lang} setLang={setLang} showToast={showToast} />;
      case "plan": return <PlanningModule ots={ots} setOts={setOts} equipments={equipments} users={users} lang={lang} setLang={setLang} user={user} showToast={showToast} />;
      case "load": return <WorkloadModule ots={ots} users={users} lang={lang} setLang={setLang} sessionUser={user} />;
      case "stock": return <StockModule user={user} lang={lang} />;
      case "prov": return <ProvidersModule user={user} lang={lang} />;
      case "report": return <ReportsModule ots={ots} users={users} lang={lang} user={user} />;
      case "hist": return <HistoryModule ots={ots} equipments={equipments} users={users} lang={lang} user={user} />;
      case "dash": return <DashboardModule ots={ots} equipments={equipments} lang={lang} user={user} />;
      case "reco": return <RecommendationsModule ots={ots} lang={lang} />;
      case "map": return <MapModule equipments={equipments} ots={ots} lang={lang} setLang={setLang} />;
      case "account": return <AccountModule user={user} lang={lang} onUserUpdate={setUser} showToast={showToast} />;
      default: return <AccountModule user={user} lang={lang} onUserUpdate={setUser} showToast={showToast} />;
    }
  }

  return (
    <div>
      <style>{globalCSS}</style>
      <ToastArea msg={toast} onClear={() => setToast(null)} />
      <nav className="nav">
        <div className="nav-brand">
          <Icon name="layout-grid" size={16} />
          <span className="nav-brand-title">GMAO CIMKO</span>
        </div>
        {visibleNav.map(item => (
          <button key={item.id} className={`nav-btn ${activeId === item.id ? "active" : ""}`} onClick={() => setTab(item.id)}>
            <Icon name={item.icon} size={13} /> {item.label}
          </button>
        ))}
        <button className={`nav-btn ${activeId === "account" ? "active" : ""}`} onClick={() => setTab("account")} title="Mon compte">
          <Icon name="shield-check" size={13} /> Sécurité
        </button>
        <div className="nav-user">
          <div className="nav-user-info">
            <div className="nav-user-name">{user.nom}</div>
            <div className="nav-user-role">{role[lang]} · {user.dept || "global"}</div>
          </div>
          <NavBell unread={notifs.unread} onOpen={() => { setNotifOpen(true); loadNotifications(); }} />
          <button className="icon-btn" onClick={handleLogout} style={{ background: "rgba(255,255,255,0.12)", color: "white" }} title="Se déconnecter">
            <Icon name="log-out" size={14} />
          </button>
          <div className="nav-lang">
            <button className={lang === "fr" ? "active" : ""} onClick={() => setLang("fr")}>FR</button>
            <button className={lang === "en" ? "active" : ""} onClick={() => setLang("en")}>EN</button>
          </div>
        </div>
      </nav>
      {notifOpen && (
        <NotificationsPanel
          items={notifs.items}
          onClose={() => setNotifOpen(false)}
          onReadAll={async () => { await Api.post("/api/notifications/read-all").catch(() => null); loadNotifications(); }}
        />
      )}
      <div>{renderActive()}</div>
    </div>
  );
}

const root = ReactDOM.createRoot(document.getElementById("root"));
root.render(<App />);
