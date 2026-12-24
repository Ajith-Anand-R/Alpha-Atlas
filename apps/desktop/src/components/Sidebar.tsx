import * as Tooltip from "@radix-ui/react-tooltip";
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
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
} from "lucide-react";
import type { ComponentType } from "react";
import { cn } from "../lib/api";
import type { ViewId } from "../types";
import { MeterBar } from "./SharedUI";

export interface NavItem {
  id: ViewId;
  label: string;
  shortLabel: string;
  shortcut: string;
  group: "Focus" | "Practice" | "Career" | "System";
  icon: ComponentType<{ className?: string }>;
}

export const NAV_ITEMS: NavItem[] = [
  { id: "today", label: "Today", shortLabel: "Today", shortcut: "1", group: "Focus", icon: Home },
  { id: "recall", label: "Recall", shortLabel: "Recall", shortcut: "4", group: "Focus", icon: BrainCircuit },
  { id: "problems", label: "Problems", shortLabel: "Problems", shortcut: "2", group: "Practice", icon: ListChecks },
  { id: "roadmap", label: "Roadmap", shortLabel: "Roadmap", shortcut: "3", group: "Practice", icon: GitBranch },
  { id: "java", label: "Java & CS", shortLabel: "Java", shortcut: "5", group: "Practice", icon: Code2 },
  { id: "board", label: "Applications", shortLabel: "Pipeline", shortcut: "8", group: "Career", icon: Briefcase },
  { id: "resumes", label: "Resume Vault", shortLabel: "Resumes", shortcut: "7", group: "Career", icon: FileText },
  { id: "notes", label: "Notes", shortLabel: "Notes", shortcut: "6", group: "Career", icon: BookOpen },
  { id: "analytics", label: "Analytics", shortLabel: "Stats", shortcut: "9", group: "System", icon: BarChart3 },
  { id: "settings", label: "Settings", shortLabel: "Settings", shortcut: "0", group: "System", icon: Settings },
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
  const groups: NavItem["group"][] = ["Focus", "Practice", "Career", "System"];

  return (
    <Tooltip.Provider delayDuration={180}>
      <aside
        className={cn(
          "divider-r relative z-20 flex h-full shrink-0 flex-col transition-[width] duration-150",
          collapsed ? "w-[56px]" : "w-[224px]"
        )}
        style={{ background: "var(--bg-sidebar)" }}
      >
        <nav className="flex-1 space-y-4 overflow-y-auto px-2 py-3">
          {groups.map((group) => {
            const items = NAV_ITEMS.filter((n) => n.group === group);
            return (
              <div key={group} className="space-y-0.5">
                {!collapsed && (
                  <div className="px-2 pb-1 text-[10.5px] font-medium uppercase tracking-[0.06em] text-[var(--text-muted)]">
                    {group}
                  </div>
                )}
                {items.map((item) => {
                  const Icon = item.icon;
                  const active = activeView === item.id;
                  const button = (
                    <button
                      type="button"
                      onClick={() => onSelect(item.id)}
                      className={cn(
                        "relative flex h-[34px] w-full items-center gap-2.5 rounded-md px-2.5 text-[13.5px] transition",
                        active
                          ? "bg-[var(--bg-elevated)] font-medium text-[var(--text-primary)]"
                          : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                      )}
                    >
                      {active && (
                        <span
                          className="absolute left-0 top-1.5 h-[18px] w-[2px] rounded-r"
                          style={{ background: "var(--accent)" }}
                        />
                      )}
                      <Icon
                        className={cn(
                          "h-[15px] w-[15px] shrink-0",
                          active ? "text-[var(--accent)]" : "text-[var(--text-muted)]"
                        )}
                      />
                      {!collapsed && (
                        <>
                          <span className="flex-1 truncate text-left">{item.label}</span>
                          {item.id === "recall" && overdueRecall > 0 && (
                            <span
                              className="num font-mono text-[11px] font-medium"
                              style={{ color: "var(--danger)" }}
                            >
                              {overdueRecall}
                            </span>
                          )}
                        </>
                      )}
                      {collapsed && item.id === "recall" && overdueRecall > 0 && (
                        <span
                          className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full"
                          style={{ background: "var(--danger)" }}
                        />
                      )}
                    </button>
                  );

                  return collapsed ? (
                    <Tooltip.Root key={item.id}>
                      <Tooltip.Trigger asChild>{button}</Tooltip.Trigger>
                      <Tooltip.Portal>
                        <Tooltip.Content
                          side="right"
                          sideOffset={8}
                          className="surface-popover z-50 rounded-md px-2.5 py-1.5 text-[12px] text-[var(--text-primary)]"
                        >
                          {item.label}
                          <span className="ml-2 font-mono text-[10px] text-[var(--text-muted)]">
                            Ctrl+{item.shortcut}
                          </span>
                        </Tooltip.Content>
                      </Tooltip.Portal>
                    </Tooltip.Root>
                  ) : (
                    <div key={item.id}>{button}</div>
                  );
                })}
              </div>
            );
          })}
        </nav>

        {/* Bottom Progress Footer */}
        <div className="divider-t p-2.5">
          {!collapsed ? (
            <div className="space-y-2 px-0.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-[var(--text-secondary)]">Daily plan</span>
                <span className="num font-mono text-[var(--text-muted)]">
                  {completedTasks}/{totalTasks} · {pct}%
                </span>
              </div>
              <MeterBar value={pct} tone={pct === 100 && totalTasks > 0 ? "success" : "accent"} height={3} />
              <div className="flex items-center justify-between pt-0.5 text-[11px] text-[var(--text-muted)]">
                <span className="num">{streakDays}d streak</span>
                <button
                  type="button"
                  onClick={onToggleCollapse}
                  aria-label="Collapse sidebar"
                  className="rounded p-1 hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                >
                  <PanelLeftClose className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Expand sidebar"
              className="flex w-full items-center justify-center rounded-md py-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          )}
        </div>
      </aside>
    </Tooltip.Provider>
  );
}
