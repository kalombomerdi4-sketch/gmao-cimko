// =====================================================================
// Adaptateur SQLite : utilise better-sqlite3 si disponible (binaire natif),
// sinon le module intégré node:sqlite (Node >= 22.5) — aucun build requis.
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

export function openDatabase(file) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const BetterSqlite = loadBetterSqlite();
  if (BetterSqlite) {
    const db = new BetterSqlite(file);
    db.kind = "better-sqlite3";
    return db;
  }
  console.log("[sqlite] better-sqlite3 absent → bascule sur node:sqlite");
  return new NodeSqliteAdapter(file);
}
