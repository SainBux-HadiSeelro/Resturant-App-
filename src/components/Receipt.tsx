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
export function Receipt({
  order,
  settings,
  preview,
  duplicate,
  printable = true,
}: {
  order: Order;
  settings: Settings;
  preview?: boolean;
  /** Maalik ki copy: upar "DUPLICATE COPY" likha aata hai */
  duplicate?: boolean;
  /** false = sirf screen par dikhane ke liye (print me nahi) */
  printable?: boolean;
}) {
  const width = settings.paperWidth === 58 ? "48mm" : "72mm";
  const when = new Date(order.closedAt ?? order.createdAt);
  // Open order printed for the customer before payment: no payment lines
  const unpaid = order.status === "open" && !preview;
  const cashPaid = order.payments.filter((p) => p.method === "cash").reduce((s, p) => s + p.amount, 0);
  const hr = <div style={{ borderTop: "1px dashed #000", margin: "4px 0" }} />;

  return (
    <div id={printable ? "receipt" : undefined} style={{ width, ["--receipt-width" as string]: width }} className="receipt mx-auto bg-white p-2 text-left shadow-sm ring-1 ring-stone-200">
      <div style={{ textAlign: "center" }}>
        <div style={{ fontSize: 16, fontWeight: 700 }}>{settings.name}</div>
        {settings.address && <div>{settings.address}</div>}
        {settings.phone && <div>{settings.phone}</div>}
      </div>
      {hr}
      <Row l={`Bill: ${order.billNo ?? "—"}`} r={order.type === "takeaway" ? "Takeaway" : `Table ${order.tableName ?? order.table}`} />
      <div>{fmtDateTime(when)}</div>
      {duplicate && <div style={{ textAlign: "center", fontWeight: 700 }}>** DUPLICATE COPY **</div>}
      {order.status === "void" && <div style={{ textAlign: "center", fontWeight: 700 }}>*** VOID ***</div>}
      {unpaid && <div style={{ textAlign: "center", fontWeight: 700 }}>BILL (UNPAID)</div>}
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
      {unpaid && <div style={{ textAlign: "center" }}>Please pay at the counter</div>}
      {order.payments.map((p, i) => (
        <Row key={i} l={PAY_METHODS[p.method]} r={num(p.amount)} />
      ))}
      {order.payments.length > 0 && <Row l="Received" r={num(order.received)} />}
      {cashPaid > 0 && <Row l="Change" r={num(order.change)} />}
      {order.dueAmount > 0 && (
        <>
          <Row l="Due (Udhar)" r={`Rs ${num(order.dueAmount)}`} b />
          {order.dueCustomerName && <div style={{ wordBreak: "break-word" }}>Customer: {order.dueCustomerName}</div>}
        </>
      )}
      {hr}
      <div style={{ textAlign: "center", marginTop: 4 }}>{settings.footer}</div>
      <div style={{ height: 8 }} />
    </div>
  );
}
