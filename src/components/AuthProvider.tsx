"use client";
import { createContext, useContext, useEffect, useState } from "react";
import { onAuthStateChanged, signOut, type User } from "firebase/auth";
import { doc, onSnapshot } from "firebase/firestore";
import { auth, db, firebaseConfigured } from "@/lib/firebase";
import type { UserProfile } from "@/lib/types";

type AuthState =
  | { status: "loading" }
  | { status: "unconfigured" }
  | { status: "signedOut" }
  | { status: "noProfile"; user: User }
  | { status: "ready"; user: User; profile: UserProfile };

const Ctx = createContext<AuthState>({ status: "loading" });

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: "loading" });

  useEffect(() => {
    if (!firebaseConfigured) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setState({ status: "unconfigured" });
      return;
    }
    let unsubProfile: (() => void) | undefined;
    const unsub = onAuthStateChanged(auth(), (user) => {
      unsubProfile?.();
      unsubProfile = undefined;
      if (!user) {
        setState({ status: "signedOut" });
        return;
      }
      setState({ status: "loading" });
      unsubProfile = onSnapshot(
        doc(db(), "users", user.uid),
        (s) => {
          const d = s.data();
          if (!d || d.active === false) {
            // Cache khali ho aur server se abhi jawab na aaya ho to intezar
            if (!d && s.metadata.fromCache) return;
            setState({ status: "noProfile", user });
            return;
          }
          setState({
            status: "ready",
            user,
            profile: {
              uid: user.uid,
              name: d.name ?? user.email ?? "",
              email: d.email ?? user.email ?? "",
              role: d.role === "owner" ? "owner" : "cashier",
              active: d.active !== false,
              perms: d.perms ?? {},
            },
          });
        },
        () => setState({ status: "noProfile", user }),
      );
    });
    return () => {
      unsub();
      unsubProfile?.();
    };
  }, []);

  return <Ctx.Provider value={state}>{children}</Ctx.Provider>;
}

export function useAuth() {
  return useContext(Ctx);
}

export function useProfile(): UserProfile | null {
  const s = useAuth();
  return s.status === "ready" ? s.profile : null;
}

export function logout() {
  return signOut(auth());
}
