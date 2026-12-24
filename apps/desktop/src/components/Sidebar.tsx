import {
  BarChart3,
  BookOpen,
  BrainCircuit,
  Briefcase,
  ChevronLeft,
  ChevronRight,
  Code2,
  FileText,
  Flame,
  GitBranch,
  LayoutDashboard,
  ListChecks,
  Settings,
} from "lucide-react";
import type { ComponentType } from "react";
import { cn } from "../lib/api";
import type { ViewId } from "../types";

export interface NavItem {
  id: ViewId;
  label: string;
  shortcut: string;
  group: "Core" | "Mastery" | "Placement" | "System";
  icon: ComponentType<{ className?: string }>;
}

export const NAV_ITEMS: NavItem[] = [
  { id: "today", label: "Today", shortcut: "1", group: "Core", icon: LayoutDashboard },
  { id: "problems", label: "Problems", shortcut: "2", group: "Core", icon: ListChecks },
  { id: "roadmap", label: "DSA Roadmap", shortcut: "3", group: "Core", icon: GitBranch },
  { id: "recall", label: "Recall Queue", shortcut: "4", group: "Core", icon: BrainCircuit },
  { id: "java", label: "Java Studio", shortcut: "5", group: "Mastery", icon: Code2 },
  { id: "notes", label: "Notes Vault", shortcut: "6", group: "Mastery", icon: BookOpen },
  { id: "resumes", label: "Resume Vault", shortcut: "7", group: "Placement", icon: FileText },
  { id: "board", label: "Applications", shortcut: "8", group: "Placement", icon: Briefcase },
  { id: "analytics", label: "Analytics", shortcut: "9", group: "System", icon: BarChart3 },
  { id: "settings", label: "Settings", shortcut: "0", group: "System", icon: Settings },
];

interface SidebarProps {
  activeView: ViewId;
  collapsed: boolean;
  streakDays: number;
  completedTasks: number;
  totalTasks: number;
  overdueRecall: number;
  onSelect: (view: ViewId) => void;
  onToggleCollapse: () => void;
}

export function Sidebar({
  activeView,
  collapsed,
  streakDays,
  completedTasks,
  totalTasks,
  overdueRecall,
  onSelect,
  onToggleCollapse,
}: SidebarProps) {
  const pct = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;
  const groups: NavItem["group"][] = ["Core", "Mastery", "Placement", "System"];

  return (
    <aside
      className={cn(
        "glass-panel relative z-20 flex h-full shrink-0 flex-col border-y-0 border-l-0 transition-[width] duration-200",
        collapsed ? "w-[68px]" : "w-[228px]"
      )}
    >
      <nav className="flex-1 space-y-4 overflow-y-auto px-2.5 py-4">
        {groups.map((group) => {
          const items = NAV_ITEMS.filter((n) => n.group === group);
          return (
            <div key={group} className="space-y-1">
              {!collapsed && (
                <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-widest text-[var(--text-muted)]">
                  {group}
                </div>
              )}
              {items.map((item) => {
                const Icon = item.icon;
                const active = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelect(item.id)}
                    title={collapsed ? `${item.label} (Ctrl+${item.shortcut})` : undefined}
                    className={cn(
                      "group relative flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-sm font-medium transition",
                      active
                        ? "bg-gradient-to-r from-indigo-500/25 via-violet-500/18 to-cyan-500/10 text-[var(--text-primary)] shadow-inner shadow-indigo-400/15 ring-1 ring-indigo-400/30"
                        : "text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]"
                    )}
                  >
                    <Icon
                      className={cn(
                        "h-4 w-4 shrink-0 transition",
                        active ? "text-indigo-400" : "text-[var(--text-muted)] group-hover:text-[var(--text-primary)]"
                      )}
                    />
                    {!collapsed && (
                      <>
                        <span className="flex-1 truncate text-left">{item.label}</span>
                        {item.id === "recall" && overdueRecall > 0 && (
                          <span className="rounded-full bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-rose-400">
                            {overdueRecall}
                          </span>
                        )}
                      </>
                    )}
                    {collapsed && item.id === "recall" && overdueRecall > 0 && (
                      <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-rose-500" />
                    )}
                  </button>
                );
              })}
            </div>
          );
        })}
      </nav>

      {/* Bottom daily progress card */}
      <div className="border-t border-[var(--glass-border)] p-2.5">
        {!collapsed ? (
          <div className="glass-subtle rounded-xl p-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-400">
                <Flame className="h-3.5 w-3.5" />
                <span>{streakDays}d streak</span>
              </div>
              <span className="font-mono text-[11px] text-[var(--text-secondary)]">{pct}%</span>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="gradient-accent h-full rounded-full transition-all duration-300"
                style={{ width: `${pct}%` }}
              />
            </div>
            <div className="mt-1.5 text-[11px] text-[var(--text-muted)]">
              {completedTasks} of {totalTasks} plan tasks done
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-1 py-1 text-amber-400" title={`${streakDays} day streak`}>
            <Flame className="h-4 w-4" />
            <span className="font-mono text-[10px] font-semibold">{streakDays}</span>
          </div>
        )}

        <button
          type="button"
          onClick={onToggleCollapse}
          className="mt-2 flex w-full items-center justify-center rounded-lg py-1.5 text-[var(--text-muted)] transition hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]"
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
        </button>
      </div>
    </aside>
  );
}
