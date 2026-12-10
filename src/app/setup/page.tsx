"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createUserWithEmailAndPassword, signInWithEmailAndPassword } from "firebase/auth";
import { doc, getDoc, writeBatch, serverTimestamp } from "firebase/firestore";
import { auth, db, firebaseConfigured } from "@/lib/firebase";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { DEFAULT_SETTINGS } from "@/lib/types";
import { DEFAULT_MENU } from "@/lib/defaultMenu";

/** Sirf pehli dafa: jab tak koi maalik nahi bana. Uske baad yeh page kaam nahi karta (rules bhi rok dete hain). */
export default function SetupPage() {
  const router = useRouter();
  const [status, setStatus] = useState<"checking" | "open" | "done" | "offline">("checking");
  const [name, setName] = useState("");
  const [restaurant, setRestaurant] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!firebaseConfigured) return;
    if (!navigator.onLine) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setStatus("offline");
      return;
    }
    getDoc(doc(db(), "meta", "owner"))
      .then((s) => setStatus(s.exists() ? "done" : "open"))
      .catch(() => setStatus("open"));
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < 6) {
      setError("Password kam az kam 6 huroof ka ho.");
      return;
    }
    setBusy(true);
    try {
      let cred;
      try {
        cred = await createUserWithEmailAndPassword(auth(), email.trim(), password);
      } catch (err) {
        if ((err as { code?: string }).code === "auth/email-already-in-use") {
          cred = await signInWithEmailAndPassword(auth(), email.trim(), password);
        } else throw err;
      }
      const uid = cred.user.uid;
      const b = writeBatch(db());
      b.set(doc(db(), "meta", "owner"), { uid, createdAt: serverTimestamp() });
      b.set(doc(db(), "users", uid), { name: name.trim() || "Maalik", email: email.trim(), role: "owner", active: true, perms: {} });
      b.set(doc(db(), "settings", "main"), { ...DEFAULT_SETTINGS, name: restaurant.trim() || DEFAULT_SETTINGS.name });
      b.set(doc(db(), "menu", "main"), { ...DEFAULT_MENU, updatedAt: serverTimestamp() });
      await b.commit(); // Setup online hi hota hai, is liye yahan await theek hai
      router.replace("/settings/");
    } catch (err) {
      setError(`Account nahi bana: ${(err as { code?: string; message?: string }).code ?? (err as Error).message}`);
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
          {status === "offline" && <p className="text-stone-600">Setup ke liye internet chahiye.</p>}
          {status === "done" && (
            <p className="text-stone-600">
              Maalik ka account pehle se bana hua hai. <a className="text-orange-700 underline" href="/login/">Login karein</a>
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
                <Label htmlFor="e">Email</Label>
                <Input id="e" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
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
