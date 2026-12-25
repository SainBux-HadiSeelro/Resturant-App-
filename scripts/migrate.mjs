// Database tayyar karta hai: tables banata/badalta hai (db/migrations). Chalane ka tareeqa: npm run db:migrate
// App band ho tab chalayein.
import { loadEnv, migrate, openDb, remoteUrl } from "./db-lib.mjs";

loadEnv();
const db = await openDb();
try {
  if (remoteUrl()) {
    // Cloud me koi aur tabdeeli ho to pehle woh
    await db.pull().catch((e) => console.log("(Turso pull skipped:", e.message.split("\n")[0], ")"));
  }
  await migrate(db);
  if (remoteUrl()) {
    await db
      .push()
      .then(() => console.log("Sent to Turso Cloud."))
      .catch((e) => console.log("(No internet: will send to Turso later.", e.message.split("\n")[0], ")"));
  }
  console.log("Database is ready.");
} catch (e) {
  console.error("✗", e.message);
  process.exitCode = 1;
} finally {
  await db.close();
}
