"use client";
import type { DailySummary, Order } from "./types";
import { num } from "./money";
import { fmtDateTime } from "./dates";

async function load() {
  const { jsPDF } = await import("jspdf");
  const { autoTable } = await import("jspdf-autotable");
  return { jsPDF, autoTable };
}

type Doc = InstanceType<Awaited<ReturnType<typeof load>>["jsPDF"]>;
const lastY = (d: Doc) => (d as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 20;

export async function exportSummaryPdf(opts: { restaurant: string; from: string; to: string; days: DailySummary[]; total: DailySummary; names: Record<string, string> }) {
  const { jsPDF, autoTable } = await load();
  const d = new jsPDF({ unit: "mm", format: "a4" });
  d.setFontSize(14);
  d.text(`${opts.restaurant}: Sale report`, 14, 14);
  d.setFontSize(10);
  d.text(`${opts.from} se ${opts.to} tak`, 14, 20);
  const t = opts.total;
  autoTable(d, {
    startY: 25,
    head: [["Kul sale", "Bills", "Cash", "Card", "JazzCash", "Easypaisa", "Discount", "Void"]],
    body: [[num(t.totalSales), String(t.billCount), num(t.cash), num(t.card), num(t.jazzcash), num(t.easypaisa), num(t.discount), `${t.voidCount} (${num(t.voidTotal)})`]],
    styles: { fontSize: 9 },
    headStyles: { fillColor: [234, 88, 12] },
  });
  autoTable(d, {
    startY: lastY(d) + 6,
    head: [["Date", "Bills", "Sale", "Dine-in", "Takeaway", "Cash", "Card/online", "Discount"]],
    body: opts.days.map((s) => [s.date, String(s.billCount), num(s.totalSales), num(s.dineIn), num(s.takeaway), num(s.cash), num(s.card + s.jazzcash + s.easypaisa), num(s.discount)]),
    styles: { fontSize: 8 },
    headStyles: { fillColor: [68, 64, 60] },
  });
  const items = Object.entries(t.items).filter(([, q]) => q > 0).sort((a, b) => b[1] - a[1]);
  autoTable(d, {
    startY: lastY(d) + 6,
    head: [["Item", "Kitne bike"]],
    body: items.map(([id, q]) => [opts.names[id] ?? id, String(q)]),
    styles: { fontSize: 8 },
    headStyles: { fillColor: [68, 64, 60] },
  });
  d.save(`sale-report_${opts.from}_${opts.to}.pdf`);
}

export async function exportBillsPdf(opts: { restaurant: string; from: string; to: string; bills: Order[] }) {
  const { jsPDF, autoTable } = await load();
  const d = new jsPDF({ unit: "mm", format: "a4" });
  d.setFontSize(14);
  d.text(`${opts.restaurant}: Bills`, 14, 14);
  d.setFontSize(10);
  d.text(`${opts.from} se ${opts.to} tak · ${opts.bills.length} bills`, 14, 20);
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
      b.payments.map((p) => `${p.method} ${num(p.amount)}`).join(" + "),
      b.status === "void" ? `VOID: ${b.voidReason ?? ""}` : b.status,
    ]),
    styles: { fontSize: 7, cellPadding: 1.2 },
    columnStyles: { 3: { cellWidth: 55 } },
    headStyles: { fillColor: [234, 88, 12] },
  });
  d.save(`bills_${opts.from}_${opts.to}.pdf`);
}
