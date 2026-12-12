export type Tier = "High" | "Medium" | "Low";

export interface Customer {
  age: number; job: string; marital: string; education: string; default: string; balance: number;
  housing: string; loan: string; contact: string; day: number; month: string;
  campaign: number; pdays: number; previous: number; poutcome: string;
}

export interface Reason {
  feature: string; label: string; value: string; contribution: number; direction: "increases" | "decreases";
}
export interface SegmentInfo {
  id: number; share_pct?: number | null; subscription_rate_pct?: number | null; lift_vs_overall?: number | null;
}
export interface Prediction {
  probability: number; prediction: "subscribe" | "not_subscribe"; tier: Tier;
  threshold: number; base_rate: number; segment?: SegmentInfo | null; reasons: Reason[];
}
export interface BatchRow {
  row: number; ref?: string | null; probability: number; prediction: "subscribe" | "not_subscribe";
  tier: Tier; segment?: number | null; top_reasons: string[];
}
export interface BatchResult {
  summary: {
    total_rows: number; valid_rows: number; invalid_rows: number; predicted_subscribe: number;
    subscribe_rate: number; average_probability: number;
    tier_counts: Record<string, number>; segment_counts: Record<string, number>;
  };
  rows: BatchRow[];
  errors: { row: number; error: string }[];
}
export interface SchemaInfo {
  features: string[]; numeric: string[]; categorical: string[];
  choices: Record<string, string[]>; ranges: Record<string, [number, number]>; max_batch_rows: number;
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Json = any;
export interface ModelInfo {
  best_model: string; threshold: number; base_rate: number; excluded_features: string[];
  test_metrics: Record<string, Record<string, number>>;
  cv_tuned_auc: Record<string, number>;
  mlp_vs_xgboost: Json; mlp_test: Record<string, number>;
  segments: Record<string, Json>[]; shap_top_features: Record<string, number>;
  fairness: Json; notes: string[];
}
export interface BatchRecord {
  id: string; title: string; source: "single" | "csv"; file_name: string | null;
  total_rows: number; valid_rows: number; invalid_rows: number; predicted_subscribe: number;
  avg_probability: number | null; tier_high: number; tier_medium: number; tier_low: number; created_at: string;
}
export interface PredictionRecord {
  id: string; batch_id: string; row_number: number | null; customer_ref: string | null;
  input: Json; probability: number; prediction: string; tier: Tier; segment_id: number | null;
  reasons: Json; created_at: string;
}

export interface ChatSource { id: string; title: string; section: number }
export interface ChatReply {
  status: "answered" | "no_answer" | "refused"; answer: string; reason?: string | null;
  sources: ChatSource[]; confidence: number; mode: string; flags: string[]; latency_ms: number;
}
