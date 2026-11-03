// =====================================================================
// Hachage et politique de mots de passe (simplifiée pour l'usine)
// =====================================================================
import bcrypt from "bcryptjs";
import { config } from "./config.js";

/** Hache un mot de passe (bloquant — réservé au seed / migrations). */
export function hashPassword(plain) {
  const rounds = Number(config?.bcryptRounds) || 10;
  return bcrypt.hashSync(String(plain), rounds);
}

/** Hache un mot de passe (non bloquant — utilisé par les routes). */
export function hashPasswordAsync(plain) {
  const rounds = Number(config?.bcryptRounds) || 10;
  return bcrypt.hash(String(plain), rounds);
}

/** Compare un mot de passe en clair à un hash bcrypt. Ne lève jamais. */
export function verifyPassword(plain, hash) {
  if (!hash) return false;
  try {
    return bcrypt.compareSync(String(plain), String(hash));
  } catch {
    return false;
  }
}

/**
 * Règle simplifiée : au moins 4 caractères, pas de casse-tête avec les symboles.
 */
export function passwordIssues(plain) {
  const pwd = String(plain ?? "");
  const issues = [];
  if (pwd.length < 4) {
    issues.push("au moins 4 caractères");
  }
  return issues;
}
