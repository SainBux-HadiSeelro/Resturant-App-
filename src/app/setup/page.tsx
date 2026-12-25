"use client";
import { ChefHat } from "lucide-react";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { needsSetup, setupOwner } from "@/server/actions";
import { useAuthRefresh } from "@/components/AuthProvider";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";

/** Sirf pehli dafa: jab tak koi maalik nahi bana. Server bhi dobara banne nahi deta. */
export default function SetupPage() {
  const router = useRouter();
  const refresh = useAuthRefresh();
  const [status, setStatus] = useState<"checking" | "open" | "done" | "error">("checking");
  const [name, setName] = useState("");
  const [restaurant, setRestaurant] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    needsSetup()
      .then((n) => setStatus(n ? "open" : "done"))
      .catch(() => setStatus("error"));
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const r = await setupOwner({ restaurant, name, username, password });
      if (!r.ok) {
        setError(r.error);
        return;
      }
      await refresh();
      router.replace("/settings/");
    } catch {
      setError("Cannot reach the server.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <Card className="w-full max-w-md shadow-xl shadow-orange-900/10">
        <CardContent className="p-6">
          <div className="mb-4 flex items-center gap-3">
            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-orange-500 to-amber-500 text-white shadow-lg shadow-orange-500/40">
              <ChefHat className="h-7 w-7" />
            </span>
            <h1 className="text-2xl font-bold tracking-tight text-stone-900">First-time setup</h1>
          </div>
          {status === "checking" && <p className="text-stone-500">Checking…</p>}
          {status === "error" && <p className="text-red-600">Cannot open the database. Run npm run db:migrate once, and check the Turso settings in .env.</p>}
          {status === "done" && (
            <p className="text-stone-600">
              The owner account already exists.{" "}
              <a className="text-orange-700 underline" href="/login/">
                Log in
              </a>
            </p>
          )}
          {status === "open" && (
            <form onSubmit={submit} className="mt-4 space-y-4">
              <p className="text-sm text-stone-500">This will be the owner account. Staff accounts are created later from the Users screen.</p>
              <div>
                <Label htmlFor="r">Restaurant name</Label>
                <Input id="r" value={restaurant} onChange={(e) => setRestaurant(e.target.value)} placeholder="e.g. Lahori Karahi House" />
              </div>
              <div>
                <Label htmlFor="n">Your name</Label>
                <Input id="n" value={name} onChange={(e) => setName(e.target.value)} required />
              </div>
              <div>
                <Label htmlFor="u">Username</Label>
                <Input id="u" autoCapitalize="none" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="e.g. hadi" required />
              </div>
              <div>
                <Label htmlFor="p">Password</Label>
                <Input id="p" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
              </div>
              {error && <p className="text-sm text-red-600">{error}</p>}
              <Button type="submit" size="lg" className="w-full" disabled={busy}>
                {busy ? "Creating…" : "Create owner account"}
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
