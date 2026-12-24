import { getCurrentWindow } from "@tauri-apps/api/window";
import { motion } from "framer-motion";
import {
  Minus,
  Moon,
  Pause,
  Play,
  Search,
  Settings,
  Square,
  Sun,
  X,
} from "lucide-react";
import { cn, isTauriRuntime } from "../lib/api";
import type { ThemeMode, ViewId } from "../types";
import { AtlasMark } from "./SharedUI";

export type WorkspaceMode = "study" | "career";

export const STUDY_TABS: { id: ViewId; label: string; shortcut: string }[] = [
  { id: "today", label: "Today", shortcut: "1" },
  { id: "problems", label: "DSA Sheet", shortcut: "2" },
  { id: "workout", label: "LC Workout", shortcut: "L" },
  { id: "roadmap", label: "Roadmap", shortcut: "3" },
  { id: "recall", label: "Revision", shortcut: "4" },
  { id: "java", label: "Java & CS", shortcut: "5" },
  { id: "notes", label: "Notes", shortcut: "6" },
  { id: "analytics", label: "Progress", shortcut: "9" },
];

export const CAREER_TABS: { id: ViewId; label: string; shortcut: string }[] = [
  { id: "board", label: "Applications", shortcut: "8" },
  { id: "resumes", label: "Resume Vault", shortcut: "7" },
];

export function workspaceForView(view: ViewId): WorkspaceMode {
  return view === "board" || view === "resumes" ? "career" : "study";
}

interface TopNavProps {
  activeView: ViewId;
  workspace: WorkspaceMode;
  theme: ThemeMode;
  overdueRecall: number;
  timerSecs: number;
  timerRunning: boolean;
  onSwitchWorkspace: (ws: WorkspaceMode) => void;
  onSelectView: (view: ViewId) => void;
  onStartPractice: () => void;
  onToggleTimer: () => void;
  onToggleTheme: () => void;
  onOpenPalette: () => void;
}

export function TopNav({
  activeView,
  workspace,
  theme,
  overdueRecall,
  timerSecs,
  timerRunning,
  onSwitchWorkspace,
  onSelectView,
  onStartPractice,
  onToggleTimer,
  onToggleTheme,
  onOpenPalette,
}: TopNavProps) {
  const inTauri = isTauriRuntime();
  const tabs = workspace === "study" ? STUDY_TABS : CAREER_TABS;
  const fmt = `${String(Math.floor(timerSecs / 60)).padStart(2, "0")}:${String(timerSecs % 60).padStart(2, "0")}`;

  return (
    <header
      data-tauri-drag-region
      className="divider-b relative z-[var(--z-nav)] flex h-[52px] shrink-0 select-none items-center justify-between gap-4 px-4 lg:px-6"
      style={{ background: "var(--bg-app)" }}
    >
      {/* Left: Brand + Subtle Workspace Switcher */}
      <div className="flex shrink-0 items-center gap-4" data-tauri-drag-region>
        <button
          type="button"
          onClick={() => {
            onSwitchWorkspace("study");
            onSelectView("today");
          }}
          className="group flex items-center gap-2.5 rounded-[var(--radius-xs)] focus-visible:outline-offset-4"
        >
          <AtlasMark size={22} />
          <span className="text-[13.5px] font-semibold tracking-[0.06em] text-[var(--text-primary)]">
            ALPHA ATLAS
          </span>
        </button>

        <div
          className="hidden items-center rounded-[var(--radius-sm)] p-0.5 sm:flex"
          style={{ background: "var(--bg-secondary)" }}
          role="group"
          aria-label="Workspace mode"
        >
          {(["study", "career"] as const).map((ws) => {
            const active = workspace === ws;
            return (
              <button
                key={ws}
                type="button"
                onClick={() => onSwitchWorkspace(ws)}
                className={cn(
                  "relative rounded-[var(--radius-xs)] px-2.5 py-1 text-[12px] font-medium capitalize transition-colors",
                  active ? "text-[var(--text-primary)]" : "text-[var(--text-muted)] hover:text-[var(--text-secondary)]"
                )}
              >
                {active && (
                  <motion.span
                    layoutId="workspace-pill"
                    transition={{ type: "spring", stiffness: 460, damping: 36 }}
                    className="absolute inset-0 rounded-[var(--radius-xs)]"
                    style={{ background: "var(--bg-elevated)", boxShadow: "var(--shadow-subtle)" }}
                  />
                )}
                <span className="relative z-10">{ws}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Centre: Clean Horizontal Navigation with Animated Active Underline */}
      <nav className="no-scrollbar flex h-full min-w-0 items-center gap-1 overflow-x-auto" aria-label="Primary navigation">
        {tabs.map((tab) => {
          const active = activeView === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectView(tab.id)}
              title={`${tab.label} (Ctrl+${tab.shortcut})`}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative flex h-full shrink-0 items-center gap-1.5 px-3 text-[13.5px] font-medium transition-colors",
                active
                  ? "text-[var(--text-primary)]"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              )}
            >
              <span>{tab.label}</span>
              {tab.id === "recall" && overdueRecall > 0 && (
                <span
                  className="num inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 font-mono text-[10.5px] font-semibold"
                  style={{ background: "var(--recall-soft)", color: "var(--recall)" }}
                >
                  {overdueRecall}
                </span>
              )}
              {active && (
                <motion.span
                  layoutId="topnav-active-indicator"
                  transition={{ type: "spring", stiffness: 480, damping: 38 }}
                  className="absolute inset-x-2.5 bottom-0 h-[2px] rounded-full"
                  style={{ background: "var(--accent)" }}
                />
              )}
            </button>
          );
        })}
      </nav>

      {/* Right: Search Trigger, Timer, Practice Shortcut, Theme, Settings, Window Controls */}
      <div className="flex shrink-0 items-center gap-1.5">
        {(timerRunning || timerSecs > 0) && (
          <button
            type="button"
            onClick={onToggleTimer}
            className="num flex h-8 items-center gap-1.5 rounded-[var(--radius-xs)] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-2.5 font-mono text-[12px]"
            style={{ color: timerRunning ? "var(--accent)" : "var(--text-secondary)" }}
            title={timerRunning ? "Pause timer" : "Resume timer"}
          >
            {timerRunning ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
            <span>{fmt}</span>
          </button>
        )}

        <button
          type="button"
          onClick={onOpenPalette}
          aria-label="Search commands"
          title="Command palette (Ctrl+K)"
          className="btn-ghost h-8 gap-2 px-2 xl:border xl:border-[var(--border-subtle)] xl:bg-[var(--bg-surface)] xl:px-2.5"
        >
          <Search className="h-3.5 w-3.5 text-[var(--text-muted)]" />
          <span className="hidden text-[12px] text-[var(--text-muted)] xl:inline">Search</span>
          <kbd className="kbd hidden xl:inline">⌘K</kbd>
        </button>

        {workspace === "study" && (
          <button
            type="button"
            onClick={onStartPractice}
            title="Launch distraction-free Focus Session"
            className="btn-ghost hidden h-8 gap-1.5 px-2.5 text-[12.5px] font-medium lg:inline-flex"
          >
            <Play className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
            <span>Focus</span>
          </button>
        )}

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label="Toggle theme"
          title="Toggle theme (Ctrl+Shift+L)"
          className="btn-ghost h-8 w-8 p-0"
        >
          {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>

        <button
          type="button"
          onClick={() => onSelectView("settings")}
          aria-label="Settings"
          title="Settings (Ctrl+0)"
          className={cn(
            "btn-ghost h-8 w-8 p-0",
            activeView === "settings" && "bg-[var(--bg-elevated)] text-[var(--text-primary)]"
          )}
        >
          <Settings className="h-4 w-4" />
        </button>

        {inTauri && (
          <>
            <div className="mx-1 h-4 w-px bg-[var(--border-subtle)]" />
            <div className="flex items-center">
              <button
                type="button"
                onClick={() => void getCurrentWindow().minimize()}
                aria-label="Minimize"
                className="flex h-8 w-8 items-center justify-center rounded-[var(--radius-xs)] text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => void getCurrentWindow().toggleMaximize()}
                aria-label="Maximize"
                className="flex h-8 w-8 items-center justify-center rounded-[var(--radius-xs)] text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              >
                <Square className="h-2.5 w-2.5" />
              </button>
              <button
                type="button"
                onClick={() => void getCurrentWindow().close()}
                aria-label="Close"
                className="flex h-8 w-8 items-center justify-center rounded-[var(--radius-xs)] text-[var(--text-muted)] transition hover:bg-[#dc2626] hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </>
        )}
      </div>
    </header>
  );
}
