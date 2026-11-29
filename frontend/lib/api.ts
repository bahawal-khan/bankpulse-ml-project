import type { BatchResult, Customer, ModelInfo, Prediction, SchemaInfo } from "./types";

export const API_URL = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000").replace(/\/$/, "");

export class ApiError extends Error {
  constructor(message: string, public status = 0) { super(message); }
}

async function request<T>(path: string, init?: RequestInit, timeoutMs = 60000): Promise<T> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${API_URL}${path}`, { ...init, signal: ctrl.signal });
    if (!res.ok) {
      let detail = `Server returned ${res.status}`;
      try {
        const body = await res.json();
        const d = body?.detail ?? body?.error ?? body;
        if (typeof d === "string") detail = d;
        else if (Array.isArray(d)) detail = d.map((x: { loc?: string[]; msg?: string }) => `${(x.loc ?? []).slice(1).join(".")}: ${x.msg}`).join("; ");
        else if (d?.message) detail = d.message;
      } catch { /* not json */ }
      throw new ApiError(detail, res.status);
    }
    return (await res.json()) as T;
  } catch (e) {
    if (e instanceof ApiError) throw e;
    if ((e as Error).name === "AbortError") throw new ApiError("The prediction server took too long (it may be waking up). Please try again in a few seconds.");
    throw new ApiError("Cannot reach the prediction server. Check your internet and NEXT_PUBLIC_API_URL.");
  } finally { clearTimeout(t); }
}

export const getHealth = () => request<{ status: string; model_loaded: boolean }>("/api/health", undefined, 20000);
export const getSchema = () => request<SchemaInfo>("/api/schema");
export const getModel = () => request<ModelInfo>("/api/model");
export const predictOne = (c: Customer) =>
  request<Prediction>("/api/predict", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(c) });
export const predictBatch = (file: File) => {
  const fd = new FormData(); fd.append("file", file);
  return request<BatchResult>("/api/predict/batch", { method: "POST", body: fd }, 120000);
};
export const sampleCsvUrl = `${API_URL}/api/sample-csv`;
