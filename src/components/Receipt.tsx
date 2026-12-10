import type { Order, Settings } from "@/lib/types";
import { PAY_METHODS } from "@/lib/types";
import { num } from "@/lib/money";
import { fmtDateTime } from "@/lib/dates";

function Row({ l, r, b }: { l: string; r: string; b?: boolean }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", fontWeight: b ? 700 : 400 }}>
      <span>{l}</span>
      <span>{r}</span>
    </div>
  );
}

/** 80mm thermal receipt. Print par sirf #receipt dikhta hai (globals.css). */
export function Receipt({ order, settings }: { order: Order; settings: Settings }) {
  const width = settings.paperWidth === 58 ? "48mm" : "72mm";
  const when = (order.closedAt ?? order.createdAt)?.toDate?.() ?? new Date();
  const cashPaid = order.payments.filter((p) => p.method === "cash").reduce((s, p) => s + p.amount, 0);
  const hr = <div style={{ borderTop: "1px dashed #000", margin: "4px 0" }} />;

  return (
    <div id="receipt" style={{ width, ["--receipt-width" as string]: width }} className="mx-auto bg-white p-2 shadow-sm ring-1 ring-stone-200">
      <div style={{ textAlign: "center" }}>
        <div style={{ fontSize: 16, fontWeight: 700 }}>{settings.name}</div>
        {settings.address && <div>{settings.address}</div>}
        {settings.phone && <div>{settings.phone}</div>}
      </div>
      {hr}
      <Row l={`Bill: ${order.billNo ?? "—"}`} r={order.type === "takeaway" ? "Takeaway" : `Table ${order.tableName ?? order.table}`} />
      <div>{fmtDateTime(when)}</div>
      {order.status === "void" && <div style={{ textAlign: "center", fontWeight: 700 }}>*** VOID ***</div>}
      {hr}
      <div style={{ display: "grid", gridTemplateColumns: "1fr auto auto auto", columnGap: 4 }}>
        <span style={{ fontWeight: 700 }}>Item</span>
        <span style={{ fontWeight: 700, textAlign: "right" }}>Qty</span>
        <span style={{ fontWeight: 700, textAlign: "right" }}>Rate</span>
        <span style={{ fontWeight: 700, textAlign: "right" }}>Amt</span>
        {order.items.map((l, i) => (
          <div key={i} style={{ display: "contents" }}>
            <span style={{ wordBreak: "break-word" }}>
              {l.name}
              {l.note ? ` (${l.note})` : ""}
            </span>
            <span style={{ textAlign: "right" }}>{l.qty}</span>
            <span style={{ textAlign: "right" }}>{num(l.price)}</span>
            <span style={{ textAlign: "right" }}>{num(l.price * l.qty)}</span>
          </div>
        ))}
      </div>
      {hr}
      <Row l="Subtotal" r={num(order.subtotal)} />
      {order.discount > 0 && <Row l="Discount" r={`-${num(order.discount)}`} />}
      <div style={{ fontSize: 15 }}>
        <Row l="TOTAL" r={`Rs ${num(order.total)}`} b />
      </div>
      {hr}
      {order.payments.map((p, i) => (
        <Row key={i} l={PAY_METHODS[p.method]} r={num(p.amount)} />
      ))}
      {order.payments.length > 0 && <Row l="Mila" r={num(order.received)} />}
      {cashPaid > 0 && <Row l="Wapsi" r={num(order.change)} />}
      {hr}
      <div style={{ textAlign: "center", marginTop: 4 }}>{settings.footer}</div>
      <div style={{ height: 8 }} />
    </div>
  );
}
