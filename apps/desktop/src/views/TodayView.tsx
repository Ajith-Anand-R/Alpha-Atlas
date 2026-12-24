import { ArrowUpRight, Check, Flame, Play, RefreshCw } from "lucide-react";
import { useMemo } from "react";
import { BlockProgress, DifficultyDot } from "../components/SharedUI";
import { cn } from "../lib/api";
import type { StudySessionMode } from "../components/StudyMode";
import {
  STUDY_MODES,
  type FocusTarget,
  type Problem,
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

  const tasks = useMemo(() => [...daily_plan].sort((a, b) => a.order - b.order), [daily_plan]);
  const recallTasks = tasks.filter((t) => t.kind === "recall");
  const practiceTasks = tasks.filter((t) => t.kind === "practice");
  const placementTasks = tasks.filter((t) => t.kind === "placement");
  const csTasks = tasks.filter((t) => t.kind === "fundamentals");

  // Deduplicate problem IDs across the ordered session queue for immersive Study Mode.
  const sessionProblemIds = useMemo(() => {
    const ids: string[] = [];
    const seen = new Set<string>();
    const push = (id: string | undefined) => {
      if (id && !seen.has(id)) { seen.add(id); ids.push(id); }
    };
    for (const t of recallTasks) {
      if (t.id.startsWith("task-recall-")) {
        const cid = t.id.slice("task-recall-".length);
        push(recall_cards.find((c) => c.id === cid)?.problem_id);
      }
    }
    for (const t of practiceTasks) {
      if (t.id.startsWith("task-prob-")) {
        push(t.id.slice("task-prob-".length));
      }
    }
    return ids.length ? ids : problems.slice(0, 3).map((p) => p.id);
  }, [recallTasks, practiceTasks, recall_cards, problems]);

  const activeTopic = useMemo(
    () =>
      dsa_nodes.find((n) => n.status === "in_progress") ??
      dsa_nodes.find((n) => n.status === "ready") ??
      dsa_nodes[0],
    [dsa_nodes]
  );

  const solvedPct = analytics.total_problems > 0
    ? Math.round((analytics.unique_solved / analytics.total_problems) * 100)
    : 0;
  const doneCount = tasks.filter((t) => t.completed).length;
  const totalPlannedMins = tasks.reduce((a, t) => a + t.duration_min, 0);
  const allDone = tasks.length > 0 && doneCount === tasks.length;

  // Surface ONLY genuinely urgent career deadlines (<= 4 days away) in Study mode.
  const urgentDeadline = useMemo(() => {
    const now = new Date();
    return applications
      .filter((a) => a.deadline && a.stage !== "rejected")
      .map((a) => {
        const diff = Math.ceil((new Date(`${a.deadline}T23:59:59`).getTime() - now.getTime()) / 86400000);
        return { app: a, days: diff };
      })
      .filter((x) => x.days >= 0 && x.days <= 4)
      .sort((a, b) => a.days - b.days)[0] ?? null;
  }, [applications]);

  const dateHeader = useMemo(
    () =>
      new Intl.DateTimeFormat("en-IN", {
        weekday: "long",
        day: "numeric",
        month: "long",
      })
        .format(new Date())
        .toUpperCase(),
    []
  );

  const resolveProblem = (taskId: string): Problem | undefined => {
    if (taskId.startsWith("task-recall-")) {
      const card = recall_cards.find((c) => c.id === taskId.slice("task-recall-".length));
      return card ? problems.find((p) => p.id === card.problem_id) : undefined;
    }
    if (taskId.startsWith("task-prob-")) {
      return problems.find((p) => p.id === taskId.slice("task-prob-".length));
    }
    return undefined;
  };

  return (
    <div className="mx-auto w-full max-w-[920px] px-4 py-8 sm:px-8 sm:py-12">
      {/* Top Meta Line */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] font-semibold tracking-[0.07em] text-[var(--text-muted)]">
        <span>{dateHeader} · PLACEMENT PREPARATION</span>
        <span className="num inline-flex items-center gap-1.5 font-mono" style={{ color: settings.streak_days > 0 ? "var(--accent)" : "var(--text-muted)" }}>
          <Flame className="h-3.5 w-3.5" />
          {settings.streak_days} DAY STREAK
        </span>
      </div>

      {/* Mission Statement */}
      <section className="pt-6 pb-8">
        <h1 className="text-[32px] font-bold leading-[1.12] tracking-[-0.03em] text-[var(--text-primary)] sm:text-[40px]">
          {allDone
            ? "Session complete."
            : activeTopic
              ? `Master ${activeTopic.title}.`
              : "Focus on today's sequence."}
        </h1>
        <p className="mt-2.5 max-w-2xl text-[16px] leading-relaxed text-[var(--text-secondary)]">
          {allDone
            ? "All scheduled items are done. Rest well or open the DSA Sheet to push ahead."
            : activeTopic?.subtitle
              ? `${activeTopic.theory}`
              : "Complete warm-up recall first, then move into focused practice and challenge problems."}
        </p>

        {/* Segmented Progress Block Bar */}
        <div className="mt-7 flex items-center gap-4">
          <BlockProgress value={solvedPct} segments={30} color="var(--accent)" />
          <span className="num shrink-0 font-mono text-[13.5px] font-semibold text-[var(--text-primary)]">
            {analytics.unique_solved} / {analytics.total_problems}
          </span>
        </div>

        {/* Dominant Action + Study Time */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onStartStudy(sessionProblemIds, recallTasks.some((t) => !t.completed) ? "blind" : "practice")}
              className="btn-primary h-11 px-6 text-[14.5px]"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>{doneCount > 0 && !allDone ? "Continue Study Session" : "Start Study Session"}</span>
            </button>

            <button
              type="button"
              onClick={onRegeneratePlan}
              title="Regenerate plan"
              className="btn-ghost h-11 px-3 text-[13px]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Refresh</span>
            </button>
          </div>

          <div className="flex items-center gap-2 text-[13px] text-[var(--text-muted)]">
            <span className="num font-mono">
              {totalPlannedMins} / {settings.daily_target_minutes} min
            </span>
            <select
              value={settings.study_mode}
              onChange={(e) => {
                const mode = STUDY_MODES.find((m) => m.id === e.target.value);
                if (mode) onChangeMode(mode.id, mode.mins);
              }}
              aria-label="Study mode"
              className="input-field h-8 px-2 text-[12px]"
            >
              {STUDY_MODES.map((m) => (
                <option key={m.id} value={m.id}>{m.label} ({m.mins}m)</option>
              ))}
            </select>
          </div>
        </div>

        {/* Urgent Career Alert (ONLY if deadline <= 4 days) */}
        {urgentDeadline && (
          <button
            type="button"
            onClick={() => onNavigate("board", { view: "board", entityId: urgentDeadline.app.id })}
            className="mt-5 flex w-full items-center justify-between gap-3 rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] px-3.5 py-2 text-left text-[13px] row-interactive"
          >
            <span className="text-[var(--text-secondary)]">
              <strong style={{ color: "var(--warning)" }}>Upcoming:</strong>{" "}
              {urgentDeadline.app.company} ({urgentDeadline.app.role}) in{" "}
              <span className="num font-mono">{urgentDeadline.days === 0 ? "today" : `${urgentDeadline.days}d`}</span>
            </span>
            <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
          </button>
        )}
      </section>

      {/* 01 WARM UP · ACTIVE RECALL */}
      {recallTasks.length > 0 && (
        <section className="divider-t py-6">
          <div className="mb-3 flex items-baseline justify-between">
            <div className="flex items-baseline gap-3">
              <span className="num font-mono text-[12px] font-semibold" style={{ color: "var(--recall)" }}>01</span>
              <h2 className="text-[12.5px] font-semibold tracking-[0.08em] text-[var(--text-secondary)]">
                WARM UP · ACTIVE RECALL
              </h2>
            </div>
            <span className="num font-mono text-[12.5px] text-[var(--text-muted)]">
              {recallTasks.filter((t) => t.completed).length}/{recallTasks.length}
            </span>
          </div>

          <div className="divide-y divide-[var(--border-subtle)]">
            {recallTasks.map((task) => {
              const prob = resolveProblem(task.id);
              return (
                <div
                  key={task.id}
                  className={cn("row-interactive group flex min-h-[52px] items-center gap-4 rounded-md px-2 py-2", task.completed && "opacity-50")}
                >
                  <button
                    type="button"
                    onClick={() => onToggleTask(task.id)}
                    aria-label={task.completed ? "Mark incomplete" : "Mark complete"}
                    className={cn(
                      "flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border transition",
                      task.completed ? "border-[var(--success)] bg-[var(--success)] text-[#0B0D10]" : "border-[var(--border-strong)] hover:border-[var(--accent)]"
                    )}
                  >
                    {task.completed && <Check className="h-3 w-3 stroke-[3]" />}
                  </button>

                  <span className="num w-10 shrink-0 font-mono text-[13px] text-[var(--text-muted)]">
                    {prob ? prob.leetcode_num : "RC"}
                  </span>

                  <button
                    type="button"
                    onClick={() => prob ? onStartStudy([prob.id, ...sessionProblemIds.filter((id) => id !== prob.id)], "blind") : onNavigate("recall")}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className={cn("truncate text-[15px] font-medium text-[var(--text-primary)]", task.completed && "line-through")}>
                      {prob ? prob.title : task.title.replace(/^Recall:\s*/, "")}
                    </div>
                  </button>

                  <div className="hidden shrink-0 sm:block">
                    {prob ? <DifficultyDot difficulty={prob.difficulty} /> : <span className="num font-mono text-[12px] text-[var(--text-muted)]">{task.duration_min}m</span>}
                  </div>

                  <button
                    type="button"
                    onClick={() => prob ? onStartStudy([prob.id], "blind") : onNavigate("recall")}
                    aria-label="Start recall"
                    className="text-[var(--text-muted)] transition group-hover:text-[var(--accent)]"
                  >
                    <ArrowUpRight className="h-4 w-4" />
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 02 TODAY'S PRACTICE */}
      {practiceTasks.length > 0 && (
        <section className="divider-t py-6">
          <div className="mb-3 flex items-baseline justify-between">
            <div className="flex items-baseline gap-3">
              <span className="num font-mono text-[12px] font-semibold" style={{ color: "var(--accent)" }}>
                {recallTasks.length > 0 ? "02" : "01"}
              </span>
              <h2 className="text-[12.5px] font-semibold tracking-[0.08em] text-[var(--text-secondary)]">
                TODAY&apos;S PRACTICE
              </h2>
            </div>
            <span className="num font-mono text-[12.5px] text-[var(--text-muted)]">
              {practiceTasks.filter((t) => t.completed).length}/{practiceTasks.length}
            </span>
          </div>

          <div className="divide-y divide-[var(--border-subtle)]">
            {practiceTasks.map((task) => {
              const prob = resolveProblem(task.id);
              return (
                <div
                  key={task.id}
                  className={cn("row-interactive group flex min-h-[52px] items-center gap-4 rounded-md px-2 py-2", task.completed && "opacity-50")}
                >
                  <button
                    type="button"
                    onClick={() => onToggleTask(task.id)}
                    aria-label={task.completed ? "Mark incomplete" : "Mark complete"}
                    className={cn(
                      "flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border transition",
                      task.completed ? "border-[var(--success)] bg-[var(--success)] text-[#0B0D10]" : "border-[var(--border-strong)] hover:border-[var(--accent)]"
                    )}
                  >
                    {task.completed && <Check className="h-3 w-3 stroke-[3]" />}
                  </button>

                  <span className="num w-10 shrink-0 font-mono text-[13px] text-[var(--text-muted)]">
                    {prob ? prob.leetcode_num : "LC"}
                  </span>

                  <button
                    type="button"
                    onClick={() => prob ? onStartStudy([prob.id, ...sessionProblemIds.filter((id) => id !== prob.id)], "practice") : onNavigate("problems")}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className={cn("truncate text-[15px] font-medium text-[var(--text-primary)]", task.completed && "line-through")}>
                      {prob ? prob.title : task.title}
                    </div>
                  </button>

                  <div className="hidden shrink-0 sm:block">
                    {prob ? <DifficultyDot difficulty={prob.difficulty} /> : <span className="num font-mono text-[12px] text-[var(--text-muted)]">{task.duration_min}m</span>}
                  </div>

                  <button
                    type="button"
                    onClick={() => prob ? onStartStudy([prob.id], "practice") : onNavigate("problems")}
                    aria-label="Practice problem"
                    className="text-[var(--text-muted)] transition group-hover:text-[var(--accent)]"
                  >
                    <ArrowUpRight className="h-4 w-4" />
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 03 CHALLENGE / INTERVIEW / CS */}
      {(placementTasks.length > 0 || csTasks.length > 0) && (
        <section className="divider-t py-6">
          <div className="mb-3 flex items-baseline justify-between">
            <div className="flex items-baseline gap-3">
              <span className="num font-mono text-[12px] font-semibold" style={{ color: "var(--info)" }}>
                0{(recallTasks.length > 0 ? 1 : 0) + (practiceTasks.length > 0 ? 1 : 0) + 1}
              </span>
              <h2 className="text-[12.5px] font-semibold tracking-[0.08em] text-[var(--text-secondary)]">
                REVIEW &amp; FUNDAMENTALS
              </h2>
            </div>
            <span className="num font-mono text-[12.5px] text-[var(--text-muted)]">
              {[...placementTasks, ...csTasks].filter((t) => t.completed).length}/{placementTasks.length + csTasks.length}
            </span>
          </div>

          <div className="divide-y divide-[var(--border-subtle)]">
            {[...csTasks, ...placementTasks].map((task) => (
              <div
                key={task.id}
                className={cn("row-interactive group flex min-h-[52px] items-center gap-4 rounded-md px-2 py-2", task.completed && "opacity-50")}
              >
                <button
                  type="button"
                  onClick={() => onToggleTask(task.id)}
                  aria-label={task.completed ? "Mark incomplete" : "Mark complete"}
                  className={cn(
                    "flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border transition",
                    task.completed ? "border-[var(--success)] bg-[var(--success)] text-[#0B0D10]" : "border-[var(--border-strong)] hover:border-[var(--accent)]"
                  )}
                >
                  {task.completed && <Check className="h-3 w-3 stroke-[3]" />}
                </button>
                <span className="w-10 shrink-0 font-mono text-[12px] text-[var(--text-muted)]">
                  {task.kind === "fundamentals" ? "CS" : "INT"}
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate(task.target_view)}
                  className="min-w-0 flex-1 text-left"
                >
                  <div className={cn("truncate text-[15px] font-medium text-[var(--text-primary)]", task.completed && "line-through")}>
                    {task.title}
                  </div>
                </button>
                <span className="num hidden font-mono text-[12.5px] text-[var(--text-muted)] sm:block">
                  {task.duration_min} min
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate(task.target_view)}
                  aria-label="Open"
                  className="text-[var(--text-muted)] transition group-hover:text-[var(--accent)]"
                >
                  <ArrowUpRight className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* YOUR JOURNEY — Horizontal Progression Trail */}
      <section className="divider-t py-6">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-[12.5px] font-semibold tracking-[0.08em] text-[var(--text-muted)]">
            YOUR JOURNEY
          </h2>
          <button
            type="button"
            onClick={() => onNavigate("roadmap")}
            className="text-[12.5px] font-medium text-[var(--accent)] hover:underline"
          >
            Full roadmap →
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-2.5 text-[14px]">
          {dsa_nodes.map((node, i) => {
            const label = node.title.split(" ")[0];
            const isCurrent = node.id === activeTopic?.id;
            const isDone = node.status === "mastered";
            return (
              <button
                key={node.id}
                type="button"
                onClick={() => onNavigate("roadmap", { view: "roadmap", entityId: node.id })}
                className={cn(
                  "inline-flex items-center gap-1.5 transition hover:text-[var(--text-primary)]",
                  isCurrent ? "font-semibold text-[var(--text-primary)]" : isDone ? "text-[var(--text-secondary)]" : "text-[var(--text-muted)]"
                )}
              >
                {isDone ? (
                  <span style={{ color: "var(--success)" }}>✓</span>
                ) : isCurrent ? (
                  <span style={{ color: "var(--accent)" }}>●</span>
                ) : i > 0 ? (
                  <span className="text-[var(--text-muted)]">→</span>
                ) : null}
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
