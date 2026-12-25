"use client";
import { AlertTriangle } from "lucide-react";
import { getBackupStatus } from "@/server/actions";
import { useNow, usePoll } from "@/lib/hooks";
import { fmtDateTime } from "@/lib/dates";

function useBackup() {
  const r = usePoll(getBackupStatus, "backup", 60000);
  const now = useNow(60000);
  const old = r.loaded && !!r.data && now > 0 && (!r.data.last || now - Date.parse(r.data.last) > 36 * 3600 * 1000);
  return { ...r, problem: !!r.data?.error || old };
}

/** Dashboard: sirf tab dikhta hai jab backup ka masla ho */
export function BackupWarning() {
  const { data, problem } = useBackup();
  if (!problem) return null;
  return (
    <p className="flex items-start gap-2 rounded-xl bg-red-50 p-3 text-sm text-red-800 ring-1 ring-red-200">
      <AlertTriangle className="h-5 w-5 shrink-0" />
      <span>
        <b>Backup problem.</b> Last backup: {data?.last ? fmtDateTime(new Date(data.last)) : "never"}. {data?.error ?? "A backup is made by itself every day while Restaurant POS is running. If this stays, restart Restaurant POS."}
      </span>
    </p>
  );
}
