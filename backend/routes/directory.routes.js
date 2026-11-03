// =====================================================================
// Annuaire allégé : accessible à tout utilisateur authentifié, ne
// divulgue ni email ni téléphone (utilisé par les modules OT/Planning).
// =====================================================================
import express from "express";
import { db } from "../db.js";
import { authenticate } from "../auth.js";

const router = express.Router();
router.use(authenticate);

router.get("/", (req, res) => {
  const rows = db
    .prepare("SELECT id,nom,matricule,role,dept,actif,zone FROM users WHERE actif=1 ORDER BY nom")
    .all();
  res.json(
    rows.map((u) => ({
      id: u.id, nom: u.nom, matricule: u.matricule, role: u.role,
      dept: u.dept || null, actif: !!u.actif, zone: u.zone || "",
    }))
  );
});

export default router;
