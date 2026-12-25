import type { Order, Settings } from "@/lib/types";
import { PAY_METHODS } from "@/lib/types";
import { num } from "@/lib/money";
import { fmtDateTime } from "@/lib/dates";
import { DEV_CREDIT } from "@/lib/credit";

function Row({ l, r, b }: { l: string; r: string; b?: boolean }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", fontWeight: b ? 700 : 400 }}>
      <span>{l}</span>
      <span>{r}</span>
    </div>
  );
}

/** WhatsApp jaisa nishaan (bubble ke andar phone), seedha SVG: printer par kala chhapta hai */
function WhatsAppIcon() {
  return (
    <svg width="11" height="11" viewBox="0 0 24 24" aria-label="WhatsApp" style={{ display: "inline-block", verticalAlign: "-1px" }}>
      <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Z" fill="none" stroke="#000" strokeWidth="2" strokeLinejoin="round" />
      <path d="M8.6 7.2c.3-.3.8-.3 1 .1l1 1.9c.2.3.1.7-.1 1l-.6.6c.6 1.2 1.6 2.2 2.8 2.8l.6-.6c.3-.2.7-.3 1-.1l1.9 1c.4.2.4.7.1 1l-.8.8c-.5.5-1.3.6-1.9.3a10 10 0 0 1-5.6-5.6c-.3-.6-.2-1.4.3-1.9Z" fill="#000" />
    </svg>
  );
}

function CallIcon() {
  return (
    <svg width="11" height="11" viewBox="0 0 24 24" aria-label="Call" style={{ display: "inline-block", verticalAlign: "-1px" }}>
      <path d="M6.6 2.5c.5-.5 1.3-.4 1.7.2l2 3.2c.3.5.3 1.2-.2 1.6L8.7 8.9a13 13 0 0 0 6.4 6.4l1.4-1.4c.4-.5 1.1-.5 1.6-.2l3.2 2c.6.4.7 1.2.2 1.7l-1.6 1.6c-.9.9-2.2 1.2-3.4.8A19 19 0 0 1 4.2 7.5c-.4-1.2-.1-2.5.8-3.4Z" fill="#000" />
    </svg>
  );
}

/** Software ka credit: har receipt ke neeche hamesha, settings se band nahi hota */
function DevCredit() {
  return (
    <div style={{ borderTop: "1px solid #000", marginTop: 6, paddingTop: 3, textAlign: "center", fontSize: 10, lineHeight: 1.35, color: "#000" }}>
      <div>
        {DEV_CREDIT.line.replace(DEV_CREDIT.name, "")}
        <span style={{ whiteSpace: "nowrap", fontWeight: 800, fontSize: 11 }}>{DEV_CREDIT.name}</span>
      </div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 3, fontWeight: 800, fontSize: 12 }}>
        <WhatsAppIcon />
        <CallIcon />
        <span>{DEV_CREDIT.phone}</span>
      </div>
    </div>
  );
}

/** Print par sirf serial: "261214-001" -> "001" (tareekh neeche alag likhi hoti hai). Doosra format ho to poora number. */
export function billSerial(billNo: string | null | undefined) {
  if (!billNo) return "—";
  const m = /^\d{6}-(W?\d+)$/.exec(billNo);
  return m ? m[1] : billNo;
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
  const narrow = settings.paperWidth === 58;
  const width = narrow ? "48mm" : "72mm";
  // Naam bara aur mota; bahut lamba ho to thora chhota taake 2-3 lines se zyada na le
  const long = settings.name.length > (narrow ? 14 : 22);
  const nameSize = narrow ? (long ? 16 : 20) : long ? 19 : 24;
  const when = new Date(order.closedAt ?? order.createdAt);
  // Open order printed for the customer before payment: no payment lines
  const unpaid = order.status === "open" && !preview;
  const cashPaid = order.payments.filter((p) => p.method === "cash").reduce((s, p) => s + p.amount, 0);
  const hr = <div style={{ borderTop: "1px dashed #000", margin: "5px 0" }} />;

  return (
    <div id={printable ? "receipt" : undefined} style={{ width, fontSize: narrow ? 12 : 13, fontVariantNumeric: "tabular-nums", ["--receipt-width" as string]: width }} className="receipt mx-auto bg-white p-2 text-left shadow-sm ring-1 ring-stone-200">
      <div style={{ textAlign: "center" }}>
        <div style={{ fontSize: nameSize, fontWeight: 800, lineHeight: 1.15, wordBreak: "break-word", marginBottom: 2 }}>{settings.name}</div>
        {settings.address && <div>{settings.address}</div>}
        {settings.phone && <div>{settings.phone}</div>}
      </div>
      {hr}
      <Row l={`Bill: ${billSerial(order.billNo)}`} r={order.type === "takeaway" ? "Takeaway" : `Table ${order.tableName ?? order.table}`} />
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
      <div style={{ fontSize: 17 }}>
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
      {settings.footer && <div style={{ textAlign: "center", marginTop: 4, wordBreak: "break-word" }}>{settings.footer}</div>}
      <DevCredit />
      <div style={{ height: 8 }} />
    </div>
  );
}
