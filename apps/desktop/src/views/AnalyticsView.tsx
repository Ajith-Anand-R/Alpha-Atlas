import { Info } from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { LayerBadge } from "../components/SharedUI";
import { LAYER_META, type SnapshotPayload } from "../types";

export function AnalyticsView({ data }: { data: SnapshotPayload }) {
  const { analytics, state } = data;

  const solveSplit = [
    { name: "Independent", value: analytics.independent_solves, color: "#10b981" },
    { name: "Assisted", value: analytics.assisted_solves, color: "#f59e0b" },
  ];

  const topicData = state.dsa_nodes
    .slice(0, 8)
    .map((n) => ({ name: n.title.split(" ")[0], mastery: n.mastery_pct }));

  const funnelData = [
    { stage: "Saved", count: state.applications.filter((a) => a.stage === "saved").length },
    { stage: "Applied", count: state.applications.filter((a) => a.stage === "applied").length },
    { stage: "Assess", count: state.applications.filter((a) => a.stage === "assessment").length },
    { stage: "Interview", count: state.applications.filter((a) => a.stage === "interview").length },
    { stage: "Offer", count: state.applications.filter((a) => a.stage === "offer").length },
  ];

  return (
    <div className="space-y-4">
      <div className="glass-panel flex items-center gap-2.5 rounded-2xl px-4 py-3 text-xs text-[var(--text-secondary)]">
        <Info className="h-4 w-4 shrink-0 text-cyan-400" />
        <span>
          <strong>Evidence-based Readiness:</strong> Scores reflect recorded problem coverage (35%), independent solves (25%), recall retention (20%), and CS fundamentals (20%). They are study indicators, never hiring guarantees.
        </span>
      </div>

      {/* Layer Readiness Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {analytics.layer_readiness.map((lr) => {
          const meta = LAYER_META[lr.layer];
          return (
            <div key={lr.layer} className="glass-panel rounded-2xl p-5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <LayerBadge layer={lr.layer} />
                  <span className="text-sm font-bold">{meta.label}</span>
                </div>
                <span className="gradient-text font-mono text-2xl font-bold">{lr.overall_score}%</span>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2 text-[11px]">
                <div className="glass-subtle rounded-lg px-2.5 py-1.5">
                  <div className="text-[var(--text-muted)]">Coverage</div>
                  <div className="font-mono font-semibold">{lr.problem_coverage}%</div>
                </div>
                <div className="glass-subtle rounded-lg px-2.5 py-1.5">
                  <div className="text-[var(--text-muted)]">Independence</div>
                  <div className="font-mono font-semibold text-emerald-400">{lr.independence_score}%</div>
                </div>
                <div className="glass-subtle rounded-lg px-2.5 py-1.5">
                  <div className="text-[var(--text-muted)]">Retention</div>
                  <div className="font-mono font-semibold text-cyan-400">{lr.retention_score}%</div>
                </div>
                <div className="glass-subtle rounded-lg px-2.5 py-1.5">
                  <div className="text-[var(--text-muted)]">CS / Java</div>
                  <div className="font-mono font-semibold text-violet-400">{lr.fundamentals_score}%</div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="glass-panel rounded-2xl p-5 xl:col-span-8">
          <h3 className="mb-3 text-sm font-semibold">Weekly Study Minutes</h3>
          <div className="h-[240px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={analytics.weekly_activity}>
                <defs>
                  <linearGradient id="alphaArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#6366f1" stopOpacity={0.5} />
                    <stop offset="95%" stopColor="#06b6d4" stopOpacity={0.04} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.14)" />
                <XAxis dataKey="day" stroke="#94a3b8" fontSize={11} />
                <YAxis stroke="#94a3b8" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    background: "rgba(15,20,34,0.92)",
                    border: "1px solid rgba(255,255,255,0.12)",
                    borderRadius: 12,
                    fontSize: 12,
                  }}
                />
                <Area type="monotone" dataKey="minutes" stroke="#818cf8" strokeWidth={2.5} fill="url(#alphaArea)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-5 xl:col-span-4">
          <h3 className="mb-3 text-sm font-semibold">Independent vs Assisted</h3>
          <div className="h-[200px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={solveSplit} dataKey="value" innerRadius={52} outerRadius={80} paddingAngle={4}>
                  {solveSplit.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    background: "rgba(15,20,34,0.92)",
                    border: "1px solid rgba(255,255,255,0.12)",
                    borderRadius: 12,
                    fontSize: 12,
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="flex justify-center gap-5 text-xs">
            <span className="flex items-center gap-1.5 text-emerald-400">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Independent ({analytics.independent_solves})
            </span>
            <span className="flex items-center gap-1.5 text-amber-400">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-500" /> Assisted ({analytics.assisted_solves})
            </span>
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-5 xl:col-span-7">
          <h3 className="mb-3 text-sm font-semibold">DSA Topic Mastery (%)</h3>
          <div className="h-[230px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={topicData}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.14)" />
                <XAxis dataKey="name" stroke="#94a3b8" fontSize={11} />
                <YAxis stroke="#94a3b8" fontSize={11} domain={[0, 100]} />
                <Tooltip
                  contentStyle={{
                    background: "rgba(15,20,34,0.92)",
                    border: "1px solid rgba(255,255,255,0.12)",
                    borderRadius: 12,
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="mastery" fill="#6366f1" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-5 xl:col-span-5">
          <h3 className="mb-3 text-sm font-semibold">Application Pipeline</h3>
          <div className="h-[230px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={funnelData}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.14)" />
                <XAxis dataKey="stage" stroke="#94a3b8" fontSize={11} />
                <YAxis stroke="#94a3b8" fontSize={11} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    background: "rgba(15,20,34,0.92)",
                    border: "1px solid rgba(255,255,255,0.12)",
                    borderRadius: 12,
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="count" fill="#06b6d4" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
