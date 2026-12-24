import { ExternalLink, Plus, Search, X } from "lucide-react";
import { useMemo, useState } from "react";
import {
  DifficultyBadge,
  LayerBadge,
  StatusBadge,
} from "../components/SharedUI";
import { cn } from "../lib/api";
import {
  type AttemptSource,
  type Difficulty,
  type PlacementLayer,
  type Problem,
  type ProblemStatus,
  type SnapshotPayload,
} from "../types";

interface ProblemsViewProps {
  data: SnapshotPayload;
  onLogAttempt: (payload: {
    problemId: string;
    durationMin: number;
    hintsUsed: number;
    confidence: number;
    source: AttemptSource;
    note: string;
    status: ProblemStatus;
  }) => Promise<void>;
  onAddProblem: (payload: {
    leetcodeNum: number;
    title: string;
    difficulty: Difficulty;
    layers: PlacementLayer[];
    topics: string[];
    url: string;
  }) => Promise<void>;
}

export function ProblemsView({ data, onLogAttempt, onAddProblem }: ProblemsViewProps) {
  const { problems, attempts } = data.state;
  const [search, setSearch] = useState("");
  const [diffFilter, setDiffFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [layerFilter, setLayerFilter] = useState<string>("all");
  const [selected, setSelected] = useState<Problem | null>(null);
  const [showAdd, setShowAdd] = useState(false);

  // Attempt form state
  const [durationMin, setDurationMin] = useState(25);
  const [hintsUsed, setHintsUsed] = useState(0);
  const [confidence, setConfidence] = useState(4);
  const [source, setSource] = useState<AttemptSource>("independent");
  const [status, setStatus] = useState<ProblemStatus>("solved");
  const [note, setNote] = useState("");

  // Add problem state
  const [newNum, setNewNum] = useState("15");
  const [newTitle, setNewTitle] = useState("");
  const [newDiff, setNewDiff] = useState<Difficulty>("medium");
  const [newTopic, setNewTopic] = useState("Two Pointers");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return problems.filter((p) => {
      if (diffFilter !== "all" && p.difficulty !== diffFilter) return false;
      if (statusFilter !== "all" && p.status !== statusFilter) return false;
      if (layerFilter !== "all" && !p.layers.includes(layerFilter as PlacementLayer)) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        String(p.leetcode_num).includes(q) ||
        p.topics.some((t) => t.toLowerCase().includes(q)) ||
        p.companies.some((c) => c.toLowerCase().includes(q))
      );
    });
  }, [problems, search, diffFilter, statusFilter, layerFilter]);

  const activeProblem = selected
    ? problems.find((p) => p.id === selected.id) ?? selected
    : null;

  const solved = problems.filter((p) => p.status === "solved" || p.status === "review").length;
  const indTotal = problems.reduce((a, b) => a + b.independent_solves, 0);
  const astTotal = problems.reduce((a, b) => a + b.assisted_solves, 0);

  return (
    <div className="space-y-4">
      {/* Header & KPI strip */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="glass-panel rounded-2xl p-4">
          <div className="text-[11px] text-[var(--text-muted)]">Solved / Tracked</div>
          <div className="mt-1 font-mono text-2xl font-bold">
            {solved}
            <span className="text-sm font-normal text-[var(--text-muted)]"> / {problems.length}</span>
          </div>
        </div>
        <div className="glass-panel rounded-2xl p-4">
          <div className="text-[11px] text-[var(--text-muted)]">Independent Solves</div>
          <div className="mt-1 font-mono text-2xl font-bold text-emerald-400">{indTotal}</div>
        </div>
        <div className="glass-panel rounded-2xl p-4">
          <div className="text-[11px] text-[var(--text-muted)]">Assisted / Imported</div>
          <div className="mt-1 font-mono text-2xl font-bold text-amber-400">{astTotal}</div>
        </div>
        <div className="glass-panel rounded-2xl p-4">
          <div className="text-[11px] text-[var(--text-muted)]">Flagged for Review</div>
          <div className="mt-1 font-mono text-2xl font-bold text-rose-400">
            {problems.filter((p) => p.status === "review").length}
          </div>
        </div>
      </div>

      {/* Filter toolbar */}
      <div className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl p-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by #, title, topic, or company…"
            className="glass-input h-9 w-full rounded-xl pl-9 pr-3 text-xs"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={layerFilter}
            onChange={(e) => setLayerFilter(e.target.value)}
            className="glass-input h-9 rounded-xl px-2.5 text-xs"
          >
            <option value="all">All Layers</option>
            <option value="service_mnc">L1 Service/MNC</option>
            <option value="core_sde">L2 Core SDE</option>
            <option value="product_sde">L3 Product</option>
          </select>
          <select
            value={diffFilter}
            onChange={(e) => setDiffFilter(e.target.value)}
            className="glass-input h-9 rounded-xl px-2.5 text-xs"
          >
            <option value="all">All Difficulty</option>
            <option value="easy">Easy</option>
            <option value="medium">Medium</option>
            <option value="hard">Hard</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="glass-input h-9 rounded-xl px-2.5 text-xs"
          >
            <option value="all">All Status</option>
            <option value="solved">Solved</option>
            <option value="review">Review</option>
            <option value="attempted">Attempted</option>
            <option value="todo">Todo</option>
          </select>
          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="gradient-accent flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold text-white"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Problem</span>
          </button>
        </div>
      </div>

      {showAdd && (
        <div className="glass-panel flex flex-wrap items-end gap-3 rounded-2xl p-4">
          <div>
            <label className="mb-1 block text-[10px] text-[var(--text-muted)]">LC #</label>
            <input
              type="number"
              value={newNum}
              onChange={(e) => setNewNum(e.target.value)}
              className="glass-input h-9 w-20 rounded-xl px-2.5 font-mono text-xs"
            />
          </div>
          <div className="min-w-[200px] flex-1">
            <label className="mb-1 block text-[10px] text-[var(--text-muted)]">Title</label>
            <input
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="e.g. 3Sum"
              className="glass-input h-9 w-full rounded-xl px-3 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-[10px] text-[var(--text-muted)]">Topic</label>
            <input
              value={newTopic}
              onChange={(e) => setNewTopic(e.target.value)}
              className="glass-input h-9 w-36 rounded-xl px-2.5 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-[10px] text-[var(--text-muted)]">Difficulty</label>
            <select
              value={newDiff}
              onChange={(e) => setNewDiff(e.target.value as Difficulty)}
              className="glass-input h-9 rounded-xl px-2.5 text-xs"
            >
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </select>
          </div>
          <button
            type="button"
            onClick={async () => {
              if (!newTitle.trim()) return;
              await onAddProblem({
                leetcodeNum: Number(newNum) || 0,
                title: newTitle.trim(),
                difficulty: newDiff,
                layers: ["core_sde"],
                topics: [newTopic.trim() || "General"],
                url: "",
              });
              setNewTitle("");
              setShowAdd(false);
            }}
            className="gradient-accent h-9 rounded-xl px-4 text-xs font-semibold text-white"
          >
            Save
          </button>
        </div>
      )}

      {/* Table + Inspector Split */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div
          className={cn(
            "glass-panel overflow-hidden rounded-2xl",
            activeProblem ? "xl:col-span-7" : "xl:col-span-12"
          )}
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--glass-border)] text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                <tr>
                  <th className="px-4 py-3">Problem</th>
                  <th className="px-3 py-3">Difficulty</th>
                  <th className="px-3 py-3">Layers</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-3 py-3">Complexity</th>
                  <th className="px-3 py-3 text-right">Ind / Ast</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--glass-border)]">
                {filtered.map((p) => (
                  <tr
                    key={p.id}
                    onClick={() => setSelected(p)}
                    className={cn(
                      "cursor-pointer transition hover:bg-indigo-500/10",
                      activeProblem?.id === p.id && "bg-indigo-500/15"
                    )}
                  >
                    <td className="px-4 py-3">
                      <div className="font-medium">
                        <span className="mr-1.5 font-mono text-[var(--text-muted)]">#{p.leetcode_num}</span>
                        {p.title}
                      </div>
                      <div className="mt-0.5 text-[10px] text-[var(--text-muted)]">
                        {p.topics.join(" · ")}
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <DifficultyBadge difficulty={p.difficulty} />
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex flex-wrap gap-1">
                        {p.layers.map((l) => (
                          <LayerBadge key={l} layer={l} />
                        ))}
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <StatusBadge status={p.status} />
                    </td>
                    <td className="px-3 py-3 font-mono text-[11px] text-[var(--text-secondary)]">
                      {p.time_complexity}
                    </td>
                    <td className="px-3 py-3 text-right font-mono">
                      <span className="text-emerald-400">{p.independent_solves}</span>
                      <span className="text-[var(--text-muted)]"> / </span>
                      <span className="text-amber-400">{p.assisted_solves}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Slide-in Detail & Attempt Logger */}
        {activeProblem && (
          <div className="glass-panel flex flex-col gap-4 rounded-2xl p-5 xl:col-span-5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs text-indigo-400">#{activeProblem.leetcode_num}</span>
                  <DifficultyBadge difficulty={activeProblem.difficulty} />
                  <StatusBadge status={activeProblem.status} />
                </div>
                <h3 className="mt-1 text-lg font-bold">{activeProblem.title}</h3>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">{activeProblem.prompt_summary}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <span className="glass-subtle rounded-lg px-2 py-1 font-mono">T: {activeProblem.time_complexity}</span>
              <span className="glass-subtle rounded-lg px-2 py-1 font-mono">S: {activeProblem.space_complexity}</span>
              <span className="glass-subtle rounded-lg px-2 py-1">Avg: {activeProblem.avg_minutes}m</span>
              <a
                href={activeProblem.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-indigo-400/30 bg-indigo-500/10 px-2 py-1 text-indigo-300 hover:bg-indigo-500/20"
              >
                LeetCode <ExternalLink className="h-3 w-3" />
              </a>
            </div>

            {activeProblem.mistakes && (
              <div className="rounded-xl border border-amber-400/25 bg-amber-500/10 p-3 text-xs text-amber-200 light:text-amber-800">
                <strong className="block text-[10px] uppercase tracking-wider opacity-80">Recorded Mistake</strong>
                {activeProblem.mistakes}
              </div>
            )}

            {/* Log Attempt Form */}
            <div className="glass-subtle space-y-3 rounded-xl p-3.5">
              <div className="text-xs font-semibold">Log New Attempt (Append-Only)</div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="text-[10px] text-[var(--text-muted)]">Minutes</label>
                  <input
                    type="number"
                    min={1}
                    value={durationMin}
                    onChange={(e) => setDurationMin(Number(e.target.value))}
                    className="glass-input mt-0.5 h-8 w-full rounded-lg px-2 font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-[var(--text-muted)]">Hints Used</label>
                  <input
                    type="number"
                    min={0}
                    value={hintsUsed}
                    onChange={(e) => setHintsUsed(Number(e.target.value))}
                    className="glass-input mt-0.5 h-8 w-full rounded-lg px-2 font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-[var(--text-muted)]">Confidence (1-5)</label>
                  <input
                    type="number"
                    min={1}
                    max={5}
                    value={confidence}
                    onChange={(e) => setConfidence(Number(e.target.value))}
                    className="glass-input mt-0.5 h-8 w-full rounded-lg px-2 font-mono text-xs"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={source}
                  onChange={(e) => setSource(e.target.value as AttemptSource)}
                  className="glass-input h-8 rounded-lg px-2 text-xs"
                >
                  <option value="independent">Independent Solve</option>
                  <option value="assisted">Assisted (Hints/Editorial)</option>
                  <option value="imported">Imported Historical</option>
                </select>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as ProblemStatus)}
                  className="glass-input h-8 rounded-lg px-2 text-xs"
                >
                  <option value="solved">Mark Solved</option>
                  <option value="review">Flag for Review</option>
                  <option value="attempted">Attempted</option>
                </select>
              </div>
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                rows={2}
                placeholder="Mistake, key invariant, or edge case…"
                className="glass-input w-full rounded-lg p-2 text-xs"
              />
              <button
                type="button"
                onClick={async () => {
                  await onLogAttempt({
                    problemId: activeProblem.id,
                    durationMin,
                    hintsUsed,
                    confidence,
                    source,
                    note,
                    status,
                  });
                  setNote("");
                }}
                className="gradient-accent w-full rounded-lg py-2 text-xs font-semibold text-white"
              >
                Save Attempt Log
              </button>
            </div>

            {/* Recent Attempts */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-[var(--text-muted)]">Recent History</div>
              {attempts
                .filter((a) => a.problem_id === activeProblem.id)
                .slice(0, 3)
                .map((att) => (
                  <div key={att.id} className="glass-subtle rounded-lg px-3 py-2 text-[11px]">
                    <div className="flex justify-between font-mono text-[10px] text-[var(--text-muted)]">
                      <span>{att.timestamp}</span>
                      <span className="capitalize">{att.source} · {att.duration_min}m</span>
                    </div>
                    {att.note && <div className="mt-1 text-[var(--text-secondary)]">{att.note}</div>}
                  </div>
                ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
