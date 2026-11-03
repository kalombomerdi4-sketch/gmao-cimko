// =====================================================================
// Métadonnées publiques (rôles, départements, permissions) — sans données
// personnelles : sert au rendu de l'écran de connexion.
// =====================================================================
import express from "express";
import { ROLES, DEPARTMENTS, PERMISSION_MATRIX, ROLE_MODULES } from "../seed.js";
import { config } from "../config.js";

const router = express.Router();

router.get("/health", (req, res) => {
  res.json({ ok: true, service: "gmao-cimko", env: config.nodeEnv, ts: Date.now() });
});

router.get("/meta", (req, res) => {
  res.json({
    appName: "GMAO CIMKO",
    company: "CIMKO Cement — RDC",
    version: "2.0.0",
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
