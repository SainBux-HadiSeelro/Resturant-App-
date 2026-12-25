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
      // Online website par billing nahi: dekhne wali pehli screen
      const cloudHome = can(p, "dashboard") ? "/dashboard/" : can(p, "reports") ? "/reports/" : can(p, "bills") ? "/bills/" : can(p, "dues") ? "/dues/" : "/expenses/";
      router.replace(p.cloud ? cloudHome : p.role === "owner" && can(p, "dashboard") ? "/dashboard/" : "/tables/");
    }
  }, [state, router]);
  return <div className="flex min-h-screen items-center justify-center text-stone-500">Loading…</div>;
}
