import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { randomInt } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { connect, type Database } from "@tursodatabase/sync";

/**
 * Database: Turso (SQLite). Data isi PC ki file (data/restaurant.db) me rehta hai, is liye
 * internet ke baghair bhi sab chalta hai. .env me TURSO_DATABASE_URL aur TURSO_AUTH_TOKEN hon
 * to har bill internet aate hi Turso Cloud me bhi chala jata hai (aur wahan ki tabdeeliyan yahan).
 *
 * Saari queries ek ek kar ke chalti hain (mutex): transaction ke beech koi doosri query nahi ghusti.
 *
 * POS_CLOUD=1 (online website, jaise Vercel par): Turso Cloud se data ki copy temp folder me aati hai.
 * Parhne se pehle (har 5 second) aur likhne se pehle hamesha taaza hoti hai; har badlav usi waqt Turso
 * Cloud par bheja jata hai. Na pohanche to copy mita di jati hai aur user ko "dobara koshish" kaha jata
 * hai, taake online kabhi aisi cheez na rahe jo Turso me nahi.
 *
 * Do jagah se likhne ka usool: naye record ka id hamesha random (newId), online bills ka number alag
 * silsila (W), aur aisi koi UNIQUE shart nahi jo PC aur online me takra sake: Turso sync takrane wala
 * record chupke se mita deta hai.
 */

export const TZ = process.env.APP_TZ || "Asia/Karachi";
/** Online website: POS_CLOUD=1, ya Vercel par khud (Vercel apna VERCEL=1 deta hai; wahan PC wali data file ban hi nahi sakti) */
export const CLOUD = ["1", "true", "yes"].includes(String(process.env.POS_CLOUD ?? "").trim().toLowerCase()) || process.env.VERCEL === "1";
export class ReadOnlyError extends Error {
  constructor() {
    super("This is only possible on the restaurant PC.");
  }
}
/** Online badlav Turso Cloud tak nahi pohancha: kuch save nahi hua */
export class CloudSaveError extends Error {}

/** Naye record ka id: PC aur online dono taraf kabhi ek jaisa nahi (JS number ki had ke andar) */
export const newId = () => randomInt(2 ** 40, 2 ** 47);

/** Waqt hamesha UTC ISO text me: 2026-12-25T13:53:39.559Z (JS ka toISOString jaisa) */
export const NOW = "strftime('%Y-%m-%dT%H:%M:%fZ','now')";
export const nowPlus = (mod: string) => `strftime('%Y-%m-%dT%H:%M:%fZ','now','${mod.replace(/[^0-9a-z +-]/gi, "")}')`;

export type Row = Record<string, unknown>;
export type Tx = { query<T = Row>(sql: string, params?: unknown[]): Promise<{ rows: T[]; rowCount: number }> };

type Ctx = { tx: Tx; onRollback: (() => Promise<unknown>)[] };
type SyncState = {
  configured: boolean;
  pending: number;
  lastPush: string | null;
  lastPull: string | null;
  error: string | null;
  nextTry: number;
  fails: number;
};
type G = { __posDb?: Promise<Database>; __posChain?: Promise<unknown>; __posSync?: SyncState; __posSyncTimer?: ReturnType<typeof setInterval> };
const g = globalThis as unknown as G;
const als = new AsyncLocalStorage<Ctx>();

export const dbFile = () =>
  CLOUD ? path.join(os.tmpdir(), "restaurant-pos-cloud.db") : process.env.DB_FILE || path.join(/*turbopackIgnore: true*/ process.cwd(), "data", "restaurant.db");
const remoteUrl = () => process.env.TURSO_DATABASE_URL?.trim() || null;

/** Har HTTP request ki had: kharab internet par app atki na rahe */
const timedFetch: typeof fetch = (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(20_000) });

function open(): Promise<Database> {
  g.__posDb ??= (async () => {
    if (CLOUD && !remoteUrl()) throw new Error("The online view needs TURSO_DATABASE_URL and TURSO_AUTH_TOKEN.");
    fs.mkdirSync(path.dirname(dbFile()), { recursive: true });
    const fresh = !fs.existsSync(dbFile());
    try {
      const db = await connect({
        path: dbFile(),
        url: remoteUrl,
        authToken: process.env.TURSO_AUTH_TOKEN?.trim() || undefined,
        clientName: "restaurant-pos",
        fetch: timedFetch,
      });
      if (!CLOUD) startSync(db);
      return db;
    } catch (e) {
      g.__posDb = undefined;
      const msg = (e as Error).message;
      if (fresh && remoteUrl()) throw new Error(`First start needs internet to download the database from Turso (${msg})`);
      throw new Error(`Cannot open the database: ${msg}`);
    }
  })();
  return g.__posDb;
}

/** Ek waqt me ek hi kaam: query, transaction ya sync */
function serial<T>(fn: () => Promise<T>): Promise<T> {
  const p = (g.__posChain ?? Promise.resolve()).then(fn, fn);
  g.__posChain = p.catch(() => {});
  return p;
}

const READS = /^\s*(SELECT|WITH|PRAGMA|VALUES)\b/i;

async function exec<T>(db: Database, sql: string, params: unknown[]): Promise<{ rows: T[]; rowCount: number }> {
  // $1, $2 ko SQLite ke ?1, ?2 me (ek hi parameter kai dafa bhi chal jata hai)
  const s = sql.replace(/\$(\d+)/g, "?$1");
  const args = params.map((v) => (v === undefined ? null : typeof v === "boolean" ? (v ? 1 : 0) : v));
  if (READS.test(s) || /\bRETURNING\b/i.test(s)) {
    const rows = (await db.all(s, args)) as T[];
    return { rows, rowCount: rows.length };
  }
  const r = await db.run(s, args);
  return { rows: [], rowCount: r.changes };
}

export async function q<T = Row>(sql: string, params: unknown[] = []): Promise<T[]> {
  const ctx = als.getStore();
  if (ctx) return (await ctx.tx.query<T>(sql, params)).rows;
  const db = await open();
  if (!CLOUD) return serial(async () => (await exec<T>(db, sql, params)).rows);
  if (READS.test(sql)) {
    await freshen(db);
    return serial(async () => (await exec<T>(db, sql, params)).rows);
  }
  await freshen(db, true);
  const rows = await serial(async () => (await exec<T>(db, sql, params)).rows);
  await cloudPush(db);
  return rows;
}

/** Online website: Turso Cloud se taaza data (zyada se zyada har 5 second) */
let pulling: Promise<void> | null = null;
let pulledAt = 0;
async function freshen(db: Database, now = false) {
  if (now) await pulling;
  else if (Date.now() - pulledAt < 5000) return;
  pulling ??= serial(() => db.pull())
    .then(
      () => void (syncState().lastPull = new Date().toISOString()),
      (e) => void console.error("[cloud pull]", (e as Error).message),
    )
    .finally(() => {
      pulledAt = Date.now();
      pulling = null;
    });
  await pulling;
}

/** Online: badlav usi waqt Turso Cloud par. Na jaye to apni copy mita do (agli request taaza le gi) aur bata do */
async function cloudPush(db: Database) {
  try {
    await serial(() => db.push());
  } catch (e) {
    const msg = (e as Error).message;
    console.error("[cloud push]", msg);
    await dropCopy();
    throw new CloudSaveError(
      /constraint|BATCH_STEP/i.test(msg)
        ? "Someone saved the same thing at the same moment, so this was not saved. Please try again."
        : "Could not reach Turso Cloud, so this was not saved. Please try again.",
    );
  }
}

async function dropCopy() {
  const p = g.__posDb;
  g.__posDb = undefined;
  pulledAt = 0;
  try {
    const db = await p;
    if (db) await serial(() => db.close());
  } catch {}
  for (const x of ["", "-wal", "-shm", "-info", "-changes"]) fs.rmSync(dbFile() + x, { force: true });
}

/** Online website ka chhota likhna jo fail ho to bhi chale (login ki ghalat koshishein) */
export async function cloudWrite(sql: string, params: unknown[] = []): Promise<void> {
  if (!CLOUD) throw new Error("cloudWrite is only for the online view");
  const db = await open();
  await serial(() => exec(db, sql, params));
  await serial(() => db.push()).catch((e) => console.error("[cloud push]", (e as Error).message));
}

/** Transaction: sab ya kuch nahi. Andar q() bhi isi transaction me chalta hai. */
export async function tx<T>(fn: (c: Tx) => Promise<T>): Promise<T> {
  const outer = als.getStore();
  if (outer) return fn(outer.tx);
  const db = await open();
  if (CLOUD) await freshen(db, true);
  const ctx: Ctx = { tx: { query: (sql, params = []) => exec(db, sql, params) }, onRollback: [] };
  let failed = false;
  try {
    const result = await serial(async () => {
      await db.exec("BEGIN IMMEDIATE");
      try {
        const out = await als.run(ctx, () => fn(ctx.tx));
        await db.exec("COMMIT");
        return out;
      } catch (e) {
        failed = true;
        await db.exec("ROLLBACK").catch(() => {});
        throw e;
      }
    });
    // Online: commit ke baad (serial ke bahar) Turso Cloud par
    if (CLOUD) await cloudPush(db);
    return result;
  } finally {
    // Jo cheez rollback ke baad bhi save rehni chahiye (jaise ghalat PIN ki ginti)
    if (failed) for (const f of ctx.onRollback) await f().catch((e) => console.error("[db]", (e as Error).message));
  }
}

/** Transaction fail ho jaye tab bhi yeh kaam baad me alag se ho (transaction ke bahar ho to kuch nahi) */
export function afterRollback(fn: () => Promise<unknown>): boolean {
  const ctx = als.getStore();
  if (!ctx) return false;
  ctx.onRollback.push(fn);
  return true;
}

/** Poori database ki ek saaf copy (backup) */
export async function copyTo(file: string): Promise<void> {
  if (CLOUD) throw new ReadOnlyError();
  const db = await open();
  await serial(() => db.exec(`VACUUM INTO '${file.replace(/'/g, "''")}'`));
}

/* ---------------- Turso Cloud sync ---------------- */

const syncState = () => (g.__posSync ??= { configured: false, pending: 0, lastPush: null, lastPull: null, error: null, nextTry: 0, fails: 0 });

/** Internet hai ya nahi: lock pakre baghair jaldi check, taake billing kabhi intezar na kare */
async function reachable(url: string): Promise<boolean> {
  try {
    const u = new URL(url.replace(/^(libsql|turso|wss?):/, "https:"));
    await fetch(u.origin, { method: "HEAD", signal: AbortSignal.timeout(4000) });
    return true;
  } catch {
    return false;
  }
}

let beatAt = 0;
async function syncOnce(db: Database) {
  const s = syncState();
  const url = remoteUrl();
  s.configured = !!url;
  if (!url || Date.now() < s.nextTry) return;
  let pending = (await serial(() => db.stats())).cdcOperations;
  s.pending = pending;
  // Online se bhi badlav aate hain: har chakkar me Turso se taaza le lo
  const pullNow = true;
  const beat = Date.now() - beatAt > 5 * 60_000;
  if (!pending && !pullNow && !beat) return;
  if (!(await reachable(url))) {
    s.error = "No internet. Bills are saved on this PC and will go to Turso when the internet is back.";
    return;
  }
  try {
    if (beat) {
      // Online website dikhati hai ke restaurant ka PC aakhri dafa kab online tha
      await serial(() =>
        db.run(`INSERT INTO settings(key, value, updated_at) VALUES ('heartbeat', ?1, ${NOW}) ON CONFLICT (key) DO UPDATE SET value = ?1, updated_at = ${NOW}`, [
          JSON.stringify({ at: new Date().toISOString() }),
        ]),
      ).catch(() => {});
      beatAt = Date.now();
      pending = (await serial(() => db.stats())).cdcOperations;
    }
    if (pending) {
      await serial(() => db.push());
      s.lastPush = new Date().toISOString();
    }
    if (pullNow) {
      await serial(() => db.pull());
      s.lastPull = new Date().toISOString();
    }
    s.pending = (await serial(() => db.stats())).cdcOperations;
    s.error = null;
    s.fails = 0;
  } catch (e) {
    s.fails++;
    s.error = (e as Error).message.split("\n")[0].slice(0, 200);
    // Baar baar fail ho to thora ruk kar (1, 2, 4… 5 minute tak)
    s.nextTry = Date.now() + Math.min(300_000, 15_000 * 2 ** Math.min(s.fails, 5));
    console.error("[sync]", s.error);
  }
}

function startSync(db: Database) {
  syncState().configured = !!remoteUrl();
  if (g.__posSyncTimer || process.env.NEXT_PHASE === "phase-production-build") return;
  let busy = false;
  const go = () => {
    if (busy) return;
    busy = true;
    void syncOnce(db).finally(() => (busy = false));
  };
  g.__posSyncTimer = setInterval(go, 15_000);
  go();
}

export type SyncStatus = { configured: boolean; pending: number; lastPush: string | null; lastPull: string | null; error: string | null };

export async function syncStatus(): Promise<SyncStatus> {
  await open();
  const { configured, pending, lastPush, lastPull, error } = syncState();
  return { configured, pending, lastPush, lastPull, error };
}
