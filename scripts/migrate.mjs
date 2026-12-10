// db/migrations/*.sql ko tarteeb se chalata hai. Chalane ka tareeqa: npm run db:migrate
import fs from "node:fs";
import path from "node:path";
import pg from "pg";

function loadEnv(file) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"|"$/g, "");
  }
}
loadEnv(path.resolve(".env.local"));
loadEnv(path.resolve(".env"));

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL .env me nahi mila (.env.example dekhein).");
  process.exit(1);
}

// Database na ho to bana do
const u = new URL(url);
const dbName = decodeURIComponent(u.pathname.slice(1));
{
  const admin = new URL(url);
  admin.pathname = "/postgres";
  const c = new pg.Client({ connectionString: admin.toString() });
  await c.connect();
  const r = await c.query("SELECT 1 FROM pg_database WHERE datname = $1", [dbName]);
  if (r.rowCount === 0) {
    await c.query(`CREATE DATABASE "${dbName.replace(/"/g, "")}"`);
    console.log(`Database "${dbName}" bana diya.`);
  }
  await c.end();
}

const client = new pg.Client({ connectionString: url });
await client.connect();
await client.query("CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())");
const done = new Set((await client.query("SELECT name FROM schema_migrations")).rows.map((r) => r.name));
const dir = path.resolve("db/migrations");
const files = fs.readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
for (const f of files) {
  if (done.has(f)) continue;
  const sql = fs.readFileSync(path.join(dir, f), "utf8");
  await client.query("BEGIN");
  try {
    await client.query(sql);
    await client.query("INSERT INTO schema_migrations(name) VALUES ($1)", [f]);
    await client.query("COMMIT");
    console.log("✓", f);
  } catch (e) {
    await client.query("ROLLBACK");
    console.error("✗", f, e.message);
    process.exit(1);
  }
}
console.log("Database tayyar hai.");
await client.end();
