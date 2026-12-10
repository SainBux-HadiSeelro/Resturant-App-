"use client";
import { useEffect, useState } from "react";
import { doc, setDoc } from "firebase/firestore";
import { AlertTriangle, Plus, Trash2 } from "lucide-react";
import { db } from "@/lib/firebase";
import { trackWrite } from "@/lib/sync";
import { useOpenOrders, useSettings } from "@/lib/hooks";
import { setOwnerPin } from "@/lib/pin";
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
  const { settings, loaded } = useSettings();
  const { orders } = useOpenOrders();
  const profile = useProfile();
  const [s, setS] = useState<Settings>(settings);
  const [saved, setSaved] = useState(false);
  const [pin, setPin] = useState("");
  const [pinMsg, setPinMsg] = useState<string | null>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (loaded) setS(settings);
  }, [loaded, settings]);

  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => {
    setS((p) => ({ ...p, [k]: v }));
    setSaved(false);
  };

  function save() {
    trackWrite(setDoc(doc(db(), "settings", "main"), s), "settings");
    setSaved(true);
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
      alert(`Table ${t.name} par abhi order chal raha hai.`);
      return;
    }
    set("tables", s.tables.filter((x) => x.id !== t.id));
  }

  if (!loaded) return <div className="p-8 text-stone-500">Load ho raha hai…</div>;

  return (
    <div className="mx-auto max-w-3xl space-y-4 p-4 pb-24">
      <h1 className="text-xl font-semibold">Settings</h1>

      <div className="flex gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
        <AlertTriangle className="h-5 w-5 shrink-0" />
        <div>
          <b>Chrome ka &quot;Clear browsing data / site data&quot; na karein.</b> Jo orders abhi sync nahi hue (header me orange/red), woh laptop se mit jayenge.
          Pehle internet chala kar green &quot;sab sync&quot; ka intezar karein.
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Restaurant aur bill</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Label>Restaurant ka naam</Label>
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
            <Label>Bill ka footer</Label>
            <Input value={s.footer} onChange={(e) => set("footer", e.target.value)} />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Tables ({s.tables.length})</CardTitle>
          <Button size="sm" variant="secondary" onClick={addTable}>
            <Plus className="h-4 w-4" /> Table add
          </Button>
        </CardHeader>
        <CardContent>
          <p className="mb-3 text-sm text-stone-500">Har table ka naam/number badal sakte hain (jaise &quot;Family 1&quot;, &quot;Chhat 2&quot;).</p>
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
          <CardTitle>Discount ki had</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-stone-500">Discount aur &quot;paise kam diye&quot; mila kar is had se zyada ho to maalik ka PIN lagega.</p>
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
            <CardTitle>Maalik ka PIN</CardTitle>
          </CardHeader>
          <CardContent>
            <form
              className="flex max-w-sm gap-2"
              onSubmit={async (e) => {
                e.preventDefault();
                if (!/^\d{4,8}$/.test(pin)) {
                  setPinMsg("PIN 4 se 8 digits ka ho.");
                  return;
                }
                await setOwnerPin(pin);
                setPin("");
                setPinMsg("PIN set ho gaya.");
              }}
            >
              <Input type="password" inputMode="numeric" value={pin} onChange={(e) => setPin(e.target.value)} placeholder="Naya PIN (4-8 digits)" />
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
          <CardTitle>Printer setup (ek dafa)</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm text-stone-700">
          <ol className="list-decimal space-y-1 pl-5">
            <li>Printer ka Windows driver install karein aur use Default printer banayein.</li>
            <li>Printer settings me paper 80mm (72mm print area) aur margins zero.</li>
            <li>Chrome ka shortcut is tarah banayein taake print popup na aaye:</li>
          </ol>
          <code className="block overflow-x-auto rounded bg-stone-100 p-2 text-xs">
            &quot;C:\Program Files\Google\Chrome\Application\chrome.exe&quot; --kiosk-printing --app={typeof window !== "undefined" ? window.location.origin : "https://<project>.web.app"}
          </code>
        </CardContent>
      </Card>

      <div className="fixed inset-x-0 bottom-0 border-t border-stone-200 bg-white p-3">
        <div className="mx-auto flex max-w-3xl items-center justify-end gap-3">
          {saved && <span className="text-sm text-emerald-700">Save ho gaya</span>}
          <Button size="lg" onClick={save}>
            Save settings
          </Button>
        </div>
      </div>
    </div>
  );
}
