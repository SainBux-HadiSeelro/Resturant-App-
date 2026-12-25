// Scripts ke liye database: wohi file aur Turso settings jo app use karti hai (src/server/db.ts)
import fs from "node:fs";
import path from "node:path";
import { connect } from "@tursodatabase/sync";

export function loadEnv() {
  for (const f of [".env.local", ".env"]) {
    const file = path.resolve(f);
    if (!fs.existsSync(file)) continue;
    for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"|"$/g, "");
    }
  }
}

export const dbFile = () => path.resolve(process.env.DB_FILE || path.join("data", "restaurant.db"));
export const remoteUrl = () => process.env.TURSO_DATABASE_URL?.trim() || null;

export async function openDb() {
  fs.mkdirSync(path.dirname(dbFile()), { recursive: true });
  const fresh = !fs.existsSync(dbFile());
  try {
    return await connect({
      path: dbFile(),
      url: remoteUrl,
      authToken: process.env.TURSO_AUTH_TOKEN?.trim() || undefined,
      clientName: "restaurant-pos",
      fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(120_000) }),
    });
  } catch (e) {
    if (fresh && remoteUrl()) throw new Error(`The first start needs internet to download the database from Turso: ${e.message}`);
    throw e;
  }
}

/** db/migrations/*.sql tarteeb se, har file ek transaction me */
export async function migrate(db, log = console.log) {
  await db.exec("CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')))");
  const done = new Set((await db.all("SELECT name FROM schema_migrations")).map((r) => r.name));
  const dir = path.resolve("db/migrations");
  for (const f of fs.readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
    if (done.has(f)) continue;
    await db.exec("BEGIN IMMEDIATE");
    try {
      await db.exec(fs.readFileSync(path.join(dir, f), "utf8"));
      await db.run("INSERT INTO schema_migrations(name) VALUES (?)", [f]);
      await db.exec("COMMIT");
      log("✓", f);
    } catch (e) {
      await db.exec("ROLLBACK").catch(() => {});
      throw new Error(`${f}: ${e.message}`);
    }
  }
}
