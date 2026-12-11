"use client";
import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRightLeft, Printer, Receipt, ShoppingBag, TriangleAlert, Utensils, XCircle } from "lucide-react";
import { useMenu, useOpenOrders, useOrder, useSettings } from "@/lib/hooks";
import { cancelOrder, createOrder, moveOrderTable, printBill, setOrderItems } from "@/server/actions";
import { Receipt as ReceiptView } from "@/components/Receipt";
import { call } from "@/lib/hooks";
import { showError } from "@/lib/toast";
import { useProfile } from "@/components/AuthProvider";
import { MenuGrid } from "@/components/MenuGrid";
import { OrderPanel } from "@/components/OrderPanel";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import type { MenuItem, Order, OrderLine } from "@/lib/types";

export default function OrderPage() {
  return (
    <Suspense fallback={null}>
      <Keyed />
    </Suspense>
  );
}

/** Har naye table/order par screen ki state saaf */
function Keyed() {
  const params = useSearchParams();
  return <OrderScreen key={params.toString()} />;
}

function OrderScreen() {
  const params = useSearchParams();
  const router = useRouter();
  const profile = useProfile();
  const { menu } = useMenu();
  const { settings } = useSettings();
  const { orders: openOrders, loaded: openLoaded, refresh: refreshOpen } = useOpenOrders();

  const idParam = params.get("id");
  const tableParam = params.get("table") ? Number(params.get("table")) : null;
  const isTakeaway = params.get("type") === "takeaway";

  const [createdId, setCreatedId] = useState<string | null>(null);
  const orderId = idParam ?? createdId;
  const { order, loaded, setOrder, refresh: refreshOrder } = useOrder(orderId);
  // Edit ke dauran local lines dikhti hain; server ka jawab aate hi wapas server wali
  const [localLines, setLocalLines] = useState<OrderLine[] | null>(null);
  const lines = localLines ?? order?.items ?? [];
  const linesRef = useRef<OrderLine[]>([]);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const pending = useRef(0);
  const creating = useRef(false);
  const [moveOpen, setMoveOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [printing, setPrinting] = useState<Order | null>(null);
  const [printBusy, setPrintBusy] = useState(false);

  // Step 1: unpaid bill for the customer's table. Waits for pending item edits first.
  async function printCustomerBill() {
    if (!orderId) return;
    setPrintBusy(true);
    await queue.current;
    const id = orderId;
    const r = await call(() => printBill(id));
    setPrintBusy(false);
    if (!r.ok) {
      showError(r.error);
      return;
    }
    setOrder(r.data);
    setPrinting(r.data);
    setTimeout(() => window.print(), 100);
  }

  // Table par pehle se open order ho to wohi kholo
  useEffect(() => {
    if (orderId || tableParam == null || !openLoaded) return;
    const existing = openOrders.find((o) => o.type === "dine_in" && o.table === tableParam);
    if (existing) router.replace(`/order/?id=${existing.id}`);
  }, [orderId, tableParam, openOrders, openLoaded, router]);

  // Server se aaya order: tezi se tap karne ke liye ref update
  useEffect(() => {
    if (order && pending.current === 0) linesRef.current = order.items;
  }, [order]);

  // Paid/void order yahan edit nahi hota
  useEffect(() => {
    if (order && order.status === "paid") router.replace(`/bill/?id=${order.id}`);
  }, [order, router]);

  if (!profile) return null;

  const table = order ? order.table : tableParam;
  const tableDef = settings.tables.find((t) => t.id === table);
  const type = order ? order.type : isTakeaway ? "takeaway" : "dine_in";
  const title = type === "takeaway" ? "Takeaway" : `Table ${order?.tableName ?? tableDef?.name ?? table ?? "?"}`;
  const editable = !order || order.status === "open";

  function change(next: OrderLine[]) {
    if (!profile || !editable) return;
    linesRef.current = next;
    setLocalLines(next);
    if (orderId) {
      pending.current++;
      const id = orderId;
      queue.current = queue.current.then(async () => {
        const r = await call(() => setOrderItems(id, linesRef.current));
        pending.current--;
        if (!r.ok) showError(r.error);
        else if (pending.current === 0) {
          setOrder(r.data);
          setLocalLines(null);
        }
      });
    } else if (next.length > 0 && !creating.current) {
      creating.current = true;
      queue.current = queue.current.then(async () => {
        const r = await call(() =>
          createOrder({ type, table: type === "dine_in" ? table : null, tableName: type === "dine_in" ? (tableDef?.name ?? String(table)) : null, items: linesRef.current }),
        );
        creating.current = false;
        if (!r.ok) {
          showError(r.error);
          refreshOpen();
          return;
        }
        setCreatedId(r.data.id);
        setOrder(r.data);
        router.replace(`/order/?id=${r.data.id}`);
      });
    }
  }

  function add(item: MenuItem) {
    const cur = linesRef.current;
    const idx = cur.findIndex((l) => l.itemId === item.id && !l.note);
    const next =
      idx >= 0
        ? cur.map((l, i) => (i === idx ? { ...l, qty: l.qty + 1 } : l))
        : [...cur, { itemId: item.id, name: item.name, price: item.price, qty: 1, note: "" }];
    change(next);
  }

  if (orderId && loaded && !order) {
    return (
      <div className="p-8 text-center text-stone-500">
        Order not found. <Link className="text-orange-700 underline" href="/tables/">Back to tables</Link>
      </div>
    );
  }
  if (order && (order.status === "void" || order.status === "cancelled")) {
    return (
      <div className="p-8 text-center text-stone-500">
        This order has already been {order.status === "void" ? "voided" : "cancelled"}. <Link className="text-orange-700 underline" href="/tables/">Tables</Link>
      </div>
    );
  }
  if (!orderId && type === "dine_in" && table == null) {
    return (
      <div className="p-8 text-center text-stone-500">
        Choose a table first. <Link className="text-orange-700 underline" href="/tables/">Tables</Link>
      </div>
    );
  }

  const freeTables = settings.tables.filter((t) => !openOrders.some((o) => o.type === "dine_in" && o.table === t.id));

  return (
    <div className="flex h-[calc(100dvh-3.5rem)] flex-col gap-3 p-3 md:h-dvh lg:flex-row">
      <section className="min-h-0 min-w-0 flex-1 lg:flex-[3]">
        <MenuGrid menu={menu} onAdd={add} />
      </section>
      <aside className="flex min-h-[40vh] flex-col rounded-2xl border border-stone-200/80 bg-white/90 p-3 shadow-lg shadow-stone-200/60 backdrop-blur lg:w-[360px] lg:flex-none xl:w-96">
        <div className="mb-3 flex items-center gap-2">
          <Link href={type === "takeaway" ? "/takeaway/" : "/tables/"} className="rounded-xl p-2 text-stone-600 hover:bg-stone-100" aria-label="Back">
            <ArrowLeft className="h-6 w-6" />
          </Link>
          <span className="grid h-11 w-11 place-items-center rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 text-white shadow-md shadow-orange-500/30">
            {type === "takeaway" ? <ShoppingBag className="h-6 w-6" /> : <Utensils className="h-6 w-6" />}
          </span>
          <h1 className="text-lg font-bold tracking-tight">{title}</h1>
          {order && type === "dine_in" && (
            <button className="ml-auto flex items-center gap-1 rounded-lg px-2 py-1 text-sm text-stone-600 hover:bg-stone-100" onClick={() => setMoveOpen(true)}>
              <ArrowRightLeft className="h-5 w-5" /> Move table
            </button>
          )}
        </div>
        <div className="min-h-0 flex-1">
          <OrderPanel lines={lines} onChange={change} readOnly={!editable} />
        </div>
        {order?.billPrintedAt && (
          <p className={`mt-3 flex gap-2 rounded-xl p-2.5 text-sm ${order.billPrintedTotal !== order.subtotal ? "bg-amber-50 text-amber-900 ring-1 ring-amber-200" : "bg-sky-50 text-sky-900 ring-1 ring-sky-200"}`}>
            {order.billPrintedTotal !== order.subtotal ? <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" /> : <Printer className="mt-0.5 h-4 w-4 shrink-0" />}
            <span>
            Bill {order.billNo} given to customer
            {order.billPrintedTotal !== order.subtotal ? ". Items changed since: print the bill again." : "."}
            </span>
          </p>
        )}
        <div className="mt-3 grid grid-cols-[auto_1fr_1fr] gap-2">
          <Button variant="outline" size="lg" className="px-4 text-red-600 hover:border-red-300 hover:bg-red-50" disabled={!order} onClick={() => setCancelOpen(true)} title="Cancel order">
            <XCircle className="h-5 w-5" />
          </Button>
          <Button variant="outline" size="lg" className="whitespace-nowrap px-3 text-base" disabled={!order || lines.length === 0 || printBusy} onClick={printCustomerBill} title="Print an unpaid bill for the customer">
            <Printer className="h-5 w-5" /> {order?.billPrintedAt ? "Reprint bill" : "Print bill"}
          </Button>
          <Button size="lg" className="whitespace-nowrap px-3" disabled={!order || lines.length === 0} onClick={() => order && router.push(`/bill/?id=${order.id}`)}>
            <Receipt className="h-5 w-5" /> Payment
          </Button>
        </div>
      </aside>

      {/* Off-screen on the monitor; the print stylesheet shows only #receipt */}
      {printing && (
        <div className="pointer-events-none fixed -left-[9999px] top-0 print:static print:left-0" aria-hidden>
          <ReceiptView order={printing} settings={settings} />
        </div>
      )}

      <Dialog open={moveOpen} onClose={() => setMoveOpen(false)} title="Move order to which table?">
        <div className="grid grid-cols-4 gap-2">
          {freeTables.map((t) => (
            <Button
              key={t.id}
              variant="outline"
              onClick={() => {
                if (order) call(() => moveOrderTable(order.id, t.id, t.name)).then(() => refreshOrder());
                setMoveOpen(false);
              }}
            >
              {t.name}
            </Button>
          ))}
          {freeTables.length === 0 && <p className="col-span-4 text-stone-500">No free tables.</p>}
        </div>
      </Dialog>

      <Dialog open={cancelOpen} onClose={() => setCancelOpen(false)} title="Cancel this order?">
        <p className="mb-4 text-stone-600">This order will be closed and will not count as a sale. Only do this if the customer took nothing.</p>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => setCancelOpen(false)}>
            No
          </Button>
          <Button
            variant="destructive"
            onClick={() => {
              if (order) call(() => cancelOrder(order.id));
              setCancelOpen(false);
              router.push(type === "takeaway" ? "/takeaway/" : "/tables/");
            }}
          >
            Yes, cancel
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
