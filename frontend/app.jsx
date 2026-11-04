// =====================================================================
// GMAO CIMKO — Version Intégrée & Synchronisée (12 Modules)
// Identité visuelle officielle CIMKO · « To tonga Congo »
// Pile : React 18 + Recharts + Lucide + SQLite (better-sqlite3)
// =====================================================================

const { useState, useEffect, useMemo, useRef } = React;

// Convertisseur sécurisé : garantit qu'une donnée est toujours un tableau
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
        <div style={{ padding: 40, maxWidth: 600, margin: "40px auto", background: "white", borderRadius: 14, boxShadow: "0 10px 30px rgba(0,0,0,0.15)", border: "1px solid #E3E8EC" }}>
          <h2 style={{ color: "#C0392B", marginTop: 0 }}>Incident d'affichage</h2>
          <p style={{ color: "#5B6B7A" }}>Une anomalie est survenue lors du rendu de la page :</p>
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

const { LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, ComposedChart } = Recharts;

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
body { margin: 0; font-family: 'Inter', system-ui, sans-serif; background: ${COLORS.bg}; color: ${COLORS.text}; font-size: 13.5px; }
.mono { font-family: 'IBM Plex Mono', monospace; letter-spacing: 0.02em; }
.barlow { font-family: 'Barlow', sans-serif; font-weight: 700; letter-spacing: 0.01em; }
.app { min-height: 100vh; }

.auth-bg {
  min-height: 100vh;
  background: linear-gradient(135deg, rgba(14, 58, 92, 0.88) 0%, rgba(23, 85, 130, 0.82) 60%, rgba(15, 108, 151, 0.85) 130%),
              url('/assets/usine.jpg') center/cover no-repeat;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
}
.auth-card {
  background: white;
  border-radius: 18px;
  padding: 28px 30px;
  width: 100%;
  max-width: 440px;
  box-shadow: 0 24px 60px rgba(0,0,0,0.35);
}
.auth-head { display: flex; align-items: center; gap: 12px; margin-bottom: 18px; }
.auth-logo-img { height: 48px; max-width: 130px; object-fit: contain; }
.auth-title { font-family: 'Barlow', sans-serif; font-weight: 800; font-size: 18px; color: #0E3A5C; }
.auth-sub { font-size: 11.5px; color: #5B6B7A; margin-top: 1px; }
.auth-error { display: flex; align-items: center; gap: 8px; background: #FBE9E7; color: #C0392B; font-size: 12.5px; padding: 10px 12px; border-radius: 8px; margin-bottom: 14px; font-weight: 500; }
.auth-field { display: flex; flex-direction: column; gap: 6px; font-size: 12px; color: #5B6B7A; font-weight: 600; margin-bottom: 12px; }
.auth-field input { border: 1px solid #D3DBE1; background: #F8FBFC; border-radius: 8px; padding: 10px 12px; font-size: 13.5px; outline: none; }
.auth-submit { width: 100%; background: #175582; color: white; border: none; border-radius: 9px; padding: 12px; font-size: 13.5px; font-weight: 700; cursor: pointer; margin-top: 4px; }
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
.badge { font-size: 11px; padding: 4px 10px; border-radius: 999px; font-weight: 600; display: inline-flex; }
.badge.ok { background: #E4F5EC; color: #1E8E5A; }
.badge.warn { background: #FBEFDD; color: #C8801B; }
.badge.danger { background: #FBE9E7; color: #C0392B; }
.badge.info { background: #E4F5FB; color: #175582; }
.badge.muted { background: #EEF2F4; color: #5B6B7A; }
.overlay { position: fixed; inset: 0; background: rgba(14,58,92,0.78); display: flex; align-items: center; justify-content: center; z-index: 200; padding: 20px; }
.modal { background: white; border-radius: 16px; padding: 22px; width: 100%; max-width: 480px; display: flex; flex-direction: column; gap: 14px; max-height: 90vh; overflow-y: auto; }
.modal-head { display: flex; align-items: center; justify-content: space-between; }
.modal-head h2 { font-family: 'Barlow'; font-size: 19px; font-weight: 800; margin: 0; color: #175582; }
.drawer { background: white; border-radius: 16px; width: 100%; max-width: 540px; max-height: 92vh; display: flex; flex-direction: column; overflow: hidden; }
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
.stepper { display: flex; justify-content: space-between; margin: 16px 0; }
.step { display: flex; flex-direction: column; align-items: center; gap: 6px; flex: 1; position: relative; }
.step-dot { width: 28px; height: 28px; border-radius: 50%; background: #F0F3F5; color: #93A2AF; display: flex; align-items: center; justify-content: center; font-size: 11px; font-weight: 700; }
.step.done .step-dot { background: #1E8E5A; color: white; }
.step.current .step-dot { background: #175582; color: white; }
.reco-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 12px; }
.reco-card { background: white; border: 1px solid ${COLORS.border}; border-left: 3px solid ${COLORS.border}; border-radius: 12px; padding: 14px 16px; cursor: pointer; }
.reco-card.prio-haute { border-left-color: #C0392B; }
`;

const ROLE_META = {
  gestionnaire: { fr: "Gestionnaire", color: "#175582" },
  manager:      { fr: "Manager", color: "#175582" },
  deputy:       { fr: "Deputy Manager", color: "#175582" },
  assistant:    { fr: "Assistant Manager", color: "#0F6C97" },
  superviseur:  { fr: "Superviseur", color: "#00A5D5" },
  technicien:   { fr: "Technicien", color: "#7A5AC8" },
  ingenieur:    { fr: "Ingénieur", color: "#C8801B" },
};
const DEPT_META = {
  electrique: { fr: "Électrique", color: "#C8801B", soft: "#FBEFDD" },
  mecanique:  { fr: "Mécanique", color: "#4B5A68", soft: "#EAEDF0" },
};

function DeptBadge({ dept }) {
  if (!dept) return <span className="badge muted">Global</span>;
  return <span className="badge" style={{ background: DEPT_META[dept]?.soft || "#EEF2F4", color: DEPT_META[dept]?.color || "#5B6B7A" }}>{DEPT_META[dept]?.fr || dept}</span>;
}
function StatusBadge({ status }) {
  const s = {
    cree: { color: COLORS.subtle, label: "Créé" },
    planifie: { color: COLORS.accent, label: "Planifié" },
    en_cours: { color: COLORS.warn, label: "En cours" },
    attente_pieces: { color: COLORS.violet, label: "Attente pièces" },
    termine: { color: COLORS.ok, label: "Terminé" },
    cloture: { color: COLORS.primaireDark, label: "Clôturé" },
  }[status] || { color: COLORS.subtle, label: status };
  return <span className="badge" style={{ background: s.color+"22", color: s.color }}>{s.label}</span>;
}
function TypeBadge({ type }) {
  const colors = { preventif: COLORS.primaire, correctif: COLORS.warn, urgent: COLORS.danger };
  const labels = { preventif: "Préventif", correctif: "Correctif", urgent: "Urgent" };
  return <span className="badge" style={{ background: colors[type]+"18", color: colors[type] }}>{labels[type] || type}</span>;
}
function PriorityBadge({ priority }) {
  const map = { normale: { color: COLORS.muted, label: "Normale" }, haute: { color: COLORS.warn, label: "Haute" }, critique: { color: COLORS.danger, label: "Critique" } };
  const p = map[priority] || map.normale;
  return <span className="badge" style={{ background: p.color+"22", color: p.color }}>{p.label}</span>;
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
function Modal({ title, onClose, children, footer }) {
  return (
    <div className="overlay" onClick={onClose}>
      <div className="modal" onClick={e=>e.stopPropagation()}>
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
// 1) Authentification
// =====================================================================
function AuthScreen({ onLogin }) {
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
            alt="Logo CIMKO"
            className="auth-logo-img"
            onError={(e) => { e.target.src = "/logo.png"; }}
          />
          <div>
            <div className="auth-title">GMAO CIMKO</div>
            <div className="auth-sub">Cimenterie Kongo · « To tonga Congo »</div>
          </div>
        </div>

        {err && <div className="auth-error"><Icon name="alert-triangle" size={14} /> {err}</div>}
        <form onSubmit={submitLogin}>
          <div className="auth-field"><span>Matricule ou email</span>
            <input value={identifier} onChange={e => setIdentifier(e.target.value)} placeholder="EL-0142 ou k.mbuyi@cimko.cd" required />
          </div>
          <div className="auth-field"><span>Mot de passe</span>
            <div style={{ position: "relative" }}>
              <input type={showPwd ? "text" : "password"} value={password} onChange={e => setPassword(e.target.value)} placeholder="••••••••" required style={{ paddingRight: 38 }} />
              <button type="button" onClick={() => setShowPwd(v => !v)} style={{ position: "absolute", right: 8, top: "50%", transform: "translateY(-50%)", border: "none", background: "transparent", cursor: "pointer", color: "#93A2AF" }}>
                <Icon name={showPwd ? "eye-off" : "eye"} size={15} />
              </button>
            </div>
          </div>
          <button className="auth-submit" disabled={loading}><Icon name="lock" size={14} /> &nbsp;{loading ? "Connexion…" : "Se connecter"}</button>
          <div className="auth-note">Compte Gestionnaire : <b>k.mbuyi@cimko.cd</b> / <b>Cimko@2026</b></div>
        </form>
      </div>
    </div>
  );
}

// =====================================================================
// 2) Module Administration (Anti-crash garanti)
// =====================================================================
function AdminModule({ user, showToast }) {
  const [q, setQ] = useState("");
  const [deptF, setDeptF] = useState("all");
  const [form, setForm] = useState(null);
  const [createdSummary, setCreatedSummary] = useState(null);
  const [users, setUsers] = useState([]);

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
    const chosenPwd = form.password?.trim() || "Cimko123";

    try {
      if (form._new) {
        const u = await Api.post("/api/users", {
          nom: form.nom.trim(), matricule: form.matricule.trim(), email: form.email.trim(),
          role: form.role, dept: form.role === "gestionnaire" ? null : form.dept,
          actif: true, password: chosenPwd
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
    } catch (e) { alert("Erreur : " + e.message); }
  }

  async function removeUser(u) {
    if (!confirm(`Supprimer définitivement le compte de ${u.nom} (${u.matricule}) ?`)) return;
    try {
      await Api.del("/api/users/" + u.id);
      setUsers(safeUsers.filter(x => x.id !== u.id));
      showToast("Compte supprimé !");
    } catch (e) { alert("Erreur : " + e.message); }
  }

  async function toggleActif(u) {
    const updated = await Api.put("/api/users/" + u.id, { ...u, actif: !u.actif });
    setUsers(safeUsers.map(x => x.id === u.id ? updated : x));
  }

  return (
    <div className="module">
      <div className="module-header">
        <div className="module-title-block"><div className="title">Administration & Rôles</div><div className="sub">Gestion des accès agents et techniciens</div></div>
        <div className="module-stats"><div className="stat"><div className="stat-num">{safeUsers.length}</div><div className="stat-label">comptes</div></div><div className="stat"><div className="stat-num ok">{safeUsers.filter(u=>u?.actif).length}</div><div className="stat-label">actifs</div></div></div>
      </div>

      <div className="toolbar">
        <div className="search"><Icon name="search" size={14} /><input placeholder="Rechercher par nom, matricule ou email…" value={q} onChange={e=>setQ(e.target.value)} /></div>
        <div className="filter-pills">
          <button className={`filter-pill ${deptF==="all"?"is-active":""}`} onClick={()=>setDeptF("all")}>Tous</button>
          <button className={`filter-pill ${deptF==="electrique"?"is-active":""}`} onClick={()=>setDeptF("electrique")}>Électrique</button>
          <button className={`filter-pill ${deptF==="mecanique"?"is-active":""}`} onClick={()=>setDeptF("mecanique")}>Mécanique</button>
        </div>
        <button className="btn primary" onClick={()=>setForm({ _new:true, nom:"", matricule:"", email:"", role:"technicien", dept:"electrique", actif:true, password:"Cimko123" })}>
          <Icon name="user-plus" size={14} /> Nouveau compte
        </button>
      </div>

      <div className="table-wrap">
        <table>
          <thead><tr><th>Agent</th><th>Matricule</th><th>Rôle</th><th>Département</th><th>Statut</th><th style={{ textAlign:"right" }}>Actions</th></tr></thead>
          <tbody>
            {filtered.map(u => (
              <tr key={u.id}>
                <td><b>{u.nom}</b><div style={{ fontSize:11, color:COLORS.subtle }}>{u.email}</div></td>
                <td className="mono" style={{ fontWeight:600 }}>{u.matricule}</td>
                <td><span className="badge info">{ROLE_META[u.role]?.fr || u.role}</span></td>
                <td><DeptBadge dept={u.dept} /></td>
                <td>{u.actif ? <span className="badge ok">Actif</span> : <span className="badge danger">Suspendu</span>}</td>
                <td style={{ textAlign:"right" }}>
                  <div style={{ display:"inline-flex", gap:6 }}>
                    <button className="btn secondary tiny" onClick={()=>toggleActif(u)}>{u.actif ? "Suspendre" : "Activer"}</button>
                    <button className="btn danger tiny" onClick={()=>removeUser(u)} title="Supprimer"><Icon name="trash-2" size={12} /> Supprimer</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {form && (
        <Modal title={form._new ? "Nouveau compte agent" : "Modifier " + form.nom} onClose={()=>setForm(null)} footer={<>
          <button className="btn secondary" onClick={()=>setForm(null)}>Annuler</button>
          <button className="btn primary" onClick={save}>Créer le compte</button>
        </>}>
          <div className="field"><span>Nom complet</span><input value={form.nom} onChange={e=>setForm({...form, nom:e.target.value})} placeholder="Jean Kalonji" required /></div>
          <div className="field-row">
            <div className="field"><span>Matricule</span><input value={form.matricule} onChange={e=>setForm({...form, matricule:e.target.value})} placeholder="EL-0410" required /></div>
            <div className="field"><span>Email</span><input value={form.email} onChange={e=>setForm({...form, email:e.target.value})} placeholder="j.kalonji@cimko.cd" required /></div>
          </div>
          {form._new && (
            <div className="field">
              <span style={{ color: COLORS.primaire, fontWeight: 700 }}>Mot de passe initial :</span>
              <input value={form.password || ""} onChange={e=>setForm({...form, password: e.target.value})} placeholder="Cimko123" required />
            </div>
          )}
          <div className="field-row">
            <div className="field"><span>Rôle</span>
              <select value={form.role} onChange={e=>setForm({...form, role:e.target.value})}>
                {Object.entries(ROLE_META).map(([k,v]) => <option key={k} value={k}>{v.fr}</option>)}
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
    </div>
  );
}

// =====================================================================
// 3) Module Interventions (OT)
// =====================================================================
function OTModule({ ots, setOts, equipments, users, parts, setParts, showToast }) {
  const [q, setQ] = useState("");
  const [statusF, setStatusF] = useState("all");
  const [typeF, setTypeF] = useState("all");
  const [detail, setDetail] = useState(null);
  const [form, setForm] = useState(null);

  const safeOts = toArr(ots);
  const filtered = useMemo(() => safeOts.filter(o => {
    if (!o) return false;
    const okQ = ((o.number || "") + " " + (o.equipmentTag||"") + " " + (o.equipmentName||"")).toLowerCase().includes(q.toLowerCase());
    const okS = statusF === "all" || o.status === statusF;
    const okT = typeF === "all" || o.type === typeF;
    return okQ && okS && okT;
  }), [safeOts, q, statusF, typeF]);

  function nextStatus(s) { 
    return { cree:"planifie", planifie:"en_cours", en_cours:"attente_pieces", attente_pieces:"termine", termine:"cloture" }[s] || s; 
  }

  async function advance(ot) {
    const ns = nextStatus(ot.status);
    try {
      const updated = await Api.put("/api/ots/" + ot.id, { ...ot, status: ns });
      setOts(safeOts.map(o => o.id === ot.id ? updated : o));
      setDetail(updated);
      showToast("Statut avancé : " + ns);
    } catch (e) { showToast("Erreur : " + e.message, "error"); }
  }

  async function saveRca(ot, rca) {
    try {
      const updated = await Api.put("/api/ots/" + ot.id, { ...ot, rca, status: "termine" });
      setOts(safeOts.map(o => o.id === ot.id ? updated : o));
      setDetail(updated);
      showToast("Rapport d'intervention enregistré !");
    } catch (e) { showToast("Erreur : " + e.message, "error"); }
  }

  async function consumePart(ot, partId, qty) {
    try {
      await Api.post("/api/ots/" + ot.id + "/consume-part", { partId, qty: Number(qty || 1) });
      const safeParts = toArr(parts);
      setParts(safeParts.map(p => p.id === partId ? { ...p, qty: Math.max(0, p.qty - Number(qty || 1)) } : p));
      showToast("Pièce consommée et stock déduit avec succès !");
    } catch (e) {
      alert("Impossible de consommer la pièce : " + e.message);
    }
  }

  async function createOt(data) {
    try {
      const payload = {
        ...data,
        tag: data.tag,
        equipmentTag: data.tag,
        equipmentName: data.equipmentName,
        zoneCode: data.zoneCode || "100",
        dept: data.dept || "electrique",
        createdOn: new Date().toISOString().slice(0, 10),
        tasks: [], partsUsed: [], rca: null
      };
      const o = await Api.post("/api/ots", payload);
      setOts([o, ...safeOts]);
      showToast("OT créé avec succès : " + o.number);
      setForm(null);
    } catch (e) { alert("Erreur lors de la création de l'OT : " + e.message); }
  }

  return (
    <div className="module">
      <div className="module-header">
        <div className="module-title-block">
          <div className="title">Interventions & Ordres de Travail (OT)</div>
          <div className="sub">{safeOts.length} interventions enregistrées</div>
        </div>
        <div className="module-stats">
          <div className="stat"><div className="stat-num">{safeOts.length}</div><div className="stat-label">total</div></div>
          <div className="stat"><div className="stat-num warn">{safeOts.filter(o => o?.status==="cree"||o?.status==="planifie").length}</div><div className="stat-label">à traiter</div></div>
          <div className="stat"><div className="stat-num ok">{safeOts.filter(o => o?.status==="cloture").length}</div><div className="stat-label">clôturés</div></div>
        </div>
      </div>

      <div className="toolbar">
        <div className="search"><Icon name="search" size={14} /><input placeholder="Rechercher un OT ou équipement…" value={q} onChange={e=>setQ(e.target.value)} /></div>
        <div className="filter-pills">
          <button className={`filter-pill ${typeF==="all"?"is-active":""}`} onClick={()=>setTypeF("all")}>Tous types</button>
          <button className={`filter-pill ${typeF==="preventif"?"is-active":""}`} onClick={()=>setTypeF("preventif")}>Préventif</button>
          <button className={`filter-pill ${typeF==="correctif"?"is-active":""}`} onClick={()=>setTypeF("correctif")}>Correctif</button>
          <button className={`filter-pill ${typeF==="urgent"?"is-active":""} danger`} onClick={()=>setTypeF("urgent")}>Urgent</button>
        </div>
        <button className="btn primary" onClick={()=>setForm({ type:"preventif", status:"cree", priority:"normale", description:"" })}>
          <Icon name="plus" size={14} /> Nouvel OT
        </button>
      </div>

      <div className="table-wrap">
        <table>
          <thead><tr><th>OT</th><th>Équipement</th><th>Type</th><th>Priorité</th><th>Statut</th><th>Date</th></tr></thead>
          <tbody>
            {filtered.map(o => (
              <tr key={o.id} className="clickable" onClick={()=>setDetail(o)}>
                <td className="mono" style={{ color: COLORS.primaire, fontWeight: 600 }}>{o.number}</td>
                <td><b>{o.equipmentName}</b><div className="mono" style={{ fontSize: 11, color: COLORS.subtle }}>{o.equipmentTag}</div></td>
                <td><TypeBadge type={o.type} /></td>
                <td><PriorityBadge priority={o.priority} /></td>
                <td><StatusBadge status={o.status} /></td>
                <td className="mono" style={{ fontSize: 12 }}>{o.createdOn}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {detail && <OTDrawer ot={detail} users={toArr(users)} parts={toArr(parts)} onConsumePart={consumePart} onClose={()=>setDetail(null)} onAdvance={()=>advance(detail)} onSaveRca={rca => saveRca(detail, rca)} />}
      {form && <OTCreateModal form={form} equipments={toArr(equipments)} users={toArr(users)} onClose={()=>setForm(null)} onCreate={createOt} />}
    </div>
  );
}

function OTCreateModal({ form, equipments, users, onClose, onCreate }) {
  const [f, setF] = useState(form);
  const [selectedTag, setSelectedTag] = useState("");
  const [techF, setTechF] = useState("");
  const [supF, setSupF] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const safeEquips = toArr(equipments);
  const safeUsers = toArr(users);

  function onSelectEquipment(tag) {
    setSelectedTag(tag);
    const eq = safeEquips.find(e => e.tag === tag);
    if (eq) {
      setF(prev => ({
        ...prev, tag: eq.tag, equipment: eq.tag, equipmentName: eq.name,
        zoneCode: String(eq.zoneId || "100").replace("z", ""), dept: eq.subdept || "electrique"
      }));
    }
  }

  function submit(ev) {
    if (ev) ev.preventDefault();
    if (!selectedTag || !f.equipmentName) {
      setErrorMsg("Veuillez sélectionner un équipement dans la liste.");
      return;
    }
    const technicians = safeUsers.filter(u => u?.role === "technicien" && u?.actif);
    const tech = techF || technicians[0]?.id;
    const sup = supF || "K. Muya";
    onCreate({ ...f, technicianId: tech, superviseur: sup });
  }

  return (
    <Modal title="Créer un Ordre de Travail (OT)" onClose={onClose} footer={<>
      <button className="btn secondary" onClick={onClose}>Annuler</button>
      <button className="btn primary" onClick={submit}>Créer l'OT</button>
    </>}>
      {errorMsg && <div style={{ background: "#FBE9E7", color: "#C0392B", padding: "8px 12px", borderRadius: 6, fontWeight: 600 }}>⚠️ {errorMsg}</div>}
      <div className="field-row">
        <div className="field"><span>Type d'intervention</span>
          <select value={f.type} onChange={e=>setF({...f, type:e.target.value})}>
            <option value="preventif">Préventif (Ronde / Graissage)</option>
            <option value="correctif">Correctif (Panne simple)</option>
            <option value="urgent">Urgent (Arrêt de production)</option>
          </select>
        </div>
        <div className="field"><span>Priorité</span>
          <select value={f.priority} onChange={e=>setF({...f, priority:e.target.value})}>
            <option value="normale">Normale</option><option value="haute">Haute</option><option value="critique">Critique</option>
          </select>
        </div>
      </div>
      <div className="field">
        <span style={{ color: COLORS.primaire, fontWeight: 700 }}>Équipement concerné :</span>
        <select value={selectedTag} onChange={e=>onSelectEquipment(e.target.value)} required>
          <option value="">-- Choisissez une machine dans la liste ({safeEquips.length} disponibles) --</option>
          {safeEquips.map(e => <option key={e.id} value={e.tag}>[{e.tag}] {e.name} (Zone {String(e.zoneId).replace("z","")})</option>)}
        </select>
      </div>
      <div className="field"><span>Description des travaux</span>
        <textarea value={f.description||""} rows={3} onChange={e=>setF({...f, description:e.target.value})} placeholder="Ex: Échauffement palier, contrôle vibratoire..." />
      </div>
      <div className="field-row">
        <div className="field"><span>Technicien assigné</span>
          <select value={techF} onChange={e=>setTechF(e.target.value)}>
            <option value="">Auto (Premier technicien disponible)</option>
            {safeUsers.filter(u=>u?.role==="technicien" && u?.actif).map(u => <option key={u.id} value={u.id}>{u.nom} ({u.matricule})</option>)}
          </select>
        </div>
        <div className="field"><span>Superviseur</span>
          <select value={supF} onChange={e=>setSupF(e.target.value)}>
            <option value="">Auto (Superviseur de zone)</option>
            {safeUsers.filter(u=>u?.role==="superviseur" && u?.actif).map(u => <option key={u.id} value={u.nom}>{u.nom}</option>)}
          </select>
        </div>
      </div>
    </Modal>
  );
}

function OTDrawer({ ot, users, parts, onConsumePart, onClose, onAdvance, onSaveRca }) {
  const [rcaSymptom, setRcaSymptom] = useState(ot.rca?.symptom||"");
  const [rcaCause, setRcaCause] = useState(ot.rca?.cause||"");
  const [rcaRemedy, setRcaRemedy] = useState(ot.rca?.remedy||"");
  const [selectedPart, setSelectedPart] = useState("");
  const [partQty, setPartQty] = useState(1);

  const STEPS = [
    { key:"cree", label:"Créé" }, { key:"planifie", label:"Planifié" },
    { key:"en_cours", label:"En cours" }, { key:"attente_pieces", label:"Attente pièces" },
    { key:"termine", label:"Terminé" }, { key:"cloture", label:"Clôturé" }
  ];
  const idx = STEPS.findIndex(s => s.key === ot.status);
  const safeUsers = toArr(users);
  const safeParts = toArr(parts);
  const tech = safeUsers.find(u => u.id === ot.technicianId);

  return (
    <Drawer eyebrow={`OT · ${ot.number}`} title={ot.equipmentName} subtitle={`${ot.equipmentTag} · créé le ${ot.createdOn}`} onClose={onClose}
      footer={ot.status !== "cloture" && <button className="btn primary" onClick={onAdvance}>Passer à l'étape suivante <Icon name="arrow-right" size={13} /></button>}>
      <div style={{ display:"flex", gap:8, marginBottom:10 }}>
        <TypeBadge type={ot.type} /><PriorityBadge priority={ot.priority} /><StatusBadge status={ot.status} />
      </div>
      <p style={{ margin: "10px 0" }}>{ot.description || "Aucune description renseignée."}</p>
      <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10, margin:"14px 0" }}>
        <div><div style={{ fontSize:10, color:"#93A2AF" }}>Technicien</div><b>{tech?.nom || "Non assigné"}</b></div>
        <div><div style={{ fontSize:10, color:"#93A2AF" }}>Superviseur</div><b>{ot.superviseur || "—"}</b></div>
      </div>

      <div className="stepper">
        {STEPS.map((s, i) => (
          <div key={s.key} className={`step ${i<idx?"done":""} ${i===idx?"current":""}`}>
            <div className="step-dot">{i<idx?<Icon name="check" size={12}/>:i+1}</div>
            <div style={{ fontSize:9.5, color:"#5B6B7A" }}>{s.label}</div>
          </div>
        ))}
      </div>

      <div style={{ background: "#F8FBFC", border: "1px solid #E3E8EC", borderRadius: 8, padding: 12, margin: "16px 0" }}>
        <div style={{ fontWeight: 700, fontSize: 12.5, color: COLORS.primaire, marginBottom: 8, display: "flex", alignItems: "center", gap: 6 }}>
          <Icon name="boxes" size={14} /> Consommer une pièce du stock pour cette intervention :
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <select value={selectedPart} onChange={e=>setSelectedPart(e.target.value)} style={{ flex: 1, padding: 7, borderRadius: 6, border: "1px solid #D3DBE1" }}>
            <option value="">-- Choisir une pièce en stock --</option>
            {safeParts.map(p => <option key={p.id} value={p.id}>{p.ref} - {p.name} (Dispo: {p.qty})</option>)}
          </select>
          <input type="number" min="1" value={partQty} onChange={e=>setPartQty(e.target.value)} style={{ width: 60, padding: 7, borderRadius: 6, border: "1px solid #D3DBE1" }} />
          <button className="btn primary tiny" onClick={()=>{ if (selectedPart) onConsumePart(ot, selectedPart, partQty); }}>Déduire</button>
        </div>
      </div>

      <div style={{ paddingTop:14, borderTop:"1px solid #EEF2F4" }}>
        <div style={{ fontWeight: 700, marginBottom: 8 }}>Rapport d'intervention (Clôture technique) :</div>
        <div className="field"><span>Symptôme observé</span><textarea value={rcaSymptom} rows={2} onChange={e=>setRcaSymptom(e.target.value)} placeholder="Ex: Bruit anormal au niveau du roulement" /></div>
        <div className="field"><span>Cause identifiée</span><textarea value={rcaCause} rows={2} onChange={e=>setRcaCause(e.target.value)} placeholder="Ex: Défaut de lubrification" /></div>
        <div className="field"><span>Remède appliqué</span><textarea value={rcaRemedy} rows={2} onChange={e=>setRcaRemedy(e.target.value)} placeholder="Ex: Remplacement roulement et graissage" /></div>
        <button className="btn primary" style={{ marginTop: 10 }} onClick={()=>onSaveRca({ symptom:rcaSymptom, cause:rcaCause, remedy:rcaRemedy })}><Icon name="save" size={13} /> Valider le rapport technique</button>
      </div>
    </Drawer>
  );
}

// =====================================================================
// 4) Module Planning
// =====================================================================
function PlanningModule({ ots, setOts, equipments, showToast }) {
  const today = new Date();
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth());
  const [form, setForm] = useState(null);
  const [detail, setDetail] = useState(null);

  const months = ["Janvier","Février","Mars","Avril","Mai","Juin","Juillet","Août","Septembre","Octobre","Novembre","Décembre"];
  const weekdays = ["Lun","Mar","Mer","Jeu","Ven","Sam","Dim"];
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstDay = (new Date(year, month, 1).getDay() + 6) % 7;

  const safeOts = toArr(ots);
  const monthTasks = useMemo(() => safeOts.filter(o => {
    if (!o?.createdOn) return false;
    const d = new Date(o.createdOn);
    return d.getFullYear() === year && d.getMonth() === month && o.type === "preventif";
  }), [safeOts, year, month]);

  const byDay = useMemo(() => {
    const m = {};
    monthTasks.forEach(t => { const day = new Date(t.createdOn).getDate(); (m[day] = m[day] || []).push(t); });
    return m;
  }, [monthTasks]);

  const allCells = [];
  for (let i = 0; i < firstDay; i++) allCells.push(null);
  for (let d = 1; d <= daysInMonth; d++) allCells.push(d);

  async function createTask(data) {
    try {
      const o = await Api.post("/api/ots", {
        ...data, type: "preventif", status: "planifie", priority: "normale",
        dept: "electrique", zoneCode: data.zoneCode || "100",
        createdOn: data.date, tasks: [], partsUsed: [], rca: null
      });
      setOts([o, ...safeOts]);
      showToast("Tâche planifiée avec succès !");
      setForm(null);
    } catch (e) { alert("Erreur : " + e.message); }
  }

  return (
    <div className="module">
      <div className="module-header">
        <div className="module-title-block"><div className="title">Planning & Calendrier Préventif</div><div className="sub">{months[month]} {year}</div></div>
        <div className="module-stats"><div className="stat"><div className="stat-num">{monthTasks.length}</div><div className="stat-label">tâches prévues</div></div></div>
      </div>

      <div className="toolbar">
        <div style={{ display: "flex", gap: 8, alignItems: "center", background: "white", padding: 4, borderRadius: 8, border: "1px solid #E3E8EC" }}>
          <button className="icon-btn" onClick={()=>setMonth(m => m === 0 ? 11 : m - 1)}><Icon name="chevron-left" /></button>
          <b>{months[month]} {year}</b>
          <button className="icon-btn" onClick={()=>setMonth(m => m === 11 ? 0 : m + 1)}><Icon name="chevron-right" /></button>
        </div>
        <button className="btn primary" onClick={()=>setForm({ date: new Date().toISOString().slice(0,10), type: "graissage" })}>
          <Icon name="plus" size={14} /> Planifier une intervention préventive
        </button>
      </div>

      <div className="calendar">
        <div className="calendar-head">{weekdays.map(w => <div key={w}>{w}</div>)}</div>
        <div className="calendar-grid">
          {allCells.map((d, i) => {
            if (!d) return <div key={"e"+i} className="calendar-cell" style={{ background:"#FAFBFC" }} />;
            const dayTasks = byDay[d] || [];
            return (
              <div key={d} className="calendar-cell">
                <div style={{ fontSize: 11, fontWeight: 700, color: COLORS.muted }}>{d}</div>
                {dayTasks.map(t => (
                  <button key={t.id} className="cal-chip" onClick={()=>setDetail(t)}>
                    {t.equipmentTag}
                  </button>
                ))}
              </div>
            );
          })}
        </div>
      </div>

      {form && <PlanTaskModal form={form} equipments={toArr(equipments)} onClose={()=>setForm(null)} onCreate={createTask} />}
      {detail && (
        <Drawer eyebrow="Intervention Planifiée" title={detail.equipmentName} subtitle={detail.equipmentTag} onClose={()=>setDetail(null)}>
          <div style={{ marginTop: 10 }}>Date prévue : <b>{detail.createdOn}</b></div>
          <div style={{ marginTop: 10 }}>Description : {detail.description || "Entretien préventif périodique."}</div>
        </Drawer>
      )}
    </div>
  );
}

function PlanTaskModal({ form, equipments, onClose, onCreate }) {
  const [f, setF] = useState(form);
  const [selectedTag, setSelectedTag] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const safeEquips = toArr(equipments);

  function onSelectEquipment(tag) {
    setSelectedTag(tag);
    const eq = safeEquips.find(e => e.tag === tag);
    if (eq) {
      setF(prev => ({
        ...prev, tag: eq.tag, equipment: eq.tag, equipmentName: eq.name,
        zoneCode: String(eq.zoneId || "100").replace("z", ""), dept: eq.subdept || "electrique"
      }));
    }
  }

  function submit(ev) {
    if (ev) ev.preventDefault();
    if (!selectedTag || !f.equipmentName) {
      setErrorMsg("Veuillez choisir un équipement dans la liste.");
      return;
    }
    onCreate(f);
  }

  return (
    <Modal title="Planifier une maintenance préventive" onClose={onClose} footer={<>
      <button className="btn secondary" onClick={onClose}>Annuler</button>
      <button className="btn primary" onClick={submit}>Ajouter au planning</button>
    </>}>
      {errorMsg && <div style={{ background: "#FBE9E7", color: "#C0392B", padding: "8px 12px", borderRadius: 6, fontWeight: 600 }}>⚠️ {errorMsg}</div>}
      <div className="field">
        <span style={{ color: COLORS.primaire, fontWeight: 700 }}>Équipement à entretenir :</span>
        <select value={selectedTag} onChange={e=>onSelectEquipment(e.target.value)} required>
          <option value="">-- Choisissez la machine ({safeEquips.length} disponibles) --</option>
          {safeEquips.map(e => <option key={e.id} value={e.tag}>[{e.tag}] {e.name}</option>)}
        </select>
      </div>
      <div className="field"><span>Type de maintenance</span>
        <select value={f.type} onChange={e=>setF({...f, type:e.target.value})}>
          <option value="graissage">Graissage périodique</option>
          <option value="inspection">Inspection visuelle</option>
          <option value="vibration">Contrôle vibratoire</option>
          <option value="thermique">Analyse thermographique</option>
        </select>
      </div>
      <div className="field"><span>Date de réalisation prévue</span>
        <input type="date" value={f.date} onChange={e=>setF({...f, date:e.target.value})} required />
      </div>
      <div className="field"><span>Instructions pour l'équipe</span>
        <textarea rows={2} value={f.description||""} onChange={e=>setF({...f, description:e.target.value})} placeholder="Points de contrôle particuliers..." />
      </div>
    </Modal>
  );
}

// =====================================================================
// 5) Module Stock
// =====================================================================
function StockModule({ parts, setParts, showToast }) {
  const [q, setQ] = useState("");
  const [detail, setDetail] = useState(null);
  const [form, setForm] = useState(null);
  const [moveForm, setMoveForm] = useState(null);

  const safeParts = toArr(parts);
  const filtered = safeParts.filter(p => p && ((p.ref || "") + " " + (p.name || "")).toLowerCase().includes(q.toLowerCase()));
  const lowStockCount = safeParts.filter(p => p && p.qty <= p.threshold).length;

  async function createPart() {
    if (!form.ref || !form.name) return alert("La référence et la désignation sont obligatoires.");
    try {
      const p = await Api.post("/api/parts", { ...form, qty: Number(form.qty || 0), price: Number(form.price || 0) });
      setParts([...safeParts, p]);
      showToast("Nouvelle pièce enregistrée au stock !");
      setForm(null);
    } catch (e) { alert("Erreur : " + e.message); }
  }

  async function registerMovement(part, type, qty, reason) {
    if (Number(qty) <= 0) return alert("Quantité invalide.");
    if (type === "sortie" && Number(qty) > part.qty) return alert(`Stock insuffisant (${part.qty} disponibles).`);
    try {
      const updated = await Api.post("/api/parts/" + part.id + "/movement", { type, qty: Number(qty), reason });
      setParts(safeParts.map(x => x.id === updated.id ? { ...x, qty: updated.qty } : x));
      setDetail({ ...part, qty: updated.qty });
      showToast("Mouvement de stock enregistré avec succès !");
      setMoveForm(null);
    } catch (e) { alert("Erreur : " + e.message); }
  }

  return (
    <div className="module">
      <div className="module-header">
        <div className="module-title-block"><div className="title">Stock & Magasin Pièces de Rechange</div><div className="sub">{safeParts.length} références gérées</div></div>
        <div className="module-stats">
          <div className="stat"><div className="stat-num">{safeParts.length}</div><div className="stat-label">articles</div></div>
          <div className="stat"><div className="stat-num warn">{lowStockCount}</div><div className="stat-label">en alerte stock bas</div></div>
        </div>
      </div>

      <div className="toolbar">
        <div className="search"><Icon name="search" size={14} /><input placeholder="Rechercher une référence ou pièce…" value={q} onChange={e=>setQ(e.target.value)} /></div>
        <button className="btn primary" onClick={()=>setForm({ ref:"", name:"", category:"roulements", zone:"100", qty: 5, threshold: 3, supplier:"SKF DRC", price: 150 })}>
          <Icon name="plus" size={14} /> Nouvel article magasin
        </button>
      </div>

      <div className="table-wrap">
        <table>
          <thead><tr><th>Réf</th><th>Désignation</th><th>Zone</th><th>Quantité</th><th>Seuil d'alerte</th><th>Prix unitaire</th></tr></thead>
          <tbody>
            {filtered.map(p => {
              const isLow = p.qty <= p.threshold;
              return (
                <tr key={p.id} className="clickable" onClick={()=>setDetail(p)}>
                  <td className="mono" style={{ color: COLORS.primaire, fontWeight: 600 }}>{p.ref}</td>
                  <td>{p.name}</td>
                  <td>Zone {p.zone}</td>
                  <td style={{ fontWeight: 700, color: isLow ? COLORS.danger : COLORS.ok }}>
                    {p.qty} {isLow && <span className="badge danger" style={{ marginLeft: 6 }}>Stock Bas</span>}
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
        <Drawer eyebrow="Fiche Stock Article" title={detail.name} subtitle={detail.ref} onClose={()=>setDetail(null)}
          footer={<button className="btn primary" onClick={()=>setMoveForm({ type: "entree", qty: 1, reason: "Réapprovisionnement" })}><Icon name="arrow-down-circle" size={13} /> Entrée / Sortie Magasin</button>}>
          <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:12 }}>
            <div><div style={{ fontSize:10, color:"#93A2AF" }}>Quantité actuelle</div><b style={{ fontSize: 20, color: detail.qty<=detail.threshold?COLORS.danger:COLORS.ok }}>{detail.qty}</b></div>
            <div><div style={{ fontSize:10, color:"#93A2AF" }}>Seuil minimum</div><b>{detail.threshold}</b></div>
            <div><div style={{ fontSize:10, color:"#93A2AF" }}>Fournisseur</div><b>{detail.supplier || "Magasin CIMKO"}</b></div>
            <div><div style={{ fontSize:10, color:"#93A2AF" }}>Prix unitaire</div><b className="mono">${detail.price}</b></div>
          </div>
        </Drawer>
      )}

      {form && (
        <Modal title="Nouvel article en stock" onClose={()=>setForm(null)} footer={<>
          <button className="btn secondary" onClick={()=>setForm(null)}>Annuler</button>
          <button className="btn primary" onClick={createPart}>Créer l'article</button>
        </>}>
          <div className="field"><span>Référence constructeur</span><input value={form.ref} onChange={e=>setForm({...form, ref:e.target.value})} placeholder="SKF-6318" required /></div>
          <div className="field"><span>Désignation de la pièce</span><input value={form.name} onChange={e=>setForm({...form, name:e.target.value})} placeholder="Roulement à billes" required /></div>
          <div className="field-row">
            <div className="field"><span>Quantité initiale</span><input type="number" value={form.qty} onChange={e=>setForm({...form, qty:e.target.value})} /></div>
            <div className="field"><span>Seuil d'alerte</span><input type="number" value={form.threshold} onChange={e=>setForm({...form, threshold:e.target.value})} /></div>
          </div>
          <div className="field-row">
            <div className="field"><span>Prix unitaire ($)</span><input type="number" value={form.price} onChange={e=>setForm({...form, price:e.target.value})} /></div>
            <div className="field"><span>Fournisseur</span><input value={form.supplier} onChange={e=>setForm({...form, supplier:e.target.value})} /></div>
          </div>
        </Modal>
      )}

      {moveForm && (
        <Modal title="Mouvement de Stock Magasin" onClose={()=>setMoveForm(null)} footer={<>
          <button className="btn secondary" onClick={()=>setMoveForm(null)}>Annuler</button>
          <button className="btn primary" onClick={()=>registerMovement(detail, moveForm.type, moveForm.qty, moveForm.reason)}>Valider le mouvement</button>
        </>}>
          <div className="field"><span>Type de mouvement</span>
            <select value={moveForm.type} onChange={e=>setMoveForm({...moveForm, type:e.target.value})}>
              <option value="entree">Entrée Magasin (Livraison / Retour)</option>
              <option value="sortie">Sortie Magasin (Utilisation sur machine)</option>
            </select>
          </div>
          <div className="field"><span>Quantité</span>
            <input type="number" min="1" value={moveForm.qty} onChange={e=>setMoveForm({...moveForm, qty:e.target.value})} required />
          </div>
          <div className="field"><span>Motif ou N° OT concerné</span>
            <input value={moveForm.reason} onChange={e=>setMoveForm({...moveForm, reason:e.target.value})} placeholder="Ex: Réparation concasseur" required />
          </div>
        </Modal>
      )}
    </div>
  );
}

// =====================================================================
// 6) Module Prestataires
// =====================================================================
function ProvidersModule({ ots, showToast }) {
  const [providers, setProviders] = useState([]);
  const [q, setQ] = useState("");
  const [detail, setDetail] = useState(null);
  const [form, setForm] = useState(null);
  const [selectedOtToLink, setSelectedOtToLink] = useState("");

  useEffect(() => {
    Api.get("/api/providers").then(res => setProviders(toArr(res, "providers"))).catch(()=>{});
  }, []);

  const safeProviders = toArr(providers);
  const filtered = safeProviders.filter(p => p && (p.name || "").toLowerCase().includes(q.toLowerCase()));

  async function create(p) {
    if (!p.name) return alert("Le nom du prestataire est obligatoire.");
    try {
      const np = await Api.post("/api/providers", p);
      setProviders([...safeProviders, np]);
      showToast("Sous-traitant enregistré !");
      setForm(null);
    } catch(e) { alert("Erreur : " + e.message); }
  }

  async function linkOt(otNumber) {
    if (!otNumber) return;
    try {
      const updated = await Api.post("/api/providers/" + detail.id + "/link-ot", { otNumber });
      setProviders(safeProviders.map(p => p.id === detail.id ? updated : p));
      setDetail(updated);
      showToast("OT rattaché au contrat avec succès !");
      setSelectedOtToLink("");
    } catch(e) { alert("Erreur : " + e.message); }
  }

  return (
    <div className="module">
      <div className="module-header">
        <div className="module-title-block"><div className="title">Prestataires & Sous-Traitants Extérieurs</div><div className="sub">Suivi des contrats et des OTs délégués</div></div>
        <div className="module-stats"><div className="stat"><div className="stat-num ok">{safeProviders.filter(p=>p?.contractStatus==="actif").length}</div><div className="stat-label">contrats actifs</div></div></div>
      </div>

      <div className="toolbar">
        <div className="search"><Icon name="search" size={14} /><input placeholder="Rechercher un prestataire…" value={q} onChange={e=>setQ(e.target.value)} /></div>
        <button className="btn primary" onClick={()=>setForm({ name:"", specialty:"electrique", phone:"+243 ", email:"", contractStatus:"actif", contractAmount:"25 000 USD" })}>
          <Icon name="plus" size={14} /> Nouveau prestataire
        </button>
      </div>

      <div className="card-list">
        {filtered.map(p => (
          <div key={p.id} className="zone-card" onClick={()=>setDetail(p)}>
            <div style={{ fontWeight: 700, fontSize: 15, color: COLORS.primaire }}>{p.name}</div>
            <div style={{ fontSize: 12, color: COLORS.muted }}>Spécialité : {p.specialty}</div>
            <div style={{ marginTop: 8, display:"flex", justifyContent:"space-between", alignItems:"center" }}>
              <span className="badge ok">{p.contractStatus}</span>
              <span style={{ fontSize: 11, color: COLORS.subtle }}>{(p.linkedOts||[]).length} OT(s) liés</span>
            </div>
          </div>
        ))}
      </div>

      {detail && (
        <Drawer eyebrow="Fiche Contrat Prestataire" title={detail.name} subtitle={detail.specialty} onClose={()=>setDetail(null)}>
          <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10, marginBottom:16 }}>
            <div><div style={{ fontSize:10, color:"#93A2AF" }}>Téléphone</div><b>{detail.phone}</b></div>
            <div><div style={{ fontSize:10, color:"#93A2AF" }}>Email</div><b>{detail.email}</b></div>
            <div><div style={{ fontSize:10, color:"#93A2AF" }}>Montant contrat</div><b className="mono">{detail.contractAmount}</b></div>
            <div><div style={{ fontSize:10, color:"#93A2AF" }}>Statut</div><span className="badge ok">{detail.contractStatus}</span></div>
          </div>

          <div style={{ borderTop:"1px solid #EEF2F4", paddingTop:12 }}>
            <div style={{ fontWeight:700, fontSize:12.5, color:COLORS.primaire, marginBottom:8 }}>OTs délégués à ce prestataire :</div>
            {(detail.linkedOts||[]).length === 0 ? <div style={{ fontSize:12, color:"#93A2AF", fontStyle:"italic" }}>Aucun OT lié pour l'instant.</div> :
              <div style={{ display:"flex", flexDirection:"column", gap:6 }}>
                {detail.linkedOts.map(o => <div key={o} className="mono" style={{ background:"#E4F5FB", padding:6, borderRadius:6 }}>{o}</div>)}
              </div>
            }

            <div style={{ marginTop:14, display:"flex", gap:6 }}>
              <select value={selectedOtToLink} onChange={e=>setSelectedOtToLink(e.target.value)} style={{ flex:1, padding:7, borderRadius:6, border:"1px solid #D3DBE1" }}>
                <option value="">-- Choisir un OT à rattacher à ce prestataire --</option>
                {toArr(ots).map(o => <option key={o.id} value={o.number}>{o.number} - {o.equipmentName}</option>)}
              </select>
              <button className="btn primary tiny" onClick={()=>linkOt(selectedOtToLink)}><Icon name="link" size={13} /> Lier</button>
            </div>
          </div>
        </Drawer>
      )}

      {form && (
        <Modal title="Nouveau contrat prestataire" onClose={()=>setForm(null)} footer={<>
          <button className="btn secondary" onClick={()=>setForm(null)}>Annuler</button>
          <button className="btn primary" onClick={()=>create(form)}>Enregistrer</button>
        </>}>
          <div className="field"><span>Nom de l'entreprise</span><input value={form.name} onChange={e=>setForm({...form, name:e.target.value})} placeholder="ABB DRC" required /></div>
          <div className="field"><span>Spécialité</span>
            <select value={form.specialty} onChange={e=>setForm({...form, specialty:e.target.value})}>
              <option value="electrique">Électrique & Haute Tension</option>
              <option value="mecanique">Mécanique lourde</option>
              <option value="levage">Levage & manutention</option>
              <option value="genie_civil">Génie civil usine</option>
            </select>
          </div>
          <div className="field-row">
            <div className="field"><span>Téléphone</span><input value={form.phone} onChange={e=>setForm({...form, phone:e.target.value})} /></div>
            <div className="field"><span>Montant contrat</span><input value={form.contractAmount} onChange={e=>setForm({...form, contractAmount:e.target.value})} /></div>
          </div>
        </Modal>
      )}
    </div>
  );
}

// =====================================================================
// 7) Module Rapports
// =====================================================================
function ReportsModule({ ots }) {
  const safeOts = toArr(ots);
  const reports = safeOts.filter(ot => ot?.rca);
  const [detail, setDetail] = useState(null);

  return (
    <div className="module">
      <div className="module-header">
        <div className="module-title-block"><div className="title">Rapports d'Intervention & RCA</div><div className="sub">{reports.length} rapports techniques clôturés</div></div>
      </div>
      <div className="table-wrap" style={{ marginTop: 16 }}>
        <table>
          <thead><tr><th>OT</th><th>Équipement</th><th>Symptôme</th><th>Cause identifiée</th><th>Remède appliqué</th></tr></thead>
          <tbody>
            {reports.map(r => (
              <tr key={r.id} className="clickable" onClick={()=>setDetail(r)}>
                <td className="mono" style={{ fontWeight: 600, color: COLORS.primaire }}>{r.number}</td>
                <td><b>{r.equipmentName}</b></td>
                <td>{r.rca?.symptom || "—"}</td>
                <td>{r.rca?.cause || "—"}</td>
                <td>{r.rca?.remedy || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {reports.length === 0 && <div style={{ padding: 20, textAlign: "center", color: "#93A2AF" }}>Aucun rapport validé pour le moment. Remplissez le rapport d'un OT pour le voir ici.</div>}
      </div>

      {detail && (
        <Drawer eyebrow="Rapport d'intervention validé" title={detail.equipmentName} subtitle={detail.number} onClose={()=>setDetail(null)}>
          <div style={{ background: "#F8FBFC", padding: 14, borderRadius: 8 }}>
            <div><b>Symptôme :</b> {detail.rca?.symptom}</div>
            <div style={{ margin: "8px 0" }}><b>Cause racine :</b> {detail.rca?.cause}</div>
            <div><b>Remède :</b> {detail.rca?.remedy}</div>
          </div>
        </Drawer>
      )}
    </div>
  );
}

// =====================================================================
// 8) Module Historique
// =====================================================================
function HistoryModule({ equipments, ots }) {
  const [q, setQ] = useState("");
  const [detail, setDetail] = useState(null);

  const safeEquips = toArr(equipments);
  const safeOts = toArr(ots);

  const meta = safeEquips.map(e => {
    const entries = safeOts.filter(o => o && (o.equipmentTag === e.tag || o.tag === e.tag));
    const urgentCount = entries.filter(o => o && (o.type === "urgent" || o.type === "correctif")).length;
    return { ...e, entries, isRecurring: urgentCount >= 3 };
  });

  const filtered = meta.filter(e => (e.tag + " " + e.name).toLowerCase().includes(q.toLowerCase()));

  return (
    <div className="module">
      <div className="module-header">
        <div className="module-title-block"><div className="title">Historique & Timeline Machines</div><div className="sub">Suivi de la fiabilité par machine</div></div>
        <div className="module-stats"><div className="stat"><div className="stat-num warn">{meta.filter(m=>m.isRecurring).length}</div><div className="stat-label">machines récurrentes</div></div></div>
      </div>

      <div className="toolbar">
        <div className="search"><Icon name="search" size={14} /><input placeholder="Rechercher par tag ou machine…" value={q} onChange={e=>setQ(e.target.value)} /></div>
      </div>

      <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
        {filtered.map(eq => (
          <div key={eq.id} style={{ background:"white", border:"1px solid #E3E8EC", borderLeft:`4px solid ${eq.isRecurring?COLORS.danger:COLORS.primaire}`, borderRadius:10, padding:"12px 16px", cursor:"pointer" }} onClick={()=>setDetail(eq)}>
            <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center" }}>
              <div><b>{eq.name}</b> <span className="mono" style={{ color:COLORS.subtle }}>({eq.tag})</span></div>
              {eq.isRecurring && <span className="badge danger">⚠️ Alerte Récurrente (≥ 3 pannes)</span>}
            </div>
            <div style={{ fontSize:12, color:COLORS.muted, marginTop:4 }}>{eq.entries.length} intervention(s) enregistrée(s)</div>
          </div>
        ))}
      </div>

      {detail && (
        <Drawer eyebrow="Historique des travaux" title={detail.name} subtitle={detail.tag} onClose={()=>setDetail(null)}>
          <div style={{ display:"flex", flexDirection:"column", gap:10, marginTop:10 }}>
            {detail.entries.length === 0 ? <div style={{ padding: 20, textAlign: "center", color: "#93A2AF" }}>Aucune intervention sur cette machine.</div> :
              detail.entries.map(e => (
                <div key={e.id} style={{ background:"#F8FBFC", padding:10, borderRadius:8, borderLeft:`3px solid ${e.type==="urgent"?COLORS.danger:COLORS.primaire}` }}>
                  <div style={{ display:"flex", justifyContent:"space-between" }}>
                    <b>{e.number}</b> <span className="mono" style={{ fontSize:11 }}>{e.createdOn}</span>
                  </div>
                  <div style={{ fontSize:12.5, margin:"4px 0" }}>{e.description || "Entretien."}</div>
                  <StatusBadge status={e.status} />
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
function RecommendationsModule({ ots, onPlanOtFromReco }) {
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
        count,
        title: `${count} pannes récentes sur cet équipement`,
        desc: "Cet équipement dépasse le seuil de tolérance. Une révision complète est recommandée."
      };
    });
  }, [safeOts]);

  return (
    <div className="module">
      <div className="module-header">
        <div className="module-title-block"><div className="title">Recommandations & Fiabilité</div><div className="sub">Détection automatique des pannes récurrentes</div></div>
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
              <Icon name="calendar-plus" size={13} /> Créer l'OT de révision
            </button>
          </div>
        ))}
        {autoRecos.length === 0 && <div style={{ padding: 20, textAlign: "center", color: "#93A2AF" }}>Aucune alerte de panne récurrente actuellement. L'usine tourne bien !</div>}
      </div>
    </div>
  );
}

// =====================================================================
// 10) Module Carte de l'Usine CIMKO
// =====================================================================
function MapModule({ equipments, ots }) {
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
      <div className="module-header"><div className="module-title-block"><div className="title">Carte & Localisation des Lignes de Production</div><div className="sub">Cimenterie Kongo · Songololo</div></div></div>
      
      {/* Vitrine Logistique Usine */}
      <div style={{ background: "white", borderRadius: 14, border: "1px solid #E3E8EC", padding: 18, margin: "16px 0", display: "flex", gap: 20, alignItems: "center", flexWrap: "wrap" }}>
        <img 
          src="/assets/usine.jpg" 
          alt="Flotte CIMKO" 
          style={{ width: 220, height: 120, objectFit: "cover", borderRadius: 10 }}
          onError={(e) => { e.target.src = "/usine.jpg"; }}
        />
        <div style={{ flex: 1, minWidth: 240 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: COLORS.primaire, textTransform: "uppercase" }}>Flotte Logistique & Expédition Vrac</div>
          <div style={{ fontSize: 16, fontWeight: 800, color: "#0E3A5C", margin: "4px 0" }}>Citerne de transport CIMKO — To tonga Congo</div>
          <div style={{ fontSize: 12.5, color: COLORS.muted }}>
            Zone 600 : Ensachage et expédition vrac vers Kinshasa et le Kongo Central. Suivi préventif régulier des ponts-bascules et compresseurs de dépotage.
          </div>
        </div>
      </div>

      <div className="map-flow" style={{ marginTop: 10 }}>
        {ZONES.map((z, i) => {
          const zoneEquips = safeEquips.filter(e => String(e.zoneId).replace("z","") === z.code);
          const hasAlert = zoneEquips.some(e => safeOts.some(o => (o.equipmentTag===e.tag||o.tag===e.tag) && o.type==="urgent" && o.status!=="cloture"));
          return (
            <React.Fragment key={z.code}>
              <div className={`flow-box ${hasAlert ? "alert" : ""}`} onClick={()=>setSelected({ ...z, list: zoneEquips })}>
                <div className="mono" style={{ fontSize: 11, color: COLORS.subtle }}>Zone {z.code}</div>
                <div style={{ fontWeight: 700, fontSize: 13, margin: "4px 0" }}>{z.name}</div>
                <div style={{ fontSize: 11, color: COLORS.muted }}>{zoneEquips.length} machine(s)</div>
                {hasAlert && <span className="badge danger" style={{ marginTop: 4 }}>Urgence active</span>}
              </div>
              {i < ZONES.length - 1 && <Icon name="chevron-right" size={18} style={{ color: "#93A2AF" }} />}
            </React.Fragment>
          );
        })}
      </div>

      {selected && (
        <Drawer eyebrow={`Zone ${selected.code}`} title={selected.name} onClose={()=>setSelected(null)}>
          <div style={{ display:"flex", flexDirection:"column", gap:6, marginTop:10 }}>
            {selected.list.map(e => (
              <div key={e.id} style={{ background:"#F8FBFC", padding:"8px 12px", borderRadius:6, display:"flex", justifyContent:"space-between" }}>
                <div><b>{e.name}</b> <div className="mono" style={{ fontSize:11, color:COLORS.subtle }}>{e.tag}</div></div>
                <span className="badge muted">{e.criticality}</span>
              </div>
            ))}
          </div>
        </Drawer>
      )}
    </div>
  );
}

// =====================================================================
// 11) Module Dashboard (avec bannière usine et sac de ciment CIMKO)
// =====================================================================
function DashboardModule({ ots, equipments }) {
  const safeOts = toArr(ots);
  const totalOt = safeOts.length;
  const preventif = safeOts.filter(o => o?.type === "preventif").length;
  const correctif = safeOts.filter(o => o?.type === "correctif").length;
  const urgent = safeOts.filter(o => o?.type === "urgent").length;

  const mtbf = preventif > 0 ? Math.round(700 / (correctif + urgent || 1)) : 420;
  const availability = totalOt > 0 ? (97.8 - (urgent * 0.4)).toFixed(1) : 97.8;
  const failureRate = totalOt > 0 ? (((urgent + correctif) / totalOt) * 100).toFixed(1) : 4.2;

  const months = ["Mars","Avril","Mai","Juin","Juil","Août"];
  const trendData = months.map((m, i) => ({ m, mtbf: 380 + i*15, mttr: +(4.8 - i*0.2).toFixed(1) }));
  const paretoData = [
    { cause:"Défaut alignement moteur", count: 14 },
    { cause:"Usure roulements", count: 11 },
    { cause:"Surchauffe moteur", count: 7 },
    { cause:"Défaut câblage", count: 5 },
  ];
  let cum = 0;
  const paretoCum = paretoData.map(p => { cum += p.count; return { ...p, cumPct: Math.round((cum / 37) * 100) }; });

  return (
    <div className="module">
      <div style={{ background: "white", border: "1px solid " + COLORS.border, borderRadius: 14, overflow: "hidden", marginBottom: 20, display: "grid", gridTemplateColumns: "1.6fr 1fr", alignItems: "stretch" }}>
        <div style={{ padding: "20px 24px", display: "flex", flexDirection: "column", justifyContent: "center" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
            <span className="badge info" style={{ textTransform: "uppercase", letterSpacing: "0.05em" }}>Usine de Songololo</span>
            <span style={{ fontSize: 11, color: COLORS.muted, fontWeight: 600 }}>CIMKO · « To tonga Congo »</span>
          </div>
          <div style={{ fontFamily: 'Barlow', fontSize: 22, fontWeight: 800, color: '#0E3A5C', lineHeight: 1.2 }}>
            Supervision de Maintenance Industrielle
          </div>
          <p style={{ color: COLORS.muted, fontSize: 12.5, margin: "6px 0 12px" }}>
            Production de clinker et ciment CEM II 32,5 R. Suivi de disponibilité et interventions en temps réel.
          </p>
          <div style={{ display: "flex", gap: 16, alignItems: "center" }}>
            <div><span style={{ fontSize: 18, fontWeight: 800, color: COLORS.ok }}>{availability}%</span> <span style={{ fontSize: 11, color: COLORS.muted }}>Disponibilité</span></div>
            <div style={{ width: 1, height: 24, background: "#E3E8EC" }} />
            <div><span style={{ fontSize: 18, fontWeight: 800, color: COLORS.primaire }}>{totalOt}</span> <span style={{ fontSize: 11, color: COLORS.muted }}>OTs Actifs</span></div>
          </div>
        </div>
        <div style={{ position: "relative", minHeight: 160 }}>
          <img 
            src="/assets/usine.jpg" 
            alt="Usine CIMKO" 
            style={{ width: "100%", height: "100%", objectFit: "cover" }}
            onError={(e) => { e.target.src = "/usine.jpg"; }}
          />
          <img 
            src="/assets/ciment.jpg" 
            alt="Ciment CIMKO" 
            style={{ position: "absolute", bottom: 10, right: 10, height: 75, borderRadius: 6, border: "2px solid white", boxShadow: "0 4px 12px rgba(0,0,0,0.25)" }}
            onError={(e) => { e.target.src = "/ciment.jpg"; }}
          />
        </div>
      </div>

      <div className="kpi-grid">
        <KPI icon="activity" label="MTBF moyen" value={mtbf} unit="h" />
        <KPI icon="clock" label="MTTR moyen" value={3.8} unit="h" />
        <KPI icon="shield-check" label="Disponibilité usine" value={availability} unit="%" />
        <KPI icon="alert-triangle" label="Taux de panne" value={failureRate} unit="%" />
      </div>

      <div className="chart-grid-2">
        <div className="chart-card">
          <div className="chart-title">Évolution MTBF / MTTR</div>
          <ResponsiveContainer width="100%" height={240}>
            <LineChart data={trendData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="m" />
              <YAxis />
              <Tooltip />
              <Legend />
              <Line type="monotone" dataKey="mtbf" name="MTBF (h)" stroke={COLORS.primaire} strokeWidth={2.5} />
              <Line type="monotone" dataKey="mttr" name="MTTR (h)" stroke={COLORS.warn} strokeWidth={2.5} />
            </LineChart>
          </ResponsiveContainer>
        </div>

        <div className="chart-card">
          <div className="chart-title">Répartition des OTs</div>
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={[{ name: "Préventif", total: preventif }, { name: "Correctif", total: correctif }, { name: "Urgent", total: urgent }]}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="name" />
              <YAxis />
              <Tooltip />
              <Bar dataKey="total" fill="#175582" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="chart-card" style={{ gridColumn: "1/-1" }}>
          <div className="chart-title">Pareto des causes de panne (Règle 80/20)</div>
          <ResponsiveContainer width="100%" height={260}>
            <ComposedChart data={paretoCum}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="cause" />
              <YAxis yAxisId="left" />
              <YAxis yAxisId="right" orientation="right" domain={[0, 100]} />
              <Tooltip />
              <Bar yAxisId="left" dataKey="count" name="Occurrences" fill={COLORS.accent} radius={[4, 4, 0, 0]} />
              <Line yAxisId="right" type="monotone" dataKey="cumPct" name="% cumulé" stroke={COLORS.danger} strokeWidth={2.5} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}

function KPI({ icon, label, value, unit }) {
  return (
    <div className="kpi-card">
      <div className="kpi-icon"><Icon name={icon} size={18} /></div>
      <div><div className="kpi-val">{value}<span style={{ fontSize:13, color:"#93A2AF" }}>{unit}</span></div><div style={{ fontSize:11.5, color:"#5B6B7A" }}>{label}</div></div>
    </div>
  );
}

// =====================================================================
// 12) Sécurité & Navigation racine
// =====================================================================
function AccountModule({ user, showToast }) {
  const [currentPassword, setCurrent] = useState("");
  const [newPassword, setNew] = useState("");
  const [confirmPwd, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);

  async function changePassword(e) {
    e.preventDefault();
    if (newPassword !== confirmPwd) return showToast("Les deux mots de passe ne correspondent pas.", "error");
    setBusy(true);
    try {
      await Api.post("/api/auth/change-password", { currentPassword, oldPassword: currentPassword, newPassword });
      setCurrent(""); setNew(""); setConfirm("");
      showToast("Mot de passe mis à jour avec succès !");
    } catch (ex) { showToast(ex.message, "error"); }
    finally { setBusy(false); }
  }

  return (
    <div className="module">
      <div className="module-header"><div className="module-title-block"><div className="title">Sécurité du Compte</div><div className="sub">{user.nom} ({user.matricule})</div></div></div>
      <div style={{ background: "white", padding: 22, borderRadius: 14, border: "1px solid #E3E8EC", maxWidth: 450, marginTop: 16 }}>
        <h3 style={{ margin: "0 0 12px", fontSize: 15 }}>Changer mon mot de passe</h3>
        <form onSubmit={changePassword}>
          <div className="field"><span>Mot de passe actuel</span><input type="password" value={currentPassword} onChange={e => setCurrent(e.target.value)} required /></div>
          <div className="field" style={{ marginTop: 10 }}><span>Nouveau mot de passe</span><input type="password" value={newPassword} onChange={e => setNew(e.target.value)} required /></div>
          <div className="field" style={{ marginTop: 10 }}><span>Confirmation</span><input type="password" value={confirmPwd} onChange={e => setConfirm(e.target.value)} required /></div>
          <button className="btn primary" disabled={busy} style={{ marginTop: 14 }}>{busy ? "…" : "Mettre à jour"}</button>
        </form>
      </div>
    </div>
  );
}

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
  const [toast, setToast] = useState(null);
  const showToast = (text, kind = "ok") => { setToast({ text, kind }); setTimeout(() => setToast(null), 3000); };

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

  useEffect(() => {
    if (user) {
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
      }).catch(e => console.error("Chargement données :", e));
    }
  }, [user?.id]);

  if (!booted) return <div style={{ padding: 40, textAlign: "center" }}>Chargement GMAO CIMKO…</div>;
  if (!user) return (
    <>
      <style>{globalCSS}</style>
      <AuthScreen onLogin={u => {
        const mods = u.allowedModules || [];
        setUser(u);
        setTab(mods.includes("dash") ? "dash" : (mods[0] || "dash"));
      }} />
    </>
  );

  const allowed = user.allowedModules || ["dash", "ot", "equip", "hist", "map"];

  const NAV = [
    { id: "dash",   label: "Dashboard",       icon: "activity" },
    { id: "ot",     label: "Interventions",   icon: "clipboard-list" },
    { id: "plan",   label: "Planning",        icon: "calendar" },
    { id: "equip",  label: "Équipements",     icon: "package" },
    { id: "stock",  label: "Stock",           icon: "boxes" },
    { id: "prov",   label: "Prestataires",    icon: "truck" },
    { id: "report", label: "Rapports",        icon: "file-text" },
    { id: "hist",   label: "Historique",      icon: "history" },
    { id: "reco",   label: "Recommandations", icon: "lightbulb" },
    { id: "map",    label: "Carte",           icon: "map-pin" },
    { id: "admin",  label: "Administration",  icon: "users-cog" },
  ];

  const visibleNav = NAV.filter(n => allowed.includes(n.id));
  const activeId = (tab === "account" || allowed.includes(tab)) ? tab : (visibleNav[0]?.id || "dash");
  const safeNotifs = toArr(notifs);
  const unreadNotifs = safeNotifs.filter(n => n && !n.read).length;

  function planOtFromReco(reco) {
    setTab("ot");
  }

  function renderActive() {
    switch (activeId) {
      case "admin":   return <AdminModule user={user} showToast={showToast} />;
      case "ot":      return <OTModule ots={ots} setOts={setOts} equipments={equipments} users={users} parts={parts} setParts={setParts} showToast={showToast} />;
      case "plan":    return <PlanningModule ots={ots} setOts={setOts} equipments={equipments} showToast={showToast} />;
      case "equip":   return <EquipmentModule equipments={equipments} />;
      case "stock":   return <StockModule parts={parts} setParts={setParts} showToast={showToast} />;
      case "prov":    return <ProvidersModule ots={ots} showToast={showToast} />;
      case "report":  return <ReportsModule ots={ots} />;
      case "hist":    return <HistoryModule equipments={equipments} ots={ots} />;
      case "reco":    return <RecommendationsModule ots={ots} onPlanOtFromReco={planOtFromReco} />;
      case "map":     return <MapModule equipments={equipments} ots={ots} />;
      case "dash":    return <DashboardModule ots={ots} equipments={equipments} />;
      case "account": return <AccountModule user={user} showToast={showToast} />;
      default:        return <DashboardModule ots={ots} equipments={equipments} />;
    }
  }

  return (
    <div>
      <style>{globalCSS}</style>
      <ToastArea msg={toast} onClear={() => setToast(null)} />
      <nav className="nav">
        <div className="nav-brand">
          <img
            src="/assets/logo.png"
            alt="CIMKO"
            className="nav-brand-logo"
            onError={(e) => { e.target.src = "/logo.png"; }}
          />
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

        {/* Espace Notifications */}
        <div style={{ position: "relative" }}>
          <button 
            className="icon-btn" 
            onClick={() => setShowNotifs(!showNotifs)} 
            style={{ position: "relative", color: "white", background: "rgba(255,255,255,0.12)", padding: "7px 9px", borderRadius: 8 }}
            title="Notifications"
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
                <b>Centre de notifications</b>
                <button 
                  className="btn tiny secondary" 
                  onClick={() => {
                    Api.post("/api/notifications/read-all").catch(()=>{});
                    setNotifs(safeNotifs.map(n => ({ ...n, read: true })));
                  }}
                >
                  Tout marquer lu
                </button>
              </div>
              <div style={{ maxHeight: 240, overflowY: "auto", display: "flex", flexDirection: "column", gap: 6 }}>
                {safeNotifs.length === 0 ? (
                  <div style={{ fontSize: 12, color: "#93A2AF", textAlign: "center", padding: 12 }}>Aucune notification récente.</div>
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

        {/* Sélecteur de Langue */}
        <div className="nav-lang">
          <button className={lang === "fr" ? "active" : ""} onClick={() => setLang("fr")}>FR</button>
          <button className={lang === "en" ? "active" : ""} onClick={() => setLang("en")}>EN</button>
        </div>

        {/* Profil utilisateur & Déconnexion */}
        <div className="nav-user">
          <div className="nav-user-info">
            <div className="nav-user-name">{user.nom}</div>
            <div className="nav-user-role">{ROLE_META[user.role]?.fr || user.role}</div>
          </div>
          <button className="icon-btn" onClick={() => Api.logout().then(() => setUser(null))} style={{ background: "rgba(255,255,255,0.12)", color: "white" }} title="Déconnexion">
            <Icon name="log-out" size={14} />
          </button>
        </div>
      </nav>

      <div>{renderActive()}</div>
    </div>
  );
}

function EquipmentModule({ equipments }) {
  const [q, setQ] = useState("");
  const safeEquips = toArr(equipments);
  const filtered = safeEquips.filter(e => e && ((e.tag || "") + " " + (e.name || "")).toLowerCase().includes(q.toLowerCase()));

  return (
    <div className="module">
      <div className="module-header">
        <div className="module-title-block"><div className="title">Parc Équipements de l'Usine</div><div className="sub">{safeEquips.length} machines inventoriées</div></div>
      </div>
      <div className="toolbar">
        <div className="search"><Icon name="search" size={14} /><input placeholder="Rechercher par tag ou machine…" value={q} onChange={e=>setQ(e.target.value)} /></div>
      </div>
      <div className="table-wrap">
        <table>
          <thead><tr><th>Tag</th><th>Désignation</th><th>Zone</th><th>Criticité</th></tr></thead>
          <tbody>
            {filtered.map(e => (
              <tr key={e.id}>
                <td className="mono" style={{ fontWeight: 600, color: COLORS.primaire }}>{e.tag}</td>
                <td>{e.name}</td>
                <td>Zone {String(e.zoneId).replace("z","")}</td>
                <td><span className="badge" style={{ background: e.criticality==="critique"?"#FBE9E7":"#EEF2F4", color: e.criticality==="critique"?COLORS.danger:"inherit" }}>{e.criticality}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const root = ReactDOM.createRoot(document.getElementById("root"));
root.render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
