import * as Dialog from "@radix-ui/react-dialog";
import {
  ArrowRight,
  BookOpen,
  Briefcase,
  Code2,
  Moon,
  Search,
  Sparkles,
  Sun,
} from "lucide-react";
import { useMemo, useState } from "react";
import { NAV_ITEMS } from "./Sidebar";
import type { StudyMode, ThemeMode, ViewId, WorkspaceState } from "../types";
import { STUDY_MODES } from "../types";

interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  state: WorkspaceState;
  onNavigate: (view: ViewId) => void;
  onToggleTheme: () => void;
  onSelectMode: (mode: StudyMode) => void;
  theme: ThemeMode;
}

interface PaletteItem {
  id: string;
  group: string;
  title: string;
  subtitle: string;
  icon: "nav" | "problem" | "note" | "company" | "theme" | "mode";
  action: () => void;
}

export function CommandPalette({
  open,
  onOpenChange,
  state,
  onNavigate,
  onToggleTheme,
  onSelectMode,
  theme,
}: CommandPaletteProps) {
  const [query, setQuery] = useState("");

  const items = useMemo<PaletteItem[]>(() => {
    const close = (fn: () => void) => () => {
      fn();
      onOpenChange(false);
      setQuery("");
    };

    const nav: PaletteItem[] = NAV_ITEMS.map((item) => ({
      id: `nav-${item.id}`,
      group: "Navigate",
      title: item.label,
      subtitle: `Ctrl+${item.shortcut}`,
      icon: "nav",
      action: close(() => onNavigate(item.id)),
    }));

    const actions: PaletteItem[] = [
      {
        id: "act-theme",
        group: "Actions",
        title: theme === "dark" ? "Switch to Light Frosted Glass" : "Switch to Dark Glass Bento",
        subtitle: "Ctrl+Shift+L",
        icon: "theme",
        action: close(onToggleTheme),
      },
      ...STUDY_MODES.map((m) => ({
        id: `mode-${m.id}`,
        group: "Study Mode",
        title: `Set Mode: ${m.label}`,
        subtitle: `${m.mins} min target`,
        icon: "mode" as const,
        action: close(() => onSelectMode(m.id)),
      })),
    ];

    const probs: PaletteItem[] = state.problems.map((p) => ({
      id: `prob-${p.id}`,
      group: "Problems",
      title: `#${p.leetcode_num} ${p.title}`,
      subtitle: `${p.difficulty.toUpperCase()} · ${p.topics.join(", ")}`,
      icon: "problem",
      action: close(() => onNavigate("problems")),
    }));

    const notes: PaletteItem[] = state.notes.map((n) => ({
      id: `note-${n.id}`,
      group: "Notes",
      title: n.title,
      subtitle: n.category,
      icon: "note",
      action: close(() => onNavigate("notes")),
    }));

    const apps: PaletteItem[] = state.applications.map((a) => ({
      id: `app-${a.id}`,
      group: "Companies",
      title: `${a.company} — ${a.role}`,
      subtitle: `${a.stage.toUpperCase()} · ${a.ctc_band}`,
      icon: "company",
      action: close(() => onNavigate("board")),
    }));

    return [...nav, ...actions, ...probs, ...apps, ...notes];
  }, [state, theme, onNavigate, onToggleTheme, onSelectMode, onOpenChange]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items.slice(0, 14);
    return items
      .filter(
        (item) =>
          item.title.toLowerCase().includes(q) ||
          item.subtitle.toLowerCase().includes(q) ||
          item.group.toLowerCase().includes(q)
      )
      .slice(0, 16);
  }, [items, query]);

  const renderIcon = (kind: PaletteItem["icon"]) => {
    switch (kind) {
      case "problem":
        return <Code2 className="h-4 w-4 text-cyan-400" />;
      case "note":
        return <BookOpen className="h-4 w-4 text-violet-400" />;
      case "company":
        return <Briefcase className="h-4 w-4 text-emerald-400" />;
      case "theme":
        return theme === "dark" ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4 text-indigo-400" />;
      case "mode":
        return <Sparkles className="h-4 w-4 text-indigo-400" />;
      default:
        return <ArrowRight className="h-4 w-4 text-[var(--text-muted)]" />;
    }
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm" />
        <Dialog.Content className="glass-elevated fixed left-1/2 top-[14%] z-50 w-[92vw] max-w-[600px] -translate-x-1/2 overflow-hidden rounded-2xl">
          <Dialog.Title className="sr-only">Command Palette</Dialog.Title>
          <div className="flex items-center gap-3 border-b border-[var(--glass-border)] px-4 py-3">
            <Search className="h-4 w-4 text-indigo-400" />
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Jump to view, problem, company, note, or study mode…"
              className="w-full bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
            />
            <kbd className="rounded border border-[var(--glass-border)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-muted)]">
              ESC
            </kbd>
          </div>
          <div className="max-h-[380px] overflow-y-auto p-2">
            {filtered.length === 0 ? (
              <div className="py-10 text-center text-sm text-[var(--text-muted)]">
                No matches for &ldquo;{query}&rdquo;
              </div>
            ) : (
              filtered.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={item.action}
                  className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition hover:bg-indigo-500/15"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    {renderIcon(item.icon)}
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium">{item.title}</div>
                      <div className="truncate text-[11px] text-[var(--text-muted)]">
                        {item.group} · {item.subtitle}
                      </div>
                    </div>
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                </button>
              ))
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
