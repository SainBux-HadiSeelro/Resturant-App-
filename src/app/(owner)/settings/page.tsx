"use client";
import { useEffect, useState } from "react";
import { AlertTriangle, BadgePercent, KeyRound, LayoutGrid, Plus, Printer, Settings as SettingsIcon, Store, Trash2 } from "lucide-react";
import { PageTitle } from "@/components/PageHeader";
import { saveSettings, setOwnerPin } from "@/server/actions";
import { call, useOpenOrders, useSettings } from "@/lib/hooks";
import { RequirePerm } from "@/components/AppShell";
import { useProfile } from "@/components/AuthProvider";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { Settings, TableDef } from "@/lib/types";

export default function SettingsPage() {
  return (
    <RequirePerm perm="settings">
      <SettingsForm />
    </RequirePerm>
  );
}

function SettingsForm() {
  const { settings, loaded, refresh } = useSettings();
  const { orders } = useOpenOrders();
  const profile = useProfile();
  const [s, setS] = useState<Settings>(settings);
  const [saved, setSaved] = useState(false);
  const [pin, setPin] = useState("");
  const [pinMsg, setPinMsg] = useState<string | null>(null);

  const [inited, setInited] = useState(false);
  useEffect(() => {
    if (loaded && !inited) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setS(settings);
      setInited(true);
    }
  }, [loaded, inited, settings]);

  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => {
    setS((p) => ({ ...p, [k]: v }));
    setSaved(false);
  };

  const [saveErr, setSaveErr] = useState<string | null>(null);
  async function save() {
    const r = await call(() => saveSettings(s));
    if (r.ok) {
      setSaved(true);
      setSaveErr(null);
      refresh();
    } else setSaveErr(r.error);
  }

  function addTable() {
    const id = Math.max(0, ...s.tables.map((t) => t.id)) + 1;
    set("tables", [...s.tables, { id, name: String(id) }]);
  }
  function updateTable(id: number, name: string) {
    set("tables", s.tables.map((t) => (t.id === id ? { ...t, name } : t)));
  }
  function removeTable(t: TableDef) {
    if (orders.some((o) => o.type === "dine_in" && o.table === t.id)) {
      alert(`Table ${t.name} has an open order.`);
      return;
    }
    set("tables", s.tables.filter((x) => x.id !== t.id));
  }

  if (!loaded) return <div className="p-8 text-stone-500">Loading…</div>;

  return (
    <div className="mx-auto max-w-3xl space-y-4 p-4 pb-24">
      <PageTitle icon={SettingsIcon} title="Settings" />

      <div className="flex gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
        <AlertTriangle className="h-5 w-5 shrink-0" />
        <div>
          <b>All data is stored in PostgreSQL on this PC.</b> Run <code>backup-restaurant.bat</code> every week and keep the backup on a USB drive or elsewhere.
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle><Store className="h-5 w-5 text-orange-500" /> Restaurant and bill</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Label>Restaurant name</Label>
            <Input value={s.name} onChange={(e) => set("name", e.target.value)} />
          </div>
          <div className="sm:col-span-2">
            <Label>Address</Label>
            <Input value={s.address} onChange={(e) => set("address", e.target.value)} />
          </div>
          <div>
            <Label>Phone</Label>
            <Input value={s.phone} onChange={(e) => set("phone", e.target.value)} />
          </div>
          <div>
            <Label>Printer paper</Label>
            <Select value={s.paperWidth} onChange={(e) => set("paperWidth", Number(e.target.value) as 80 | 58)}>
              <option value={80}>80mm</option>
              <option value={58}>58mm</option>
            </Select>
          </div>
          <div className="sm:col-span-2">
            <Label>Bill footer</Label>
            <Input value={s.footer} onChange={(e) => set("footer", e.target.value)} />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle><LayoutGrid className="h-5 w-5 text-orange-500" /> Tables ({s.tables.length})</CardTitle>
          <Button size="sm" variant="secondary" onClick={addTable}>
            <Plus className="h-4 w-4" /> Add table
          </Button>
        </CardHeader>
        <CardContent>
          <p className="mb-3 text-sm text-stone-500">You can rename any table (e.g. &quot;Family 1&quot;, &quot;Rooftop 2&quot;).</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {s.tables.map((t) => (
              <div key={t.id} className="flex items-center gap-1">
                <Input value={t.name} onChange={(e) => updateTable(t.id, e.target.value)} />
                <Button variant="ghost" size="icon" aria-label="Table hatayein" onClick={() => removeTable(t)}>
                  <Trash2 className="h-4 w-4 text-red-600" />
                </Button>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle><BadgePercent className="h-5 w-5 text-orange-500" /> Discount limit</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-stone-500">If discount plus short payment is above this limit, the owner&apos;s PIN is required.</p>
          <div className="flex max-w-xs gap-2">
            <Input inputMode="numeric" value={s.discountLimitValue} onChange={(e) => set("discountLimitValue", Number(e.target.value.replace(/[^\d]/g, "")) || 0)} />
            <Select className="w-24" value={s.discountLimitType} onChange={(e) => set("discountLimitType", e.target.value as "rs" | "pct")}>
              <option value="rs">Rs</option>
              <option value="pct">%</option>
            </Select>
          </div>
        </CardContent>
      </Card>

      {profile?.role === "owner" && (
        <Card>
          <CardHeader>
            <CardTitle><KeyRound className="h-5 w-5 text-orange-500" /> Owner PIN</CardTitle>
          </CardHeader>
          <CardContent>
            <form
              className="flex max-w-sm gap-2"
              onSubmit={async (e) => {
                e.preventDefault();
                if (!/^\d{4,8}$/.test(pin)) {
                  setPinMsg("PIN must be 4 to 8 digits.");
                  return;
                }
                const r = await call(() => setOwnerPin(pin));
                setPin("");
                setPinMsg(r.ok ? "PIN set." : r.error);
              }}
            >
              <Input type="password" inputMode="numeric" value={pin} onChange={(e) => setPin(e.target.value)} placeholder="New PIN (4-8 digits)" />
              <Button type="submit" variant="secondary">
                Set
              </Button>
            </form>
            {pinMsg && <p className="mt-2 text-sm text-stone-600">{pinMsg}</p>}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle><Printer className="h-5 w-5 text-orange-500" /> Printer setup (one time)</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm text-stone-700">
          <ol className="list-decimal space-y-1 pl-5">
            <li>Install the printer&apos;s Windows driver and set it as the default printer.</li>
            <li>In printer settings, set paper to 80mm (72mm print area) and margins to zero.</li>
            <li>Create a Chrome shortcut like this so no print dialog appears:</li>
          </ol>
          <code className="block overflow-x-auto rounded bg-stone-100 p-2 text-xs">
            &quot;C:\Program Files\Google\Chrome\Application\chrome.exe&quot; --kiosk-printing --app=http://localhost:3002
          </code>
        </CardContent>
      </Card>

      <div className="fixed inset-x-0 bottom-0 border-t border-stone-200 bg-white p-3 md:left-[72px] lg:left-64">
        <div className="mx-auto flex max-w-3xl items-center justify-end gap-3">
          {saved && <span className="text-sm text-emerald-700">Saved</span>}
          {saveErr && <span className="text-sm text-red-600">{saveErr}</span>}
          <Button size="lg" onClick={save}>
            Save settings
          </Button>
        </div>
      </div>
    </div>
  );
}
