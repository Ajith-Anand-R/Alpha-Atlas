import {
  BrainCircuit,
  Clock,
  Eye,
  EyeOff,
  Lightbulb,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import { useEffect, useState } from "react";
import { DifficultyBadge, LayerBadge } from "../components/SharedUI";
import { api, cn } from "../lib/api";
import type { IntervalPreview, RecallRating, SnapshotPayload } from "../types";

interface RecallViewProps {
  data: SnapshotPayload;
  onSubmitReview: (cardId: string, rating: RecallRating, hintsUsed: number) => Promise<void>;
}

export function RecallView({ data, onSubmitReview }: RecallViewProps) {
  const cards = [...data.state.recall_cards].sort((a, b) => b.overdue_days - a.overdue_days);
  const [activeId, setActiveId] = useState<string>(cards[0]?.id ?? "");
  const [revealedHints, setRevealedHints] = useState(0);
  const [showSolution, setShowSolution] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [timerRunning, setTimerRunning] = useState(true);
  const [preview, setPreview] = useState<IntervalPreview | null>(null);

  const activeCard = cards.find((c) => c.id === activeId) ?? cards[0] ?? null;
  const linkedProblem = activeCard
    ? data.state.problems.find((p) => p.id === activeCard.problem_id) ?? null
    : null;

  useEffect(() => {
    if (!timerRunning) return;
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [timerRunning]);

  useEffect(() => {
    if (!activeCard) return;
    setRevealedHints(0);
    setShowSolution(false);
    setSeconds(0);
    api.getRecallPreview(activeCard.id).then(setPreview).catch(() => setPreview(null));
  }, [activeCard?.id]);

  const fmtTime = (s: number) =>
    `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

  const handleRate = async (rating: RecallRating) => {
    if (!activeCard) return;
    await onSubmitReview(activeCard.id, rating, revealedHints);
  };

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
      {/* Main Session Card */}
      <div className="space-y-4 xl:col-span-8">
        <div className="grid grid-cols-3 gap-3">
          <div className="glass-panel rounded-2xl p-4">
            <div className="text-[11px] text-[var(--text-muted)]">Overdue / Due</div>
            <div className="mt-1 font-mono text-2xl font-bold text-rose-400">
              {cards.filter((c) => c.overdue_days >= 0).length}
            </div>
          </div>
          <div className="glass-panel rounded-2xl p-4">
            <div className="text-[11px] text-[var(--text-muted)]">Avg Retention (R)</div>
            <div className="mt-1 font-mono text-2xl font-bold text-cyan-400">
              {data.analytics.avg_retention_pct}%
            </div>
          </div>
          <div className="glass-panel rounded-2xl p-4">
            <div className="text-[11px] text-[var(--text-muted)]">Session Timer</div>
            <div className="mt-1 flex items-center justify-between">
              <span className="font-mono text-2xl font-bold">{fmtTime(seconds)}</span>
              <button
                type="button"
                onClick={() => setTimerRunning((v) => !v)}
                className="rounded-lg border border-[var(--glass-border)] px-2 py-1 text-[10px] hover:bg-[var(--surface-subtle)]"
              >
                {timerRunning ? "Pause" : "Resume"}
              </button>
            </div>
          </div>
        </div>

        {activeCard && (
          <div className="glass-panel space-y-5 rounded-2xl p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <DifficultyBadge difficulty={activeCard.difficulty} />
                  {activeCard.layers.map((l) => (
                    <LayerBadge key={l} layer={l} />
                  ))}
                  <span className="rounded-full border border-indigo-400/25 bg-indigo-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-indigo-300">
                    {activeCard.pattern}
                  </span>
                </div>
                <h2 className="mt-2 text-xl font-bold">{activeCard.title}</h2>
                <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
                  {linkedProblem?.prompt_summary ?? "Recall the core invariant, edge cases, and optimal Java approach."}
                </p>
              </div>
              <div className="glass-subtle rounded-xl px-3 py-2 text-right font-mono text-[11px]">
                <div>D: {activeCard.fsrs_difficulty.toFixed(1)} · S: {activeCard.stability_days.toFixed(1)}d</div>
                <div className="text-cyan-400">R: {Math.round(activeCard.retrievability * 100)}% · Mastery: {activeCard.mastery_score}%</div>
              </div>
            </div>

            {/* Progressive Hints */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-amber-400">
                  <Lightbulb className="h-3.5 w-3.5" />
                  Progressive Hints ({revealedHints}/{activeCard.hints.length})
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={revealedHints >= activeCard.hints.length}
                    onClick={() => setRevealedHints((h) => h + 1)}
                    className="rounded-lg border border-amber-400/30 bg-amber-500/10 px-3 py-1 text-xs font-medium text-amber-300 transition hover:bg-amber-500/20 disabled:opacity-35"
                  >
                    Reveal Next Hint
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowSolution((s) => !s)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-400/30 bg-indigo-500/15 px-3 py-1 text-xs font-medium text-indigo-300 transition hover:bg-indigo-500/25"
                  >
                    {showSolution ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    <span>{showSolution ? "Hide Solution" : "Reveal Solution"}</span>
                  </button>
                </div>
              </div>

              {revealedHints > 0 && (
                <div className="space-y-1.5">
                  {activeCard.hints.slice(0, revealedHints).map((h, i) => (
                    <div key={i} className="rounded-xl border border-amber-400/20 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-100 light:text-amber-900">
                      <span className="mr-2 font-mono font-semibold opacity-75">H{i + 1}:</span>
                      {h}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Hidden Solution Box */}
            {showSolution && (
              <div className="space-y-3">
                <pre className="overflow-x-auto rounded-xl border border-[var(--glass-border)] bg-black/55 p-4 font-mono text-xs leading-relaxed text-emerald-200">
                  <code>{linkedProblem?.java_solution ?? "// No reference solution stored yet."}</code>
                </pre>
                <div className="rounded-xl border border-cyan-400/25 bg-cyan-500/10 p-3 text-xs text-cyan-200 light:text-cyan-900">
                  <Sparkles className="mr-1.5 inline h-3.5 w-3.5" />
                  <strong>Anti-Memorization Check:</strong> {activeCard.variation_prompt}
                </div>
              </div>
            )}

            {/* FSRS Rating Bar */}
            <div className="border-t border-[var(--glass-border)] pt-4">
              <div className="mb-2 flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                <span>Rate your recall quality (hints slightly dampen stability gains):</span>
                <button
                  type="button"
                  onClick={() => {
                    setSeconds(0);
                    setRevealedHints(0);
                    setShowSolution(false);
                  }}
                  className="inline-flex items-center gap-1 hover:text-[var(--text-primary)]"
                >
                  <RotateCcw className="h-3 w-3" /> Reset
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {(
                  [
                    { id: "again", label: "Again", days: preview?.again_days ?? 1, cls: "border-rose-400/35 bg-rose-500/15 text-rose-300 hover:bg-rose-500/25" },
                    { id: "hard", label: "Hard", days: preview?.hard_days ?? 3, cls: "border-amber-400/35 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25" },
                    { id: "good", label: "Good", days: preview?.good_days ?? 7, cls: "border-emerald-400/35 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25" },
                    { id: "easy", label: "Easy", days: preview?.easy_days ?? 14, cls: "border-cyan-400/35 bg-cyan-500/15 text-cyan-300 hover:bg-cyan-500/25" },
                  ] as const
                ).map((btn) => (
                  <button
                    key={btn.id}
                    type="button"
                    onClick={() => handleRate(btn.id)}
                    className={cn("rounded-xl border py-2.5 text-center transition", btn.cls)}
                  >
                    <div className="text-sm font-bold">{btn.label}</div>
                    <div className="font-mono text-[10px] opacity-80">in {btn.days}d</div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Queue Sidebar */}
      <div className="glass-panel flex flex-col gap-2.5 rounded-2xl p-4 xl:col-span-4">
        <div className="flex items-center gap-2 pb-1">
          <BrainCircuit className="h-4 w-4 text-indigo-400" />
          <h3 className="text-sm font-semibold">Recall Queue</h3>
        </div>
        {cards.map((card) => {
          const active = card.id === activeCard?.id;
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => setActiveId(card.id)}
              className={cn(
                "glass-subtle w-full rounded-xl p-3 text-left transition",
                active && "border-indigo-400/50 bg-indigo-500/15"
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-xs font-semibold">{card.title}</span>
                <span
                  className={cn(
                    "shrink-0 rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold",
                    card.overdue_days > 0
                      ? "bg-rose-500/20 text-rose-400"
                      : card.overdue_days === 0
                        ? "bg-amber-500/20 text-amber-400"
                        : "bg-emerald-500/15 text-emerald-400"
                  )}
                >
                  {card.overdue_days > 0
                    ? `${card.overdue_days}d late`
                    : card.overdue_days === 0
                      ? "Today"
                      : `in ${Math.abs(card.overdue_days)}d`}
                </span>
              </div>
              <div className="mt-1.5 flex items-center justify-between text-[10px] text-[var(--text-muted)]">
                <span>{card.pattern}</span>
                <span className="flex items-center gap-1 font-mono">
                  <Clock className="h-2.5 w-2.5" /> R {Math.round(card.retrievability * 100)}% · M {card.mastery_score}%
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
