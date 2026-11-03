// =====================================================================
// Hachage et politique de mots de passe (bcrypt, pur JS → aucun build)
// =====================================================================
import bcrypt from "bcryptjs";
import { config } from "./config.js";

const WEAK = new Set([
  "password", "password1", "motdepasse", "motdepasse1", "123456", "12345678",
  "123456789", "azerty", "qwerty", "admin", "admin123", "demo1234", "cimko",
  "cimko2026", "passw0rd", "iloveyou", "welcome1", "changeme", "test1234",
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
 * Retourne la liste des règles non respectées (vide = mot de passe valide).
 * Applique : longueur mini, lettre, chiffre, caractère spécial, pas d'espace,
 * pas de mot de passe courant, pas de recopie de l'email / du matricule.
 */
export function passwordIssues(plain, context = {}) {
  const pwd = String(plain ?? "");
  const issues = [];
  const min = Number(config?.minPasswordLength) || 10;

  if (pwd.length < min) issues.push(`au moins ${min} caractères`);
  if (!/[A-Za-z]/.test(pwd)) issues.push("au moins une lettre");
  if (!/[0-9]/.test(pwd)) issues.push("au moins un chiffre");
  if (!/[^A-Za-z0-9]/.test(pwd)) issues.push("au moins un caractère spécial");
  if (/\s/.test(pwd)) issues.push("aucun espace");
  if (WEAK.has(pwd.toLowerCase())) issues.push("un mot de passe moins courant");

  const email = String(context.email || "").toLowerCase();
  const local = email.includes("@") ? email.split("@")[0] : email;
  if (local && local.length >= 3 && pwd.toLowerCase().includes(local)) {
    issues.push("ne doit pas contenir votre email");
  }
  const matricule = String(context.matricule || "").toLowerCase();
  if (matricule.length >= 3 && pwd.toLowerCase().includes(matricule)) {
    issues.push("ne doit pas contenir votre matricule");
  }
  // bcrypt ignore les octets au-delà de 72
  if (Buffer.byteLength(pwd, "utf8") > 72) issues.push("moins de 72 octets");
  return issues;
}
