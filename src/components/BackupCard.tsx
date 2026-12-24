"use client";
import { useState } from "react";
import { AlertTriangle, DatabaseBackup } from "lucide-react";
import { getBackupStatus, runBackup } from "@/server/actions";
import { call, useNow, usePoll } from "@/lib/hooks";
import { fmtDateTime } from "@/lib/dates";
import { showError } from "@/lib/toast";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

function useBackup() {
  const r = usePoll(getBackupStatus, "backup", 60000);
  const now = useNow(60000);
  const old = r.loaded && !!r.data && now > 0 && (!r.data.last || now - Date.parse(r.data.last) > 36 * 3600 * 1000);
  return { ...r, problem: !!r.data?.error || old };
}

/** Settings: aakhri backup kab bana, aur abhi banane ka button */
export function BackupCard() {
  const { data, problem, setData } = useBackup();
  const [busy, setBusy] = useState(false);
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <DatabaseBackup className="h-5 w-5 text-orange-500" /> Backup
        </CardTitle>
        <Button
          size="sm"
          variant="secondary"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            const r = await call(runBackup);
            setBusy(false);
            if (r.ok) setData(r.data);
            else showError(r.error);
          }}
        >
          {busy ? "Backing up…" : "Back up now"}
        </Button>
      </CardHeader>
      <CardContent className="space-y-2 text-sm text-stone-600">
        <p className={problem ? "font-medium text-red-600" : ""}>Last backup: {data?.last ? fmtDateTime(new Date(data.last)) : data ? "never" : "…"}</p>
        {data?.error && <p className="text-red-600">{data.error}</p>}
        <p>A backup is made by itself every day while Restaurant POS is running.</p>
        {data &&
          (data.copyDir ? (
            <p>A second copy goes to {data.copyDir}.</p>
          ) : (
            <p className="text-amber-700">Backups are only on this PC. Set BACKUP_COPY_DIR in .env to also copy them to a USB drive or Google Drive folder.</p>
          ))}
      </CardContent>
    </Card>
  );
}

/** Dashboard: sirf tab dikhta hai jab backup ka masla ho */
export function BackupWarning() {
  const { data, problem } = useBackup();
  if (!problem) return null;
  return (
    <p className="flex items-start gap-2 rounded-xl bg-red-50 p-3 text-sm text-red-800 ring-1 ring-red-200">
      <AlertTriangle className="h-5 w-5 shrink-0" />
      <span>
        <b>Backup problem.</b> Last backup: {data?.last ? fmtDateTime(new Date(data.last)) : "never"}. {data?.error ?? "Open Settings and press Back up now."}
      </span>
    </p>
  );
}
