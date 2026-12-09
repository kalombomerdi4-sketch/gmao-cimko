// =====================================================================
// Premier démarrage « base réelle » : crée le compte Gestionnaire
// à partir des variables d'environnement quand la base est vide
// (et que le jeu de démonstration est désactivé : SEED_DEMO=false).
// Chargé avant le serveur via « node --import ./backend/bootstrap.js ».
// =====================================================================
import { db, nowIso, newId, audit } from "./db.js";
import { hashPassword } from "./password.js";

try {
  const count = db.prepare("SELECT COUNT(*) AS n FROM users").get().n;
  if (count === 0) {
    const nom = (process.env.BOOTSTRAP_ADMIN_NAME || "Gestionnaire").trim();
    const matricule = (process.env.BOOTSTRAP_ADMIN_MATRICULE || "").trim().toUpperCase();
    const email = (process.env.BOOTSTRAP_ADMIN_EMAIL || "").trim().toLowerCase();
    const password = process.env.BOOTSTRAP_ADMIN_PASSWORD || "";

    if (!matricule || !email || password.length < 10) {
      console.warn(
        "[bootstrap] Base vide et aucun compte créé : définissez BOOTSTRAP_ADMIN_MATRICULE, " +
          "BOOTSTRAP_ADMIN_EMAIL et BOOTSTRAP_ADMIN_PASSWORD (10 caractères minimum)."
      );
    } else {
      const ts = nowIso();
      const id = newId("usr");
      db.prepare(
        `INSERT INTO users(id,nom,matricule,email,role,dept,actif,phone,zone,password_hash,
          must_change_password,password_updated_at,created_at,updated_at)
         VALUES(?,?,?,?,?,?,1,'','',?,1,?,?,?)`
      ).run(id, nom, matricule, email, "gestionnaire", null, hashPassword(password), ts, ts, ts);
      audit({
        actor: { id, nom },
        action: "bootstrap_admin",
        entity: "user",
        entityId: id,
        detail: `Compte gestionnaire initial créé (${matricule})`,
      });
      console.log(`[bootstrap] compte gestionnaire créé : ${matricule} (mot de passe à changer à la première connexion).`);
    }
  }
} catch (e) {
  console.error("[bootstrap] échec :", e.message);
}
