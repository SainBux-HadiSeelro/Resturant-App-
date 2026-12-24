"use client";
import { useState } from "react";
import { CheckCircle2, History, Vault } from "lucide-react";
import { RequirePerm } from "@/components/AppShell";
import { PageTitle } from "@/components/PageHeader";
import { useProfile } from "@/components/AuthProvider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import { getClosing, saveClosing, type CashClosing, type CashFigures } from "@/server/actions";
import { call, useOpenOrders, usePoll, useToday } from "@/lib/hooks";
import { fmtDateTime } from "@/lib/dates";
import { num, rs, toRupees } from "@/lib/money";
import { cn } from "@/lib/cn";

export default function ClosingPage() {
  return (
    <RequirePerm perm="closing">
      <Closing />
    </RequirePerm>
  );
}

function Closing() {
  const today = useToday();
  const [dayInput, setDayInput] = useState("");
  const day = dayInput || today;
  const r = usePoll(() => getClosing(day), `closing:${day}`, 10000);
  const owner = useProfile()?.role === "owner";
  const { orders } = useOpenOrders();
  const unpaid = orders.filter((o) => o.items.length > 0).length;
  const [editing, setEditing] = useState<string | null>(null);
  const d = r.data;
  const showForm = !!d && (!d.saved || (owner && editing === day));

  return (
    <div className="mx-auto max-w-5xl space-y-4 p-4">
      <div className="flex flex-wrap items-end gap-3">
        <PageTitle icon={Vault} title="Cash closing" sub="Count the cash drawer at the end of the day" />
        <div>
          <Label htmlFor="cl-day">Day</Label>
          <Input id="cl-day" type="date" value={day} max={today} onChange={(e) => e.target.value && setDayInput(e.target.value)} />
        </div>
      </div>
      {day === today && unpaid > 0 && (
        <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">
          {unpaid} {unpaid === 1 ? "order is" : "orders are"} still unpaid. Close the cash after they are paid.
        </p>
      )}
      {r.error && <p className="text-sm text-red-600">{r.error}</p>}
      <div className="grid gap-4 lg:grid-cols-2">
        {showForm && (
          <ClosingForm
            key={`${day}:${d.saved?.at ?? "new"}`}
            day={day}
            saved={d.saved}
            figures={d.figures}
            onSaved={() => {
              setEditing(null);
              r.refresh();
            }}
          />
        )}
        {d?.saved && !showForm && <Saved c={d.saved} now={d.figures} onEdit={owner ? () => setEditing(day) : undefined} />}
      </div>
      {!!d?.history.length && (
        <Card className="overflow-x-auto">
          <CardHeader>
            <CardTitle>
              <History className="h-5 w-5 text-orange-500" /> Last closings
            </CardTitle>
          </CardHeader>
          <table className="w-full text-sm tabular-nums">
            <thead className="bg-stone-50 text-left text-stone-500">
              <tr>
                {["Day", "Expected", "Counted", "Difference", "Closed by", "Note"].map((h) => (
                  <th key={h} className="px-3 py-2 font-medium">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {d.history.map((c) => (
                <tr key={c.day} className="cursor-pointer hover:bg-orange-50/50" onClick={() => setDayInput(c.day)}>
                  <td className="whitespace-nowrap px-3 py-2">{c.day}</td>
                  <td className="px-3 py-2">{num(c.expected)}</td>
                  <td className="px-3 py-2">{num(c.counted)}</td>
                  <td className="whitespace-nowrap px-3 py-2"><Diff n={c.counted - c.expected} /></td>
                  <td className="px-3 py-2">{c.by}</td>
                  <td className="px-3 py-2 text-stone-500">{c.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}

function Diff({ n }: { n: number }) {
  if (n === 0) return <b className="text-emerald-700">Exact</b>;
  return <b className={n < 0 ? "text-red-600" : "text-sky-700"}>{n < 0 ? `Short ${rs(-n)}` : `Extra ${rs(n)}`}</b>;
}

function Line({ l, v, b }: { l: string; v: string; b?: boolean }) {
  return (
    <div className={cn("flex justify-between gap-3", b && "border-t border-stone-200 pt-1 font-bold")}>
      <span>{l}</span>
      <span className="whitespace-nowrap tabular-nums">{v}</span>
    </div>
  );
}

function Lines({ f, opening, taken }: { f: CashFigures; opening: number; taken: number }) {
  return (
    <div className="space-y-1 rounded-xl bg-stone-50 p-3 ring-1 ring-stone-200/70">
      <Line l="Opening cash" v={rs(opening)} />
      <Line l="Cash from bills" v={`+ ${rs(f.cashSales)}`} />
      <Line l="Due received in cash" v={`+ ${rs(f.dueCash)}`} />
      <Line l="Expenses paid from the drawer" v={`- ${rs(f.expenses)}`} />
      <Line l="Cash taken out" v={`- ${rs(taken)}`} />
      <Line l="Should be in the drawer" v={rs(opening + f.cashSales + f.dueCash - f.expenses - taken)} b />
    </div>
  );
}

function ClosingForm({ day, saved, figures, onSaved }: { day: string; saved: CashClosing | null; figures: CashFigures | null; onSaved: () => void }) {
  const [opening, setOpening] = useState(saved ? String(saved.opening) : "");
  const [taken, setTaken] = useState(saved ? String(saved.taken) : "");
  const [counted, setCounted] = useState(saved ? String(saved.counted) : "");
  const [note, setNote] = useState(saved?.note ?? "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const expected = figures ? toRupees(opening) + figures.cashSales + figures.dueCash - figures.expenses - toRupees(taken) : null;
  const field = (id: string, label: string, value: string, set: (v: string) => void, placeholder: string, required?: boolean) => (
    <div>
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} inputMode="numeric" value={value} required={required} onChange={(e) => set(e.target.value.replace(/[^\d]/g, ""))} placeholder={placeholder} />
    </div>
  );
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <Vault className="h-5 w-5 text-orange-500" /> Close {day}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy) return;
            setBusy(true);
            const r = await call(() => saveClosing({ day, opening: toRupees(opening), taken: toRupees(taken), counted: toRupees(counted), note }));
            setBusy(false);
            if (r.ok) onSaved();
            else setErr(r.error);
          }}
        >
          {field("cl-open", "Opening cash (in the drawer at the start)", opening, setOpening, "e.g. 5000", true)}
          {field("cl-taken", "Cash taken out (given to the owner, refunds)", taken, setTaken, "0")}
          {field("cl-count", "Counted cash (in the drawer now)", counted, setCounted, "Count every note", true)}
          <div>
            <Label htmlFor="cl-note">Note (optional)</Label>
            <Input id="cl-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Rs 100 short, change given wrong" />
          </div>
          {figures && <Lines f={figures} opening={toRupees(opening)} taken={toRupees(taken)} />}
          {expected !== null && counted !== "" && (
            <p className="text-lg">
              Difference: <Diff n={toRupees(counted) - expected} />
            </p>
          )}
          {!figures && <p className="text-sm text-stone-500">The result is shown after you save. Only the owner can change it later.</p>}
          {err && <p className="text-sm text-red-600">{err}</p>}
          <Button type="submit" size="lg" className="w-full" disabled={busy || opening === "" || counted === ""}>
            Save closing
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

function Saved({ c, now, onEdit }: { c: CashClosing; now: CashFigures | null; onEdit?: () => void }) {
  const changed = !!now && now.cashSales + now.dueCash - now.expenses !== c.cashSales + c.dueCash - c.expenses;
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <CheckCircle2 className="h-5 w-5 text-emerald-600" /> {c.day} closed
        </CardTitle>
        {onEdit && (
          <Button size="sm" variant="outline" onClick={onEdit}>
            Change
          </Button>
        )}
      </CardHeader>
      <CardContent className="space-y-3">
        <Lines f={c} opening={c.opening} taken={c.taken} />
        <Line l="Counted" v={rs(c.counted)} />
        <p className="text-lg">
          Difference: <Diff n={c.counted - c.expected} />
        </p>
        {c.note && <p className="text-sm text-stone-600">Note: {c.note}</p>}
        <p className="text-sm text-stone-500">
          {c.by} · {fmtDateTime(new Date(c.at))}
        </p>
        {changed && (
          <p className="rounded-xl bg-amber-50 p-2.5 text-sm text-amber-900 ring-1 ring-amber-200">
            Bills, dues or expenses of this day changed after closing. The owner should count and save it again.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
