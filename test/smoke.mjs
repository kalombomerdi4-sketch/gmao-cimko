// =====================================================================
// Test de fumée — vérifie l'authentification, le RBAC et les flux CRUD.
// Usage : node test/smoke.mjs  (serveur démarré sur PORT, défaut 3000)
// =====================================================================
import assert from "node:assert/strict";

const BASE = process.env.BASE_URL || `http://127.0.0.1:${process.env.PORT || 3000}`;
const PWD = process.env.SEED_PASSWORD || "Cimko@2026";
let pass = 0;
let fail = 0;

async function call(path, { method = "GET", token, body, cookie } = {}) {
  const headers = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;
  if (cookie) headers.Cookie = cookie;
  const res = await fetch(BASE + path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* non JSON */ }
  return { status: res.status, body: json, raw: text, setCookie: res.headers.getSetCookie?.() || [] };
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

await check("GET /api/health répond 200", async () => {
  const r = await call("/api/health");
  assert.equal(r.status, 200);
  assert.equal(r.body.ok, true);
});

await check("route protégée sans jeton → 401", async () => {
  const r = await call("/api/ots");
  assert.equal(r.status, 401);
});

await check("connexion valide renvoie un jeton et l'utilisateur", async () => {
  const r = await call("/api/auth/login", { method: "POST", body: { identifier: "k.mbuyi@cimko.cd", password: PWD } });
  assert.equal(r.status, 200, r.raw);
  assert.ok(r.body.accessToken?.length > 50);
  assert.equal(r.body.user.role, "gestionnaire");
  assert.equal(r.body.user.passwordHash, undefined, "le hash ne doit jamais sortir de l'API");
});

await check("mot de passe erroné → 401", async () => {
  const r = await call("/api/auth/login", { method: "POST", body: { identifier: "k.mbuyi@cimko.cd", password: "faux-mot-de-passe" } });
  assert.equal(r.status, 401);
});

await check("refresh par cookie httpOnly → nouveau jeton", async () => {
  const login = await call("/api/auth/login", { method: "POST", body: { identifier: "k.mbuyi@cimko.cd", password: PWD } });
  const cookie = login.setCookie.find((c) => c.startsWith("gmao_rt="))?.split(";")[0];
  assert.ok(cookie, "cookie de refresh absent");
  const r = await call("/api/auth/refresh", { method: "POST", cookie });
  assert.equal(r.status, 200);
  assert.ok(r.body.accessToken?.length > 50);
});

const admin = await call("/api/auth/login", { method: "POST", body: { identifier: "k.mbuyi@cimko.cd", password: PWD } });
const T = admin.body.accessToken;

await check("RBAC : technicien refusé sur /api/users", async () => {
  const tech = await call("/api/auth/login", { method: "POST", body: { identifier: "b.ntambwe@cimko.cd", password: PWD } });
  const r = await call("/api/users", { token: tech.body.accessToken });
  assert.equal(r.status, 403);
});

await check("RBAC : technicien autorisé sur /api/ots", async () => {
  const tech = await call("/api/auth/login", { method: "POST", body: { identifier: "b.ntambwe@cimko.cd", password: PWD } });
  const r = await call("/api/ots", { token: tech.body.accessToken });
  assert.equal(r.status, 200);
  assert.ok(Array.isArray(r.body));
});

await check("création d'OT avec données valides", async () => {
  const r = await call("/api/ots", {
    method: "POST", token: T,
    body: { equipmentTag: "111.AF060M01", type: "correctif", priority: "haute", description: "Test de fumée automatisé" },
  });
  assert.equal(r.status, 201, r.raw);
  assert.match(r.body.number, /^OT-EL-\d{4}-\d{4}$/);
  assert.equal(r.body.status, "cree");
});

await check("création d'OT refusée : type invalide", async () => {
  const r = await call("/api/ots", {
    method: "POST", token: T,
    body: { equipmentTag: "111.AF060M01", type: "nimporte", description: "x" },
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
  const r = await call("/api/parts/p1/movement", { method: "POST", token: T, body: { type: "entree", qty: 3, reason: "Test" } });
  assert.equal(r.status, 200);
  assert.ok(r.body.qty > 0);
});

await check("mouvement de stock : sortie excessive refusée", async () => {
  const r = await call("/api/parts/p1/movement", { method: "POST", token: T, body: { type: "sortie", qty: 999999, reason: "Test" } });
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
  const tech = await call("/api/auth/login", { method: "POST", body: { identifier: "b.ntambwe@cimko.cd", password: PWD } });
  const ko = await call("/api/stats/audit", { token: tech.body.accessToken });
  assert.equal(ko.status, 403);
});

await check("déconnexion révoque la session", async () => {
  const login = await call("/api/auth/login", { method: "POST", body: { identifier: "k.mbuyi@cimko.cd", password: PWD } });
  const cookie = login.setCookie.find((c) => c.startsWith("gmao_rt="))?.split(";")[0];
  await call("/api/auth/logout", { method: "POST", cookie });
  const r = await call("/api/auth/refresh", { method: "POST", cookie });
  assert.equal(r.status, 401);
});

console.log(`\n${pass} test(s) réussi(s), ${fail} échec(s)\n`);
process.exit(fail === 0 ? 0 : 1);
