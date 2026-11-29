"use client";
import { useEffect, useState } from "react";
import { Award, Gauge as GaugeIcon, Scale, ShieldAlert, Target, Users } from "lucide-react";
import { PageHeader } from "@/components/AppShell";
import { HBars } from "@/components/charts";
import { Card, Notice, Skeleton, Stat } from "@/components/ui";
import { getModel } from "@/lib/api";
import { FEATURE_LABEL, pct, SEGMENT_COLOR } from "@/lib/utils";
import type { ModelInfo } from "@/lib/types";

const g = (o: Record<string, unknown> | undefined, ...keys: string[]) => { for (const k of keys) if (o && o[k] !== undefined) return o[k]; return undefined; };

export default function ModelPage() {
  const [m, setM] = useState<ModelInfo | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => { getModel().then(setM).catch((e) => setErr(e.message)); }, []);

  if (err) return <><PageHeader title="Model" /><Notice tone="bad">{err}</Notice></>;
  if (!m) return <><PageHeader title="Model" subtitle="Loading model details…" /><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-32" />)}</div></>;

  const best = m.test_metrics[m.best_model] ?? {};
  const auc = Number(best["Test ROC-AUC"] ?? 0);
  const models = Object.entries(m.test_metrics).map(([name, v]) => ({ name, value: Number(v["Test ROC-AUC"] ?? 0) })).sort((a, b) => b.value - a.value);
  const shap = Object.entries(m.shap_top_features ?? {}).map(([k, v]) => ({ name: FEATURE_LABEL[k] ?? k, value: Number(v) })).sort((a, b) => b.value - a.value).slice(0, 10);
  const cmp = m.mlp_vs_xgboost ?? {};
  const ci = (cmp.bootstrap_95ci as number[] | undefined) ?? [];
  const fair = (m.fairness ?? {}) as Record<string, Record<string, number> | number>;

  return (
    <>
      <PageHeader title="Model insights" subtitle="How well the model works, what drives it, and where its limits are. Measured on held-out test customers." />
      <div className="space-y-5">
        <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
          <Stat icon={Award} label="Best model" value={0} text={m.best_model} hint="chosen on cross-validation and test" delay={0} />
          <Stat icon={GaugeIcon} label="Test ROC-AUC" value={auc} decimals={3} tone="good" hint="1.0 = perfect, 0.5 = coin toss" delay={0.05} />
          <Stat icon={Target} label="Recall at threshold" value={Number(best["Recall"] ?? 0) * 100} decimals={1} suffix="%" tone="brand2" hint="subscribers we find" delay={0.1} />
          <Stat icon={Users} label="Average subscription rate" value={m.base_rate * 100} decimals={1} suffix="%" tone="warn" hint="of all contacted customers" delay={0.15} />
        </div>
        <div className="-mt-1 text-xs text-mute">The “Best model” card shows the winner: <b>{m.best_model}</b>. Decision threshold: <b>{pct(m.threshold, 2)}</b>. Excluded on purpose: {m.excluded_features.join("; ")}.</div>

        <div className="grid gap-5 lg:grid-cols-2">
          <Card title="Model comparison" subtitle="Test ROC-AUC, higher is better"><HBars data={models} highlight={m.best_model} domain={[0.6, "auto"]} /></Card>
          <Card title="What drives the score" subtitle="Average absolute SHAP value per feature (global importance)"><HBars data={shap} color="#10b981" /></Card>
        </div>

        <Card title="Test metrics, all models" subtitle="Evaluated once on customers the models never saw">
          <div className="-mx-5 overflow-x-auto"><table className="w-full min-w-[640px] text-left text-sm">
            <thead className="text-xs uppercase tracking-wide text-mute"><tr className="border-b border-line">{["Model", "ROC-AUC", "Accuracy", "Precision", "Recall", "F1 @ best threshold"].map((h) => <th key={h} className="px-5 py-2.5">{h}</th>)}</tr></thead>
            <tbody>{Object.entries(m.test_metrics).map(([n, v]) => (
              <tr key={n} className={`border-b border-line/60 ${n === m.best_model ? "bg-brand/5 font-semibold" : ""}`}>
                <td className="px-5 py-2.5">{n}{n === m.best_model && <span className="ml-2 rounded-full bg-brand/15 px-2 py-0.5 text-[10px] text-brand">best</span>}</td>
                {["Test ROC-AUC", "Accuracy", "Precision", "Recall", "F1 @tuned thr"].map((k) => <td key={k} className="px-5 py-2.5 tabular-nums">{v[k] !== undefined ? Number(v[k]).toFixed(3) : "-"}</td>)}
              </tr>))}</tbody></table></div>
        </Card>

        {m.mlp_test && Object.keys(m.mlp_test).length > 0 && (
          <Card title="Neural network vs XGBoost" subtitle="A Keras MLP (dropout, L2, early stopping) was trained to compare against the tree model">
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="rounded-xl bg-surface2 p-4"><div className="text-xs text-mute">XGBoost AUC</div><div className="text-2xl font-bold">{Number(g(cmp, "xgboost_test_auc") ?? auc).toFixed(4)}</div></div>
              <div className="rounded-xl bg-surface2 p-4"><div className="text-xs text-mute">MLP AUC</div><div className="text-2xl font-bold">{Number(g(cmp, "mlp_test_auc") ?? m.mlp_test["Test ROC-AUC"] ?? 0).toFixed(4)}</div></div>
              <div className="rounded-xl bg-surface2 p-4"><div className="text-xs text-mute">Paired bootstrap 95% CI of the gap</div><div className="text-2xl font-bold">{ci.length === 2 ? `${ci[0].toFixed(4)} to ${ci[1].toFixed(4)}` : "-"}</div></div>
            </div>
            {typeof cmp.verdict === "string" && <p className="mt-4 text-sm text-mute">{cmp.verdict}</p>}
          </Card>
        )}

        {m.segments?.length > 0 && (
          <Card title="Customer segments (K-Means)" subtitle="Four behaviour groups found without using the answer. Rates are measured on the test set.">
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {m.segments.map((s, i) => {
                const id = Number(s["segment"] ?? i);
                return (
                  <div key={id} className="rounded-2xl border border-line p-4" style={{ borderTop: `4px solid ${SEGMENT_COLOR[id % SEGMENT_COLOR.length]}` }}>
                    <div className="flex items-center justify-between"><span className="font-semibold">Segment {id}</span><span className="text-xs text-mute">{String(s["share %"] ?? "")}% of customers</span></div>
                    <div className="mt-2 text-3xl font-extrabold">{String(s["subscription rate %"] ?? "-")}%</div>
                    <div className="text-xs text-mute">subscribe · {String(s["lift vs overall"] ?? "-")}× average</div>
                    <dl className="mt-3 space-y-1 text-xs text-mute">
                      {([["mean age", "Mean age"], ["median balance", "Median balance (€)"], ["housing loan %", "Housing loan %"], ["prev. success %", "Earlier success %"], ["cellular %", "Reached by cellular %"]] as const).map(([k, l]) => s[k] !== undefined && <div key={k} className="flex justify-between"><dt>{l}</dt><dd className="font-semibold text-ink">{String(s[k])}</dd></div>)}
                    </dl>
                  </div>
                );
              })}
            </div>
          </Card>
        )}

        <Card title="Fairness check" subtitle="Do outcomes differ between groups? Age and marital status are sensitive attributes.">
          <div className="grid gap-4 sm:grid-cols-2">
            {(["age", "marital"] as const).map((k) => {
              const f = fair[k] as Record<string, number> | undefined; if (!f) return null;
              return (
                <div key={k} className="rounded-2xl border border-line p-4">
                  <div className="flex items-center gap-2 font-semibold"><Scale size={16} className="text-brand2" />By {k === "age" ? "age band" : "marital status"}</div>
                  <dl className="mt-3 space-y-2 text-sm">
                    <div className="flex justify-between"><dt className="text-mute">Selection ratio (min/max)</dt><dd className="font-semibold">{Number(f["selection ratio (min/max)"]).toFixed(2)}</dd></div>
                    <div className="flex justify-between"><dt className="text-mute">Recall gap (max − min)</dt><dd className="font-semibold">{Number(f["TPR gap (max-min)"]).toFixed(2)}</dd></div>
                    <div className="flex justify-between"><dt className="text-mute">False-alarm gap (max − min)</dt><dd className="font-semibold">{Number(f["FPR gap (max-min)"]).toFixed(2)}</dd></div>
                  </dl>
                </div>
              );
            })}
          </div>
          {typeof fair.auc_change_without_age_marital === "number" && <p className="mt-4 text-sm text-mute">Removing age and marital status changes the test AUC by {Number(fair.auc_change_without_age_marital).toFixed(4)}, so the model does not depend on them for its accuracy.</p>}
          <p className="mt-2 text-xs text-mute">A selection ratio near 1 means groups are picked at similar rates. Values far below 1 mean one group is called much less often. The score ranks outreach and must not be used to deny anyone a service.</p>
        </Card>

        <Card title="Responsible use" action={<ShieldAlert size={18} className="text-warn" />}>
          <ul className="list-disc space-y-1.5 pl-5 text-sm text-mute">{m.notes.map((n) => <li key={n}>{n}</li>)}<li>The training data comes from one Portuguese bank (2008 to 2010). Behaviour may differ today, so monitor results and retrain.</li><li>A probability is not a promise. Use it to order calls, then use human judgement.</li></ul>
        </Card>
      </div>
    </>
  );
}
