// Réinitialise la base avec le jeu de données de démonstration.
import { db, seedIfEmpty } from "./db.js";
process.argv.push("--force");
try {
  await seedIfEmpty();
  console.log("[seed] terminé");
} finally {
  db.close();
}
