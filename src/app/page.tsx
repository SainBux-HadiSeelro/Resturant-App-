"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";
import { can } from "@/lib/perms";

export default function Home() {
  const state = useAuth();
  const router = useRouter();
  useEffect(() => {
    if (state.status === "signedOut") router.replace("/login/");
    if (state.status === "ready") {
      const p = state.profile;
      router.replace(p.role === "owner" && can(p, "dashboard") ? "/dashboard/" : "/tables/");
    }
  }, [state, router]);
  return <div className="flex min-h-screen items-center justify-center text-stone-500">Loading…</div>;
}
