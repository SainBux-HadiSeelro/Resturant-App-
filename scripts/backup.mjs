// Haath se backup (app band ho tab): backups\restaurant-YYYYMMDD-HHMM.db
// App chalte hue roz khud backup banata hai; yeh script sirf app band ho tab.
import fs from "node:fs";
import path from "node:path";
import { loadEnv, openDb } from "./db-lib.mjs";

loadEnv();
let db;
try {
  db = await openDb();
} catch (e) {
  if (/lock/i.test(e.message)) {
    console.error("Restaurant POS is running. Close it first (while it runs, a backup is made by itself every day).");
  } else console.error("✗", e.message);
  process.exit(1);
}
const p = (n) => String(n).padStart(2, "0");
const d = new Date();
const dir = path.resolve(process.env.BACKUP_DIR || "backups");
fs.mkdirSync(dir, { recursive: true });
const file = path.join(dir, `restaurant-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.db`);
try {
  await db.exec(`VACUUM INTO '${file.replace(/'/g, "''")}'`);
  // Copy ki khali WAL file ki zaroorat nahi
  if (fs.existsSync(`${file}-wal`) && fs.statSync(`${file}-wal`).size === 0) fs.rmSync(`${file}-wal`);
  console.log("Backup created:", file);
} finally {
  await db.close();
}
