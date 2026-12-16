// =====================================================================
// Adaptateur base de données.
//  1) Si TURSO_DATABASE_URL est défini → Turso (libSQL) en « réplique
//     embarquée » : lectures locales ultra-rapides, écritures envoyées à
//     la base distante persistante (les données survivent aux redémarrages
//     de Render).
//  2) Sinon → SQLite local : better-sqlite3 si disponible, sinon le module
//     intégré node:sqlite (Node >= 22.5). Ce mode est TEMPORAIRE sur Render
//     gratuit : le disque est effacé à chaque redémarrage.
// =====================================================================
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

function loadBetterSqlite() {
  try {
    const mod = require("better-sqlite3");
    return mod.default || mod;
  } catch {
    return null;
  }
}

function loadNodeSqlite() {
  try {
    const { DatabaseSync } = require("node:sqlite");
    return DatabaseSync;
  } catch {
    return null;
  }
}

function loadLibsql() {
  try {
    const mod = require("libsql");
    return mod.default || mod;
  } catch (e) {
    console.error("[db] module « libsql » introuvable :", e.message);
    return null;
  }
}

class NodeSqliteAdapter {
  constructor(file) {
    const DatabaseSync = loadNodeSqlite();
    if (!DatabaseSync) {
      throw new Error(
        "Aucun moteur SQLite disponible : installez better-sqlite3 (npm install) ou utilisez Node >= 22.5."
      );
    }
    this.db = new DatabaseSync(file);
    this.kind = "node:sqlite";
  }
  exec(sql) {
    this.db.exec(sql);
    return this;
  }
  pragma(stmt) {
    try {
      this.db.exec(`PRAGMA ${stmt}`);
    } catch (e) {
      console.warn("[sqlite] pragma ignoré:", stmt, e.message);
    }
    return this;
  }
  prepare(sql) {
    const stmt = this.db.prepare(sql);
    return {
      all: (...params) => stmt.all(...params),
      get: (...params) => stmt.get(...params),
      run: (...params) => stmt.run(...params),
    };
  }
  close() {
    this.db.close();
  }
}

/** Turso / libSQL — réplique embarquée synchronisée avec la base distante. */
class TursoAdapter {
  constructor(file, url, authToken) {
    const Database = loadLibsql();
    if (!Database) {
      throw new Error(
        "TURSO_DATABASE_URL est défini mais le module « libsql » n'est pas installé (npm install)."
      );
    }
    this.file = file;
    this.syncUrl = url;
    this.authToken = authToken;
    this.asyncDb = null;
    this.syncPromise = null;
    try {
      this.db = new Database(file, { syncUrl: url, authToken });
      this.db.sync();
    } catch (e) {
      throw new Error(
        "Connexion à Turso impossible : " + e.message +
          " — vérifiez TURSO_DATABASE_URL et TURSO_AUTH_TOKEN."
      );
    }
    this.kind = "turso";

    // Resynchronisation périodique (utile si la base est modifiée ailleurs).
    const every = Number(process.env.TURSO_SYNC_SECONDS || 300);
    if (every > 0) {
      const timer = setInterval(() => {
        this.syncAsync().catch((e) => {
          console.warn("[turso] synchronisation périodique échouée :", e.message);
        });
      }, every * 1000);
      if (timer.unref) timer.unref();
    }
  }
  exec(sql) {
    this.db.exec(sql);
    return this;
  }
  sync() {
    this.db.sync();
    return this;
  }
  async syncAsync() {
    if (!this.asyncDb) {
      const AsyncDatabase = require("libsql/promise");
      this.asyncDb = new AsyncDatabase(this.file, { syncUrl: this.syncUrl, authToken: this.authToken });
    }
    if (!this.syncPromise) {
      const current = this.asyncDb.sync();
      this.syncPromise = current;
      try {
        await current;
      } finally {
        if (this.syncPromise === current) this.syncPromise = null;
      }
    } else {
      await this.syncPromise;
    }
  }
  pragma(stmt) {
    try {
      if (typeof this.db.pragma === "function") this.db.pragma(stmt);
      else this.db.exec(`PRAGMA ${stmt}`);
    } catch (e) {
      console.warn("[turso] pragma ignoré:", stmt, "-", e.message);
    }
    return this;
  }
  prepare(sql) {
    const stmt = this.db.prepare(sql);
    return {
      all: (...params) => stmt.all(...params),
      get: (...params) => stmt.get(...params),
      run: (...params) => stmt.run(...params),
    };
  }
  close() {
    this.asyncDb?.close();
    this.db.close();
  }
}

export function openDatabase(file) {
  const dir = path.dirname(file);
  fs.mkdirSync(dir, { recursive: true });

  const tursoUrl = (process.env.TURSO_DATABASE_URL || "").trim();
  const token = (process.env.TURSO_AUTH_TOKEN || "").trim();
  if (process.env.TURSO_REQUIRED === "true" && (!tursoUrl || !token)) {
    throw new Error("TURSO_REQUIRED=true : TURSO_DATABASE_URL et TURSO_AUTH_TOKEN doivent être configurés.");
  }
  if (tursoUrl) {
    if (!token) throw new Error("TURSO_AUTH_TOKEN manquant (jeton d'accès Turso).");
    const db = new TursoAdapter(path.join(dir, "turso-replica.db"), tursoUrl, token);
    console.log("[db] Turso connecté (réplique embarquée) → données persistantes.");
    return db;
  }

  if (process.env.NODE_ENV === "production") {
    console.warn(
      "[db] ⚠ Aucune base externe configurée (TURSO_DATABASE_URL absent) : " +
        "les données seront EFFACÉES à chaque redémarrage."
    );
  }

  const BetterSqlite = loadBetterSqlite();
  if (BetterSqlite) {
    try {
      const db = new BetterSqlite(file);
      db.kind = "better-sqlite3";
      return db;
    } catch (e) {
      console.warn("[sqlite] better-sqlite3 indisponible → bascule sur node:sqlite:", e.message);
    }
  }
  console.log("[sqlite] utilisation de node:sqlite");
  return new NodeSqliteAdapter(file);
}
