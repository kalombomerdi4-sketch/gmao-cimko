// =====================================================================
// Métadonnées publiques (rôles, départements, permissions) — sans données
// personnelles : sert au rendu de l'écran de connexion.
// =====================================================================
import express from "express";
import fs from "node:fs";
import { ROLES, DEPARTMENTS, PERMISSION_MATRIX, ROLE_MODULES } from "../seed.js";
import { config } from "../config.js";

const router = express.Router();
const APP_VERSION = (() => {
  try {
    return JSON.parse(fs.readFileSync(new URL("../../package.json", import.meta.url), "utf8")).version;
  } catch {
    return "0.0.0";
  }
})();

router.get("/health", (req, res) => {
  res.json({ ok: true, service: "gmao-cimko", env: config.nodeEnv, ts: Date.now() });
});

router.get("/meta", (req, res) => {
  res.json({
    appName: "GMAO CIMKO",
    company: "CIMKO Cement — RDC",
    version: APP_VERSION,
    roles: ROLES,
    departments: DEPARTMENTS,
    permissionMatrix: PERMISSION_MATRIX,
    roleModules: ROLE_MODULES,
    selfRegister: config.allowSelfRegister,
    minPasswordLength: config.minPasswordLength,
    demoAccounts: config.seedDemo
      ? ["k.mbuyi@cimko.cd", "k.ntumba@cimko.cd", "b.ntambwe@cimko.cd"]
      : [],
  });
});

export default router;
