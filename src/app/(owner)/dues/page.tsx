"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Banknote, CheckCircle2, HandCoins, NotebookPen, ReceiptText, Search, Smartphone, Trash2, UserRound } from "lucide-react";
import { RequirePerm } from "@/components/AppShell";
import { PageTitle } from "@/components/PageHeader";
import { useProfile } from "@/components/AuthProvider";
import { Stat } from "@/components/Stat";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input, Label } from "@/components/ui/input";
import { deleteDuePayment, getDueCustomer, listDues, receiveDue, type DueBill, type DueCustomer, type DuePayment } from "@/server/actions";
import { call, usePoll } from "@/lib/hooks";
import { fmtDateTime } from "@/lib/dates";
import { rs, toRupees } from "@/lib/money";
import { showError } from "@/lib/toast";
import { cn } from "@/lib/cn";

export default function DuesPage() {
  return (
    <RequirePerm perm="dues">
      <Dues />
    </RequirePerm>
  );
}

const day = (iso: string) => fmtDateTime(new Date(iso)).slice(0, 10);

function Balance({ n }: { n: number }) {
  if (n > 0) return <span className="whitespace-nowrap font-bold text-amber-700">{rs(n)}</span>;
  // Wasooli ke baad bill void hua: paise customer ko wapis dene hain
  if (n < 0) return <span className="whitespace-nowrap font-bold text-sky-700">Return {rs(-n)}</span>;
  return <span className="font-medium text-emerald-700">Clear</span>;
}

/** Udhar ka khata: kis se kitna lena hai, aur wasooli */
function Dues() {
  const r = usePoll(listDues, "dues", 10000);
  const all = r.data ?? [];
  const [search, setSearch] = useState("");
  const [showClear, setShowClear] = useState(false);
  const [openId, setOpenId] = useState<number | null>(null);

  const t = search.trim().toLowerCase();
  const digits = t.replace(/\D/g, "");
  const list = all.filter((c) => (t ? c.name.toLowerCase().includes(t) || (!!digits && !!c.phone?.includes(digits)) : showClear || c.balance !== 0));
  const owing = all.filter((c) => c.balance > 0);
  const total = owing.reduce((a, c) => a + c.balance, 0);

  return (
    <div className="mx-auto max-w-5xl space-y-4 p-4">
      <PageTitle icon={NotebookPen} title="Dues (Udhar)" sub="Who still has to pay, and payments received" />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Stat label="Total due now" value={rs(total)} sub={`${owing.length} ${owing.length === 1 ? "customer" : "customers"}`} icon={NotebookPen} highlight />
        <Stat label="Credit given (all time)" value={rs(all.reduce((a, c) => a + c.taken, 0))} icon={ReceiptText} tone="amber" />
        <Stat label="Received back (all time)" value={rs(all.reduce((a, c) => a + c.received, 0))} icon={HandCoins} tone="emerald" />
      </div>
      <Card className="overflow-hidden">
        <CardHeader className="flex-wrap">
          <div className="relative min-w-48 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-stone-400" />
            <Input className="pl-10" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name or phone…" aria-label="Search name or phone" />
          </div>
          <label className="flex items-center gap-2 text-sm text-stone-600">
            <input type="checkbox" checked={showClear} onChange={(e) => setShowClear(e.target.checked)} /> Show cleared customers
          </label>
        </CardHeader>
        {r.error && <p className="p-4 text-sm text-red-600">{r.error}</p>}
        <div className="divide-y divide-stone-100">
          {r.loaded && list.length === 0 && (
            <div className="p-10 text-center text-stone-400">
              <NotebookPen className="mx-auto mb-2 h-12 w-12 text-stone-300" />
              {t ? "No customer found." : "Nobody owes anything right now."}
            </div>
          )}
          {list.map((c) => (
            <button key={c.id} className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-orange-50/50" onClick={() => setOpenId(c.id)}>
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-amber-50 text-amber-700">
                <UserRound className="h-6 w-6" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{c.name}</span>
                <span className="block text-sm text-stone-500">
                  {c.phone ? `${c.phone} · ` : ""}Taken {rs(c.taken)} · Received {rs(c.received)}
                </span>
              </span>
              <Balance n={c.balance} />
            </button>
          ))}
        </div>
      </Card>
      {openId !== null && <CustomerDialog key={openId} id={openId} onClose={() => setOpenId(null)} onChanged={r.refresh} />}
    </div>
  );
}

function CustomerDialog({ id, onClose, onChanged }: { id: number; onClose: () => void; onChanged: () => void }) {
  const me = useProfile();
  const [data, setData] = useState<{ customer: DueCustomer; bills: DueBill[]; payments: DuePayment[] } | null>(null);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<"cash" | "online">("cash");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);

  const load = useCallback(async () => {
    const r = await call(() => getDueCustomer(id));
    if (r.ok) setData(r.data);
    else showError(r.error);
  }, [id]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const balance = data?.customer.balance ?? 0;
  const n = toRupees(amount);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy || n <= 0 || n > balance) return;
    setBusy(true);
    const r = await call(() => receiveDue({ customerId: id, amount: n, method, note }));
    if (r.ok) {
      setAmount("");
      setNote("");
      await load();
      setDone(`${rs(n)} received (${method === "cash" ? "Cash" : "Online"}).`);
      onChanged();
    } else showError(r.error);
    setBusy(false);
  }

  async function remove(p: DuePayment) {
    if (!confirm(`Remove this payment of ${rs(p.amount)}? It will be added back to the customer's due.`)) return;
    const r = await call(() => deleteDuePayment(p.id));
    if (!r.ok) return showError(r.error);
    setDone(null);
    load();
    onChanged();
  }

  return (
    <Dialog open onClose={onClose} title={data ? data.customer.name : "Loading…"} className="max-w-2xl">
      {data && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-stone-600">
            <span>{data.customer.phone ?? "No phone"}</span>
            <span>
              Taken <b>{rs(data.customer.taken)}</b> · Received <b>{rs(data.customer.received)}</b>
            </span>
            <span className="text-lg">
              <Balance n={balance} />
            </span>
          </div>
          {done && (
            <p className="flex items-center gap-2 rounded-xl bg-emerald-50 p-2.5 text-sm text-emerald-800 ring-1 ring-emerald-200">
              <CheckCircle2 className="h-5 w-5 shrink-0" /> {done} {balance > 0 ? `Still due: ${rs(balance)}.` : "Nothing due now."}
            </p>
          )}
          {balance > 0 && (
            <form onSubmit={submit} className="space-y-3 rounded-xl bg-stone-50 p-3 ring-1 ring-stone-200/70">
              <div className="flex flex-wrap gap-2">
                <div className="flex shrink-0 overflow-hidden rounded-xl ring-1 ring-stone-200" role="radiogroup" aria-label="Payment method">
                  {(["cash", "online"] as const).map((m) => {
                    const Icon = m === "cash" ? Banknote : Smartphone;
                    return (
                      <button
                        key={m}
                        type="button"
                        role="radio"
                        aria-checked={method === m}
                        onClick={() => setMethod(m)}
                        className={cn(
                          "flex h-10 items-center gap-1.5 px-3 text-sm font-medium",
                          method === m ? (m === "cash" ? "bg-emerald-600 text-white" : "bg-sky-600 text-white") : "bg-white text-stone-600 hover:bg-stone-50",
                        )}
                      >
                        <Icon className="h-5 w-5" /> {m === "cash" ? "Cash" : "Online"}
                      </button>
                    );
                  })}
                </div>
                <Input className="w-auto min-w-28 flex-1" inputMode="numeric" aria-label="Amount received" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, ""))} placeholder="Amount received" />
                <Button variant="secondary" className="h-10" onClick={() => setAmount(String(balance))}>
                  Full
                </Button>
              </div>
              <div>
                <Label htmlFor="due-note">Note (optional)</Label>
                <Input id="due-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. brother paid" />
              </div>
              {n > balance && <p className="text-sm text-red-600">Only {rs(balance)} is due.</p>}
              <Button type="submit" variant="success" className="w-full" disabled={busy || n <= 0 || n > balance}>
                <HandCoins /> Receive payment
              </Button>
            </form>
          )}
          <div>
            <CardTitle className="mb-1">
              <ReceiptText className="text-orange-500" /> Bills on credit
            </CardTitle>
            <div className="divide-y divide-stone-100 text-sm">
              {data.bills.length === 0 && <p className="py-2 text-stone-500">No bills.</p>}
              {data.bills.map((b) => (
                <div key={b.id} className="flex items-center justify-between gap-2 py-2">
                  <Link className="font-medium text-orange-700 hover:underline" href={`/bill/?id=${b.id}`}>
                    {b.billNo}
                  </Link>
                  <span className="text-stone-500">
                    {day(b.closedAt)} · bill {rs(b.total)}
                  </span>
                  <b>{rs(b.due)}</b>
                </div>
              ))}
            </div>
          </div>
          <div>
            <CardTitle className="mb-1">
              <HandCoins className="text-emerald-600" /> Payments received
            </CardTitle>
            <div className="divide-y divide-stone-100 text-sm">
              {data.payments.length === 0 && <p className="py-2 text-stone-500">No payments yet.</p>}
              {data.payments.map((p) => (
                <div key={p.id} className="flex items-center justify-between gap-2 py-2">
                  <span className="min-w-0 flex-1 text-stone-600">
                    {fmtDateTime(new Date(p.createdAt))} · {p.method === "cash" ? "Cash" : "Online"} · {p.createdBy}
                    {p.note ? ` · ${p.note}` : ""}
                  </span>
                  <b className="text-emerald-700">{rs(p.amount)}</b>
                  {me?.role === "owner" && (
                    <button className="rounded-lg p-1.5 hover:bg-red-50" aria-label="Remove payment" title="Remove payment" onClick={() => remove(p)}>
                      <Trash2 className="h-4 w-4 text-red-600" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </Dialog>
  );
}
