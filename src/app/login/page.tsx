"use client";
import { ChefHat, LogIn } from "lucide-react";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { isCloudView, login, needsSetup } from "@/server/actions";
import { useAuth, useAuthRefresh } from "@/components/AuthProvider";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { ThemeToggle } from "@/components/ThemeToggle";

export default function LoginPage() {
  const state = useAuth();
  const refresh = useAuthRefresh();
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [setup, setSetup] = useState(false);
  const [cloud, setCloud] = useState(false);

  useEffect(() => {
    if (state.status === "ready") router.replace("/");
  }, [state, router]);

  useEffect(() => {
    needsSetup()
      .then((n) => (n ? router.replace("/setup/") : setSetup(false)))
      .catch(() => setError("Cannot reach the Restaurant POS server or its database."));
    isCloudView().then(setCloud, () => {});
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
      setError("Cannot reach the server.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <ThemeToggle className="fixed right-3 top-3" />
      <Card className="w-full max-w-sm shadow-xl shadow-orange-900/10">
        <CardContent className="p-6">
          <div className="mb-6 text-center">
            <span className="mx-auto mb-3 grid h-16 w-16 place-items-center rounded-2xl bg-gradient-to-br from-orange-500 to-amber-500 text-white shadow-lg shadow-orange-500/40">
              <ChefHat className="h-9 w-9" />
            </span>
            <h1 className="text-2xl font-bold tracking-tight text-stone-900">Restaurant POS</h1>
            <p className="text-sm text-stone-500">Log in to your account</p>
          </div>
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
              <LogIn className="h-5 w-5" />
              {busy ? "Logging in…" : "Login"}
            </Button>
            <p className="text-center text-xs text-stone-500">Forgot your password? The owner can set a new one from the Users screen.</p>
          </form>
          {setup && (
            <Link href="/setup/" className="mt-4 block text-sm text-orange-800 underline">
              Create owner account
            </Link>
          )}
        </CardContent>
      </Card>
      {cloud ? (
        <p className="fixed bottom-3 left-0 right-0 text-center text-xs text-stone-400">Online: connected to the restaurant PC through Turso Cloud</p>
      ) : (
        <Link href="/developer/" className="fixed bottom-3 right-4 text-xs text-stone-400 hover:text-stone-600 hover:underline">
          Developer
        </Link>
      )}
    </div>
  );
}
