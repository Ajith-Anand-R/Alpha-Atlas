import { useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { LayerTag, MeterBar, SectionLabel } from "../components/SharedUI";
import { cn, isTauriRuntime } from "../lib/api";
import { LAYER_META, type PlacementLayer, type SnapshotPayload } from "../types";

export function AnalyticsView({ data }: { data: SnapshotPayload }) {
  const { analytics, state } = data;
  const [layerFilter, setLayerFilter] = useState<"all" | PlacementLayer>("all");

  const scopedProblems =
    layerFilter === "all" ? state.problems : state.problems.filter((p) => p.layers.includes(layerFilter));
  const scopedCards =
    layerFilter === "all" ? state.recall_cards : state.recall_cards.filter((c) => c.layers.includes(layerFilter));
  const scopedNodes =
    layerFilter === "all" ? state.dsa_nodes : state.dsa_nodes.filter((n) => n.layers.includes(layerFilter));

  const scopedInd = scopedProblems.reduce((a, p) => a + p.independent_solves, 0);
  const scopedAst = scopedProblems.reduce((a, p) => a + p.assisted_solves, 0);
  const totalSolves = scopedInd + scopedAst;
  const indPct = totalSolves > 0 ? Math.round((scopedInd / totalSolves) * 100) : 0;

  const diffData = [
    { name: "Easy", solved: scopedProblems.filter((p) => p.difficulty === "easy" && (p.status === "solved" || p.status === "review")).length, total: scopedProblems.filter((p) => p.difficulty === "easy").length },
    { name: "Medium", solved: scopedProblems.filter((p) => p.difficulty === "medium" && (p.status === "solved" || p.status === "review")).length, total: scopedProblems.filter((p) => p.difficulty === "medium").length },
    { name: "Hard", solved: scopedProblems.filter((p) => p.difficulty === "hard" && (p.status === "solved" || p.status === "review")).length, total: scopedProblems.filter((p) => p.difficulty === "hard").length },
  ];

  const recallData = scopedCards.map((c) => ({
    name: c.title.split(" ").slice(0, 2).join(" "),
    retention: Math.round(c.retrievability * 100),
    mastery: c.mastery_score,
  }));

  const stageCount = (s: string) => state.applications.filter((a) => a.stage === s).length;
  const funnelData = [
    { stage: "Saved", count: stageCount("saved") },
    { stage: "Applied", count: stageCount("applied") },
    { stage: "Assess", count: stageCount("assessment") },
    { stage: "Interview", count: stageCount("interview") },
    { stage: "Offer", count: stageCount("offer") },
    { stage: "Rejected", count: stageCount("rejected") },
  ];

  const appliedPlus = stageCount("applied") + stageCount("assessment") + stageCount("interview") + stageCount("offer") + stageCount("rejected");
  const convRate = appliedPlus > 0 ? Math.round(((stageCount("interview") + stageCount("offer")) / appliedPlus) * 100) : 0;

  const maxWeekly = Math.max(1, ...analytics.weekly_activity.map((w) => w.minutes));
  const totalWeeklyMins = analytics.weekly_activity.reduce((a, w) => a + w.minutes, 0);

  const tooltipStyle = {
    background: "var(--chart-tooltip-bg)",
    border: "1px solid var(--chart-tooltip-border)",
    borderRadius: 6,
    fontSize: 12,
    color: "var(--chart-tooltip-text)",
    boxShadow: "none",
  };

  return (
    <div className="mx-auto max-w-[1040px] px-4 py-5 sm:px-6">
      {/* Header */}
      <div className="divider-b flex flex-wrap items-end justify-between gap-3 pb-4">
        <div>
          <h1 className="text-[22px] font-semibold tracking-[-0.025em]">Analytics</h1>
          <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">
            Evidence-based study metrics ({isTauriRuntime() ? "local snapshot" : "preview sample data"}) — never hiring guarantees.
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5">
          {[{ id: "all", label: "All" }, { id: "service_mnc", label: "L1" }, { id: "core_sde", label: "L2" }, { id: "product_sde", label: "L3" }].map((l) => (
            <button
              key={l.id}
              type="button"
              onClick={() => setLayerFilter(l.id as typeof layerFilter)}
              className={cn(
                "rounded-[4px] px-2.5 py-1 font-mono text-[11px] font-medium transition",
                layerFilter === l.id ? "bg-[var(--bg-elevated)] text-[var(--text-primary)]" : "text-[var(--text-muted)] hover:text-[var(--text-secondary)]"
              )}
            >
              {l.label}
            </button>
          ))}
        </div>
      </div>

      {/* Layer Readiness Summary Strip */}
      <section className="divider-b grid grid-cols-1 divide-y divide-[var(--border-subtle)] md:grid-cols-3 md:divide-x md:divide-y-0">
        {analytics.layer_readiness.map((lr) => {
          const dim = layerFilter !== "all" && layerFilter !== lr.layer;
          return (
            <div key={lr.layer} className={cn("py-5 md:px-5 md:first:pl-0 md:last:pr-0", dim && "opacity-45")}>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-[12.5px] font-medium text-[var(--text-secondary)]">
                  <LayerTag layer={lr.layer} />
                  {LAYER_META[lr.layer].label}
                </span>
                <span className="num font-mono text-[22px] font-semibold leading-none text-[var(--text-primary)]">
                  {lr.overall_score}%
                </span>
              </div>
              <div className="mt-3">
                <MeterBar value={lr.overall_score} tone="accent" height={3} />
              </div>
              <div className="num mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-[11.5px] text-[var(--text-muted)]">
                <span>Coverage <strong className="font-mono text-[var(--text-secondary)]">{lr.problem_coverage}%</strong> ({lr.solved_count}/{lr.total_count})</span>
                <span>Indep. <strong className="font-mono text-[var(--text-secondary)]">{lr.independence_score}%</strong></span>
                <span>Retention <strong className="font-mono text-[var(--text-secondary)]">{lr.retention_score}%</strong></span>
                <span>CS/Java <strong className="font-mono text-[var(--text-secondary)]">{lr.fundamentals_score}%</strong></span>
              </div>
            </div>
          );
        })}
      </section>

      {/* Primary Row: Weekly Study Trend + Solve Quality */}
      <section className="divider-b grid grid-cols-1 gap-8 py-6 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <SectionLabel right={<span className="num font-mono text-[11px] text-[var(--text-muted)]">{totalWeeklyMins}m this week</span>}>
            Study Minutes (7 Days)
          </SectionLabel>
          <div className="h-[220px] pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={analytics.weekly_activity}>
                <CartesianGrid strokeDasharray="2 4" stroke="var(--chart-grid)" vertical={false} />
                <XAxis dataKey="day" stroke="var(--chart-axis)" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis stroke="var(--chart-axis)" fontSize={11} tickLine={false} axisLine={false} width={36} />
                <Tooltip contentStyle={tooltipStyle} />
                <Line type="monotone" dataKey="minutes" stroke="var(--chart-primary)" strokeWidth={2} dot={{ r: 3, fill: "var(--chart-primary)" }} activeDot={{ r: 4 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="space-y-6 lg:col-span-4">
          {/* Weekly Consistency Strip */}
          <div>
            <SectionLabel>Daily Activity Intensity</SectionLabel>
            <div className="grid grid-cols-7 gap-1.5 pt-1">
              {analytics.weekly_activity.map((d) => {
                const ratio = d.minutes / maxWeekly;
                const opacity = ratio < 0.25 ? 0.18 : ratio < 0.55 ? 0.42 : ratio < 0.8 ? 0.7 : 1;
                return (
                  <div key={d.day} className="space-y-1 text-center" title={`${d.day}: ${d.minutes}m · ${d.items} items`}>
                    <div className="h-9 rounded-[4px]" style={{ background: "var(--accent)", opacity }} />
                    <div className="text-[10.5px] text-[var(--text-muted)]">{d.day.slice(0, 1)}</div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Independent vs Assisted */}
          <div className="divider-t pt-5">
            <SectionLabel right={<span className="num font-mono text-[11px] text-[var(--text-primary)]">{indPct}% independent</span>}>
              Solve Independence
            </SectionLabel>
            <div className="flex h-2 w-full overflow-hidden rounded-[2px] bg-[var(--bg-elevated)]">
              <div style={{ width: `${indPct}%`, background: "var(--success)" }} />
              <div style={{ width: `${totalSolves > 0 ? 100 - indPct : 0}%`, background: "var(--chart-secondary)" }} />
            </div>
            <div className="num mt-2 flex justify-between text-[11.5px] text-[var(--text-secondary)]">
              <span>Independent: <strong className="font-mono">{scopedInd}</strong></span>
              <span>Assisted: <strong className="font-mono">{scopedAst}</strong></span>
            </div>
          </div>
        </div>
      </section>

      {/* Topic Mastery Breakdown (all topics) */}
      <section className="divider-b py-6">
        <SectionLabel right={<span className="num font-mono text-[11px] text-[var(--text-muted)]">{scopedNodes.length} topics</span>}>
          Topic Mastery Breakdown
        </SectionLabel>
        <div className="grid grid-cols-1 gap-x-8 gap-y-3 pt-1 sm:grid-cols-2">
          {scopedNodes.map((n) => (
            <div key={n.id}>
              <div className="mb-1 flex items-center justify-between text-[12.5px]">
                <span className="truncate text-[var(--text-secondary)]">{n.title}</span>
                <span className="num font-mono text-[11.5px] text-[var(--text-muted)]">{n.mastery_pct}%</span>
              </div>
              <MeterBar value={n.mastery_pct} tone={n.status === "mastered" ? "success" : n.status === "in_progress" ? "accent" : "neutral"} height={4} />
            </div>
          ))}
        </div>
      </section>

      {/* Bottom Row: Difficulty, Recall Retention, Pipeline Funnel */}
      <section className="grid grid-cols-1 gap-8 py-6 lg:grid-cols-3">
        <div>
          <SectionLabel>Difficulty (Solved vs Total)</SectionLabel>
          <div className="h-[190px] pt-1">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={diffData}>
                <CartesianGrid strokeDasharray="2 4" stroke="var(--chart-grid)" vertical={false} />
                <XAxis dataKey="name" stroke="var(--chart-axis)" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis stroke="var(--chart-axis)" fontSize={11} tickLine={false} axisLine={false} allowDecimals={false} width={28} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="total" fill="var(--chart-muted)" radius={[3, 3, 0, 0]} />
                <Bar dataKey="solved" fill="var(--success)" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div>
          <SectionLabel>Retention vs Mastery</SectionLabel>
          <div className="h-[190px] pt-1">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={recallData}>
                <CartesianGrid strokeDasharray="2 4" stroke="var(--chart-grid)" vertical={false} />
                <XAxis dataKey="name" stroke="var(--chart-axis)" fontSize={10} tickLine={false} axisLine={false} />
                <YAxis stroke="var(--chart-axis)" fontSize={11} tickLine={false} axisLine={false} domain={[0, 100]} width={28} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="retention" fill="var(--chart-primary)" radius={[3, 3, 0, 0]} />
                <Bar dataKey="mastery" fill="var(--chart-secondary)" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div>
          <SectionLabel right={<span className="num font-mono text-[11px] text-[var(--text-muted)]">{convRate}% → interview</span>}>
            Application Funnel
          </SectionLabel>
          <div className="h-[190px] pt-1">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={funnelData}>
                <CartesianGrid strokeDasharray="2 4" stroke="var(--chart-grid)" vertical={false} />
                <XAxis dataKey="stage" stroke="var(--chart-axis)" fontSize={10} tickLine={false} axisLine={false} />
                <YAxis stroke="var(--chart-axis)" fontSize={11} tickLine={false} axisLine={false} allowDecimals={false} width={24} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="count" fill="var(--chart-primary)" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>
    </div>
  );
}
