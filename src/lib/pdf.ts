"use client";
import type { DailySummary, Order } from "./types";
import { num } from "./money";
import { dayKey, fmtDateTime } from "./dates";
import { DEV_CREDIT } from "./credit";

async function load() {
  const { jsPDF } = await import("jspdf");
  const { autoTable } = await import("jspdf-autotable");
  return { jsPDF, autoTable };
}

type Doc = InstanceType<Awaited<ReturnType<typeof load>>["jsPDF"]>;
/** Har PDF ke har page ke neeche software ka credit */
function stampCredit(d: Doc) {
  const pages = d.getNumberOfPages();
  const w = d.internal.pageSize.getWidth();
  const h = d.internal.pageSize.getHeight();
  for (let p = 1; p <= pages; p++) {
    d.setPage(p);
    d.setFontSize(8);
    d.setTextColor(40);
    // "Software design by " normal, naam aur number bold
    const parts: [string, "normal" | "bold"][] = [
      [DEV_CREDIT.line.replace(DEV_CREDIT.name, ""), "normal"],
      [DEV_CREDIT.name, "bold"],
      ["  |  WhatsApp / Call: ", "normal"],
      [DEV_CREDIT.phone, "bold"],
    ];
    const width = parts.reduce((s, [t, f]) => (d.setFont("helvetica", f), s + d.getTextWidth(t)), 0);
    let x = (w - width) / 2;
    for (const [t, f] of parts) {
      d.setFont("helvetica", f);
      d.text(t, x, h - 6);
      x += d.getTextWidth(t);
    }
    d.setFont("helvetica", "normal");
  }
  d.setTextColor(0);
}

const lastY = (d: Doc) => (d as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 20;

export async function exportSummaryPdf(opts: { restaurant: string; from: string; to: string; days: DailySummary[]; total: DailySummary; names: Record<string, string> }) {
  const { jsPDF, autoTable } = await load();
  const d = new jsPDF({ unit: "mm", format: "a4" });
  d.setFontSize(16);
  d.setFont("helvetica", "bold");
  d.text(`${opts.restaurant}: Sales report`, 14, 14);
  d.setFont("helvetica", "normal");
  d.setFontSize(10);
  d.text(`${opts.from} to ${opts.to}`, 14, 20);
  const t = opts.total;
  autoTable(d, {
    startY: 25,
    head: [["Total sales", "Bills", "Cash", "Cash bills", "Online", "Online bills", "Due given", "Due received", "Discount", "Void"]],
    body: [[num(t.totalSales), String(t.billCount), num(t.cash), String(t.cashBills), num(t.online), String(t.onlineBills), num(t.dueGiven), num(t.dueReceivedCash + t.dueReceivedOnline), num(t.discount), `${t.voidCount} (${num(t.voidTotal)})`]],
    styles: { fontSize: 8 },
    headStyles: { fillColor: [234, 88, 12] },
  });
  autoTable(d, {
    startY: lastY(d) + 6,
    head: [["Date", "Bills", "Sale", "Dine-in", "Takeaway", "Cash", "Online", "Due given", "Due received", "Discount"]],
    body: opts.days.map((s) => [s.date, String(s.billCount), num(s.totalSales), num(s.dineIn), num(s.takeaway), num(s.cash), num(s.online), num(s.dueGiven), num(s.dueReceivedCash + s.dueReceivedOnline), num(s.discount)]),
    styles: { fontSize: 8 },
    headStyles: { fillColor: [68, 64, 60] },
  });
  const items = Object.entries(t.items).filter(([, q]) => q > 0).sort((a, b) => b[1] - a[1]);
  autoTable(d, {
    startY: lastY(d) + 6,
    head: [["Item", "Qty sold"]],
    body: items.map(([id, q]) => [opts.names[id] ?? id, String(q)]),
    styles: { fontSize: 8 },
    headStyles: { fillColor: [68, 64, 60] },
  });
  stampCredit(d);
  d.save(`sale-report_${opts.from}_${opts.to}.pdf`);
}

export async function exportBillsPdf(opts: { restaurant: string; from: string; to: string; bills: Order[] }) {
  const { jsPDF, autoTable } = await load();
  const d = new jsPDF({ unit: "mm", format: "a4" });
  d.setFontSize(16);
  d.setFont("helvetica", "bold");
  d.text(`${opts.restaurant}: Bills`, 14, 14);
  d.setFont("helvetica", "normal");
  d.setFontSize(10);
  d.text(`${opts.from} to ${opts.to} · ${opts.bills.length} bills`, 14, 20);
  autoTable(d, {
    startY: 25,
    head: [["Bill", "Waqt", "Table", "Items", "Subtotal", "Discount", "Total", "Payment", "Status"]],
    body: opts.bills.map((b) => [
      b.billNo ?? "",
      b.closedAt ? fmtDateTime(new Date(b.closedAt)) : "",
      b.type === "takeaway" ? "Takeaway" : String(b.tableName ?? b.table ?? ""),
      b.items.map((l) => `${l.qty}x ${l.name}`).join(", "),
      num(b.subtotal),
      num(b.discount),
      num(b.total),
      [...b.payments.map((p) => `${p.method} ${num(p.amount)}`), ...(b.dueAmount ? [`due ${num(b.dueAmount)} (${b.dueCustomerName})`] : [])].join(" + "),
      b.status === "void" ? `VOID: ${b.voidReason ?? ""}` : b.status,
    ]),
    styles: { fontSize: 7, cellPadding: 1.2 },
    columnStyles: { 3: { cellWidth: 55 } },
    headStyles: { fillColor: [234, 88, 12] },
  });
  stampCredit(d);
  d.save(`bills_${opts.from}_${opts.to}.pdf`);
}

/** Menu as a PDF: active items grouped by category, with prices. */
export async function exportMenuPdf(opts: { restaurant: string; address?: string; phone?: string; categories: string[]; items: { name: string; category: string; price: number; active: boolean }[] }) {
  const { jsPDF, autoTable } = await load();
  const d = new jsPDF({ unit: "mm", format: "a4" });
  d.setFontSize(22);
  d.setFont("helvetica", "bold");
  d.text(opts.restaurant, 105, 16, { align: "center" });
  d.setFont("helvetica", "normal");
  d.setFontSize(10);
  const sub = [opts.address, opts.phone].filter(Boolean).join(" · ");
  if (sub) d.text(sub, 105, 22, { align: "center" });
  d.setFontSize(13);
  d.text("Menu", 105, sub ? 30 : 24, { align: "center" });
  let y = sub ? 34 : 28;
  const active = opts.items.filter((i) => i.active);
  const cats = [...opts.categories, ...Array.from(new Set(active.map((i) => i.category))).filter((c) => !opts.categories.includes(c))];
  for (const c of cats) {
    const rows = active.filter((i) => i.category === c);
    if (rows.length === 0) continue;
    autoTable(d, {
      startY: y,
      head: [[c, { content: "Price (Rs)", styles: { halign: "right" } }]],
      body: rows.map((i) => [i.name, num(i.price)]),
      styles: { fontSize: 10 },
      headStyles: { fillColor: [234, 88, 12] },
      columnStyles: { 1: { halign: "right", cellWidth: 35 } },
      margin: { left: 30, right: 30 },
    });
    y = lastY(d) + 6;
  }
  stampCredit(d);
  d.save(`menu_${dayKey()}.pdf`);
}
