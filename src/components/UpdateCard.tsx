"use client";
import { useEffect, useRef, useState } from "react";
import { CheckCircle2, CloudDownload, GitCommitHorizontal, Loader2, TriangleAlert } from "lucide-react";
import { checkForUpdates, startAppUpdate } from "@/server/actions";
import type { UpdateCheck, UpdateStatus } from "@/server/update";
import { call } from "@/lib/hooks";
import { fmtDateTime } from "@/lib/dates";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";

async function readStatus(): Promise<UpdateStatus | null | "down"> {
  try {
    const r = await fetch("/update-status/", { cache: "no-store" });
    return r.ok ? ((await r.json()) as UpdateStatus | null) : "down";
  } catch {
    return "down";
  }
}

/** Developer screen: GitHub par naya code ho to ek button se update */
export function UpdateCard({ autoCheck }: { autoCheck?: boolean }) {
  const [check, setCheck] = useState<UpdateCheck | null>(null);
  const [checking, setChecking] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [status, setStatus] = useState<UpdateStatus | null>(null);
  const [down, setDown] = useState(false);
  const [watching, setWatching] = useState(false);
  const started = useRef<string | null>(null);

  // Pichhla update abhi chal raha ho (ya fail hua ho) to dikhao; warna khulte hi GitHub check
  useEffect(() => {
    readStatus().then((s) => {
      if (s && s !== "down" && (s.state === "running" || s.state === "failed")) {
        setStatus(s);
        if (s.state === "running") return setWatching(true);
      }
      if (autoCheck) doCheck();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!watching) return;
    const t = setInterval(async () => {
      const s = await readStatus();
      if (s === "down") return setDown(true);
      setDown(false);
      if (!s || (started.current && s.startedAt < started.current)) return;
      setStatus(s);
      if (s.state !== "running") {
        setWatching(false);
        if (s.state === "done")
          setTimeout(() => {
            // Developer screen is reload par lock na ho
            (window as { __devKeep?: boolean }).__devKeep = true;
            location.reload();
          }, 1500);
      }
    }, 2000);
    return () => clearInterval(t);
  }, [watching]);

  async function doCheck() {
    setChecking(true);
    setErr(null);
    const r = await call(checkForUpdates);
    setChecking(false);
    if (r.ok) setCheck(r.data);
    else setErr(r.error);
  }

  async function doUpdate() {
    setConfirm(false);
    setErr(null);
    started.current = new Date(Date.now() - 5000).toISOString();
    const r = await call(startAppUpdate);
    if (!r.ok) return setErr(r.error);
    setStatus(null);
    setWatching(true);
  }

  const running = watching || status?.state === "running";
  const n = check?.updates.length ?? 0;

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <CloudDownload className="h-5 w-5 text-orange-500" /> App update
        </CardTitle>
        <Button size="sm" variant="secondary" disabled={checking || running} onClick={doCheck}>
          {checking ? "Checking…" : "Check for updates"}
        </Button>
      </CardHeader>
      <CardContent className="space-y-3 text-sm text-stone-600">
        {check && (
          <p className="flex items-center gap-1.5">
            <GitCommitHorizontal className="h-4 w-4" /> This PC: <b>{check.current.hash}</b> · {check.current.subject} · {fmtDateTime(new Date(check.current.date))}
          </p>
        )}
        {!check && !running && !status && <p>Press Check for updates to get new changes from GitHub. The PC needs internet only for this.</p>}
        {err && <p className="text-red-600">{err}</p>}
        {check && !running && n === 0 && (
          <p className="flex items-center gap-1.5 font-medium text-emerald-700">
            <CheckCircle2 className="h-4 w-4" /> The app is up to date.
          </p>
        )}
        {check && !running && n > 0 && (
          <div className="space-y-2">
            <p className="font-medium text-stone-900">{n === 1 ? "1 update" : `${n} updates`} on GitHub:</p>
            <ul className="max-h-48 space-y-1 overflow-y-auto rounded-xl bg-stone-50 p-3 ring-1 ring-stone-200/70">
              {check.updates.map((c) => (
                <li key={c.hash}>
                  <b>{c.hash}</b> {c.subject} <span className="text-stone-400">· {fmtDateTime(new Date(c.date))}</span>
                </li>
              ))}
            </ul>
            {check.blocked ? (
              <p className="text-red-600">{check.blocked}</p>
            ) : (
              <Button size="lg" className="w-full" onClick={() => setConfirm(true)}>
                <CloudDownload /> Update now
              </Button>
            )}
          </div>
        )}
        {running && (
          <div className="flex items-start gap-2 rounded-xl bg-sky-50 p-3 text-sky-900 ring-1 ring-sky-200">
            <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin" />
            <span>
              <b>{down ? "Restarting the app…" : (status?.step ?? "Starting…")}</b>
              <br />
              This takes 1 to 3 minutes. Do not close this window or turn off the PC. The page reloads by itself when done.
            </span>
          </div>
        )}
        {status?.state === "done" && <p className="font-medium text-emerald-700">{status.message} Reloading…</p>}
        {status?.state === "failed" && (
          <div className="space-y-2">
            <p className="flex items-start gap-1.5 text-red-600">
              <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" /> Update failed: {status.message}
            </p>
            <details>
              <summary className="cursor-pointer">Details</summary>
              <pre className="mt-1 max-h-64 overflow-auto whitespace-pre-wrap rounded-lg bg-stone-900 p-2 text-xs text-stone-100">{status.log}</pre>
            </details>
          </div>
        )}
      </CardContent>
      <Dialog open={confirm} onClose={() => setConfirm(false)} title="Update the app now?">
        <div className="space-y-3 text-sm text-stone-600">
          <p>A backup is made first. The new version is built while the app keeps working, then the app restarts for about a minute.</p>
          <p>Open orders are kept. Do not take payments during the restart. If anything goes wrong, the app goes back to this version by itself.</p>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setConfirm(false)}>
              Not now
            </Button>
            <Button onClick={doUpdate}>
              <CloudDownload /> Update now
            </Button>
          </div>
        </div>
      </Dialog>
    </Card>
  );
}

/** Har screen par: naya version lag jaye to page khud reload, taake purana page naye server se na takraye */
export function VersionWatcher() {
  const first = useRef<string | null>(null);
  useEffect(() => {
    let stop = false;
    const tick = async () => {
      try {
        const r = await fetch("/version/", { cache: "no-store" });
        if (r.ok) {
          const v = ((await r.json()) as { built: string }).built;
          if (first.current === null) first.current = v;
          else if (v !== first.current && !stop) location.reload();
        }
      } catch {}
    };
    tick();
    const t = setInterval(tick, 20000);
    return () => {
      stop = true;
      clearInterval(t);
    };
  }, []);
  return null;
}
