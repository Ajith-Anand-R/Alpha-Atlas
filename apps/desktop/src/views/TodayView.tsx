import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Check,
  Code2,
  Flame,
  PanelRightClose,
  PanelRightOpen,
  Play,
  RefreshCw,
} from "lucide-react";
import { useMemo, useState } from "react";
import { LeetCodeActivity } from "../components/LeetCodeActivity";
import { ActivityHeatmap } from "../components/ActivityHeatmap";
import { ConceptVisualizer, resolveLesson } from "../components/ConceptVisualizer";
import { DifficultyDot, MeterBar } from "../components/SharedUI";
import type { StudySessionMode } from "../components/StudyMode";
import { TopicTimeline } from "../components/TopicTimeline";
import { cn, isTauriRuntime } from "../lib/api";
import { formatMath } from "../lib/format";
import {
  STUDY_MODES,
  type FocusTarget,
  type Problem,
  type RecallCard,
  type SnapshotPayload,
  type StudyMode,
  type ViewId,
} from "../types";

interface TodayViewProps {
  data: SnapshotPayload;
  onNavigate: (view: ViewId, target?: Omit<FocusTarget, "nonce">) => void;
  onToggleTask: (taskId: string) => void;
  onRegeneratePlan: () => void;
  onChangeMode: (mode: StudyMode, mins: number) => void;
  onStartStudy: (problemIds: string[], mode?: StudySessionMode) => void;
}

interface PracticeRow {
  key: string;
  taskId?: string;
  problem: Problem;
  completed: boolean;
  isTopicMatch: boolean;
  reason: string;
}

interface RecallRow {
  key: string;
  taskId?: string;
  card: RecallCard;
  problem?: Problem;
  completed: boolean;
}

export function TodayView({
  data,
  onNavigate,
  onToggleTask,
  onRegeneratePlan,
  onChangeMode,
  onStartStudy,
}: TodayViewProps) {
  const { state, analytics } = data;
  const { daily_plan, problems, recall_cards, dsa_nodes, settings, applications } = state;

  const defaultNode = useMemo(
    () =>
      dsa_nodes.find((n) => n.id === "two-pointers" && n.status !== "mastered") ??
      dsa_nodes.find((n) => n.status === "in_progress") ??
      dsa_nodes.find((n) => n.status === "ready") ??
      dsa_nodes[0],
    [dsa_nodes]
  );

  const [selectedNodeId, setSelectedNodeId] = useState<string | undefined>(defaultNode?.id);
  const [railOpen, setRailOpen] = useState(true);

  const activeNode = useMemo(
    () => dsa_nodes.find((n) => n.id === selectedNodeId) ?? defaultNode ?? dsa_nodes[0],
    [dsa_nodes, selectedNodeId, defaultNode]
  );

  const activeNodeIdx = Math.max(0, dsa_nodes.findIndex((n) => n.id === activeNode?.id));
  const chapterLabel = `Chapter ${String(activeNodeIdx + 1).padStart(2, "0")}`;
  const lesson = useMemo(() => resolveLesson(activeNode?.id), [activeNode?.id]);

  const tasks = useMemo(() => [...daily_plan].sort((a, b) => a.order - b.order), [daily_plan]);
  const taskByCardId = useMemo(() => {
    const map = new Map<string, (typeof tasks)[number]>();
    for (const t of tasks) {
      if (t.kind === "recall" && t.id.startsWith("task-recall-")) {
        map.set(t.id.slice("task-recall-".length), t);
      }
    }
    return map;
  }, [tasks]);

  // Single authoritative source of truth for Recall Queue (overdue & due today)
  const dueRecallCards = useMemo(
    () => [...recall_cards].filter((c) => c.overdue_days >= 0).sort((a, b) => b.overdue_days - a.overdue_days),
    [recall_cards]
  );
  const overdueCount = useMemo(
    () => recall_cards.filter((c) => c.overdue_days > 0).length,
    [recall_cards]
  );
  const dueTodayCount = dueRecallCards.length - overdueCount;

  const recallRows = useMemo<RecallRow[]>(() => {
    const seen = new Set<string>();
    const out: RecallRow[] = [];
    for (const card of dueRecallCards) {
      if (seen.has(card.problem_id)) continue;
      seen.add(card.problem_id);
      const t = taskByCardId.get(card.id);
      out.push({
        key: `rec-${card.id}`,
        taskId: t?.id,
        card,
        problem: problems.find((p) => p.id === card.problem_id),
        completed: Boolean(t?.completed),
      });
    }
    return out;
  }, [dueRecallCards, taskByCardId, problems]);

  const recallProblemIds = useMemo(
    () => new Set(recallRows.map((r) => r.card.problem_id)),
    [recallRows]
  );

  // Deduplicated Today's Practice rows prioritized to the active chapter
  const practiceRows = useMemo<PracticeRow[]>(() => {
    const rows: PracticeRow[] = [];
    const seen = new Set<string>(recallProblemIds);
    const activeProbSet = new Set(activeNode?.problem_ids ?? []);

    for (const pid of activeNode?.problem_ids ?? []) {
      if (seen.has(pid)) continue;
      const prob = problems.find((p) => p.id === pid);
      if (!prob) continue;
      seen.add(pid);
      const planned = tasks.find((t) => t.kind === "practice" && t.id === `task-prob-${pid}`);
      rows.push({
        key: `topic-${pid}`,
        taskId: planned?.id,
        problem: prob,
        completed: planned ? planned.completed : prob.status === "solved",
        isTopicMatch: true,
        reason: `Core ${activeNode?.title ?? "chapter"} problem`,
      });
    }

    for (const t of tasks) {
      if (t.kind !== "practice" || !t.id.startsWith("task-prob-")) continue;
      const pid = t.id.slice("task-prob-".length);
      if (seen.has(pid)) continue;
      const prob = problems.find((p) => p.id === pid);
      if (!prob) continue;
      seen.add(pid);
      const match = activeProbSet.has(pid);
      rows.push({
        key: `plan-${t.id}`,
        taskId: t.id,
        problem: prob,
        completed: t.completed,
        isTopicMatch: match,
        reason: t.reason || (match ? `Part of ${activeNode?.title}` : "Mixed practice from daily plan"),
      });
    }

    if (rows.length < 3) {
      const kw = (activeNode?.title ?? "").toLowerCase().split(/[\s&]+/).filter((w) => w.length > 2);
      for (const prob of problems) {
        if (rows.length >= 4 || seen.has(prob.id)) continue;
        const hitsTopic = prob.topics.some((tp) => kw.some((k) => tp.toLowerCase().includes(k)));
        if (!hitsTopic && rows.length >= 2) continue;
        seen.add(prob.id);
        rows.push({
          key: `extra-${prob.id}`,
          problem: prob,
          completed: prob.status === "solved",
          isTopicMatch: hitsTopic,
          reason: hitsTopic ? `Matches ${activeNode?.title ?? "chapter"}` : "Recommended reinforcement",
        });
      }
    }

    return rows;
  }, [activeNode, problems, tasks, recallProblemIds]);

  const otherTasks = useMemo(
    () => tasks.filter((t) => t.kind === "fundamentals" || t.kind === "placement"),
    [tasks]
  );

  const practiceDone = practiceRows.filter((r) => r.completed).length;
  const recallDone = recallRows.filter((r) => r.completed).length;
  const totalPlannedMins = tasks.reduce((a, t) => a + t.duration_min, 0);

  const sessionQueue = useMemo(() => {
    const out: string[] = [];
    const seen = new Set<string>();
    const push = (id?: string) => {
      if (id && !seen.has(id)) { seen.add(id); out.push(id); }
    };
    for (const r of practiceRows) push(r.problem.id);
    for (const r of recallRows) push(r.card.problem_id);
    return out.length ? out : problems.slice(0, 3).map((p) => p.id);
  }, [practiceRows, recallRows, problems]);

  const diffStats = useMemo(() => {
    const calc = (d: Problem["difficulty"]) => {
      const list = problems.filter((p) => p.difficulty === d);
      const solved = list.filter((p) => p.status === "solved").length;
      return { total: list.length, solved, pct: list.length ? Math.round((solved / list.length) * 100) : 0 };
    };
    return { easy: calc("easy"), medium: calc("medium"), hard: calc("hard") };
  }, [problems]);

  const solvedTotalPct =
    analytics.total_problems > 0
      ? Math.round((analytics.unique_solved / analytics.total_problems) * 100)
      : 0;
  const remainingTotal = Math.max(0, analytics.total_problems - analytics.unique_solved);

  const nextNode = useMemo(() => {
    const after = dsa_nodes.slice(activeNodeIdx + 1).find((n) => n.status !== "mastered");
    return after ?? dsa_nodes.find((n) => n.id !== activeNode?.id && n.status !== "mastered") ?? null;
  }, [dsa_nodes, activeNodeIdx, activeNode?.id]);

  const urgentDeadline = useMemo(() => {
    const now = new Date();
    return (
      applications
        .filter((a) => a.deadline && a.stage !== "rejected")
        .map((a) => {
          const diff = Math.ceil((new Date(`${a.deadline}T23:59:59`).getTime() - now.getTime()) / 86400000);
          return { app: a, days: diff };
        })
        .filter((x) => x.days >= 0 && x.days <= 4)
        .sort((a, b) => a.days - b.days)[0] ?? null
    );
  }, [applications]);

  const dateLabel = useMemo(
    () =>
      new Intl.DateTimeFormat("en-IN", {
        weekday: "short",
        day: "numeric",
        month: "short",
      }).format(new Date()),
    []
  );

  return (
    <div className="mx-auto w-full max-w-[1640px] px-4 py-3.5 sm:px-6 sm:py-4 lg:px-8">
      <div
        className={cn(
          "grid grid-cols-1 gap-5",
          railOpen && "lg:grid-cols-[minmax(0,1fr)_304px] xl:grid-cols-[minmax(0,1fr)_336px]"
        )}
      >
        {/* =====================================================================
            LEFT PRIMARY LEARNING WORKSPACE
           ===================================================================== */}
        <div className="min-w-0 space-y-4">
          {/* Editorial Learning Header (no oversized banner, clear separation) */}
          <header className="flex flex-col gap-2.5">
            {/* Eyebrow row */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-[12.5px]">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[12px] font-semibold" style={{ color: "var(--accent)" }}>
                  {chapterLabel}
                </span>
                <span className="text-[var(--text-muted)]">·</span>
                <span className="text-[var(--text-secondary)]">{dateLabel}</span>
                <span className="text-[var(--text-muted)]">·</span>
                <span
                  className="num inline-flex items-center gap-1 font-medium"
                  style={{ color: settings.streak_days > 0 ? "var(--accent)" : "var(--text-muted)" }}
                >
                  <Flame className="h-3.5 w-3.5" />
                  {settings.streak_days}d streak
                </span>
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={settings.study_mode}
                  onChange={(e) => {
                    const m = STUDY_MODES.find((x) => x.id === e.target.value);
                    if (m) onChangeMode(m.id, m.mins);
                  }}
                  aria-label="Study budget mode"
                  className="input-field h-7 px-2 text-[12px]"
                >
                  {STUDY_MODES.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label} · {m.mins}m
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={onRegeneratePlan}
                  title="Refresh daily plan"
                  aria-label="Refresh daily plan"
                  className="btn-ghost h-7 w-7 p-0"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setRailOpen((v) => !v)}
                  title={railOpen ? "Expand workspace" : "Show learning rail"}
                  aria-label={railOpen ? "Collapse right panel" : "Expand right panel"}
                  className="btn-ghost hidden h-7 w-7 p-0 lg:inline-flex"
                >
                  {railOpen ? <PanelRightClose className="h-4 w-4" /> : <PanelRightOpen className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {/* Title + Pattern Subtitle cleanly stacked, Actions aligned right */}
            <div className="flex flex-col justify-between gap-3 md:flex-row md:items-end">
              <div className="min-w-0 max-w-2xl">
                <h1 className="text-[28px] font-semibold leading-[1.15] tracking-[-0.03em] text-[var(--text-primary)] sm:text-[32px]">
                  {activeNode?.title ?? "Focus Session"}
                </h1>
                <p className="mt-1 text-[14.5px] leading-snug text-[var(--text-secondary)]">
                  {lesson.pattern} — {formatMath(activeNode?.theory ?? lesson.summary)}
                </p>
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onStartStudy(sessionQueue, "practice")}
                  className="btn-primary h-9 px-4"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>Continue Learning</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onStartStudy(
                      practiceRows.length ? practiceRows.map((r) => r.problem.id) : sessionQueue,
                      "timed"
                    )
                  }
                  className="btn-secondary h-9 px-3.5"
                >
                  Timed Practice
                </button>
                {activeNode && (
                  <button
                    type="button"
                    onClick={() => onNavigate("roadmap", { view: "roadmap", entityId: activeNode.id })}
                    className="btn-ghost h-9 px-2.5"
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Chapter</span>
                  </button>
                )}
              </div>
            </div>

            {/* Compact Single-Line Meta Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-[12.5px] text-[var(--text-muted)]">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <span className="num">
                  Practice <strong className="font-mono text-[var(--text-primary)]">{practiceDone}/{practiceRows.length}</strong>
                </span>
                <span className="num">
                  Revision{" "}
                  <strong
                    className="font-mono"
                    style={{ color: recallRows.length > recallDone ? "var(--recall)" : "var(--success)" }}
                  >
                    {recallDone}/{recallRows.length}
                  </strong>
                </span>
                <span className="num">
                  Planned <strong className="font-mono text-[var(--text-primary)]">{totalPlannedMins}</strong> / {settings.daily_target_minutes}m
                </span>
              </div>

              {urgentDeadline && (
                <button
                  type="button"
                  onClick={() => onNavigate("board", { view: "board", entityId: urgentDeadline.app.id })}
                  className="inline-flex items-center gap-1.5 text-[12px] font-medium transition hover:underline"
                  style={{ color: "var(--warning)" }}
                >
                  <span>
                    {urgentDeadline.app.company} deadline ({urgentDeadline.days === 0 ? "today" : `${urgentDeadline.days}d`})
                  </span>
                  <ArrowUpRight className="h-3 w-3" />
                </button>
              )}
            </div>
          </header>

          {/* Signature Interactive Algorithm Visualizer */}
          <ConceptVisualizer
            lesson={lesson}
            onOpenCode={() => onNavigate("java")}
          />

          {/* Today's Practice — Clean Editorial Table */}
          <section className="surface-tonal overflow-hidden rounded-[var(--radius-lg)]">
            <div
              className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5"
              style={{ borderBottom: "1px solid var(--border-hairline)" }}
            >
              <div className="flex items-baseline gap-2.5">
                <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
                  Today&apos;s Practice
                </h2>
                <span className="num font-mono text-[12px] text-[var(--text-muted)]">
                  {practiceDone}/{practiceRows.length}
                </span>
              </div>
              <button
                type="button"
                onClick={() => onNavigate("problems")}
                className="text-[12.5px] font-medium text-[var(--text-secondary)] transition hover:text-[var(--info)]"
              >
                Full DSA sheet →
              </button>
            </div>

            {practiceRows.length === 0 ? (
              <div className="p-6 text-center text-[13.5px] text-[var(--text-muted)]">
                No practice problems queued for this topic yet.
              </div>
            ) : (
              <>
                <div
                  className="hidden grid-cols-[36px_52px_minmax(0,1fr)_92px_84px_76px] items-center gap-3 px-4 py-2 text-[11.5px] font-medium text-[var(--text-muted)] sm:px-5 md:grid"
                  style={{ background: "var(--bg-secondary)" }}
                >
                  <span aria-hidden="true" />
                  <span>ID</span>
                  <span>Problem</span>
                  <span>Difficulty</span>
                  <span>Scope</span>
                  <span className="text-right">Action</span>
                </div>

                <div className="divide-y" style={{ borderColor: "var(--border-hairline)" }}>
                  {practiceRows.map((row) => {
                    const p = row.problem;
                    return (
                      <div
                        key={row.key}
                        className={cn(
                          "row-interactive group flex min-h-[52px] items-center gap-3 px-4 py-2.5 sm:px-5 md:grid md:grid-cols-[36px_52px_minmax(0,1fr)_92px_84px_76px]",
                          row.completed && "opacity-65"
                        )}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            row.taskId
                              ? onToggleTask(row.taskId)
                              : onNavigate("problems", { view: "problems", entityId: p.id })
                          }
                          aria-label={row.completed ? `Mark ${p.title} incomplete` : `Mark ${p.title} complete`}
                          className={cn(
                            "flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border transition",
                            row.completed
                              ? "border-[var(--success)] bg-[var(--success)]"
                              : "border-[var(--border-strong)] hover:border-[var(--accent)]"
                          )}
                          style={{ color: row.completed ? "var(--text-inverse)" : undefined }}
                        >
                          {row.completed && <Check className="h-3 w-3 stroke-[3]" />}
                        </button>

                        <span className="num hidden font-mono text-[12.5px] text-[var(--text-muted)] md:block">
                          {p.leetcode_num}
                        </span>

                        <div className="min-w-0 flex-1">
                          <button
                            type="button"
                            onClick={() => onStartStudy([p.id, ...sessionQueue.filter((id) => id !== p.id)], "practice")}
                            className="block max-w-full truncate text-left text-[14.5px] font-medium text-[var(--text-primary)] transition-colors group-hover:text-[var(--accent)]"
                          >
                            <span className="num mr-1.5 font-mono text-[12px] text-[var(--text-muted)] md:hidden">
                              {p.leetcode_num}.
                            </span>
                            <span className={cn(row.completed && "line-through")}>{p.title}</span>
                          </button>
                          <div className="truncate text-[12px] text-[var(--text-muted)]">
                            {formatMath(row.reason)}
                          </div>
                        </div>

                        <div className="hidden md:block">
                          <DifficultyDot difficulty={p.difficulty} />
                        </div>

                        <div className="hidden md:block">
                          <span
                            className="text-[12px] font-medium"
                            style={{ color: row.isTopicMatch ? "var(--info)" : "var(--text-muted)" }}
                          >
                            {row.isTopicMatch ? "Current" : "Mixed"}
                          </span>
                        </div>

                        <div className="flex shrink-0 items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => onStartStudy([p.id], "practice")}
                            title="Solve in Study Mode"
                            aria-label={`Practice ${p.title}`}
                            className="btn-ghost h-8 w-8 p-0 text-[var(--text-muted)] hover:text-[var(--accent)]"
                          >
                            <Code2 className="h-4 w-4" />
                          </button>
                          {p.url && (
                            <a
                              href={p.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Open on LeetCode"
                              aria-label={`Open ${p.title} on LeetCode`}
                              className="btn-ghost h-8 w-8 p-0 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                            >
                              <ArrowUpRight className="h-4 w-4" />
                            </a>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </section>

          {/* Revision · Active Recall Queue */}
          <section className="surface-tonal overflow-hidden rounded-[var(--radius-lg)]">
            <div
              className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5"
              style={{ borderBottom: "1px solid var(--border-hairline)" }}
            >
              <div className="flex items-baseline gap-2.5">
                <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
                  Active Recall
                </h2>
                <span className="num font-mono text-[12px] text-[var(--text-muted)]">
                  {recallDone}/{recallRows.length}
                </span>
              </div>
              <button
                type="button"
                onClick={() => onNavigate("recall")}
                className="text-[12.5px] font-medium text-[var(--text-secondary)] transition hover:text-[var(--recall)]"
              >
                Open queue →
              </button>
            </div>

            {recallRows.length === 0 ? (
              <div className="p-5 text-[13.5px] text-[var(--text-muted)]">
                No recall cards are overdue or due today.
              </div>
            ) : (
              <div className="divide-y" style={{ borderColor: "var(--border-hairline)" }}>
                {recallRows.map((row) => {
                  const { card, problem } = row;
                  return (
                    <div
                      key={row.key}
                      className={cn(
                        "row-interactive group flex min-h-[52px] items-center gap-3 px-4 py-2.5 sm:px-5",
                        row.completed && "opacity-65"
                      )}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          row.taskId ? onToggleTask(row.taskId) : onNavigate("recall")
                        }
                        aria-label={row.completed ? "Mark incomplete" : "Mark complete"}
                        className={cn(
                          "flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border transition",
                          row.completed
                            ? "border-[var(--success)] bg-[var(--success)]"
                            : "border-[var(--border-strong)] hover:border-[var(--recall)]"
                        )}
                        style={{ color: row.completed ? "var(--text-inverse)" : undefined }}
                      >
                        {row.completed && <Check className="h-3 w-3 stroke-[3]" />}
                      </button>

                      <span className="num hidden w-11 shrink-0 font-mono text-[12.5px] text-[var(--text-muted)] sm:block">
                        {problem ? problem.leetcode_num : "RC"}
                      </span>

                      <div className="min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() =>
                            problem ? onStartStudy([problem.id], "blind") : onNavigate("recall")
                          }
                          className="block max-w-full truncate text-left text-[14.5px] font-medium text-[var(--text-primary)] transition-colors group-hover:text-[var(--recall)]"
                        >
                          {card.title}
                        </button>
                        <div className="truncate text-[12px] text-[var(--text-muted)]">
                          {card.pattern} · {card.interval_days}d interval
                        </div>
                      </div>

                      <div className="hidden shrink-0 sm:block">
                        <DifficultyDot difficulty={card.difficulty} />
                      </div>

                      <span
                        className="num shrink-0 font-mono text-[11.5px] font-medium"
                        style={{ color: card.overdue_days > 0 ? "var(--danger)" : "var(--recall)" }}
                      >
                        {card.overdue_days > 0 ? `${card.overdue_days}d late` : "Due today"}
                      </span>

                      <button
                        type="button"
                        onClick={() =>
                          problem ? onStartStudy([problem.id], "blind") : onNavigate("recall")
                        }
                        className="btn-secondary hidden h-8 w-[70px] shrink-0 text-[12px] sm:inline-flex"
                      >
                        Recall
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* CS & Interview tasks */}
          {otherTasks.length > 0 && (
            <section className="surface-tonal overflow-hidden rounded-[var(--radius-lg)]">
              <div
                className="flex items-center justify-between px-4 py-3 sm:px-5"
                style={{ borderBottom: "1px solid var(--border-hairline)" }}
              >
                <span className="text-[14px] font-semibold text-[var(--text-primary)]">
                  Java, CS &amp; Interview Prep
                </span>
                <span className="num font-mono text-[12px] text-[var(--text-muted)]">
                  {otherTasks.filter((t) => t.completed).length}/{otherTasks.length}
                </span>
              </div>
              <div className="divide-y" style={{ borderColor: "var(--border-hairline)" }}>
                {otherTasks.map((t) => (
                  <div key={t.id} className={cn("row-interactive flex items-center gap-3 px-4 py-2.5 sm:px-5", t.completed && "opacity-65")}>
                    <button
                      type="button"
                      onClick={() => onToggleTask(t.id)}
                      aria-label={t.completed ? "Mark incomplete" : "Mark complete"}
                      className={cn(
                        "flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border",
                        t.completed
                          ? "border-[var(--success)] bg-[var(--success)]"
                          : "border-[var(--border-strong)]"
                      )}
                      style={{ color: t.completed ? "var(--text-inverse)" : undefined }}
                    >
                      {t.completed && <Check className="h-3 w-3 stroke-[3]" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate(t.target_view)}
                      className="min-w-0 flex-1 truncate text-left text-[14px] font-medium text-[var(--text-primary)]"
                    >
                      {t.title}
                    </button>
                    <span className="num font-mono text-[12px] text-[var(--text-muted)]">{t.duration_min}m</span>
                    <ArrowUpRight className="h-4 w-4 text-[var(--text-muted)]" />
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>

        {/* =====================================================================
            RIGHT CONTEXTUAL LEARNING RAIL (collapsible)
           ===================================================================== */}
        {railOpen && (
          <aside className="space-y-4">
            {/* Overall DSA Progress */}
            <section className="surface-tonal rounded-[var(--radius-lg)] p-4">
              <div className="flex items-center justify-between">
                <h2 className="text-[12.5px] font-semibold text-[var(--text-secondary)]">
                  DSA Progress
                </h2>
                <span className="num font-mono text-[12px] font-semibold" style={{ color: "var(--accent)" }}>
                  {solvedTotalPct}%
                </span>
              </div>

              <div className="mt-2 flex items-baseline justify-between">
                <span className="num font-mono text-[26px] font-semibold tracking-tight text-[var(--text-primary)]">
                  {analytics.unique_solved}
                  <span className="text-[15px] font-normal text-[var(--text-muted)]">
                    {" "}/ {analytics.total_problems}
                  </span>
                </span>
                <span className="num text-[12px] text-[var(--text-muted)]">
                  {remainingTotal} left
                </span>
              </div>

              <div className="mt-2.5">
                <MeterBar value={solvedTotalPct} tone="accent" height={5} />
              </div>

              <div className="mt-4 space-y-2.5 pt-3.5 text-[12.5px]" style={{ borderTop: "1px solid var(--border-hairline)" }}>
                {[
                  { label: "Easy", s: diffStats.easy, tone: "success" as const, color: "var(--success)" },
                  { label: "Medium", s: diffStats.medium, tone: "warning" as const, color: "var(--warning)" },
                  { label: "Hard", s: diffStats.hard, tone: "danger" as const, color: "var(--danger)" },
                ].map((d) => (
                  <div key={d.label} className="space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-medium" style={{ color: d.color }}>{d.label}</span>
                      <span className="num font-mono text-[12px] text-[var(--text-secondary)]">
                        {d.s.solved}/{d.s.total}
                      </span>
                    </div>
                    <MeterBar value={d.s.pct} tone={d.tone} height={3} />
                  </div>
                ))}
              </div>
            </section>

            {/* Learning Path Progression Timeline */}
            <section className="surface-tonal rounded-[var(--radius-lg)] p-4">
              <div className="mb-2.5 flex items-center justify-between">
                <h2 className="text-[12.5px] font-semibold text-[var(--text-secondary)]">
                  Learning Path
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate("roadmap")}
                  className="text-[12px] font-medium text-[var(--text-muted)] transition hover:text-[var(--info)]"
                >
                  Full map
                </button>
              </div>
              <TopicTimeline
                nodes={dsa_nodes}
                activeId={activeNode?.id ?? ""}
                onSelect={(id) => setSelectedNodeId(id)}
              />
            </section>

            {/* Activity Heatmap */}
            <section className="surface-tonal rounded-[var(--radius-lg)] p-4">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-[12.5px] font-semibold text-[var(--text-secondary)]">
                  Activity
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate("analytics")}
                  className="text-[12px] font-medium text-[var(--text-muted)] transition hover:text-[var(--info)]"
                >
                  Insights
                </button>
              </div>
              <ActivityHeatmap
                weekly={analytics.weekly_activity}
                streakDays={settings.streak_days}
                isPreview={!isTauriRuntime()}
              />
              {isTauriRuntime() && <LeetCodeActivity />}
            </section>

            {/* Revision Queue Summary */}
            <section className="surface-tonal rounded-[var(--radius-lg)] p-4">
              <h2 className="mb-3 text-[12.5px] font-semibold text-[var(--text-secondary)]">
                Revision Queue
              </h2>

              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-[var(--radius-sm)] py-2" style={{ background: "var(--bg-secondary)" }}>
                  <div
                    className="num font-mono text-[17px] font-semibold"
                    style={{ color: overdueCount > 0 ? "var(--danger)" : "var(--text-primary)" }}
                  >
                    {overdueCount}
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">Overdue</div>
                </div>
                <div className="rounded-[var(--radius-sm)] py-2" style={{ background: "var(--bg-secondary)" }}>
                  <div
                    className="num font-mono text-[17px] font-semibold"
                    style={{ color: dueTodayCount > 0 ? "var(--recall)" : "var(--text-primary)" }}
                  >
                    {dueTodayCount}
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">Due today</div>
                </div>
                <div className="rounded-[var(--radius-sm)] py-2" style={{ background: "var(--bg-secondary)" }}>
                  <div className="num font-mono text-[17px] font-semibold text-[var(--text-primary)]">
                    {recall_cards.length}
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">Tracked</div>
                </div>
              </div>

              <button
                type="button"
                onClick={() =>
                  recallRows.length > 0 && recallRows[0].problem
                    ? onStartStudy(
                        recallRows.map((r) => r.problem?.id).filter((x): x is string => Boolean(x)),
                        "blind"
                      )
                    : onNavigate("recall")
                }
                className="btn-secondary mt-3 h-8 w-full text-[12.5px]"
              >
                {recallRows.length > 0 ? "Start Revision Session" : "Browse Recall Deck"}
              </button>
            </section>

            {/* Next Up */}
            {nextNode && (
              <section className="surface-tonal rounded-[var(--radius-lg)] p-4">
                <div className="text-[11.5px] font-medium text-[var(--text-muted)]">
                  Up next
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedNodeId(nextNode.id)}
                  className="group mt-1 flex w-full items-center justify-between gap-2 text-left"
                >
                  <div className="min-w-0">
                    <div className="truncate text-[14px] font-semibold text-[var(--text-primary)] transition-colors group-hover:text-[var(--accent)]">
                      {nextNode.title}
                    </div>
                    <div className="truncate text-[12px] text-[var(--text-muted)]">
                      {nextNode.subtitle}
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--accent)]" />
                </button>
              </section>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}
