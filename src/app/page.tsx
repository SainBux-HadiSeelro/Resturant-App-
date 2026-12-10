"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";
import { can } from "@/lib/perms";

export default function Home() {
  const state = useAuth();
  const router = useRouter();
  useEffect(() => {
    if (state.status === "signedOut" || state.status === "noProfile" || state.status === "unconfigured") router.replace("/login/");
    if (state.status === "ready") router.replace(state.profile.role === "owner" && can(state.profile, "dashboard") ? "/dashboard/" : "/tables/");
  }, [state, router]);
  return <div className="flex min-h-screen items-center justify-center text-stone-500">Load ho raha hai…</div>;
}
