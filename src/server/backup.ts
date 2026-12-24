/**
 * Roz ka khudkar backup: server chalte hi, phir har ghante dekhta hai ke aaj ka backup bana ya nahi.
 * .env me BACKUP_COPY_DIR ho (USB ya Google Drive ka folder) to ek copy wahan bhi.
 */
import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);
const KEEP = 60;
const AUTO = /^auto-\d{8}-\d{6}\.backup$/;
const ANY = /\.backup$/;

type State = { error: string | null; running: Promise<void> | null; timer?: ReturnType<typeof setInterval> };
const g = globalThis as unknown as { __posBackup?: State };
const state = () => (g.__posBackup ??= { error: null, running: null });
const dir = () => process.env.BACKUP_DIR || path.join(/*turbopackIgnore: true*/ process.cwd(), "backups");

async function pgDump(): Promise<string> {
  if (process.env.PG_BIN) return path.join(process.env.PG_BIN, "pg_dump");
  const root = "C:\\Program Files\\PostgreSQL";
  const versions = await fs.readdir(root).catch(() => [] as string[]);
  const newest = versions.filter((v) => /^\d+/.test(v)).sort((a, b) => parseFloat(b) - parseFloat(a))[0];
  return newest ? path.join(root, newest, "bin", "pg_dump.exe") : "pg_dump";
}

async function prune(folder: string) {
  const old = (await fs.readdir(folder)).filter((f) => AUTO.test(f)).sort().reverse().slice(KEEP);
  for (const f of old) await fs.unlink(path.join(folder, f));
}

async function make() {
  const url = new URL(process.env.DATABASE_URL ?? "");
  // Password command line par nahi, sirf environment me
  const password = decodeURIComponent(url.password);
  url.password = "";
  const p = (n: number) => String(n).padStart(2, "0");
  const d = new Date();
  const name = `auto-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}.backup`;
  await fs.mkdir(dir(), { recursive: true });
  const file = path.join(dir(), name);
  const tmp = `${file}.tmp`;
  try {
    await run(await pgDump(), ["-w", "-F", "c", "-f", tmp, "-d", url.toString()], { env: { ...process.env, PGPASSWORD: password }, windowsHide: true });
    await fs.rename(tmp, file);
  } catch (e) {
    await fs.rm(tmp, { force: true });
    throw e;
  }
  await prune(dir());
  const copy = process.env.BACKUP_COPY_DIR;
  if (copy) {
    try {
      // Folder khud nahi banate: USB laga na ho to ghalat jagah copy na bane
      await fs.copyFile(file, path.join(copy, name));
      await prune(copy);
    } catch (e) {
      throw new Error(`Backup was made on this PC, but the copy to ${copy} failed: ${(e as Error).message}`);
    }
  }
}

export function backupNow(): Promise<void> {
  const s = state();
  s.running ??= make()
    .then(
      () => void (s.error = null),
      (e: Error) => {
        s.error = e.message.split("\n").slice(0, 3).join(" ").slice(0, 300);
        console.error("[backup]", s.error);
      },
    )
    .finally(() => void (s.running = null));
  return s.running;
}

export async function backupStatus(): Promise<{ last: string | null; error: string | null; copyDir: string | null }> {
  let last = 0;
  for (const f of await fs.readdir(dir()).catch(() => [] as string[])) if (ANY.test(f)) last = Math.max(last, (await fs.stat(path.join(dir(), f))).mtimeMs);
  return { last: last ? new Date(last).toISOString() : null, error: state().error, copyDir: process.env.BACKUP_COPY_DIR || null };
}

export function startBackups() {
  const s = state();
  if (s.timer) return;
  const check = async () => {
    const { last, error } = await backupStatus();
    if (error || !last || new Date(last).toDateString() !== new Date().toDateString()) await backupNow();
  };
  const safe = () => void check().catch((e) => console.error("[backup]", (e as Error).message));
  s.timer = setInterval(safe, 60 * 60 * 1000);
  safe();
}
