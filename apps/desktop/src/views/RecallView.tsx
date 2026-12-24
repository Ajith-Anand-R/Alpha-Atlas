import {
  CheckCircle2,
  Eye,
  EyeOff,
  Lightbulb,
  Plus,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { DifficultyDot, EmptyState, LayerTag, SectionLabel } from "../components/SharedUI";
import { api, cn } from "../lib/api";
import type {
  FocusTarget,
  IntervalPreview,
  RecallRating,
  SnapshotPayload,
  ViewId,
} from "../types";

interface RecallViewProps {
  data: SnapshotPayload;
  isMobile: boolean;
  onSubmitReview: (cardId: string, rating: RecallRating, hintsUsed: number) => Promise<void>;
  onAddCard: (problemId: string, pattern: string) => Promise<void>;
  onDeleteCard: (cardId: string) => Promise<void>;
  onNavigate: (view: ViewId, target?: Omit<FocusTarget, "nonce">) => void;
}

type QueueTab = "due" | "overdue" | "upcoming" | "weak" | "all";

const RATING_INFO: Record<RecallRating, { label: string; key: string; desc: string; color: string }> = {
  again: { label: "Again", key: "1", desc: "Couldn't recall invariant", color: "var(--danger)" },
  hard: { label: "Hard", key: "2", desc: "Solved with effort / hints", color: "var(--warning)" },
  good: { label: "Good", key: "3", desc: "Clean independent recall", color: "var(--success)" },
  easy: { label: "Easy", key: "4", desc: "Instant optimal recall", color: "var(--accent)" },
};

export function RecallView({
  data,
  isMobile,
  onSubmitReview,
  onAddCard,
  onDeleteCard,
  onNavigate,
}: RecallViewProps) {
  const [tab, setTab] = useState<QueueTab>("due");
  const [activeId, setActiveId] = useState("");
  const [revealedHints, setRevealedHints] = useState(0);
  const [showSolution, setShowSolution] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [timerRunning, setTimerRunning] = useState(true);
  const [preview, setPreview] = useState<IntervalPreview | null>(null);
  const [lastFeedback, setLastFeedback] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [selectedProbId, setSelectedProbId] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const allSorted = useMemo(
    () => [...data.state.recall_cards].sort((a, b) => b.overdue_days - a.overdue_days),
    [data.state.recall_cards]
  );

  const counts = useMemo(
    () => ({
      due: allSorted.filter((c) => c.overdue_days >= 0).length,
      overdue: allSorted.filter((c) => c.overdue_days > 0).length,
      upcoming: allSorted.filter((c) => c.overdue_days < 0).length,
      weak: allSorted.filter((c) => c.retrievability < 0.78 || c.lapses > 0).length,
      all: allSorted.length,
    }),
    [allSorted]
  );

  const cards = useMemo(() => {
    switch (tab) {
      case "due": return allSorted.filter((c) => c.overdue_days >= 0);
      case "overdue": return allSorted.filter((c) => c.overdue_days > 0);
      case "upcoming": return allSorted.filter((c) => c.overdue_days < 0);
      case "weak": return allSorted.filter((c) => c.retrievability < 0.78 || c.lapses > 0);
      default: return allSorted;
    }
  }, [allSorted, tab]);

  const activeCard = cards.find((c) => c.id === activeId) ?? cards[0] ?? null;
  const linkedProblem = activeCard
    ? data.state.problems.find((p) => p.id === activeCard.problem_id) ?? null
    : null;
  const availableProblems = data.state.problems.filter(
    (p) => !data.state.recall_cards.some((c) => c.problem_id === p.id)
  );

  useEffect(() => {
    if (!timerRunning || !activeCard) return;
    const t = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [timerRunning, activeCard?.id]);

  useEffect(() => {
    if (!activeCard) return;
    setRevealedHints(0);
    setShowSolution(false);
    setSeconds(0);
    api.getRecallPreview(activeCard.id).then(setPreview).catch(() => setPreview(null));
  }, [activeCard?.id]);

  const fmtTime = `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;

  const intervalFor = (r: RecallRating) => {
    if (!preview) return r === "again" ? 1 : r === "hard" ? 3 : r === "good" ? 7 : 14;
    return r === "again" ? preview.again_days : r === "hard" ? preview.hard_days : r === "good" ? preview.good_days : preview.easy_days;
  };

  const handleRate = async (rating: RecallRating) => {
    if (!activeCard) return;
    const currentId = activeCard.id;
    const title = activeCard.title;
    const days = intervalFor(rating);
    const nextCandidate = cards.find((c) => c.id !== currentId);
    await onSubmitReview(currentId, rating, revealedHints);
    setLastFeedback(`"${title}" rated ${RATING_INFO[rating].label} — next review in ${days}d.`);
    setRevealedHints(0);
    setShowSolution(false);
    setSeconds(0);
    if (nextCandidate) setActiveId(nextCandidate.id);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ["input", "textarea", "select"].includes(target.tagName.toLowerCase())) return;
      if (!activeCard) return;
      if (e.code === "Space") { e.preventDefault(); setShowSolution((s) => !s); }
      else if (e.key.toLowerCase() === "h") setRevealedHints((h) => Math.min(activeCard.hints.length, h + 1));
      else if (e.key === "1") void handleRate("again");
      else if (e.key === "2") void handleRate("hard");
      else if (e.key === "3") void handleRate("good");
      else if (e.key === "4") void handleRate("easy");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activeCard?.id, revealedHints, cards, preview]);

  return (
    <div className="flex h-full min-h-0 flex-col lg:flex-row">
      {/* Focused Revision Canvas */}
      <div className="min-w-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-[740px] px-4 py-5 sm:px-6">
          <div className="divider-b flex flex-wrap items-center justify-between gap-2 pb-3">
            <div>
              <h1 className="text-[18px] font-semibold tracking-tight">Adaptive Recall</h1>
              <p className="num text-[12px] text-[var(--text-muted)]">
                {counts.due} due · {data.analytics.avg_retention_pct}% avg retention
              </p>
            </div>
            <div className="flex items-center gap-2">
              {activeCard && (
                <button
                  type="button"
                  onClick={() => setTimerRunning((v) => !v)}
                  className="btn-secondary num h-8 px-2.5 font-mono text-[12px]"
                >
                  {fmtTime} · {timerRunning ? "Pause" : "Resume"}
                </button>
              )}
              <button type="button" onClick={() => setShowAdd((v) => !v)} className="btn-secondary h-8 px-2.5">
                <Plus className="h-3.5 w-3.5" /> Add
              </button>
            </div>
          </div>

          {/* Queue Filter Tabs */}
          <div className="no-scrollbar divider-b flex items-center gap-1 overflow-x-auto py-2">
            {(
              [
                { id: "due", label: "Due", count: counts.due },
                { id: "overdue", label: "Overdue", count: counts.overdue },
                { id: "weak", label: "Weak", count: counts.weak },
                { id: "upcoming", label: "Upcoming", count: counts.upcoming },
                { id: "all", label: "All", count: counts.all },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={cn(
                  "num shrink-0 rounded-md px-2.5 py-1 text-[12px] font-medium transition",
                  tab === t.id
                    ? "bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                    : "text-[var(--text-muted)] hover:text-[var(--text-secondary)]"
                )}
              >
                {t.label} <span className="ml-0.5 font-mono text-[11px] opacity-70">{t.count}</span>
              </button>
            ))}
          </div>

          {showAdd && (
            <div className="divider-b flex flex-wrap items-center gap-2 py-3">
              <select value={selectedProbId} onChange={(e) => setSelectedProbId(e.target.value)} className="input-field h-8 min-w-[200px] flex-1 px-2">
                <option value="">Choose problem to add…</option>
                {availableProblems.map((p) => <option key={p.id} value={p.id}>#{p.leetcode_num} {p.title}</option>)}
              </select>
              <button
                type="button"
                disabled={!selectedProbId}
                onClick={async () => {
                  const p = availableProblems.find((x) => x.id === selectedProbId);
                  if (!p) return;
                  await onAddCard(p.id, p.topics[0] ?? "DSA");
                  setSelectedProbId("");
                  setShowAdd(false);
                }}
                className="btn-primary h-8 px-3"
              >
                Add card
              </button>
            </div>
          )}

          {lastFeedback && (
            <div className="mt-4 flex items-center justify-between rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-[12px] text-[var(--text-secondary)]">
              <span>{lastFeedback}</span>
              <button type="button" onClick={() => setLastFeedback(null)} className="text-[var(--text-muted)] hover:text-[var(--text-primary)]">×</button>
            </div>
          )}

          {/* Active Card Stage */}
          <div className="py-6">
            {!activeCard ? (
              <EmptyState
                icon={<CheckCircle2 className="h-4 w-4" style={{ color: "var(--success)" }} />}
                title={tab === "due" || tab === "overdue" ? "Queue cleared" : "No cards in this filter"}
                description="Every due card has been reviewed and Today's plan has been updated automatically."
                action={
                  tab !== "all" ? (
                    <button type="button" onClick={() => setTab("all")} className="btn-secondary h-8 px-3">
                      View all cards
                    </button>
                  ) : undefined
                }
              />
            ) : (
              <div className="space-y-6">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-[12px]">
                      <DifficultyDot difficulty={activeCard.difficulty} />
                      <span className="text-[var(--text-muted)]">·</span>
                      <span className="text-[var(--text-secondary)]">{activeCard.pattern}</span>
                      {activeCard.layers.map((l) => <LayerTag key={l} layer={l} />)}
                    </div>
                    <h2 className="mt-2 text-[22px] font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
                      {activeCard.title}
                    </h2>
                    <p className="mt-2 text-[14px] leading-relaxed text-[var(--text-secondary)]">
                      {linkedProblem?.prompt_summary ?? "Recall the core invariant, edge cases, and optimal Java complexity before revealing hints."}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(activeCard.id)}
                    title="Remove card"
                    className="btn-ghost h-8 w-8 shrink-0 p-0"
                    style={{ color: "var(--danger)" }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                {/* FSRS Memory State Strip */}
                <div className="num flex flex-wrap gap-6 border-y border-[var(--border-subtle)] py-2.5 font-mono text-[11.5px] text-[var(--text-muted)]">
                  <span>Difficulty <strong className="text-[var(--text-primary)]">{activeCard.fsrs_difficulty.toFixed(1)}</strong></span>
                  <span>Stability <strong className="text-[var(--text-primary)]">{activeCard.stability_days.toFixed(1)}d</strong></span>
                  <span>Retention <strong className="text-[var(--text-primary)]">{Math.round(activeCard.retrievability * 100)}%</strong></span>
                  <span>Mastery <strong className="text-[var(--text-primary)]">{activeCard.mastery_score}%</strong></span>
                </div>

                {/* Progressive Hints & Solution Controls */}
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={revealedHints >= activeCard.hints.length}
                      onClick={() => setRevealedHints((h) => h + 1)}
                      className="btn-secondary h-8 px-3"
                    >
                      <Lightbulb className="h-3.5 w-3.5" />
                      Hint ({revealedHints}/{activeCard.hints.length})
                      <kbd className="kbd ml-1 hidden sm:inline">H</kbd>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowSolution((s) => !s)}
                      className="btn-secondary h-8 px-3"
                    >
                      {showSolution ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      {showSolution ? "Hide solution" : "Reveal solution"}
                      <kbd className="kbd ml-1 hidden sm:inline">Space</kbd>
                    </button>
                    <button
                      type="button"
                      onClick={() => { setSeconds(0); setRevealedHints(0); setShowSolution(false); }}
                      className="btn-ghost h-8 px-2"
                      aria-label="Reset card state"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {revealedHints > 0 && (
                    <div className="space-y-1.5 border-l-2 pl-3" style={{ borderColor: "var(--warning)" }}>
                      {activeCard.hints.slice(0, revealedHints).map((h, i) => (
                        <p key={i} className="text-[13px] text-[var(--text-secondary)]">
                          <span className="num mr-2 font-mono text-[11px] text-[var(--text-muted)]">Hint {i + 1}</span>
                          {h}
                        </p>
                      ))}
                    </div>
                  )}

                  {showSolution && (
                    <div className="space-y-3 pt-1">
                      <pre className="code-surface overflow-x-auto rounded-md p-4 font-mono text-[12px] leading-relaxed">
                        <code>{linkedProblem?.java_solution ?? "// No saved solution."}</code>
                      </pre>
                      <div className="border-l-2 border-[var(--accent)] pl-3 text-[12.5px] text-[var(--text-secondary)]">
                        <span className="font-medium text-[var(--text-primary)]">Variation check: </span>
                        {activeCard.variation_prompt}
                      </div>
                      {linkedProblem && (
                        <button
                          type="button"
                          onClick={() => onNavigate("problems", { view: "problems", entityId: linkedProblem.id })}
                          className="text-[12px] text-[var(--accent)] hover:underline"
                        >
                          Open #{linkedProblem.leetcode_num} {linkedProblem.title} →
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Rating Controls with Coding-Specific Explanations */}
                <div className="divider-t pt-5">
                  <div className="mb-2.5 text-[11.5px] text-[var(--text-muted)]">
                    {revealedHints > 0
                      ? `Hints used (${revealedHints}) dampen stability gains so retention stays honest.`
                      : "How cleanly did you recall the approach?"}
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {(["again", "hard", "good", "easy"] as RecallRating[]).map((r) => {
                      const info = RATING_INFO[r];
                      const days = intervalFor(r);
                      return (
                        <button
                          key={r}
                          type="button"
                          onClick={() => void handleRate(r)}
                          className="surface-panel row-interactive flex min-h-[68px] flex-col items-start justify-between rounded-md p-3 text-left"
                        >
                          <div className="flex w-full items-center justify-between">
                            <span className="text-[13px] font-semibold" style={{ color: info.color }}>
                              {info.label}
                            </span>
                            <kbd className="kbd">{info.key}</kbd>
                          </div>
                          <div>
                            <div className="num font-mono text-[11.5px] text-[var(--text-primary)]">
                              in {days}d
                            </div>
                            <div className="text-[10.5px] leading-tight text-[var(--text-muted)]">
                              {info.desc}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Desktop Right Queue Rail */}
      {!isMobile && (
        <aside className="surface-app divider-l hidden w-[290px] shrink-0 overflow-y-auto px-3 py-4 lg:block">
          <SectionLabel right={<span className="num font-mono text-[11px] text-[var(--text-muted)]">{cards.length}</span>}>
            Queue
          </SectionLabel>
          <div className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
            {cards.map((card) => {
              const active = card.id === activeCard?.id;
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => setActiveId(card.id)}
                  className={cn(
                    "row-interactive w-full px-2 py-2.5 text-left transition",
                    active && "bg-[var(--bg-elevated)]"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-[12.5px] font-medium text-[var(--text-primary)]">{card.title}</span>
                    <span
                      className="num shrink-0 font-mono text-[10.5px]"
                      style={{ color: card.overdue_days > 0 ? "var(--danger)" : card.overdue_days === 0 ? "var(--warning)" : "var(--text-muted)" }}
                    >
                      {card.overdue_days > 0 ? `+${card.overdue_days}d` : card.overdue_days === 0 ? "Due" : `${Math.abs(card.overdue_days)}d`}
                    </span>
                  </div>
                  <div className="num mt-0.5 text-[11px] text-[var(--text-muted)]">
                    {card.pattern} · {Math.round(card.retrievability * 100)}% R
                  </div>
                </button>
              );
            })}
          </div>
        </aside>
      )}

      <ConfirmDialog
        open={confirmDeleteId !== null}
        onOpenChange={(o) => !o && setConfirmDeleteId(null)}
        title="Remove recall card?"
        description="Removes this card from spaced repetition and clears any matching task from Today's plan."
        confirmLabel="Remove"
        onConfirm={async () => {
          if (confirmDeleteId) await onDeleteCard(confirmDeleteId);
        }}
      />
    </div>
  );
}
