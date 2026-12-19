// =====================================================================
// Validation et erreurs HTTP normalisées (aucune dépendance externe)
// =====================================================================

export class HttpError extends Error {
  constructor(status, message, extra = {}) {
    super(message);
    this.status = status;
    this.expose = true;
    Object.assign(this, extra);
  }
}

export const bad = (msg, extra) => new HttpError(400, msg, extra);
export const unauthorized = (msg = "Authentification requise.") => new HttpError(401, msg);
export const forbidden = (msg = "Accès refusé.") => new HttpError(403, msg);
export const notFound = (msg = "Ressource introuvable.") => new HttpError(404, msg);
export const conflict = (msg = "Conflit de données.") => new HttpError(409, msg);

/** Normalise un texte : retire les caractères de contrôle, trim, espaces multiples. */
export function clean(value) {
  if (value === null || value === undefined) return "";
  return String(value)
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

export function str(value, { name = "champ", min = 1, max = 500, optional = false } = {}) {
  const v = clean(value);
  if (!v) {
    if (optional) return "";
    throw bad(`Le champ « ${name} » est obligatoire.`);
  }
  if (v.length < min) throw bad(`Le champ « ${name} » doit contenir au moins ${min} caractères.`);
  if (v.length > max) throw bad(`Le champ « ${name} » ne peut dépasser ${max} caractères.`);
  return v;
}

export function email(value, { optional = false, name = "email" } = {}) {
  const v = clean(value).toLowerCase();
  if (!v) {
    if (optional) return "";
    throw bad(`Le champ « ${name} » est obligatoire.`);
  }
  if (v.length > 160 || !/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(v)) {
    throw bad("Adresse email invalide.");
  }
  return v;
}

export function oneOf(value, allowed, name = "valeur") {
  const v = clean(value);
  if (!allowed.includes(v)) {
    throw bad(`« ${name} » invalide. Valeurs acceptées : ${allowed.join(", ")}.`);
  }
  return v;
}

export function int(value, { name = "valeur", min = -Infinity, max = Infinity, optional = false, fallback } = {}) {
  if (value === undefined || value === null || value === "") {
    if (fallback !== undefined) return fallback;
    if (optional) return null;
    throw bad(`Le champ « ${name} » est obligatoire.`);
  }
  const n = Number(value);
  if (!Number.isFinite(n) || !Number.isInteger(n)) throw bad(`Le champ « ${name} » doit être un entier.`);
  if (n < min || n > max) throw bad(`Le champ « ${name} » doit être compris entre ${min} et ${max}.`);
  return n;
}

export function num(value, { name = "valeur", min = -Infinity, max = Infinity, optional = false, fallback } = {}) {
  if (value === undefined || value === null || value === "") {
    if (fallback !== undefined) return fallback;
    if (optional) return null;
    throw bad(`Le champ « ${name} » est obligatoire.`);
  }
  const n = Number(value);
  if (!Number.isFinite(n)) throw bad(`Le champ « ${name} » doit être un nombre.`);
  if (n < min || n > max) throw bad(`Le champ « ${name} » doit être compris entre ${min} et ${max}.`);
  return n;
}

export function bool(value, { fallback = false } = {}) {
  if (value === undefined || value === null) return fallback;
  if (typeof value === "boolean") return value;
  return ["1", "true", "yes", "on"].includes(String(value).toLowerCase());
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
/** Vrai uniquement pour une date calendaire réelle (rejette 2026-02-31, 2026-13-01…). */
export function isDate(value) {
  const v = clean(value);
  if (!ISO_DATE.test(v)) return false;
  const [year, month, day] = v.split("-").map(Number);
  const dt = new Date(Date.UTC(year, month - 1, day));
  return dt.getUTCFullYear() === year && dt.getUTCMonth() === month - 1 && dt.getUTCDate() === day;
}

export function date(value, { name = "date", optional = false } = {}) {
  const v = clean(value);
  if (!v) {
    if (optional) return null;
    throw bad(`Le champ « ${name} » est obligatoire (format AAAA-MM-JJ).`);
  }
  if (!isDate(v)) {
    throw bad(`Le champ « ${name} » doit être une date réelle au format AAAA-MM-JJ.`);
  }
  return v;
}

/** N'accepte que les clés listées (liste blanche anti mass-assignment). */
export function pick(obj, keys) {
  const out = {};
  if (!obj || typeof obj !== "object") return out;
  for (const k of keys) if (Object.prototype.hasOwnProperty.call(obj, k)) out[k] = obj[k];
  return out;
}

/** Échappe les jokers LIKE pour les recherches utilisateur. */
export function escapeLike(value) {
  return String(value).replace(/[\\%_]/g, (m) => "\\" + m);
}

/** Valide un identifiant (id technique généré côté serveur). */
export function id(value, name = "identifiant") {
  const v = clean(value);
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(v)) throw bad(`« ${name} » invalide.`);
  return v;
}

/** Nettoie un tableau JSON générique (limite la taille). */
export function array(value, { max = 50, name = "liste" } = {}) {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) throw bad(`Le champ « ${name} » doit être un tableau.`);
  if (value.length > max) throw bad(`Le champ « ${name} » ne peut dépasser ${max} éléments.`);
  return value;
}
