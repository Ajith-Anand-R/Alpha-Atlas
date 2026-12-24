import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  BrainCircuit,
  CalendarClock,
  Check,
  Code2,
  FileText,
  Flame,
  Sparkles,
} from "lucide-react";
import { cn } from "../lib/api";
import {
  LAYER_META,
  STUDY_MODES,
  type SnapshotPayload,
  type StudyMode,
  type ViewId,
} from "../types";
import { LayerBadge, ProgressRing, StageBadge } from "../components/SharedUI";

interface TodayViewProps {
  data: SnapshotPayload;
  onNavigate: (view: ViewId) => void;
  onToggleTask: (taskId: string) => void;
  onReorderTask: (taskId: string, dir: "up" | "down") => void;
  onChangeMode: (mode: StudyMode, mins: number) => void;
}

export function TodayView({
  data,
  onNavigate,
  onToggleTask,
  onReorderTask,
  onChangeMode,
}: TodayViewProps) {
  const { state, analytics } = data;
  const tasks = [...state.daily_plan].sort((a, b) => a.order - b.order);
  const doneCount = tasks.filter((t) => t.completed).length;
  const doneMins = tasks.filter((t) => t.completed).reduce((acc, t) => acc + t.duration_min, 0);
  const totalMins = tasks.reduce((acc, t) => acc + t.duration_min, 0);
  const pct = totalMins > 0 ? Math.round((doneMins / totalMins) * 100) : 0;

  const overdueCards = state.recall_cards
    .filter((c) => c.overdue_days >= 0)
    .sort((a, b) => b.overdue_days - a.overdue_days);

  const upcomingApps = state.applications
    .filter((a) => a.deadline && a.stage !== "rejected")
    .sort((a, b) => (a.deadline ?? "").localeCompare(b.deadline ?? ""))
    .slice(0, 4);

  return (
    <div className="space-y-4">
      {/* Hero Bento Row */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="glass-panel bento-card relative overflow-hidden rounded-2xl p-6 xl:col-span-8">
          <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-indigo-500/20 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-16 left-20 h-44 w-44 rounded-full bg-cyan-500/15 blur-3xl" />

          <div className="relative flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 rounded-full border border-indigo-400/30 bg-indigo-500/15 px-3 py-1 text-[11px] font-medium text-indigo-300">
                <Sparkles className="h-3.5 w-3.5" />
                <span>Adaptive Daily Engine · {state.settings.active_layers.map((l) => LAYER_META[l].short).join(" + ")}</span>
              </div>
              <h1 className="text-2xl font-bold tracking-tight">
                Welcome back, <span className="gradient-text">{state.settings.user_name}</span>
              </h1>
              <p className="max-w-lg text-sm text-[var(--text-secondary)]">
                {overdueCards.length > 0
                  ? `${overdueCards.length} recall cards need attention before new hard problems. Stay consistent across your active layers.`
                  : "Recall queue is clear! Focus on advancing your DSA patterns and upcoming company checklists."}
              </p>

              {/* Study Mode Selector */}
              <div className="flex flex-wrap items-center gap-1.5 pt-2">
                {STUDY_MODES.slice(0, 5).map((m) => {
                  const active = state.settings.study_mode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => onChangeMode(m.id, m.mins)}
                      className={cn(
                        "rounded-full border px-3 py-1 text-xs font-medium transition",
                        active
                          ? "gradient-accent border-transparent text-white shadow-md shadow-indigo-500/25"
                          : "border-[var(--glass-border)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      )}
                    >
                      {m.label} <span className="opacity-70">({m.mins}m)</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-5">
              <ProgressRing value={pct} size={96} stroke={8} label={`${doneMins}/${totalMins}m`} />
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5 text-sm font-semibold text-amber-400">
                  <Flame className="h-4 w-4" />
                  <span>{state.settings.streak_days} day streak</span>
                </div>
                <div className="text-xs text-[var(--text-secondary)]">
                  {doneCount} / {tasks.length} tasks done
                </div>
                <div className="text-xs text-[var(--text-muted)]">
                  Target: {state.settings.daily_target_minutes} min
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Due Recall Spotlight */}
        <div className="glass-panel bento-card flex flex-col justify-between rounded-2xl p-5 xl:col-span-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-rose-500/15 text-rose-400">
                <BrainCircuit className="h-4 w-4" />
              </div>
              <div>
                <div className="text-sm font-semibold">Adaptive Recall</div>
                <div className="text-[11px] text-[var(--text-muted)]">Avg retention {analytics.avg_retention_pct}%</div>
              </div>
            </div>
            <span className="rounded-full bg-rose-500/15 px-2.5 py-0.5 font-mono text-xs font-semibold text-rose-400">
              {overdueCards.length} due
            </span>
          </div>

          <div className="my-4 space-y-2">
            {overdueCards.slice(0, 2).map((card) => (
              <div key={card.id} className="glass-subtle flex items-center justify-between rounded-xl px-3 py-2">
                <div className="min-w-0 pr-2">
                  <div className="truncate text-xs font-medium">{card.title}</div>
                  <div className="text-[10px] text-[var(--text-muted)]">
                    {card.pattern} · {Math.round(card.retrievability * 100)}% R
                  </div>
                </div>
                <span className="shrink-0 font-mono text-[10px] font-semibold text-rose-400">
                  {card.overdue_days > 0 ? `+${card.overdue_days}d` : "Today"}
                </span>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={() => onNavigate("recall")}
            className="gradient-accent flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-semibold text-white shadow-lg shadow-indigo-500/20 transition hover:brightness-110"
          >
            <span>Start Hidden-Solution Recall</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Main Bento Body */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Daily Explainable Plan */}
        <div className="glass-panel bento-card rounded-2xl p-5 xl:col-span-8">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold">Today&apos;s Explainable Plan</h2>
              <p className="text-xs text-[var(--text-muted)]">
                Every task explains why the Rust planner selected it. Reorder or complete anytime.
              </p>
            </div>
            <span className="rounded-full border border-[var(--glass-border)] bg-[var(--surface-subtle)] px-2.5 py-1 font-mono text-[11px] text-[var(--text-secondary)]">
              {totalMins} min planned
            </span>
          </div>

          <div className="space-y-2.5">
            {tasks.map((task, idx) => (
              <div
                key={task.id}
                className={cn(
                  "glass-subtle group flex items-center gap-3 rounded-xl p-3 transition hover:border-indigo-400/35",
                  task.completed && "opacity-60"
                )}
              >
                <button
                  type="button"
                  onClick={() => onToggleTask(task.id)}
                  className={cn(
                    "flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition",
                    task.completed
                      ? "border-emerald-400 bg-emerald-500 text-white"
                      : "border-[var(--glass-border-strong)] hover:border-indigo-400"
                  )}
                >
                  {task.completed && <Check className="h-3.5 w-3.5" />}
                </button>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={cn("text-sm font-medium", task.completed && "line-through")}>
                      {task.title}
                    </span>
                    <LayerBadge layer={task.layer} />
                    <span className="font-mono text-[11px] text-[var(--text-muted)]">
                      {task.duration_min}m
                    </span>
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 text-[11px] text-indigo-300/90 light:text-indigo-600">
                    <Sparkles className="h-3 w-3 shrink-0" />
                    <span className="truncate">{task.reason}</span>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => onReorderTask(task.id, "up")}
                    className="rounded-md p-1 text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] disabled:opacity-25"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === tasks.length - 1}
                    onClick={() => onReorderTask(task.id, "down")}
                    className="rounded-md p-1 text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] disabled:opacity-25"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate(task.target_view)}
                    className="ml-1 rounded-lg border border-[var(--glass-border)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] transition hover:border-indigo-400/40 hover:text-[var(--text-primary)]"
                  >
                    Open
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Right Column: Layer Readiness + Deadlines + Quick Actions */}
        <div className="space-y-4 xl:col-span-4">
          <div className="glass-panel bento-card rounded-2xl p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold">Layer Readiness</h2>
              <button
                type="button"
                onClick={() => onNavigate("analytics")}
                className="text-[11px] text-indigo-400 hover:underline"
              >
                Breakdown
              </button>
            </div>
            <div className="space-y-3">
              {analytics.layer_readiness.map((lr) => {
                const meta = LAYER_META[lr.layer];
                return (
                  <div key={lr.layer} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="flex items-center gap-2 font-medium">
                        <LayerBadge layer={lr.layer} />
                        <span>{meta.label}</span>
                      </span>
                      <span className="font-mono font-semibold">{lr.overall_score}%</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                      <div
                        className="gradient-accent h-full rounded-full transition-all"
                        style={{ width: `${lr.overall_score}%` }}
                      />
                    </div>
                    <div className="flex justify-between text-[10px] text-[var(--text-muted)]">
                      <span>{lr.solved_count}/{lr.total_count} solved</span>
                      <span>{lr.independence_score}% independent</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="glass-panel bento-card rounded-2xl p-5">
            <div className="mb-3 flex items-center gap-2">
              <CalendarClock className="h-4 w-4 text-cyan-400" />
              <h2 className="text-sm font-semibold">Upcoming Drives</h2>
            </div>
            <div className="space-y-2">
              {upcomingApps.map((app) => (
                <button
                  key={app.id}
                  type="button"
                  onClick={() => onNavigate("board")}
                  className="glass-subtle flex w-full items-center justify-between rounded-xl px-3 py-2 text-left transition hover:border-cyan-400/35"
                >
                  <div className="min-w-0 pr-2">
                    <div className="truncate text-xs font-semibold">{app.company}</div>
                    <div className="truncate text-[10px] text-[var(--text-muted)]">{app.role}</div>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <StageBadge stage={app.stage} />
                    <span className="font-mono text-[10px] text-[var(--text-muted)]">{app.deadline}</span>
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => onNavigate("java")}
              className="glass-panel bento-card flex flex-col items-start gap-2 rounded-2xl p-4 text-left"
            >
              <Code2 className="h-4 w-4 text-cyan-400" />
              <span className="text-xs font-semibold">Java Studio</span>
              <span className="text-[10px] text-[var(--text-muted)]">Run with JDK 21</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate("resumes")}
              className="glass-panel bento-card flex flex-col items-start gap-2 rounded-2xl p-4 text-left"
            >
              <FileText className="h-4 w-4 text-violet-400" />
              <span className="text-xs font-semibold">Resume Vault</span>
              <span className="text-[10px] text-[var(--text-muted)]">{state.resume_docs.length} documents</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
