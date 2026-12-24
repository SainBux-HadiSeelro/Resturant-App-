"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Code2, KeyRound, LogOut } from "lucide-react";
import { devStatus, enterDeveloper, leaveDeveloper } from "@/server/actions";
import { UpdateCard } from "@/components/UpdateCard";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";

/** Sirf developer: app update. App ke login se alag, apne code se khulti hai. */
export default function DeveloperPage() {
  const [state, setState] = useState<"loading" | "locked" | "open" | "unset" | "error">("loading");
  const [code, setCode] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Screen chhodte hi lock: back, doosri screen, tab band ya refresh. Update ke baad wala reload chhor kar.
  useEffect(() => {
    const lock = () => {
      if (!(window as { __devKeep?: boolean }).__devKeep) navigator.sendBeacon("/developer/lock/");
    };
    window.addEventListener("pagehide", lock);
    return () => {
      window.removeEventListener("pagehide", lock);
      lock();
    };
  }, []);

  useEffect(() => {
    devStatus()
      .then((s) => setState(s.open ? "open" : s.codeSet ? "locked" : "unset"))
      .catch(() => setState("error"));
  }, []);

  return (
    <div className="mx-auto max-w-3xl space-y-4 p-4">
      <div className="flex items-center gap-3">
        <Link href="/" className="rounded-xl p-2 text-stone-600 hover:bg-stone-100" aria-label="Back to the app">
          <ArrowLeft className="h-6 w-6" />
        </Link>
        <span className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-stone-700 to-stone-900 text-white shadow-lg">
          <Code2 className="h-7 w-7" />
        </span>
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-stone-900">Developer</h1>
          <p className="text-sm text-stone-500">Only for the software developer · locks itself when you leave</p>
        </div>
        {state === "open" && (
          <Button
            variant="outline"
            className="ml-auto"
            onClick={async () => {
              await leaveDeveloper();
              setCode("");
              setState("locked");
            }}
          >
            <LogOut className="h-4 w-4" /> Lock
          </Button>
        )}
      </div>

      {state === "loading" && <p className="text-stone-500">Loading…</p>}
      {state === "error" && <p className="text-red-600">Cannot reach the server.</p>}
      {state === "unset" && (
        <Card>
          <CardContent className="p-6 text-sm text-stone-600">
            The developer code is not set on this PC. In the app folder run <code className="rounded bg-stone-100 px-1.5 py-0.5">npm run dev:code</code>.
          </CardContent>
        </Card>
      )}
      {state === "locked" && (
        <Card className="mx-auto max-w-sm">
          <CardContent className="p-6">
            <form
              className="space-y-4"
              onSubmit={async (e) => {
                e.preventDefault();
                if (busy) return;
                setBusy(true);
                const r = await enterDeveloper(code).catch(() => ({ ok: false as const, error: "Cannot reach the server." }));
                setBusy(false);
                setCode("");
                if (r.ok) {
                  setErr(null);
                  setState("open");
                } else setErr(r.error);
              }}
            >
              <div>
                <Label htmlFor="dev-code">Developer PIN</Label>
                <Input id="dev-code" type="password" inputMode="numeric" autoComplete="off" autoFocus className="text-center text-2xl tracking-[0.5em]" value={code} onChange={(e) => setCode(e.target.value)} />
              </div>
              {err && <p className="text-sm text-red-600">{err}</p>}
              <Button type="submit" className="w-full" disabled={busy || !code}>
                <KeyRound className="h-4 w-4" /> Open
              </Button>
            </form>
          </CardContent>
        </Card>
      )}
      {state === "open" && <UpdateCard autoCheck />}
    </div>
  );
}
