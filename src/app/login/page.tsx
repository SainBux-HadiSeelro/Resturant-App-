"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signInWithEmailAndPassword, sendPasswordResetEmail } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { auth, db, firebaseConfigured } from "@/lib/firebase";
import { logout, useAuth } from "@/components/AuthProvider";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";

export default function LoginPage() {
  const state = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [needsSetup, setNeedsSetup] = useState(false);

  useEffect(() => {
    if (state.status === "ready") router.replace("/");
  }, [state, router]);

  useEffect(() => {
    if (!firebaseConfigured || !navigator.onLine) return;
    getDoc(doc(db(), "meta", "owner"))
      .then((s) => setNeedsSetup(!s.exists()))
      .catch(() => {});
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!navigator.onLine) {
      setError("Pehli dafa login ke liye internet zaroori hai.");
      return;
    }
    setBusy(true);
    try {
      await signInWithEmailAndPassword(auth(), email.trim(), password);
    } catch (err) {
      const code = (err as { code?: string }).code ?? "";
      setError(code.includes("invalid") || code.includes("wrong") || code.includes("not-found") ? "Email ya password ghalat hai." : `Login nahi hua (${code || "error"}).`);
    } finally {
      setBusy(false);
    }
  }

  async function reset() {
    setError(null);
    if (!email.trim()) {
      setError("Pehle apni email likhein.");
      return;
    }
    try {
      await sendPasswordResetEmail(auth(), email.trim());
      setInfo("Password reset ki email bhej di gayi hai.");
    } catch {
      setError("Reset email nahi gayi. Email check karein.");
    }
  }

  if (state.status === "unconfigured") {
    return (
      <div className="mx-auto max-w-xl p-8 text-stone-700">
        Firebase config set nahi hai. <code>.env.local</code> bharein (SETUP.md dekhein).
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <Card className="w-full max-w-sm">
        <CardContent className="p-6">
          <h1 className="mb-1 text-2xl font-semibold text-orange-700">Restaurant POS</h1>
          <p className="mb-6 text-sm text-stone-500">Apne account se login karein</p>
          {state.status === "noProfile" && (
            <div className="mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
              {state.user.email} ko abhi ijazat nahi mili. Maalik Users screen se add kare.{" "}
              <button className="underline" onClick={() => logout()}>
                Doosre account se login
              </button>
            </div>
          )}
          <form onSubmit={submit} className="space-y-4">
            <div>
              <Label htmlFor="email">Email</Label>
              <Input id="email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </div>
            <div>
              <Label htmlFor="password">Password</Label>
              <Input id="password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            </div>
            {error && <p className="text-sm text-red-600">{error}</p>}
            {info && <p className="text-sm text-emerald-700">{info}</p>}
            <Button type="submit" className="w-full" size="lg" disabled={busy}>
              {busy ? "Login ho raha hai…" : "Login"}
            </Button>
            <button type="button" className="w-full text-sm text-stone-500 hover:underline" onClick={reset}>
              Password bhool gaye?
            </button>
          </form>
          {needsSetup && (
            <div className="mt-6 rounded-lg border border-orange-200 bg-orange-50 p-3 text-sm">
              Pehli dafa? <Link href="/setup/" className="font-medium text-orange-800 underline">Maalik ka account banayein</Link>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
