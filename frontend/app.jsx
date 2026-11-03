// =====================================================================
// GMAO CIMKO — Application intégrée
// Pile : React 18 (loaded via CDN, pas de build) + Recharts + Lucide
// Backend : Express + SQLite (better-sqlite3)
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
body { margin: 0; font-family: 'Inter', system-ui, sans-serif; background: ${COLORS.bg}; color: ${COLORS.text}; font-size: 13.5px; }
.mono { font-family: 'IBM Plex Mono', monospace; letter-spacing: 0.02em; }
.barlow { font-family: 'Barlow', sans-serif; font-weight: 700; letter-spacing: 0.01em; }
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
.field { display:flex; flex-direction:column; gap:6px; font-size: 12.5px; color:#5B6B7A; font-weight: 600; }
.field input, .field select { background:#F8FBFC; border:1px solid #D3DBE1; border-radius:7px; padding: 9px 11px; color:#1B2A38; font-size: 13.5px; outline:none; }
.field-row { display:flex; gap:10px; }
.field-row .field { flex:1; }
.icon-btn { background:transparent; border:none; color:#93A2AF; cursor:pointer; padding: 6px; border-radius:6px; display:inline-flex; align-items:center; justify-content:center; }
.kpi-grid { display:grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 14px; margin-bottom: 20px; }
.kpi-card { background:white; border:1px solid ${COLORS.border}; border-radius: 14px; padding: 16px; display:flex; align-items:center; gap: 12px; }
.kpi-icon { width: 38px; height: 38px; border-radius: 9px; background:#E4F5FB; color:#175582; display:flex; align-items:center; justify-content:center; flex-shrink: 0; }
.kpi-val { font-family:'Barlow'; font-size: 24px; font-weight:800; color:#0E3A5C; line-height:1; }
`;

const T = {
  fr: {
    appName: "GMAO CIMKO", company: "Cimenterie Kongo · Nyumba Ya Akiba",
    login: "Connexion", register: "Créer un compte", identifier: "Matricule ou email", password: "Mot de passe",
    signin: "Se connecter", logout: "Déconnexion", m_admin: "Administration des comptes", m_dash: "Dashboard",
  },
  en: {
    appName: "CMMS CIMKO", company: "Cimenterie Kongo · Nyumba Ya Akiba",
    login: "Sign in", register: "Create account", identifier: "Badge or email", password: "Password",
    signin: "Sign in", logout: "Sign out", m_admin: "User Administration", m_dash: "Dashboard",
  }
};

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

// =====================================================================
// Écran de Connexion
// =====================================================================
function AuthScreen({ lang, setLang, onLogin }) {
  const t = T[lang] || T.fr;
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
            <div className="auth-title">{t.appName}</div>
            <div className="auth-sub">{t.company}</div>
          </div>
        </div>

        {err && <div className="auth-error"><Icon name="alert-triangle" size={14} /> {err}</div>}

        <form onSubmit={submitLogin}>
          <div className="auth-field"><span>{t.identifier}</span>
            <input value={identifier} onChange={e => setIdentifier(e.target.value)} placeholder="EL-0142 ou email" required />
          </div>
          <div className="auth-field"><span>{t.password}</span>
            <div style={{ position: "relative" }}>
              <input type={showPwd ? "text" : "password"} value={password} onChange={e => setPassword(e.target.value)} placeholder="••••••••" required style={{ paddingRight: 38 }} />
              <button type="button" onClick={() => setShowPwd(v => !v)}
                style={{ position: "absolute", right: 8, top: "50%", transform: "translateY(-50%)", border: "none", background: "transparent", cursor: "pointer", color: "#93A2AF" }}>
                <Icon name={showPwd ? "eye-off" : "eye"} size={15} />
              </button>
            </div>
          </div>
          <button className="auth-submit" disabled={loading}><Icon name="lock" size={14} /> &nbsp;{loading ? "Connexion…" : t.signin}</button>
          <div className="auth-note">
            Compte Gestionnaire démo : <b>k.mbuyi@cimko.cd</b> / <b>Cimko@2026</b>
          </div>
        </form>
      </div>
    </div>
  );
}

// =====================================================================
// Module Administration : Mots de passe clairs & Suppression
// =====================================================================
function AdminModule({ user, lang }) {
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
    if (!form.nom || !form.matricule || !form.email) return alert("Veuillez remplir tous les champs.");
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

        // Ouvre la boîte permanente affichant le mot de passe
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
      alert("Erreur serveur : " + e.message);
    }
  }

  async function removeUser(u) {
    if (!confirm(`Supprimer définitivement le compte de ${u.nom} (${u.matricule}) ?`)) return;
    try {
      await Api.del("/api/users/" + u.id);
      setUsers(users.filter(x => x.id !== u.id));
      alert("Compte supprimé avec succès.");
    } catch (e) {
      alert("Impossible de supprimer : " + e.message);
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
          <div className="title">Administration & Comptes</div>
          <div className="sub">Gestion des accès et réinitialisation des mots de passe</div>
        </div>
        <div className="module-stats">
          <div className="stat"><div className="stat-num">{users.length}</div><div className="stat-label">comptes au total</div></div>
          <div className="stat"><div className="stat-num ok">{users.filter(u=>u.actif).length}</div><div className="stat-label">actifs</div></div>
        </div>
      </div>

      <div className="toolbar">
        <div className="search">
          <Icon name="search" size={14} />
          <input placeholder="Rechercher par nom, matricule ou email…" value={q} onChange={e=>setQ(e.target.value)} />
        </div>
        <div className="filter-pills" style={{ display: "flex", gap: 6 }}>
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

      {/* Formulaire Modal */}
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

      {/* Boîte de confirmation PERMANENTE avec les accès */}
      {createdSummary && (
        <Modal title="Compte créé avec succès !" onClose={()=>setCreatedSummary(null)} footer={
          <button className="btn primary" onClick={()=>setCreatedSummary(null)}>J'ai bien noté les accès</button>
        }>
          <div style={{ background: "#E4F5EC", border: "1px solid #1E8E5A", borderRadius: 8, padding: 14 }}>
            <div style={{ fontSize: 13, color: "#1B2A38", marginBottom: 8 }}>
              Notez ou copiez ces accès pour l'employé (cette fenêtre reste affichée) :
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
// Application Racine
// =====================================================================
function App() {
  const [user, setUser] = useState(null);
  const [booted, setBooted] = useState(false);
  const [tab, setTab] = useState("admin");

  useEffect(() => {
    Api.refresh().then(resumed => {
      if (resumed?.user) setUser(resumed.user);
      setBooted(true);
    }).catch(() => setBooted(true));
  }, []);

  if (!booted) return <div style={{ padding: 40, textAlign: "center" }}>Chargement GMAO CIMKO…</div>;
  if (!user) return <AuthScreen lang="fr" setLang={()=>{}} onLogin={u => { setUser(u); setTab("admin"); }} />;

  return (
    <div>
      <style>{globalCSS}</style>
      <nav className="nav">
        <div className="nav-brand">
          <Icon name="layout-grid" size={16} />
          <span className="nav-brand-title">GMAO CIMKO</span>
        </div>
        <button className={`nav-btn ${tab === "admin" ? "active" : ""}`} onClick={() => setTab("admin")}>
          <Icon name="users" size={13} /> Administration des comptes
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

      <AdminModule user={user} lang="fr" />
    </div>
  );
}

const root = ReactDOM.createRoot(document.getElementById("root"));
root.render(<App />);
