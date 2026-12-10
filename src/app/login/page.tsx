"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { login, needsSetup } from "@/server/actions";
import { useAuth, useAuthRefresh } from "@/components/AuthProvider";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";

export default function LoginPage() {
  const state = useAuth();
  const refresh = useAuthRefresh();
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [setup, setSetup] = useState(false);

  useEffect(() => {
    if (state.status === "ready") router.replace("/");
  }, [state, router]);

  useEffect(() => {
    needsSetup()
      .then((n) => (n ? router.replace("/setup/") : setSetup(false)))
      .catch(() => setError("Database se rabta nahi. PostgreSQL chal raha hai?"));
  }, [router]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const r = await login(username, password);
      if (!r.ok) setError(r.error);
      else await refresh();
    } catch {
      setError("Server se rabta nahi.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <Card className="w-full max-w-sm">
        <CardContent className="p-6">
          <h1 className="mb-1 text-2xl font-semibold text-orange-700">Restaurant POS</h1>
          <p className="mb-6 text-sm text-stone-500">Apne account se login karein</p>
          <form onSubmit={submit} className="space-y-4">
            <div>
              <Label htmlFor="username">Username</Label>
              <Input id="username" autoComplete="username" autoCapitalize="none" value={username} onChange={(e) => setUsername(e.target.value)} required />
            </div>
            <div>
              <Label htmlFor="password">Password</Label>
              <Input id="password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            </div>
            {error && <p className="text-sm text-red-600">{error}</p>}
            <Button type="submit" className="w-full" size="lg" disabled={busy}>
              {busy ? "Login ho raha hai…" : "Login"}
            </Button>
            <p className="text-center text-xs text-stone-500">Password bhool gaye? Maalik Users screen se naya password de sakta hai.</p>
          </form>
          {setup && (
            <Link href="/setup/" className="mt-4 block text-sm text-orange-800 underline">
              Maalik ka account banayein
            </Link>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
