import { supabase } from "./supabase";
import type { BatchRecord, BatchResult, Customer, Prediction, PredictionRecord } from "./types";

const FIELDS = ["age", "job", "marital", "education", "default", "balance", "housing", "loan", "contact", "day", "month", "campaign", "pdays", "previous", "poutcome"];
const INT = new Set(["age", "balance", "day", "campaign", "pdays", "previous"]);

function inputFromCsv(row?: Record<string, string>) {
  if (!row) return {};
  const out: Record<string, string | number> = {};
  for (const f of FIELDS) if (row[f] !== undefined) out[f] = INT.has(f) ? Number(row[f]) : row[f].toLowerCase();
  return out;
}

export async function saveSingle(customer: Customer, p: Prediction, title?: string): Promise<string> {
  const sb = supabase();
  const { data: batch, error } = await sb.from("prediction_batches").insert({
    title: title || "Single customer", source: "single", total_rows: 1, valid_rows: 1, invalid_rows: 0,
    predicted_subscribe: p.prediction === "subscribe" ? 1 : 0, avg_probability: Number(p.probability.toFixed(4)),
    tier_high: p.tier === "High" ? 1 : 0, tier_medium: p.tier === "Medium" ? 1 : 0, tier_low: p.tier === "Low" ? 1 : 0,
  }).select("id").single();
  if (error) throw error;
  const { error: e2 } = await sb.from("predictions").insert({
    batch_id: batch.id, row_number: 1, input: customer, probability: Number(p.probability.toFixed(4)),
    prediction: p.prediction, tier: p.tier, segment_id: p.segment?.id ?? null, reasons: p.reasons,
  });
  if (e2) throw e2;
  return batch.id as string;
}

export async function saveBatch(fileName: string, r: BatchResult, csvRows: Record<string, string>[]): Promise<string> {
  const sb = supabase();
  const s = r.summary;
  const { data: batch, error } = await sb.from("prediction_batches").insert({
    title: fileName.replace(/\.csv$/i, ""), source: "csv", file_name: fileName, total_rows: s.total_rows,
    valid_rows: s.valid_rows, invalid_rows: s.invalid_rows, predicted_subscribe: s.predicted_subscribe,
    avg_probability: Number(s.average_probability.toFixed(4)),
    tier_high: s.tier_counts.High ?? 0, tier_medium: s.tier_counts.Medium ?? 0, tier_low: s.tier_counts.Low ?? 0,
  }).select("id").single();
  if (error) throw error;
  const rows = r.rows.map((x) => ({
    batch_id: batch.id, row_number: x.row, customer_ref: x.ref ?? null, input: inputFromCsv(csvRows[x.row - 1]),
    probability: Number(x.probability.toFixed(4)), prediction: x.prediction, tier: x.tier, segment_id: x.segment ?? null,
    reasons: x.top_reasons,
  }));
  for (let i = 0; i < rows.length; i += 500) {
    const { error: e2 } = await sb.from("predictions").insert(rows.slice(i, i + 500));
    if (e2) throw e2;
  }
  return batch.id as string;
}

export async function listBatches(): Promise<BatchRecord[]> {
  const { data, error } = await supabase().from("prediction_batches").select("*").order("created_at", { ascending: false }).limit(100);
  if (error) throw error;
  return (data ?? []) as BatchRecord[];
}

export async function getBatchPredictions(batchId: string): Promise<PredictionRecord[]> {
  const { data, error } = await supabase().from("predictions").select("*").eq("batch_id", batchId).order("probability", { ascending: false }).limit(5000);
  if (error) throw error;
  return (data ?? []) as PredictionRecord[];
}

export async function deleteBatch(id: string) {
  const { error } = await supabase().from("prediction_batches").delete().eq("id", id);
  if (error) throw error;
}

export async function logReport(title: string, format: "pdf" | "docx", batchId?: string | null) {
  await supabase().from("reports").insert({ title, format, batch_id: batchId ?? null });
}

export async function dashboardData() {
  const sb = supabase();
  const [sum, daily, seg, recent] = await Promise.all([
    sb.from("dashboard_summary").select("*").maybeSingle(),
    sb.from("daily_predictions").select("*"),
    sb.from("segment_breakdown").select("*"),
    sb.from("prediction_batches").select("*").order("created_at", { ascending: false }).limit(6),
  ]);
  for (const r of [sum, daily, seg, recent]) if (r.error) throw r.error;
  return { summary: sum.data, daily: daily.data ?? [], segments: seg.data ?? [], recent: (recent.data ?? []) as BatchRecord[] };
}
