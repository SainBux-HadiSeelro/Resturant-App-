import "server-only";
import { execFile, spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";

const exec = promisify(execFile);
const ROOT = /*turbopackIgnore: true*/ process.cwd();
const GIT_ENV = { ...process.env, GIT_TERMINAL_PROMPT: "0", GCM_INTERACTIVE: "never" };

export type Commit = { hash: string; subject: string; date: string };
export type UpdateCheck = { current: Commit; updates: Commit[]; blocked: string | null };
export type UpdateStatus = {
  state: "running" | "done" | "failed";
  step: string;
  message: string;
  pid: number;
  from: string | null;
  to: string | null;
  startedAt: string;
  finishedAt: string | null;
  log: string;
};

async function git(...args: string[]): Promise<string> {
  try {
    const r = await exec("git", args, { cwd: ROOT, env: GIT_ENV, windowsHide: true, timeout: 60000 });
    return r.stdout.trim();
  } catch (e) {
    const msg = String((e as { stderr?: string }).stderr || (e as Error).message);
    if (/ENOENT/.test(msg)) throw new Error("Git is not installed on this PC.");
    if (/Could not resolve host|unable to access|timed out|Failed to connect/i.test(msg)) throw new Error("Cannot reach GitHub. Check the internet connection.");
    throw new Error(msg.split("\n").filter(Boolean).slice(-2).join(" ").slice(0, 300));
  }
}

const parse = (out: string): Commit[] =>
  out
    .split("\n")
    .filter(Boolean)
    .map((l) => {
      const [hash, date, ...s] = l.split("\u001f");
      return { hash, date, subject: s.join("\u001f") };
    });
const FMT = "--format=%h%x1f%cI%x1f%s";

export async function checkUpdates(): Promise<UpdateCheck> {
  const branch = await git("rev-parse", "--abbrev-ref", "HEAD");
  await git("fetch", "origin", branch);
  const current = parse(await git("log", "-1", FMT))[0];
  const updates = parse(await git("log", FMT, "HEAD..FETCH_HEAD"));
  let blocked: string | null = null;
  if (process.env.NODE_ENV !== "production") blocked = "Updates only work in the installed app (npm start), not in development mode.";
  else if (await git("status", "--porcelain", "--untracked-files=no")) blocked = "This PC has code changes that are not on GitHub. Commit or undo them first.";
  else if (Number(await git("rev-list", "--count", "FETCH_HEAD..HEAD")) > 0) blocked = "This PC has commits that are not on GitHub yet. Push them first.";
  return { current, updates, blocked };
}

function alive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

export function updateStatus(): UpdateStatus | null {
  try {
    const s = JSON.parse(fs.readFileSync(path.join(ROOT, ".update", "status.json"), "utf8")) as UpdateStatus;
    // Updater beech me band ho gaya (PC restart waghera)
    if (s.state === "running" && !alive(s.pid)) Object.assign(s, { state: "failed", message: "The update stopped halfway. Press Update again." });
    const log = fs.readFileSync(path.join(ROOT, ".update", "update.log"), "utf8");
    return { ...s, log: log.split("\n").slice(-60).join("\n") };
  } catch {
    return null;
  }
}

/** Updater alag process me chalta hai, kyun ke woh is server ko band aur dobara chalu karta hai. */
export function startUpdate() {
  if (updateStatus()?.state === "running") throw new Error("An update is already running.");
  if (process.env.NODE_ENV !== "production") throw new Error("Updates only work in the installed app (npm start), not in development mode.");
  fs.mkdirSync(path.join(ROOT, ".update"), { recursive: true });
  const child = spawn(process.execPath, [path.join(ROOT, "scripts", "update.mjs"), String(process.pid)], {
    cwd: ROOT,
    detached: true,
    stdio: "ignore",
    windowsHide: true,
  });
  child.unref();
}
