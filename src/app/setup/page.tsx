"use client";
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
      setError("Server se rabta nahi.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardContent className="p-6">
          <h1 className="mb-1 text-2xl font-semibold text-orange-700">Pehli dafa setup</h1>
          {status === "checking" && <p className="text-stone-500">Check ho raha hai…</p>}
          {status === "error" && <p className="text-red-600">Database se rabta nahi. PostgreSQL chal raha hai aur .env me DATABASE_URL sahi hai?</p>}
          {status === "done" && (
            <p className="text-stone-600">
              Maalik ka account pehle se bana hua hai.{" "}
              <a className="text-orange-700 underline" href="/login/">
                Login karein
              </a>
            </p>
          )}
          {status === "open" && (
            <form onSubmit={submit} className="mt-4 space-y-4">
              <p className="text-sm text-stone-500">Yeh account maalik (owner) ka hoga. Baqi staff ke accounts app ke Users screen se banenge.</p>
              <div>
                <Label htmlFor="r">Restaurant ka naam</Label>
                <Input id="r" value={restaurant} onChange={(e) => setRestaurant(e.target.value)} placeholder="Jaise: Lahori Karahi House" />
              </div>
              <div>
                <Label htmlFor="n">Aapka naam</Label>
                <Input id="n" value={name} onChange={(e) => setName(e.target.value)} required />
              </div>
              <div>
                <Label htmlFor="u">Username</Label>
                <Input id="u" autoCapitalize="none" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="jaise: hadi" required />
              </div>
              <div>
                <Label htmlFor="p">Password</Label>
                <Input id="p" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
              </div>
              {error && <p className="text-sm text-red-600">{error}</p>}
              <Button type="submit" size="lg" className="w-full" disabled={busy}>
                {busy ? "Ban raha hai…" : "Maalik ka account banayein"}
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
