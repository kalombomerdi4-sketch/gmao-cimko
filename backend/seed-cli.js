// Réinitialise la base avec le jeu de données de démonstration.
import { db, seedIfEmpty } from "./db.js";
process.argv.push("--force");
seedIfEmpty();
console.log("[seed] terminé");
db.close();
