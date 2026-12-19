// =====================================================================
// Hachage et politique de mots de passe.
// =====================================================================
import bcrypt from "bcryptjs";
import { config } from "./config.js";

const COMMON_PASSWORDS = new Set([
  "password", "password1", "motdepasse", "motdepasse1", "azerty123", "123456789",
  "1234567890", "qwerty123", "admin1234", "admin12345", "cimko2026", "gmao1234",
  "changeme", "changeme123", "bienvenue1",
]);

/** Hache un mot de passe (bloquant — réservé au seed / migrations). */
export function hashPassword(plain) {
  const rounds = Number(config?.bcryptRounds) || 12;
  return bcrypt.hashSync(String(plain), rounds);
}

/** Hache un mot de passe (non bloquant — utilisé par les routes). */
export function hashPasswordAsync(plain) {
  const rounds = Number(config?.bcryptRounds) || 12;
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
 * Politique de mot de passe alignée sur `MIN_PASSWORD_LENGTH` (10 par défaut) :
 * longueur minimale, motif évité (autant de types de caractères que possible),
 * et pas d'identifiant personnel (matricule, email) ni de mot de passe courant.
 */
export function passwordIssues(plain, { email = "", matricule = "" } = {}) {
  const pwd = String(plain ?? "");
  const min = Number(config?.minPasswordLength) || 10;
  const issues = [];
  if (pwd.length < min) issues.push(`au moins ${min} caractères`);
  if (pwd.length > 200) issues.push("200 caractères maximum");
  const normalized = pwd.toLowerCase();
  if (COMMON_PASSWORDS.has(normalized)) issues.push("pas un mot de passe courant");
  const localPart = String(email || "").split("@")[0].toLowerCase();
  if (localPart.length >= 4 && normalized.includes(localPart)) issues.push("ne doit pas contenir votre email");
  const mat = String(matricule || "").toLowerCase();
  if (mat.length >= 4 && normalized.includes(mat)) issues.push("ne doit pas contenir votre matricule");
  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((re) => re.test(pwd)).length;
  if (pwd.length >= min && kinds < 2) issues.push("mélangez au moins deux types de caractères (lettres, chiffres, symboles)");
  return issues;
}
