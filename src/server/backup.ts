/**
 * Roz ka khudkar backup: server chalte hi, phir har ghante dekhta hai ke aaj ka backup bana ya nahi.
 * .env me BACKUP_COPY_DIR ho (USB ya Google Drive ka folder) to ek copy wahan bhi.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { copyTo } from "./db";

const KEEP = 60;
const AUTO = /^auto-\d{8}-\d{6}\.db$/;
const ANY = /\.db$/;

type State = { error: string | null; running: Promise<void> | null; timer?: ReturnType<typeof setInterval> };
const g = globalThis as unknown as { __posBackup?: State };
const state = () => (g.__posBackup ??= { error: null, running: null });
const dir = () => process.env.BACKUP_DIR || path.join(/*turbopackIgnore: true*/ process.cwd(), "backups");

async function prune(folder: string) {
  const old = (await fs.readdir(folder)).filter((f) => AUTO.test(f)).sort((a, b) => b.slice(5, 20).localeCompare(a.slice(5, 20))).slice(KEEP);
  for (const f of old) {
    await fs.unlink(path.join(folder, f));
    await fs.rm(path.join(folder, `${f}-wal`), { force: true });
  }
}

async function make() {
  const p = (n: number) => String(n).padStart(2, "0");
  const d = new Date();
  const name = `auto-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}.db`;
  await fs.mkdir(dir(), { recursive: true });
  const file = path.join(dir(), name);
  const tmp = `${file}.tmp`;
  try {
    // Database ki saaf copy (ek hi file, isi waqt ki), chalti app ko roke baghair
    await copyTo(tmp);
    await fs.rename(tmp, file);
    // Copy ki WAL file khali ho to hata do; data ho to saath rakho
    const wal = await fs.stat(`${tmp}-wal`).catch(() => null);
    if (wal && wal.size === 0) await fs.rm(`${tmp}-wal`, { force: true });
    else if (wal) await fs.rename(`${tmp}-wal`, `${file}-wal`);
  } catch (e) {
    await fs.rm(tmp, { force: true });
    await fs.rm(`${tmp}-wal`, { force: true });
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
