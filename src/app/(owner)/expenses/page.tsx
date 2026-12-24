"use client";
import { useCallback, useEffect, useState } from "react";
import { Carrot, Flame, HandCoins, Home, Plus, Trash2, Users as UsersIcon, Wrench, type LucideIcon } from "lucide-react";
import { RequirePerm } from "@/components/AppShell";
import { PageTitle } from "@/components/PageHeader";
import { useProfile } from "@/components/AuthProvider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import { addExpense, deleteExpense, listExpenses, type Expense } from "@/server/actions";
import { call, useToday } from "@/lib/hooks";
import { addDays, dayKey, fmtDateTime, parseDayKey } from "@/lib/dates";
import { rs, toRupees } from "@/lib/money";
import { showError } from "@/lib/toast";
import { cn } from "@/lib/cn";

const TYPES: { name: string; icon: LucideIcon; tone: string }[] = [
  { name: "Groceries / raw material", icon: Carrot, tone: "bg-emerald-100 text-emerald-700" },
  { name: "Staff salary", icon: UsersIcon, tone: "bg-violet-100 text-violet-700" },
  { name: "Rent", icon: Home, tone: "bg-sky-100 text-sky-700" },
  { name: "Electricity / gas", icon: Flame, tone: "bg-amber-100 text-amber-700" },
  { name: "Repairs", icon: Wrench, tone: "bg-stone-200 text-stone-700" },
  { name: "Other", icon: HandCoins, tone: "bg-rose-100 text-rose-700" },
];
const typeOf = (n: string) => TYPES.find((t) => t.name === n) ?? TYPES[TYPES.length - 1];

export default function ExpensesPage() {
  return (
    <RequirePerm perm="expenses">
      <Expenses />
    </RequirePerm>
  );
}

function Expenses() {
  const me = useProfile();
  const today = useToday();
  const [dayInput, setDayInput] = useState("");
  const day = dayInput || today;
  const [list, setList] = useState<Expense[]>([]);
  const [category, setCategory] = useState(TYPES[0].name);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [fromCash, setFromCash] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const r = await call(() => listExpenses(day, day));
    if (r.ok) setList(r.data);
    else showError(r.error);
  }, [day]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!toRupees(amount)) return;
    setBusy(true);
    const r = await call(() => addExpense({ day, category, note, amount: toRupees(amount), fromCash }));
    setBusy(false);
    if (!r.ok) return showError(r.error);
    setAmount("");
    setNote("");
    setFromCash(true);
    load();
  }

  async function remove(x: Expense) {
    if (!confirm(`Remove expense ${rs(x.amount)} (${x.category})?`)) return;
    const r = await call(() => deleteExpense(x.id));
    if (!r.ok) return showError(r.error);
    load();
  }

  const total = list.reduce((a, x) => a + x.amount, 0);
  const isToday = day === today;

  return (
    <div className="mx-auto max-w-5xl space-y-4 p-4">
      <div className="flex flex-wrap items-end gap-3">
        <PageTitle icon={HandCoins} title="Expenses" sub="Daily spending: groceries, salary, rent, bills. Net profit on the dashboard uses this." />
        <div className="flex items-end gap-2">
          <Button variant="outline" size="sm" onClick={() => setDayInput(dayKey(addDays(parseDayKey(day), -1)))}>
            &lt; Prev day
          </Button>
          <div>
            <Label>Day</Label>
            <Input type="date" value={day} max={today} onChange={(e) => e.target.value && setDayInput(e.target.value)} />
          </div>
          {!isToday && (
            <Button variant="outline" size="sm" onClick={() => setDayInput("")}>
              Today
            </Button>
          )}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[380px_1fr]">
        <Card>
          <CardHeader>
            <CardTitle>
              <Plus className="text-orange-500" /> Add expense
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={submit} className="space-y-4">
              <div>
                <Label>Type</Label>
                <div className="grid grid-cols-2 gap-2">
                  {TYPES.map((t) => (
                    <button
                      key={t.name}
                      type="button"
                      onClick={() => setCategory(t.name)}
                      className={cn(
                        "flex items-center gap-2 rounded-xl border p-2 text-left text-sm font-medium transition-all",
                        category === t.name ? "border-orange-400 bg-orange-50 ring-2 ring-orange-200" : "border-stone-200 bg-white hover:border-orange-300",
                      )}
                    >
                      <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-lg", t.tone)}>
                        <t.icon className="h-5 w-5" />
                      </span>
                      {t.name}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <Label htmlFor="exp-amount">Amount (Rs)</Label>
                <Input id="exp-amount" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, ""))} placeholder="e.g. 2500" required />
              </div>
              <div>
                <Label htmlFor="exp-note">Note (optional)</Label>
                <Input id="exp-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. chicken 10 kg" />
              </div>
              <label className="flex items-center gap-2 text-sm text-stone-700">
                <input type="checkbox" checked={fromCash} onChange={(e) => setFromCash(e.target.checked)} /> Paid from the cash drawer
              </label>
              <Button type="submit" className="w-full" size="lg" disabled={busy || !toRupees(amount)}>
                <Plus /> Add expense
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>
              <HandCoins className="text-orange-500" /> {isToday ? "Today" : parseDayKey(day).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
            </CardTitle>
            <span className="rounded-xl bg-rose-50 px-3 py-1 text-lg font-bold text-rose-700">{rs(total)}</span>
          </CardHeader>
          <div className="divide-y divide-stone-100">
            {list.length === 0 && (
              <div className="p-10 text-center text-stone-400">
                <HandCoins className="mx-auto mb-2 h-12 w-12 text-stone-300" />
                No expenses on this day.
              </div>
            )}
            {list.map((x) => {
              const t = typeOf(x.category);
              const canRemove = me?.role === "owner" || (isToday && x.createdBy === me?.name);
              return (
                <div key={x.id} className="flex items-center gap-3 px-4 py-3">
                  <span className={cn("grid h-11 w-11 shrink-0 place-items-center rounded-xl", t.tone)}>
                    <t.icon className="h-6 w-6" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold">{x.category}</div>
                    <div className="truncate text-sm text-stone-500">
                      {x.note ? `${x.note} · ` : ""}
                      {x.fromCash ? "" : "Not from drawer · "}
                      {x.createdBy} · {fmtDateTime(new Date(x.createdAt)).slice(11)}
                    </div>
                  </div>
                  <span className="font-bold text-stone-900">{rs(x.amount)}</span>
                  {canRemove && (
                    <Button variant="ghost" size="icon" aria-label="Remove" title="Remove" onClick={() => remove(x)}>
                      <Trash2 className="text-red-600" />
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        </Card>
      </div>
    </div>
  );
}
