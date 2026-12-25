// GitHub se update: app ka "Update now" button ise alag process me chalata hai.
// node scripts/update.mjs <server-pid>
// Tarteeb: naya code -> alag folder me build (app chalti rehti hai) -> app band -> database migrate
// -> naya build lagao -> app chalao. Kisi qadam par masla ho to purana code aur build wapas.
import { execFile, spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const exec = promisify(execFile);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
process.chdir(ROOT);
const DIR = path.join(ROOT, ".update");
const STATUS = path.join(DIR, "status.json");
const LOG = path.join(DIR, "update.log");
const NEW = ".next-update";
const PREV = ".next-prev";
const serverPid = Number(process.argv[2]) || 0;
const GIT_ENV = { ...process.env, GIT_TERMINAL_PROMPT: "0", GCM_INTERACTIVE: "never" };

fs.mkdirSync(DIR, { recursive: true });
fs.writeFileSync(LOG, "");
let status = { state: "running", step: "Starting", message: "", pid: process.pid, from: null, to: null, startedAt: new Date().toISOString(), finishedAt: null };
const save = (patch) => {
  status = { ...status, ...patch };
  fs.writeFileSync(STATUS, JSON.stringify(status, null, 2));
};
const log = (s) => fs.appendFileSync(LOG, `[${new Date().toLocaleTimeString()}] ${s}\n`);
const step = (s) => {
  log(`== ${s}`);
  save({ step: s });
};

async function run(cmd, args, opts = {}) {
  log(`$ ${cmd} ${args.join(" ")}`);
  try {
    const r = await exec(cmd, args, { cwd: ROOT, windowsHide: true, maxBuffer: 64 * 1024 * 1024, ...opts });
    if (r.stdout.trim()) log(r.stdout.trim().split("\n").slice(-30).join("\n"));
    return r.stdout.trim();
  } catch (e) {
    log(String(e.stdout ?? "").trim().split("\n").slice(-40).join("\n"));
    log(String(e.stderr ?? e.message).trim().split("\n").slice(-40).join("\n"));
    // Bande ko samajh aane wala qadam ka naam; poori tafseel update.log me
    throw new Error(`${status.step}: failed`);
  }
}
const git = (...args) => run("git", args, { env: GIT_ENV, timeout: 120000 });
// App ka NODE_ENV=production yahan na aaye: warna npm build ke packages (Tailwind, TypeScript) hata deta hai
const npmEnv = () => {
  const env = { ...process.env };
  delete env.NODE_ENV;
  return env;
};
const npm = (...args) => run("npm", [...args, "--include=dev"], { shell: true, env: npmEnv(), timeout: 900000 });
const node = (args, env = {}) => run(process.execPath, args, { env: { ...process.env, ...env }, timeout: 900000 });

function port() {
  const m = /-p\s+(\d+)/.exec(JSON.parse(fs.readFileSync("package.json", "utf8")).scripts?.start ?? "");
  return m ? Number(m[1]) : 3000;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const portBusy = (p) =>
  new Promise((res) => {
    const s = net.connect(p, "127.0.0.1");
    s.once("connect", () => (s.destroy(), res(true)));
    s.once("error", () => res(false));
  });
async function serverUp(p, seconds) {
  for (let i = 0; i < seconds; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${p}/login/`, { signal: AbortSignal.timeout(3000) });
      if (r.ok) return true;
    } catch {}
    await sleep(1000);
  }
  return false;
}
/** Folder khali/khatam karo; Windows folder ko hi na hatane de to khali folder reh jata hai (theek hai) */
function clear(d) {
  try {
    fs.rmSync(d, { recursive: true, force: true });
  } catch {
    for (const f of fs.existsSync(d) ? fs.readdirSync(d) : []) fs.rmSync(path.join(d, f), { recursive: true, force: true });
  }
}
async function renameRetry(a, b, tries) {
  for (let i = 0; ; i++) {
    try {
      return fs.renameSync(a, b);
    } catch (e) {
      // Band hui app ki files Windows thori der pakre rakhta hai
      if (i >= tries) throw e;
      await sleep(500);
    }
  }
}
/**
 * Folder a ki jagah b. Windows kabhi folder ko hi pakre rakhta hai (andar ki files khuli hoti hain):
 * tab folder ke bajaye us ke andar ki har cheez le jate hain.
 */
async function rename(a, b) {
  const empty = (d) => !fs.existsSync(d) || fs.readdirSync(d).length === 0;
  if (!fs.existsSync(b)) {
    try {
      return await renameRetry(a, b, 10);
    } catch (e) {
      log(`(could not rename ${a} to ${b}: ${e.code}; moving its contents instead)`);
    }
  }
  if (!empty(b)) throw new Error(`${b} is not empty`);
  fs.mkdirSync(b, { recursive: true });
  for (const f of fs.readdirSync(a)) await renameRetry(path.join(a, f), path.join(b, f), 20);
  try {
    fs.rmdirSync(a);
  } catch {}
}
async function stopServer(p) {
  if (serverPid) {
    log(`Stopping the app (process ${serverPid})`);
    try {
      process.kill(serverPid);
    } catch {}
  }
  for (let i = 0; i < 40 && (await portBusy(p)); i++) await sleep(500);
  if (await portBusy(p)) {
    // Koi aur process port pakre hue hai (jaise purani app): usay bhi band karo
    const out = await run("netstat", ["-ano", "-p", "TCP"]).catch(() => "");
    const pid = out.split("\n").find((l) => l.includes(`:${p} `) && l.includes("LISTENING"))?.trim().split(/\s+/).pop();
    if (pid) await run("taskkill", ["/PID", pid, "/F"]).catch(() => {});
    for (let i = 0; i < 20 && (await portBusy(p)); i++) await sleep(500);
  }
  if (await portBusy(p)) throw new Error(`Port ${p} is still in use; the app could not be stopped.`);
}
function startServer() {
  log("Starting the app");
  // open-restaurant.vbs jaisa: chhoti (minimized) window me "npm start"
  spawn("cmd.exe", ["/c", "start", '"Restaurant POS server (keep open)"', "/min", "cmd", "/c", "npm start"], {
    cwd: ROOT,
    detached: true,
    stdio: "ignore",
    windowsHide: true,
    windowsVerbatimArguments: true,
  }).unref();
}

let old = null;
let stopped = false;
let swapped = false;
let p = port();

async function rollback(reason) {
  log(`!! ${reason}. Going back to the old version.`);
  save({ step: "Going back to the old version" });
  try {
    if (swapped) {
      await stopServer(p).catch((e) => log(e.message));
      clear(NEW);
      await rename(".next", NEW);
      await rename(PREV, ".next");
      stopped = true;
    }
    if (old) {
      const changed = (await git("diff", "--name-only", old, "HEAD")).split("\n");
      await git("reset", "--hard", old);
      if (changed.includes("package-lock.json")) await npm("install", "--no-audit", "--no-fund");
    }
    if (stopped) {
      p = port();
      startServer();
      if (!(await serverUp(p, 90))) log("!! The old version did not start either. Run start-restaurant.bat to see the error.");
    }
    save({ state: "failed", message: `${reason}. The app is back on the old version.`, finishedAt: new Date().toISOString() });
  } catch (e) {
    log(`!! Going back failed: ${e.message}`);
    save({ state: "failed", message: `${reason}. Going back also failed (${e.message}). Run start-restaurant.bat.`, finishedAt: new Date().toISOString() });
  }
}

try {
  step("Getting updates from GitHub");
  const branch = await git("rev-parse", "--abbrev-ref", "HEAD");
  await git("fetch", "origin", branch);
  old = await git("rev-parse", "HEAD");
  const target = await git("rev-parse", "FETCH_HEAD");
  save({ from: old.slice(0, 7), to: target.slice(0, 7) });
  if (old === target) {
    old = null;
    save({ state: "done", step: "Done", message: "Already up to date.", finishedAt: new Date().toISOString() });
    process.exit(0);
  }
  if (await git("status", "--porcelain", "--untracked-files=no")) {
    old = null;
    throw Object.assign(new Error("This PC has code changes that are not on GitHub. Commit or undo them first"), { noRollback: true });
  }
  try {
    await git("merge", "--ff-only", target);
  } catch {
    old = null;
    throw Object.assign(new Error("This PC has commits that are not on GitHub, so it cannot update by itself"), { noRollback: true });
  }

  const changed = (await git("diff", "--name-only", old, target)).split("\n");
  if (changed.includes("package-lock.json")) {
    step("Installing new packages");
    await npm("install", "--no-audit", "--no-fund");
  }

  step("Building the new version (the app keeps running)");
  clear(NEW);
  await node(["node_modules/next/dist/bin/next", "build"], { NEXT_DIST_DIR: NEW });
  // Build kabhi kabhi tsconfig.json badal deta hai: agla update "code changes" par na ruke
  if (await git("status", "--porcelain", "--untracked-files=no")) await git("checkout", "--", ".");

  step("Restarting the app");
  p = port();
  await stopServer(p);
  stopped = true;

  step("Updating the database");
  await node(["scripts/migrate.mjs"]);

  clear(PREV);
  if (fs.existsSync(".next")) await rename(".next", PREV);
  await rename(NEW, ".next");
  swapped = true;
  startServer();
  step("Waiting for the app to start");
  if (!(await serverUp(p, 120))) throw new Error("The new version did not start");
  save({ state: "done", step: "Done", message: `Updated to ${target.slice(0, 7)}.`, finishedAt: new Date().toISOString() });
  log("== Done");
} catch (e) {
  if (e.noRollback) {
    log(`!! ${e.message}`);
    save({ state: "failed", message: `${e.message}.`, finishedAt: new Date().toISOString() });
  } else await rollback(e.message);
}
