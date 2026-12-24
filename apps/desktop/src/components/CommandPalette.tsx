import * as Dialog from "@radix-ui/react-dialog";
import {
  ArrowRight,
  BookOpen,
  Briefcase,
  Code2,
  FileText,
  GitBranch,
  Layers,
  Moon,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sun,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { cn } from "../lib/api";
import {
  LAYER_META,
  STUDY_MODES,
  type FocusTarget,
  type PlacementLayer,
  type StudyMode,
  type ThemeMode,
  type ViewId,
  type WorkspaceState,
} from "../types";
import { CAREER_TABS, STUDY_TABS } from "./TopNav";

interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  state: WorkspaceState;
  onNavigate: (view: ViewId, target?: Omit<FocusTarget, "nonce">) => void;
  onToggleTheme: () => void;
  onToggleLayer: (layer: PlacementLayer) => void;
  onSelectMode: (mode: StudyMode) => void;
  onRegeneratePlan: () => void;
  theme: ThemeMode;
}

interface PaletteItem {
  id: string;
  group: string;
  title: string;
  subtitle: string;
  icon: "nav" | "problem" | "note" | "company" | "theme" | "mode" | "topic" | "resume" | "layer" | "action";
  action: () => void;
}

export function CommandPalette({
  open,
  onOpenChange,
  state,
  onNavigate,
  onToggleTheme,
  onToggleLayer,
  onSelectMode,
  onRegeneratePlan,
  theme,
}: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  const [activeIdx, setActiveIdx] = useState(0);

  const items = useMemo<PaletteItem[]>(() => {
    const close = (fn: () => void) => () => {
      fn();
      onOpenChange(false);
      setQuery("");
      setActiveIdx(0);
    };

    const allTabs = [
      ...STUDY_TABS,
      ...CAREER_TABS,
      { id: "settings" as ViewId, label: "Settings", shortcut: "0" },
    ];
    const nav: PaletteItem[] = allTabs.map((item) => ({
      id: `nav-${item.id}`,
      group: "Go to",
      title: item.label,
      subtitle: `Ctrl+${item.shortcut}`,
      icon: "nav",
      action: close(() => onNavigate(item.id)),
    }));

    const actions: PaletteItem[] = [
      {
        id: "act-theme",
        group: "Actions",
        title: theme === "dark" ? "Switch to Light mode" : "Switch to Dark mode",
        subtitle: "Ctrl+Shift+L",
        icon: "theme",
        action: close(onToggleTheme),
      },
      {
        id: "act-regen",
        group: "Actions",
        title: "Regenerate today's plan",
        subtitle: "Sync plan to recall & active layers",
        icon: "action",
        action: close(onRegeneratePlan),
      },
      ...(["service_mnc", "core_sde", "product_sde"] as PlacementLayer[]).map((layer) => ({
        id: `layer-${layer}`,
        group: "Layers",
        title: `Toggle ${LAYER_META[layer].short} — ${LAYER_META[layer].label}`,
        subtitle: state.settings.active_layers.includes(layer) ? "Active" : "Inactive",
        icon: "layer" as const,
        action: close(() => onToggleLayer(layer)),
      })),
      ...STUDY_MODES.map((m) => ({
        id: `mode-${m.id}`,
        group: "Study mode",
        title: m.label,
        subtitle: `${m.mins} min target`,
        icon: "mode" as const,
        action: close(() => onSelectMode(m.id)),
      })),
    ];

    const probs: PaletteItem[] = state.problems.map((p) => ({
      id: `prob-${p.id}`,
      group: "Problems",
      title: `#${p.leetcode_num} ${p.title}`,
      subtitle: `${p.difficulty} · ${p.topics.join(", ")}`,
      icon: "problem",
      action: close(() => onNavigate("problems", { view: "problems", entityId: p.id })),
    }));

    const topics: PaletteItem[] = state.dsa_nodes.map((n) => ({
      id: `topic-${n.id}`,
      group: "Roadmap",
      title: n.title,
      subtitle: `${n.status.replace("_", " ")} · ${n.mastery_pct}%`,
      icon: "topic",
      action: close(() => onNavigate("roadmap", { view: "roadmap", entityId: n.id })),
    }));

    const notes: PaletteItem[] = state.notes.map((n) => ({
      id: `note-${n.id}`,
      group: "Notes",
      title: n.title,
      subtitle: n.category,
      icon: "note",
      action: close(() => onNavigate("notes", { view: "notes", entityId: n.id })),
    }));

    const apps: PaletteItem[] = state.applications.map((a) => ({
      id: `app-${a.id}`,
      group: "Pipeline",
      title: `${a.company} — ${a.role}`,
      subtitle: `${a.stage} · ${a.ctc_band}`,
      icon: "company",
      action: close(() => onNavigate("board", { view: "board", entityId: a.id })),
    }));

    const docs: PaletteItem[] = state.resume_docs
      .filter((d) => !d.archived)
      .map((d) => ({
        id: `doc-${d.id}`,
        group: "Resumes",
        title: d.name,
        subtitle: d.target_role,
        icon: "resume",
        action: close(() => onNavigate("resumes", { view: "resumes", entityId: d.id })),
      }));

    return [...nav, ...actions, ...probs, ...topics, ...apps, ...notes, ...docs];
  }, [state, theme, onNavigate, onToggleTheme, onToggleLayer, onSelectMode, onRegeneratePlan, onOpenChange]);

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
      .slice(0, 20);
  }, [items, query]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query, open]);

  const renderIcon = (kind: PaletteItem["icon"]) => {
    const cls = "h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]";
    switch (kind) {
      case "problem": return <Code2 className={cls} />;
      case "note": return <BookOpen className={cls} />;
      case "company": return <Briefcase className={cls} />;
      case "topic": return <GitBranch className={cls} />;
      case "resume": return <FileText className={cls} />;
      case "layer": return <Layers className={cls} />;
      case "action": return <RefreshCw className={cls} />;
      case "theme": return theme === "dark" ? <Sun className={cls} /> : <Moon className={cls} />;
      case "mode": return <SlidersHorizontal className={cls} />;
      default: return <ArrowRight className={cls} />;
    }
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50" style={{ background: "var(--bg-overlay)" }} />
        <Dialog.Content className="surface-overlay fixed left-1/2 top-[13%] z-50 w-[92vw] max-w-[560px] -translate-x-1/2 overflow-hidden rounded-lg">
          <Dialog.Title className="sr-only">Command Palette</Dialog.Title>
          <div className="divider-b flex items-center gap-2.5 px-3.5 py-2.5">
            <Search className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  setActiveIdx((i) => Math.min(filtered.length - 1, i + 1));
                } else if (e.key === "ArrowUp") {
                  e.preventDefault();
                  setActiveIdx((i) => Math.max(0, i - 1));
                } else if (e.key === "Enter" && filtered[activeIdx]) {
                  e.preventDefault();
                  filtered[activeIdx].action();
                }
              }}
              placeholder="Jump to view, problem, company, note, or action…"
              className="w-full bg-transparent text-[13.5px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
            />
            <kbd className="kbd">ESC</kbd>
          </div>

          <div className="max-h-[360px] overflow-y-auto p-1.5">
            {filtered.length === 0 ? (
              <div className="py-10 text-center text-[12.5px] text-[var(--text-muted)]">
                No results for &ldquo;{query}&rdquo;
              </div>
            ) : (
              filtered.map((item, idx) => (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIdx(idx)}
                  onClick={item.action}
                  className={cn(
                    "flex w-full items-center justify-between gap-3 rounded-md px-2.5 py-2 text-left transition",
                    idx === activeIdx ? "bg-[var(--bg-elevated)]" : ""
                  )}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    {renderIcon(item.icon)}
                    <div className="min-w-0">
                      <div className="truncate text-[13px] text-[var(--text-primary)]">{item.title}</div>
                    </div>
                  </div>
                  <span className="num shrink-0 text-[11px] text-[var(--text-muted)]">
                    {item.group} · {item.subtitle}
                  </span>
                </button>
              ))
            )}
          </div>

          <div className="divider-t hidden items-center justify-between px-3.5 py-1.5 text-[10.5px] text-[var(--text-muted)] sm:flex">
            <span>↑↓ Select · ↵ Open · Esc Dismiss</span>
            <span className="num">{filtered.length} items</span>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
