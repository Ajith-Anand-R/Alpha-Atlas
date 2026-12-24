import * as Dialog from "@radix-ui/react-dialog";
import {
  BarChart3,
  BookOpen,
  BrainCircuit,
  Briefcase,
  Code2,
  FileText,
  GitBranch,
  Home,
  ListChecks,
  Moon,
  MoreHorizontal,
  Pause,
  Play,
  Search,
  Settings,
  Sun,
  X,
} from "lucide-react";
import { useState } from "react";
import { cn, isTauriRuntime } from "../lib/api";
import { LAYER_META, type PlacementLayer, type ThemeMode, type ViewId } from "../types";
import { AtlasMark } from "./SharedUI";

export function MobileTopBar({
  activeView,
  theme,
  timerSecs,
  timerRunning,
  onToggleTimer,
  onToggleTheme,
  onOpenPalette,
}: {
  activeView: ViewId;
  theme: ThemeMode;
  timerSecs: number;
  timerRunning: boolean;
  onToggleTimer: () => void;
  onToggleTheme: () => void;
  onOpenPalette: () => void;
}) {
  const labels: Record<ViewId, string> = {
    today: "Today",
    problems: "DSA Sheet",
    workout: "LC Workout",
    roadmap: "Roadmap",
    recall: "Revision",
    java: "Java & CS",
    notes: "Notes",
    analytics: "Progress",
    board: "Applications",
    resumes: "Resume Vault",
    settings: "Settings",
  };
  const fmt = `${String(Math.floor(timerSecs / 60)).padStart(2, "0")}:${String(timerSecs % 60).padStart(2, "0")}`;

  return (
    <header className="surface-app divider-b pt-safe relative z-30 shrink-0">
      <div className="flex h-13 items-center justify-between gap-2 px-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <AtlasMark size={22} />
          <div className="min-w-0">
            <h1 className="truncate text-[16px] font-semibold leading-tight tracking-tight text-[var(--text-primary)]">
              {labels[activeView]}
            </h1>
            {!isTauriRuntime() && (
              <div className="text-[10.5px] font-medium" style={{ color: "var(--warning)" }}>
                Preview mode
              </div>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {(timerRunning || timerSecs > 0) && (
            <button
              type="button"
              onClick={onToggleTimer}
              aria-label="Toggle timer"
              className="num flex h-9 items-center gap-1 rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] px-2 font-mono text-[11.5px]"
              style={{ color: timerRunning ? "var(--accent)" : "var(--text-secondary)" }}
            >
              {timerRunning ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
              {fmt}
            </button>
          )}
          <button type="button" onClick={onOpenPalette} aria-label="Search" className="btn-ghost h-10 w-10 p-0">
            <Search className="h-[18px] w-[18px]" />
          </button>
          <button type="button" onClick={onToggleTheme} aria-label="Toggle theme" className="btn-ghost h-10 w-10 p-0">
            {theme === "dark" ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
          </button>
        </div>
      </div>
    </header>
  );
}

/** Exact 5-tab mobile navigation: Today | Sheet | Practice | Recall | More */
export function MobileBottomNav({
  activeView,
  overdueRecall,
  activeLayers,
  streakDays,
  onSelect,
  onStartPractice,
  onToggleLayer,
}: {
  activeView: ViewId;
  overdueRecall: number;
  activeLayers: PlacementLayer[];
  streakDays: number;
  onSelect: (view: ViewId) => void;
  onStartPractice: () => void;
  onToggleLayer: (layer: PlacementLayer) => void;
}) {
  const [moreOpen, setMoreOpen] = useState(false);

  const items = [
    { id: "today", label: "Today", icon: Home, active: activeView === "today", badge: 0, onTap: () => onSelect("today") },
    { id: "sheet", label: "Sheet", icon: ListChecks, active: activeView === "problems", badge: 0, onTap: () => onSelect("problems") },
    { id: "practice", label: "Practice", icon: Play, active: false, badge: 0, primary: true, onTap: onStartPractice },
    { id: "recall", label: "Recall", icon: BrainCircuit, active: activeView === "recall", badge: overdueRecall, onTap: () => onSelect("recall") },
  ];

  const moreActive = ["workout", "roadmap", "java", "notes", "analytics", "board", "resumes", "settings"].includes(activeView);

  return (
    <>
      <nav className="surface-app divider-t pb-safe relative z-30 shrink-0">
        <div className="grid h-[58px] grid-cols-5 items-center">
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={item.onTap}
                className="relative flex h-full min-h-[48px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition"
                style={{
                  color: item.primary
                    ? "var(--accent)"
                    : item.active
                      ? "var(--accent)"
                      : "var(--text-muted)",
                }}
              >
                <div
                  className={cn(
                    "relative flex h-7 w-7 items-center justify-center rounded-md",
                    item.primary && "bg-[var(--accent-soft)] border border-[var(--accent-border)]"
                  )}
                >
                  <Icon className="h-[18px] w-[18px]" />
                  {item.badge > 0 && (
                    <span
                      className="num absolute -right-2 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 font-mono text-[9.5px] font-bold"
                      style={{ background: "var(--accent)", color: "var(--accent-fg)" }}
                    >
                      {item.badge}
                    </span>
                  )}
                </div>
                <span>{item.label}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            className="flex h-full min-h-[48px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium"
            style={{ color: moreActive ? "var(--accent)" : "var(--text-muted)" }}
          >
            <div className="flex h-7 w-7 items-center justify-center">
              <MoreHorizontal className="h-[19px] w-[19px]" />
            </div>
            <span>More</span>
          </button>
        </div>
      </nav>

      <Dialog.Root open={moreOpen} onOpenChange={setMoreOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50" style={{ background: "var(--bg-overlay)" }} />
          <Dialog.Content className="surface-overlay pb-safe fixed inset-x-0 bottom-0 z-50 rounded-t-xl border-b-0 p-4">
            <div className="mx-auto mb-3 h-1 w-9 rounded-full bg-[var(--border-strong)]" />
            <div className="mb-3 flex items-center justify-between">
              <div>
                <Dialog.Title className="text-[15px] font-semibold">Workspace</Dialog.Title>
                <p className="num text-[12px] text-[var(--text-muted)]">{streakDays} day streak</p>
              </div>
              <Dialog.Close asChild>
                <button type="button" aria-label="Close" className="btn-ghost h-10 w-10 p-0">
                  <X className="h-4 w-4" />
                </button>
              </Dialog.Close>
            </div>

            <div className="mb-3 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
              Study
            </div>
            <div className="mb-4 grid grid-cols-2 gap-1.5">
              {[
                { id: "workout" as ViewId, label: "LC Workout", icon: Code2 },
                { id: "roadmap" as ViewId, label: "Roadmap", icon: GitBranch },
                { id: "java" as ViewId, label: "Java & CS", icon: Code2 },
                { id: "notes" as ViewId, label: "Notes", icon: BookOpen },
                { id: "analytics" as ViewId, label: "Progress", icon: BarChart3 },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => { onSelect(item.id); setMoreOpen(false); }}
                    className={cn(
                      "flex min-h-[48px] items-center gap-2.5 rounded-md border px-3 text-[13.5px] font-medium",
                      activeView === item.id
                        ? "border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]"
                        : "border-[var(--border-default)] bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                    )}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="mb-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
              Career &amp; System
            </div>
            <div className="mb-4 grid grid-cols-3 gap-1.5">
              {[
                { id: "board" as ViewId, label: "Apps", icon: Briefcase },
                { id: "resumes" as ViewId, label: "Resumes", icon: FileText },
                { id: "settings" as ViewId, label: "Settings", icon: Settings },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => { onSelect(item.id); setMoreOpen(false); }}
                    className={cn(
                      "flex min-h-[48px] flex-col items-center justify-center gap-1 rounded-md border text-[12px] font-medium",
                      activeView === item.id
                        ? "border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]"
                        : "border-[var(--border-default)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
                    )}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="divider-t pt-3">
              <div className="mb-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
                Target Layers
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(["service_mnc", "core_sde", "product_sde"] as PlacementLayer[]).map((layer) => {
                  const active = activeLayers.includes(layer);
                  const meta = LAYER_META[layer];
                  return (
                    <button
                      key={layer}
                      type="button"
                      onClick={() => onToggleLayer(layer)}
                      className={cn(
                        "flex min-h-[44px] items-center justify-center gap-1.5 rounded-md border font-mono text-[12px] font-semibold",
                        active
                          ? "border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]"
                          : "border-[var(--border-default)] text-[var(--text-muted)]"
                      )}
                    >
                      {meta.short}
                    </button>
                  );
                })}
              </div>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}
