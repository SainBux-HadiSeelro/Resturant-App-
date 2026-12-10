"use client";
import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRightLeft, Receipt, XCircle } from "lucide-react";
import { useMenu, useOpenOrders, useOrder, useSettings } from "@/lib/hooks";
import { cancelOrder, createOrder, moveOrderTable, setOrderItems } from "@/server/actions";
import { call } from "@/lib/hooks";
import { showError } from "@/lib/toast";
import { useProfile } from "@/components/AuthProvider";
import { MenuGrid } from "@/components/MenuGrid";
import { OrderPanel } from "@/components/OrderPanel";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import type { MenuItem, OrderLine } from "@/lib/types";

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
        Order nahi mila. <Link className="text-orange-700 underline" href="/tables/">Tables par wapis</Link>
      </div>
    );
  }
  if (order && (order.status === "void" || order.status === "cancelled")) {
    return (
      <div className="p-8 text-center text-stone-500">
        Yeh order {order.status === "void" ? "void" : "cancel"} ho chuka hai. <Link className="text-orange-700 underline" href="/tables/">Tables</Link>
      </div>
    );
  }
  if (!orderId && type === "dine_in" && table == null) {
    return (
      <div className="p-8 text-center text-stone-500">
        Pehle table chunein. <Link className="text-orange-700 underline" href="/tables/">Tables</Link>
      </div>
    );
  }

  const freeTables = settings.tables.filter((t) => !openOrders.some((o) => o.type === "dine_in" && o.table === t.id));

  return (
    <div className="flex h-[calc(100vh-3.5rem)] flex-col gap-3 p-3 lg:flex-row">
      <section className="min-h-0 flex-1 lg:flex-[3]">
        <MenuGrid menu={menu} onAdd={add} />
      </section>
      <aside className="flex min-h-[40vh] flex-col rounded-xl border border-stone-200 bg-stone-50 p-3 lg:w-96 lg:flex-none">
        <div className="mb-3 flex items-center gap-2">
          <Link href={type === "takeaway" ? "/takeaway/" : "/tables/"} className="rounded p-1 hover:bg-stone-200" aria-label="Wapis">
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <h1 className="text-lg font-semibold">{title}</h1>
          {order && type === "dine_in" && (
            <button className="ml-auto flex items-center gap-1 text-sm text-stone-600 hover:underline" onClick={() => setMoveOpen(true)}>
              <ArrowRightLeft className="h-4 w-4" /> Table badlein
            </button>
          )}
        </div>
        <div className="min-h-0 flex-1">
          <OrderPanel lines={lines} onChange={change} readOnly={!editable} />
        </div>
        <div className="mt-3 grid grid-cols-[auto_1fr] gap-2">
          <Button variant="outline" size="lg" disabled={!order} onClick={() => setCancelOpen(true)} title="Order cancel">
            <XCircle className="h-5 w-5" />
          </Button>
          <Button size="lg" disabled={!order || lines.length === 0} onClick={() => order && router.push(`/bill/?id=${order.id}`)}>
            <Receipt className="h-5 w-5" /> Bill / Payment
          </Button>
        </div>
      </aside>

      <Dialog open={moveOpen} onClose={() => setMoveOpen(false)} title="Order kis table par le jayein?">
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
          {freeTables.length === 0 && <p className="col-span-4 text-stone-500">Koi khali table nahi.</p>}
        </div>
      </Dialog>

      <Dialog open={cancelOpen} onClose={() => setCancelOpen(false)} title="Order cancel karein?">
        <p className="mb-4 text-stone-600">Yeh order band ho jayega aur sale me nahi jud ga. Sirf tab karein jab customer ne kuch na liya ho.</p>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => setCancelOpen(false)}>
            Nahi
          </Button>
          <Button
            variant="destructive"
            onClick={() => {
              if (order) call(() => cancelOrder(order.id));
              setCancelOpen(false);
              router.push(type === "takeaway" ? "/takeaway/" : "/tables/");
            }}
          >
            Haan, cancel
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
