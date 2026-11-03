// =====================================================================
// GMAO CIMKO — Application complète 12 modules + Administration améliorée
// Pile : React 18 (CDN) + Recharts + Lucide
// =====================================================================

const { useState, useEffect, useMemo, useRef } = React;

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

const { LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, PieChart, Pie, Cell, ComposedChart } = Recharts;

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
.auth-bg { min-height: 100vh; background: linear-gradient(135deg, #0E3A5C 0%, #175582 60%, #0F6C97 130%); display:flex; align-items:center; justify-content:center; padding:20px; }
.auth-card { background:white; border-radius: 18px; padding: 28px; width:100%; max-width: 440px; box-shadow: 0 24px 60px rgba(0,0,0,0.25); }
.auth-head { display:flex; align-items:center; gap:12px; margin-bottom: 18px; }
.auth-logo { height: 44px; background: #F4F6F8; padding: 6px 10px; border-radius: 9px; display:flex; align-items:center; justify-content:center; color:#175582; font-weight:800; }
.auth-title { font-family:'Barlow',sans-serif; font-weight:800; font-size:18px; color:#0E3A5C; }
.auth-sub { font-size: 11.5px; color:#93A2AF; margin-top:1px; }
.auth-error { display:flex; align-items:center; gap:8px; background:#FBE9E7; color:#C0392B; font-size:12.5px; padding:10px 12px; border-radius:8px; margin-bottom:14px; font-weight:500; }
.auth-field { display:flex; flex-direction:column; gap:6px; font-size:12px; color:#5B6B7A; font-weight:600; margin-bottom: 12px; }
.auth-field input { border:1px solid #D3DBE1; background:#F8FBFC; border-radius:8px; padding:10px 12px; font-size:13.5px; outline:none; }
.auth-submit { width:100%; background:#175582; color:white; border:none; border-radius:9px; padding:12px; font-size:13.5px; font-weight:700; cursor:pointer; margin-top: 4px; }
.auth-submit:hover { background:#0E3A5C; }
.auth-note { font-size: 11px; color: #93A2AF; text-align:center; margin-top: 14px; padding-top: 14px; border-top: 1px solid #EEF2F4; line-height: 1.5; }
.nav { display:flex; align-items:center; gap:6px; flex-wrap:wrap; background: linear-gradient(120deg, #0a2d47 0%, #0E3A5C 100%); padding: 10px 20px; position:sticky; top:0; z-index: 100; border-bottom: 1px solid rgba(255,255,255,0.13); }
.nav-brand { display:flex; align-items:center; gap:10px; margin-right: 8px; color: white; }
.nav-brand-title { font-family:'Barlow'; font-weight: 800; font-size: 14px; letter-spacing: 0.04em; }
.nav-btn { display:flex; align-items:center; gap:6px; background:transparent; border:none; border-radius:8px; padding: 8px 11px; font-size: 12px; font-weight: 600; cursor: pointer; color: #CFE6F3; transition: all 0.15s; white-space: nowrap; }
.nav-btn:hover { background: rgba(255,255,255,0.08); color: white; }
.nav-btn.active { background:white; color:#175582; }
.nav-user { margin-left:auto; display:flex; align-items:center; gap:10px; color:white; }
.nav-user-info { display:flex; flex-direction:column; align-items:flex-end; }
.nav-user-name { font-size: 12px; font-weight: 600; }
.nav-user-role { font-size: 10px; color: #9FD3EC; }
.nav-lang { display:flex; gap:4px; background: rgba(255,255,255,0.12); border-radius:999px; padding:3px; }
.nav-lang button { border:none; background:transparent; color:#CFE6F3; padding: 5px 10px; border-radius:999px; font-size: 11px; font-weight:700; cursor:pointer; }
.nav-lang button.active { background:white; color:#175582; }
.module { padding: 22px 28px; }
.module-header { background: linear-gradient(120deg, #0E3A5C 0%, #175582 65%, #0F6C97 130%); border-radius: 14px; padding: 18px 22px; display:flex; justify-content:space-between; align-items:center; color:white; flex-wrap:wrap; gap:10px; }
.module-title-block .title { font-family:'Barlow'; font-weight:800; font-size: 16px; }
.module-title-block .sub { font-size: 11.5px; color: #cfe6f3; margin-top:2px; }
.module-stats { display:flex; gap: 22px; }
.module-stats .stat { display:flex; flex-direction:column; align-items:flex-end; }
.module-stats .stat-num { font-family:'Barlow'; font-size: 22px; font-weight: 800; line-height:1; }
.module-stats .stat-num.warn { color: #FBBF67; }
.module-stats .stat-num.danger { color: #FF8A7A; }
.module-stats .stat-num.ok { color: #B9F0D2; }
.module-stats .stat-label { font-size: 9.5px; text-transform: uppercase; letter-spacing: 0.06em; color: #a9d2e6; }
.toolbar { display:flex; flex-wrap:wrap; gap:10px; align-items:center; margin-bottom: 14px; margin-top: 14px; }
.toolbar .search { display:flex; align-items:center; gap:8px; background:white; border:1px solid ${COLORS.border}; border-radius:8px; padding: 8px 12px; flex: 1; min-width: 200px; color:#93A2AF; }
.toolbar .search input { background:none; border:none; outline:none; color:#1B2A38; font-size:13.5px; width:100%; }
.filter-pills { display:flex; flex-wrap:wrap; gap:6px; }
.filter-pill { font-size: 12px; font-weight: 500; padding: 8px 11px; border-radius: 8px; border:1px solid ${COLORS.border}; background:#F8FBFC; color:#5B6B7A; cursor:pointer; }
.filter-pill.is-active { background:#175582; color:white; border-color:#175582; }
.filter-pill.danger.is-active { background:#C0392B; border-color:#C0392B; }
.btn { display:flex; align-items:center; gap:6px; border:none; padding: 9px 14px; border-radius: 8px; font-size: 12.5px; font-weight: 600; cursor: pointer; }
.btn.primary { background:#175582; color:white; }
.btn.primary:hover { background:#0E3A5C; }
.btn.secondary { background:white; color:${COLORS.text}; border:1px solid #D3DBE1; }
.btn.danger { background:#C0392B; color:white; }
.btn.tiny { padding: 5px 9px; font-size: 11px; }
.table-wrap { background:white; border:1px solid ${COLORS.border}; border-radius: 14px; overflow:hidden; }
table { width:100%; border-collapse: collapse; }
table th { text-align:left; font-size: 11px; text-transform:uppercase; letter-spacing:0.06em; color:#93A2AF; padding: 12px 14px; border-bottom: 1px solid ${COLORS.border}; background:#FAFBFC; font-weight:600; }
table td { padding: 11px 14px; border-bottom: 1px solid ${COLORS.borderLight}; font-size: 13.5px; }
table tr:last-child td { border-bottom:none; }
table tr.clickable:hover { background:#F8FBFC; cursor:pointer; }
.badge { font-size: 11px; padding: 4px 10px; border-radius: 999px; font-weight: 600; display: inline-flex; }
.badge.ok { background:#E4F5EC; color:#1E8E5A; }
.badge.warn { background:#FBEFDD; color:#C8801B; }
.badge.danger { background:#FBE9E7; color:#C0392B; }
.badge.info { background:#E4F5FB; color:#175582; }
.badge.muted { background:#EEF2F4; color:#5B6B7A; }
.overlay { position: fixed; inset: 0; background: rgba(14,58,92,0.78); display: flex; align-items:center; justify-content:center; z-index: 200; padding: 20px; }
.modal { background:white; border-radius: 16px; padding: 22px; width: 100%; max-width: 480px; display:flex; flex-direction:column; gap: 14px; max-height: 90vh; overflow-y: auto; }
.modal-head { display:flex; align-items:center; justify-content:space-between; }
.modal-head h2 { font-family:'Barlow'; font-size: 19px; font-weight: 800; margin: 0; color:#175582; }
.drawer { background:white; border-radius: 16px; width: 100%; max-width: 520px; max-height: 92vh; display:flex; flex-direction:column; overflow:hidden; }
.drawer-head { display:flex; justify-content:space-between; align-items:flex-start; padding: 20px 22px 14px; border-bottom: 1px solid ${COLORS.borderLight}; }
.drawer-body { padding: 18px 22px; overflow-y: auto; flex:1; }
.field { display:flex; flex-direction:column; gap:6px; font-size: 12.5px; color:#5B6B7A; font-weight: 600; }
.field input, .field select, .field textarea { background:#F8FBFC; border:1px solid #D3DBE1; border-radius:7px; padding: 9px 11px; color:#1B2A38; font-size: 13.5px; outline:none; }
.field-row { display:flex; gap:10px; }
.field-row .field { flex:1; }
.icon-btn { background:transparent; border:none; color:#93A2AF; cursor:pointer; padding: 6px; border-radius:6px; display:inline-flex; align-items:center; justify-content:center; }
.kpi-grid { display:grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 14px; margin-bottom: 20px; }
.kpi-card { background:white; border:1px solid ${COLORS.border}; border-radius: 14px; padding: 16px; display:flex; align-items:center; gap: 12px; }
.kpi-icon { width: 38px; height: 38px; border-radius: 9px; background:#E4F5FB; color:#175582; display:flex; align-items:center; justify-content:center; flex-shrink: 0; }
.kpi-val { font-family:'Barlow'; font-size: 24px; font-weight:800; color:#0E3A5C; line-height:1; }
.chart-card { background:white; border:1px solid ${COLORS.border}; border-radius: 14px; padding: 18px; margin-bottom: 16px; }
.card-list { display:grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 12px; }
.zone-card { background:white; border:1px solid ${COLORS.border}; border-radius: 12px; padding: 16px; cursor:pointer; }
.map-flow { display:flex; gap: 8px; align-items:center; flex-wrap:wrap; margin-bottom: 18px; }
.flow-box { background:white; border:1.5px solid ${COLORS.border}; border-radius: 12px; padding: 14px 12px; width: 150px; cursor:pointer; }
.flow-box.alert { border-color:#C0392B; background:#FBF3F2; }
.calendar { background:white; border:1px solid ${COLORS.border}; border-radius: 14px; overflow:hidden; }
.calendar-head { display:grid; grid-template-columns: repeat(7, 1fr); background:#FAFBFC; }
.calendar-head div { padding:10px; text-align:center; font-size: 11px; font-weight: 700; color:#93A2AF; }
.calendar-grid { display:grid; grid-template-columns: repeat(7, 1fr); }
.calendar-cell { min-height: 80px; border-right:1px solid ${COLORS.borderLight}; border-bottom:1px solid ${COLORS.borderLight}; padding: 6px; }
.cal-chip { width:100%; text-align:left; background:#F4F8FA; border:none; border-left: 3px solid #175582; border-radius: 4px; padding: 3px 6px; font-size: 10px; cursor:pointer; margin-bottom:3px; }
.stepper { display:flex; justify-content:space-between; margin: 16px 0; }
.step { display:flex; flex-direction:column; align-items:center; gap: 6px; flex:1; position: relative; }
.step-dot { width: 28px; height: 28px; border-radius:50%; background:#F0F3F5; color:#93A2AF; display:flex; align-items:center; justify-content:center; font-size:11px; font-weight:700; }
.step.done .step-dot { background:#1E8E5A; color:white; }
.step.current .step-dot { background:#175582; color:white; }
.tech-card { background:white; border:1px solid ${COLORS.border}; border-radius: 12px; padding: 14px 16px; margin-bottom: 10px; }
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
// Écran d'authentification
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
      <div className="auth-card">
        <div className="auth-head">
          <div className="auth-logo"><Icon name="factory" size={22} strokeWidth={2.5} /></div>
          <div>
            <div className="auth-title">GMAO CIMKO</div>
            <div className="auth-sub">Cimenterie Kongo · Nyumba Ya Akiba</div>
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
              <button type="button" onClick={() => setShowPwd(v => !v)}
                style={{ position: "absolute", right: 8, top: "50%", transform: "translateY(-50%)", border: "none", background: "transparent", cursor: "pointer", color: "#93A2AF" }}>
                <Icon name={showPwd ? "eye-off" : "eye"} size={15} />
              </button>
            </div>
          </div>
          <button className="auth-submit" disabled={loading}><Icon name="lock" size={14} /> &nbsp;{loading ? "Connexion…" : "Se connecter"}</button>
          <div className="auth-note">
            Compte Gestionnaire : <b>k.mbuyi@cimko.cd</b> / <b>Cimko@2026</b>
          </div>
        </form>
      </div>
    </div>
  );
}

// =====================================================================
// Module : Administration (Comptes, mots de passe clairs & suppression)
// =====================================================================
function AdminModule({ user }) {
  const [q, setQ] = useState("");
  const [deptF, setDeptF] = useState("all");
  const [form, setForm] = useState(null);
  const [createdSummary, setCreatedSummary] = useState(null);
  const [users, setUsers] = useState([]);

  useEffect(() => {
    Api.get("/api/users").then(setUsers).catch(e => alert(e.message));
  }, []);

  const filtered = users.filter(u => {
    const okQ = (u.nom + " " + u.matricule + " " + u.email).toLowerCase().includes(q.toLowerCase());
    const okD = deptF === "all" || u.dept === deptF || (deptF === "_global" && !u.dept);
    return okQ && okD;
  });

  async function save() {
    if (!form.nom || !form.matricule || !form.email) return alert("Remplissez tous les champs obligatoires.");
    const chosenPwd = form.password?.trim() || "Cimko123";

    try {
      if (form._new) {
        const u = await Api.post("/api/users", {
          nom: form.nom.trim(),
          matricule: form.matricule.trim(),
          email: form.email.trim(),
          role: form.role,
          dept: form.role === "gestionnaire" ? null : form.dept,
          actif: true,
          password: chosenPwd
        });

        const finalPwd = u.temporaryPassword || chosenPwd;
        setUsers([...users, { ...u, actif: true }]);
        setForm(null);

        // Fenêtre permanente qui ne disparaît pas seule
        setCreatedSummary({
          nom: form.nom,
          matricule: form.matricule,
          email: form.email,
          password: finalPwd
        });
      } else {
        const u = await Api.put("/api/users/" + form.id, {
          ...form,
          dept: form.role === "gestionnaire" ? null : form.dept
        });
        setUsers(users.map(x => x.id === u.id ? u : x));
        setForm(null);
      }
    } catch (e) {
      alert("Erreur : " + e.message);
    }
  }

  async function removeUser(u) {
    if (!confirm(`Supprimer définitivement le compte de ${u.nom} (${u.matricule}) ?`)) return;
    try {
      await Api.del("/api/users/" + u.id);
      setUsers(users.filter(x => x.id !== u.id));
      alert("Compte supprimé avec succès.");
    } catch (e) {
      alert("Erreur : " + e.message);
    }
  }

  async function toggleActif(u) {
    const updated = await Api.put("/api/users/" + u.id, { ...u, actif: !u.actif });
    setUsers(users.map(x => x.id === u.id ? updated : x));
  }

  return (
    <div className="module">
      <div className="module-header">
        <div className="module-title-block">
          <div className="title">Administration & Rôles</div>
          <div className="sub">Gestion des comptes agents et techniciens</div>
        </div>
        <div className="module-stats">
          <div className="stat"><div className="stat-num">{users.length}</div><div className="stat-label">comptes</div></div>
          <div className="stat"><div className="stat-num ok">{users.filter(u=>u.actif).length}</div><div className="stat-label">actifs</div></div>
        </div>
      </div>

      <div className="toolbar">
        <div className="search">
          <Icon name="search" size={14} />
          <input placeholder="Rechercher par nom, matricule ou email…" value={q} onChange={e=>setQ(e.target.value)} />
        </div>
        <div className="filter-pills">
          <button className={`btn secondary tiny ${deptF==="all"?"primary":""}`} onClick={()=>setDeptF("all")}>Tous</button>
          <button className={`btn secondary tiny ${deptF==="electrique"?"primary":""}`} onClick={()=>setDeptF("electrique")}>Électrique</button>
          <button className={`btn secondary tiny ${deptF==="mecanique"?"primary":""}`} onClick={()=>setDeptF("mecanique")}>Mécanique</button>
        </div>
        <button className="btn primary" onClick={()=>setForm({ _new:true, nom:"", matricule:"", email:"", role:"technicien", dept:"electrique", actif:true, password:"Cimko123" })}>
          <Icon name="user-plus" size={14} /> Nouveau compte
        </button>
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
              <th style={{ textAlign: "right" }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map(u => (
              <tr key={u.id}>
                <td>
                  <div style={{ fontWeight: 600 }}>{u.nom}</div>
                  <div style={{ fontSize: 11, color: COLORS.subtle }}>{u.email}</div>
                </td>
                <td className="mono" style={{ fontWeight: 600 }}>{u.matricule}</td>
                <td><span className="badge info">{ROLE_META[u.role]?.fr || u.role}</span></td>
                <td><DeptBadge dept={u.dept} /></td>
                <td>{u.actif ? <span className="badge ok">Actif</span> : <span className="badge danger">Suspendu</span>}</td>
                <td style={{ textAlign: "right" }}>
                  <div style={{ display: "inline-flex", gap: 6 }}>
                    <button className="btn secondary tiny" onClick={()=>toggleActif(u)}>{u.actif ? "Suspendre" : "Activer"}</button>
                    <button className="btn danger tiny" onClick={()=>removeUser(u)}><Icon name="trash-2" size={12} /> Supprimer</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {form && (
        <Modal title={form._new ? "Nouveau compte" : "Modifier " + form.nom} onClose={()=>setForm(null)} footer={<>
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
              <span style={{ color: COLORS.primaire, fontWeight: 700 }}>Mot de passe initial (simple) :</span>
              <input value={form.password || ""} onChange={e=>setForm({...form, password: e.target.value})} placeholder="Cimko123" required />
              <span style={{ fontSize: 11, color: COLORS.muted }}>Vous pourrez communiquer ce mot de passe simple au technicien.</span>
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
            <div style={{ fontSize: 13, color: "#1B2A38", marginBottom: 8 }}>
              Identifiants de connexion à transmettre à l'employé :
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "90px 1fr", gap: 6, fontSize: 13 }}>
              <b>Nom :</b> <div>{createdSummary.nom}</div>
              <b>Matricule :</b> <div className="mono">{createdSummary.matricule}</div>
              <b>Email :</b> <div>{createdSummary.email}</div>
              <b>Mot de passe :</b> <div className="mono" style={{ fontSize: 17, fontWeight: 800, color: "#175582" }}>{createdSummary.password}</div>
            </div>
          </div>
          <button 
            type="button" 
            className="btn secondary" 
            style={{ width: "100%", justifyContent: "center", marginTop: 8 }}
            onClick={() => {
              navigator.clipboard.writeText(`Identifiants GMAO CIMKO:\nMatricule: ${createdSummary.matricule}\nEmail: ${createdSummary.email}\nMot de passe: ${createdSummary.password}`);
              alert("Identifiants copiés dans le presse-papier !");
            }}>
            <Icon name="copy" size={13} /> Copier les identifiants
          </button>
        </Modal>
      )}
    </div>
  );
}

// =====================================================================
// Module : Dashboard
// =====================================================================
function DashboardModule({ ots, equipments }) {
  const totalOt = ots.length;
  const preventifCount = ots.filter(o => o.type === "preventif").length;
  const urgentCount = ots.filter(o => o.type === "urgent").length;

  return (
    <div className="module">
      <div className="module-header">
        <div className="module-title-block">
          <div className="title">Dashboard / KPIs</div>
          <div className="sub">Indicateurs de performance de maintenance</div>
        </div>
        <div className="module-stats">
          <div className="stat"><div className="stat-num">{totalOt}</div><div className="stat-label">OT Total</div></div>
          <div className="stat"><div className="stat-num ok">97.8%</div><div className="stat-label">Disponibilité</div></div>
        </div>
      </div>

      <div className="kpi-grid">
        <div className="kpi-card"><div className="kpi-icon"><Icon name="activity" /></div><div><div className="kpi-val">420h</div><div>MTBF Moyen</div></div></div>
        <div className="kpi-card"><div className="kpi-icon"><Icon name="clock" /></div><div><div className="kpi-val">3.8h</div><div>MTTR Moyen</div></div></div>
        <div className="kpi-card"><div className="kpi-icon"><Icon name="shield-check" /></div><div><div className="kpi-val">97.8%</div><div>Disponibilité usine</div></div></div>
        <div className="kpi-card"><div className="kpi-icon"><Icon name="alert-triangle" /></div><div><div className="kpi-val" style={{ color: "#C0392B" }}>{urgentCount}</div><div>Pannes urgentes</div></div></div>
      </div>

      <div className="chart-card">
        <div style={{ fontWeight: 700, marginBottom: 12 }}>Répartition des interventions par type</div>
        <ResponsiveContainer width="100%" height={250}>
          <BarChart data={[{ name: "Préventif", total: preventifCount }, { name: "Correctif", total: ots.filter(o=>o.type==="correctif").length }, { name: "Urgent", total: urgentCount }]}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="name" />
            <YAxis />
            <Tooltip />
            <Bar dataKey="total" fill="#175582" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

// =====================================================================
// Module : Interventions (OTs)
// =====================================================================
function OTModule({ ots, setOts, equipments, users }) {
  const [q, setQ] = useState("");
  const [detail, setDetail] = useState(null);

  const filtered = ots.filter(o => (o.number + " " + (o.equipmentName||"") + " " + (o.equipmentTag||"")).toLowerCase().includes(q.toLowerCase()));

  async function advance(ot) {
    const nextMap = { cree: "planifie", planifie: "en_cours", en_cours: "termine", termine: "cloture" };
    const next = nextMap[ot.status] || ot.status;
    const updated = await Api.put("/api/ots/" + ot.id, { ...ot, status: next });
    setOts(ots.map(o => o.id === ot.id ? updated : o));
    setDetail(updated);
  }

  return (
    <div className="module">
      <div className="module-header">
        <div className="module-title-block">
          <div className="title">Interventions & Ordres de Travail (OT)</div>
          <div className="sub">{ots.length} interventions enregistrées</div>
        </div>
      </div>

      <div className="toolbar">
        <div className="search"><Icon name="search" size={14} /><input placeholder="Rechercher un OT ou équipement…" value={q} onChange={e=>setQ(e.target.value)} /></div>
      </div>

      <div className="table-wrap">
        <table>
          <thead>
            <tr><th>N° OT</th><th>Équipement</th><th>Type</th><th>Priorité</th><th>Statut</th><th>Date</th></tr>
          </thead>
          <tbody>
            {filtered.map(o => (
              <tr key={o.id} className="clickable" onClick={()=>setDetail(o)}>
                <td className="mono" style={{ fontWeight: 600, color: COLORS.primaire }}>{o.number}</td>
                <td><b>{o.equipmentName}</b><div className="mono" style={{ fontSize: 11, color: COLORS.subtle }}>{o.equipmentTag}</div></td>
                <td><span className="badge" style={{ background: o.type==="urgent"?"#FBE9E7":"#E4F5FB", color: o.type==="urgent"?COLORS.danger:COLORS.primaire }}>{o.type}</span></td>
                <td>{o.priority}</td>
                <td><span className="badge muted">{o.status}</span></td>
                <td className="mono" style={{ fontSize: 12 }}>{o.createdOn}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {detail && (
        <Drawer eyebrow={`OT · ${detail.number}`} title={detail.equipmentName} subtitle={detail.equipmentTag} onClose={()=>setDetail(null)}
          footer={<button className="btn primary" onClick={()=>advance(detail)}>Étape suivante <Icon name="arrow-right" size={13} /></button>}>
          <div style={{ marginTop: 10 }}>Statut : <span className="badge ok">{detail.status}</span></div>
          <div style={{ marginTop: 10 }}>Description : {detail.description || "Aucune description."}</div>
        </Drawer>
      )}
    </div>
  );
}

// =====================================================================
// Module : Équipements
// =====================================================================
function EquipmentModule({ equipments }) {
  const [q, setQ] = useState("");
  const filtered = equipments.filter(e => (e.tag + " " + e.name).toLowerCase().includes(q.toLowerCase()));

  return (
    <div className="module">
      <div className="module-header">
        <div className="module-title-block"><div className="title">Parc Équipements</div><div className="sub">{equipments.length} équipements suivis</div></div>
      </div>
      <div className="toolbar">
        <div className="search"><Icon name="search" size={14} /><input placeholder="Rechercher par tag ou désignation…" value={q} onChange={e=>setQ(e.target.value)} /></div>
      </div>
      <div className="table-wrap">
        <table>
          <thead><tr><th>Tag</th><th>Désignation</th><th>Zone</th><th>Criticité</th></tr></thead>
          <tbody>
            {filtered.map(e => (
              <tr key={e.id}>
                <td className="mono" style={{ fontWeight: 600, color: COLORS.primaire }}>{e.tag}</td>
                <td>{e.name}</td>
                <td><span className="badge muted">{e.zoneId}</span></td>
                <td><span className="badge" style={{ background: e.criticality==="critique"?"#FBE9E7":"#EEF2F4", color: e.criticality==="critique"?COLORS.danger:"inherit" }}>{e.criticality}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// =====================================================================
// Module : Planning
// =====================================================================
function PlanningModule({ ots }) {
  const weekdays = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];
  const days = Array.from({ length: 31 }, (_, i) => i + 1);

  return (
    <div className="module">
      <div className="module-header"><div className="module-title-block"><div className="title">Planning de Maintenance</div><div className="sub">Calendrier mensuel préventif</div></div></div>
      <div className="calendar" style={{ marginTop: 16 }}>
        <div className="calendar-head">{weekdays.map(w => <div key={w}>{w}</div>)}</div>
        <div className="calendar-grid">
          {days.map(d => (
            <div key={d} className="calendar-cell">
              <div style={{ fontSize: 11, fontWeight: 700, color: COLORS.muted }}>{d}</div>
              {ots.slice(0, 1).map(o => (
                <div key={o.id} className="cal-chip">{o.number}</div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// =====================================================================
// Module : Charge de travail
// =====================================================================
function WorkloadModule({ users, ots }) {
  const techs = users.filter(u => u.role === "technicien");
  return (
    <div className="module">
      <div className="module-header"><div className="module-title-block"><div className="title">Charge de Travail</div><div className="sub">Affectation et suivi des techniciens</div></div></div>
      <div style={{ marginTop: 16 }}>
        {techs.map(t => (
          <div key={t.id} className="tech-card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div><b>{t.nom}</b> ({t.matricule})</div>
              <span className="badge ok">Charge normale</span>
            </div>
            <div style={{ fontSize: 12, color: COLORS.muted, marginTop: 4 }}>OTs assignés : {ots.length}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

// =====================================================================
// Module : Stock
// =====================================================================
function StockModule() {
  const [parts, setParts] = useState([]);
  useEffect(() => { Api.get("/api/parts").then(setParts).catch(()=>{}); }, []);

  return (
    <div className="module">
      <div className="module-header"><div className="module-title-block"><div className="title">Stock & Pièces de Rechange</div><div className="sub">{parts.length} références</div></div></div>
      <div className="table-wrap" style={{ marginTop: 16 }}>
        <table>
          <thead><tr><th>Réf</th><th>Désignation</th><th>Zone</th><th>Quantité</th><th>Seuil</th><th>Prix</th></tr></thead>
          <tbody>
            {parts.map(p => (
              <tr key={p.id}>
                <td className="mono" style={{ fontWeight: 600 }}>{p.ref}</td>
                <td>{p.name}</td>
                <td>Zone {p.zone}</td>
                <td style={{ fontWeight: 700, color: p.qty <= p.threshold ? COLORS.danger : "inherit" }}>{p.qty}</td>
                <td>{p.threshold}</td>
                <td>${p.price}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// =====================================================================
// Module : Prestataires
// =====================================================================
function ProvidersModule() {
  const [providers, setProviders] = useState([]);
  useEffect(() => { Api.get("/api/providers").then(setProviders).catch(()=>{}); }, []);

  return (
    <div className="module">
      <div className="module-header"><div className="module-title-block"><div className="title">Prestataires & Sous-traitants</div><div className="sub">Contrats externes</div></div></div>
      <div className="card-list" style={{ marginTop: 16 }}>
        {providers.map(p => (
          <div key={p.id} className="zone-card">
            <div style={{ fontWeight: 700, fontSize: 15, color: COLORS.primaire }}>{p.name}</div>
            <div style={{ fontSize: 12, color: COLORS.muted }}>{p.specialty}</div>
            <div style={{ marginTop: 8 }}><span className="badge ok">{p.contractStatus}</span></div>
          </div>
        ))}
      </div>
    </div>
  );
}

// =====================================================================
// Module : Rapports
// =====================================================================
function ReportsModule({ ots }) {
  return (
    <div className="module">
      <div className="module-header"><div className="module-title-block"><div className="title">Rapports d'Intervention</div><div className="sub">Historique clôturé et validé</div></div></div>
      <div className="table-wrap" style={{ marginTop: 16 }}>
        <table>
          <thead><tr><th>OT</th><th>Équipement</th><th>Date</th><th>Statut</th></tr></thead>
          <tbody>
            {ots.map(o => (
              <tr key={o.id}>
                <td className="mono">{o.number}</td>
                <td>{o.equipmentName}</td>
                <td className="mono">{o.createdOn}</td>
                <td><span className="badge ok">{o.status}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// =====================================================================
// Module : Historique
// =====================================================================
function HistoryModule({ equipments, ots }) {
  return (
    <div className="module">
      <div className="module-header"><div className="module-title-block"><div className="title">Historique des Équipements</div><div className="sub">Timeline des pannes</div></div></div>
      <div style={{ marginTop: 16 }}>
        {equipments.slice(0, 5).map(e => (
          <div key={e.id} style={{ background: "white", padding: 14, borderRadius: 10, border: "1px solid #E3E8EC", marginBottom: 8 }}>
            <b>{e.name}</b> <span className="mono" style={{ color: COLORS.subtle }}>({e.tag})</span>
            <div style={{ fontSize: 12, color: COLORS.muted, marginTop: 4 }}>Interventions enregistrées : {ots.filter(o=>o.equipmentTag===e.tag).length}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

// =====================================================================
// Module : Recommandations
// =====================================================================
function RecommendationsModule({ ots }) {
  return (
    <div className="module">
      <div className="module-header"><div className="module-title-block"><div className="title">Recommandations & Alertes</div><div className="sub">Détection pannes récurrentes</div></div></div>
      <div style={{ marginTop: 16, background: "#FBF3F2", border: "1px solid #C0392B", borderRadius: 10, padding: 16 }}>
        <div style={{ fontWeight: 700, color: COLORS.danger, display: "flex", alignItems: "center", gap: 6 }}>
          <Icon name="alert-triangle" size={16} /> Panne récurrente détectée sur Gypsum Crusher (212.HC100M01)
        </div>
        <div style={{ fontSize: 13, color: COLORS.text, marginTop: 6 }}>
          Plus de 3 pannes enregistrées récemment. Une révision complète des roulements et du graissage est préconisée.
        </div>
      </div>
    </div>
  );
}

// =====================================================================
// Module : Carte / Localisation
// =====================================================================
function MapModule({ equipments }) {
  const ZONES = [
    { code: "100", name: "Manutention MP" },
    { code: "200", name: "Additifs & Charbon" },
    { code: "300", name: "Farine Crue" },
    { code: "400", name: "Clinker / Four" },
    { code: "500", name: "Broyage Ciment" },
    { code: "600", name: "Expédition" },
  ];

  return (
    <div className="module">
      <div className="module-header"><div className="module-title-block"><div className="title">Carte de l'Usine CIMKO</div><div className="sub">Flux de production continu</div></div></div>
      <div className="map-flow" style={{ marginTop: 20 }}>
        {ZONES.map((z, i) => (
          <React.Fragment key={z.code}>
            <div className="flow-box">
              <div className="mono" style={{ fontSize: 11, color: COLORS.subtle }}>Zone {z.code}</div>
              <div style={{ fontWeight: 700, fontSize: 13, margin: "4px 0" }}>{z.name}</div>
              <div style={{ fontSize: 11, color: COLORS.muted }}>{equipments.filter(e=>e.zoneId===`z${z.code}`).length} équipements</div>
            </div>
            {i < ZONES.length - 1 && <Icon name="chevron-right" size={18} style={{ color: "#93A2AF" }} />}
          </React.Fragment>
        ))}
      </div>
    </div>
  );
}

// =====================================================================
// Module : Mon compte / Sécurité
// =====================================================================
function AccountModule({ user }) {
  const [currentPassword, setCurrent] = useState("");
  const [newPassword, setNew] = useState("");
  const [msg, setMsg] = useState("");

  async function changePassword(e) {
    e.preventDefault();
    try {
      await Api.post("/api/auth/change-password", { currentPassword, newPassword });
      setMsg("Mot de passe mis à jour avec succès !");
      setCurrent(""); setNew("");
    } catch (ex) {
      alert(ex.message);
    }
  }

  return (
    <div className="module">
      <div className="module-header"><div className="module-title-block"><div className="title">Sécurité du Compte</div><div className="sub">{user.nom} ({user.matricule})</div></div></div>
      <div style={{ background: "white", padding: 22, borderRadius: 14, border: "1px solid #E3E8EC", maxWidth: 450, marginTop: 16 }}>
        <h3 style={{ margin: "0 0 12px", fontSize: 15 }}>Changer mon mot de passe</h3>
        {msg && <div style={{ background: "#E4F5EC", color: "#1E8E5A", padding: 10, borderRadius: 8, marginBottom: 12 }}>{msg}</div>}
        <form onSubmit={changePassword}>
          <div className="field"><span>Mot de passe actuel</span><input type="password" value={currentPassword} onChange={e=>setCurrent(e.target.value)} required /></div>
          <div className="field" style={{ marginTop: 10 }}><span>Nouveau mot de passe</span><input type="password" value={newPassword} onChange={e=>setNew(e.target.value)} required /></div>
          <button className="btn primary" style={{ marginTop: 14 }}>Mettre à jour</button>
        </form>
      </div>
    </div>
  );
}

// =====================================================================
// Application Racine (Barre de navigation avec TOUS les modules)
// =====================================================================
function App() {
  const [user, setUser] = useState(null);
  const [booted, setBooted] = useState(false);
  const [tab, setTab] = useState(null);
  const [users, setUsers] = useState([]);
  const [equipments, setEquipments] = useState([]);
  const [ots, setOts] = useState([]);

  useEffect(() => {
    Api.refresh().then(res => {
      if (res?.user) {
        setUser(res.user);
        setTab((res.user.allowedModules || [])[0] || "dash");
      }
      setBooted(true);
    }).catch(() => setBooted(true));
  }, []);

  useEffect(() => {
    if (user) {
      Promise.all([
        Api.get("/api/directory").catch(()=>[]),
        Api.get("/api/equipments").catch(()=>[]),
        Api.get("/api/ots").catch(()=>[])
      ]).then(([u, e, o]) => {
        setUsers(u); setEquipments(e); setOts(o);
      });
    }
  }, [user]);

  if (!booted) return <div style={{ padding: 40, textAlign: "center" }}>Chargement GMAO CIMKO…</div>;
  if (!user) return <AuthScreen onLogin={u => { setUser(u); setTab((u.allowedModules||[])[0] || "dash"); }} />;

  const allowed = user.allowedModules || ["ot", "hist", "map"];

  const NAV_ITEMS = [
    { id: "dash",   label: "Dashboard",       icon: "activity" },
    { id: "ot",     label: "Interventions",   icon: "clipboard-list" },
    { id: "plan",   label: "Planning",        icon: "calendar" },
    { id: "equip",  label: "Équipements",     icon: "package" },
    { id: "load",   label: "Charge",          icon: "users" },
    { id: "stock",  label: "Stock",           icon: "boxes" },
    { id: "prov",   label: "Prestataires",    icon: "truck" },
    { id: "report", label: "Rapports",        icon: "file-text" },
    { id: "hist",   label: "Historique",      icon: "history" },
    { id: "reco",   label: "Recommandations", icon: "lightbulb" },
    { id: "map",    label: "Carte",           icon: "map-pin" },
    { id: "admin",  label: "Administration",  icon: "users-cog" },
  ];

  // Filtre les onglets selon les droits du rôle
  const visibleNav = NAV_ITEMS.filter(item => allowed.includes(item.id));
  const activeTab = allowed.includes(tab) ? tab : (visibleNav[0]?.id || "account");

  function renderModule() {
    switch (activeTab) {
      case "dash":   return <DashboardModule ots={ots} equipments={equipments} />;
      case "ot":     return <OTModule ots={ots} setOts={setOts} equipments={equipments} users={users} />;
      case "plan":   return <PlanningModule ots={ots} />;
      case "equip":  return <EquipmentModule equipments={equipments} />;
      case "load":   return <WorkloadModule users={users} ots={ots} />;
      case "stock":  return <StockModule />;
      case "prov":   return <ProvidersModule />;
      case "report": return <ReportsModule ots={ots} />;
      case "hist":   return <HistoryModule equipments={equipments} ots={ots} />;
      case "reco":   return <RecommendationsModule ots={ots} />;
      case "map":    return <MapModule equipments={equipments} />;
      case "admin":  return <AdminModule user={user} />;
      case "account":return <AccountModule user={user} />;
      default:       return <DashboardModule ots={ots} equipments={equipments} />;
    }
  }

  return (
    <div>
      <style>{globalCSS}</style>
      <nav className="nav">
        <div className="nav-brand">
          <Icon name="layout-grid" size={16} />
          <span className="nav-brand-title">GMAO CIMKO</span>
        </div>

        {visibleNav.map(item => (
          <button key={item.id} className={`nav-btn ${activeTab === item.id ? "active" : ""}`} onClick={() => setTab(item.id)}>
            <Icon name={item.icon} size={13} /> {item.label}
          </button>
        ))}

        <button className={`nav-btn ${activeTab === "account" ? "active" : ""}`} onClick={() => setTab("account")}>
          <Icon name="shield-check" size={13} /> Sécurité
        </button>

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

      {renderModule()}
    </div>
  );
}

const root = ReactDOM.createRoot(document.getElementById("root"));
root.render(<App />);
