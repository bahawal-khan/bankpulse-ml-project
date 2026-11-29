import type { BatchRow } from "./types";
import { summarize, capturedShare } from "./analysis";
import { downloadBlob } from "./utils";

const stamp = () => new Date().toISOString().slice(0, 10);
const pc = (v: number) => `${(v * 100).toFixed(1)}%`;

function lines(title: string, rows: BatchRow[], threshold?: number) {
  const s = summarize(rows);
  const share20 = capturedShare(rows.map((r) => r.probability), 0.2);
  return { s, share20, kpis: [
    ["Customers scored", s.n.toLocaleString()], ["Predicted to subscribe", `${s.subscribe.toLocaleString()} (${pc(s.subscribeRate)})`],
    ["Average probability", pc(s.avg)], ["High / Medium / Low", `${s.tiers.High} / ${s.tiers.Medium} / ${s.tiers.Low}`],
    ["Top 20% of ranked list captures", `${Math.round(share20 * 100)}% of expected subscribers`], ...(threshold ? [["Decision threshold", threshold.toFixed(4)]] : []),
  ], title };
}
const NOTE = "BankPulse ranks customers to prioritise outreach. It must not be used to refuse a service. Probabilities come from an XGBoost model trained on the public UCI Bank Marketing data (ROC-AUC about 0.81 on held-out data).";

export async function makePdf(title: string, rows: BatchRow[], threshold?: number) {
  const { jsPDF } = await import("jspdf");
  const autoTable = (await import("jspdf-autotable")).default;
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const W = doc.internal.pageSize.getWidth();
  const { s, kpis } = lines(title, rows, threshold);
  doc.setFillColor(5, 150, 105); doc.rect(0, 0, W, 70, "F");
  doc.setTextColor(255); doc.setFont("helvetica", "bold"); doc.setFontSize(20); doc.text("BankPulse prediction report", 40, 38);
  doc.setFontSize(10); doc.setFont("helvetica", "normal"); doc.text(`${title}  |  ${stamp()}`, 40, 56);
  doc.setTextColor(30);
  autoTable(doc, { startY: 90, head: [["Metric", "Value"]], body: kpis, theme: "striped", headStyles: { fillColor: [79, 70, 229] }, styles: { fontSize: 10 } });
  // tier bar
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let y = (doc as any).lastAutoTable.finalY + 24;
  doc.setFont("helvetica", "bold"); doc.setFontSize(12); doc.text("Priority tiers", 40, y); y += 12;
  const total = s.n || 1, bw = W - 80; let x = 40;
  ([["High", [16, 185, 129]], ["Medium", [245, 158, 11]], ["Low", [148, 163, 184]]] as [string, number[]][]).forEach(([k, c]) => {
    const w = (s.tiers[k] / total) * bw; if (w <= 0) return;
    doc.setFillColor(c[0], c[1], c[2]); doc.rect(x, y, w, 16, "F"); x += w;
  });
  y += 32; doc.setFontSize(9); doc.setFont("helvetica", "normal"); doc.text(`High ${s.tiers.High}   Medium ${s.tiers.Medium}   Low ${s.tiers.Low}`, 40, y);
  const top = [...rows].sort((a, b) => b.probability - a.probability).slice(0, 25);
  autoTable(doc, {
    startY: y + 16, head: [["#", "Customer", "Probability", "Tier", "Seg.", "Main reasons"]],
    body: top.map((r, i) => [i + 1, r.ref ?? `row ${r.row}`, pc(r.probability), r.tier, r.segment ?? "-", r.top_reasons.slice(0, 3).join("; ")]),
    headStyles: { fillColor: [5, 150, 105] }, styles: { fontSize: 8, cellPadding: 4 }, columnStyles: { 5: { cellWidth: 210 } },
  });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const fy = (doc as any).lastAutoTable.finalY + 20;
  doc.setFontSize(8); doc.setTextColor(100); doc.text(doc.splitTextToSize(NOTE, W - 80), 40, Math.min(fy, 800));
  doc.save(`bankpulse-${title.replace(/[^\w-]+/g, "_")}-${stamp()}.pdf`);
}

export async function makeDocx(title: string, rows: BatchRow[], threshold?: number) {
  const d = await import("docx");
  const { s, kpis } = lines(title, rows, threshold);
  const cell = (t: string, bold = false) => new d.TableCell({ children: [new d.Paragraph({ children: [new d.TextRun({ text: t, bold, size: 18 })] })] });
  const top = [...rows].sort((a, b) => b.probability - a.probability).slice(0, 25);
  const doc = new d.Document({
    sections: [{ children: [
      new d.Paragraph({ text: "BankPulse prediction report", heading: d.HeadingLevel.TITLE }),
      new d.Paragraph({ children: [new d.TextRun({ text: `${title}  |  ${stamp()}`, color: "666666" })] }),
      new d.Paragraph({ text: "Summary", heading: d.HeadingLevel.HEADING_1 }),
      new d.Table({ width: { size: 100, type: d.WidthType.PERCENTAGE }, rows: kpis.map(([k, v]) => new d.TableRow({ children: [cell(k, true), cell(v)] })) }),
      new d.Paragraph({ text: "Priority tiers", heading: d.HeadingLevel.HEADING_1 }),
      new d.Paragraph(`High: ${s.tiers.High}, Medium: ${s.tiers.Medium}, Low: ${s.tiers.Low}.`),
      new d.Paragraph({ text: "Top 25 customers to call first", heading: d.HeadingLevel.HEADING_1 }),
      new d.Table({ width: { size: 100, type: d.WidthType.PERCENTAGE }, rows: [
        new d.TableRow({ tableHeader: true, children: ["#", "Customer", "Probability", "Tier", "Main reasons"].map((h) => cell(h, true)) }),
        ...top.map((r, i) => new d.TableRow({ children: [cell(String(i + 1)), cell(r.ref ?? `row ${r.row}`), cell(pc(r.probability)), cell(r.tier), cell(r.top_reasons.slice(0, 3).join("; "))] })),
      ] }),
      new d.Paragraph({ text: "Responsible use", heading: d.HeadingLevel.HEADING_1 }),
      new d.Paragraph(NOTE),
    ] }],
  });
  const blob = await d.Packer.toBlob(doc);
  downloadBlob(`bankpulse-${title.replace(/[^\w-]+/g, "_")}-${stamp()}.docx`, blob, "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
}
