import { Check, Lock } from "lucide-react";
import { cn } from "../lib/api";
import type { DsaNode } from "../types";

function ProgressRing({ pct, color }: { pct: number; color: string }) {
  const r = 8;
  const c = 2 * Math.PI * r;
  const offset = c * (1 - Math.max(0, Math.min(100, pct)) / 100);
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" className="-rotate-90" aria-hidden="true">
      <circle cx="10" cy="10" r={r} fill="none" stroke="var(--border-default)" strokeWidth="2" />
      <circle
        cx="10"
        cy="10"
        r={r}
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={offset}
        style={{ transition: "stroke-dashoffset 280ms var(--ease-out)" }}
      />
    </svg>
  );
}

export function TopicTimeline({
  nodes,
  activeId,
  onSelect,
}: {
  nodes: DsaNode[];
  activeId: string;
  onSelect: (nodeId: string) => void;
}) {
  return (
    <ol className="relative space-y-0.5" aria-label="Learning path progression">
      {nodes.map((node, idx) => {
        const isLast = idx === nodes.length - 1;
        const isDone = node.status === "mastered";
        const isLocked = node.status === "locked";
        const isActive = node.id === activeId;
        const hasPartial = !isDone && !isActive && node.mastery_pct > 0;

        return (
          <li key={node.id} className="relative">
            {/* Vertical connecting progression rail */}
            {!isLast && (
              <span
                aria-hidden="true"
                className="absolute left-[17px] top-[28px] h-[calc(100%-10px)] w-[1.5px]"
                style={{
                  background: isDone ? "var(--success)" : "var(--border-subtle)",
                  opacity: isDone ? 0.55 : 1,
                }}
              />
            )}

            <button
              type="button"
              onClick={() => onSelect(node.id)}
              aria-current={isActive ? "step" : undefined}
              className={cn(
                "group relative flex w-full items-center gap-3 rounded-[var(--radius-sm)] px-2 py-2 text-left transition-colors",
                isActive ? "bg-[var(--bg-secondary)]" : "hover:bg-[var(--bg-hover)]"
              )}
            >
              {/* Status node (communicated by shape + icon, not color alone) */}
              <span className="relative z-10 flex h-5 w-5 shrink-0 items-center justify-center">
                {isDone ? (
                  <span
                    className="flex h-5 w-5 items-center justify-center rounded-full"
                    style={{ background: "var(--success)", color: "var(--text-inverse)" }}
                    title="Mastered"
                  >
                    <Check className="h-3 w-3 stroke-[3]" />
                  </span>
                ) : isActive ? (
                  <span
                    className="flex h-5 w-5 items-center justify-center rounded-full border-2"
                    style={{ borderColor: "var(--accent)", background: "var(--bg-surface)" }}
                    title="Current chapter"
                  >
                    <span className="h-2 w-2 rounded-full" style={{ background: "var(--accent)" }} />
                  </span>
                ) : isLocked ? (
                  <span
                    className="flex h-5 w-5 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)]"
                    title="Locked"
                  >
                    <Lock className="h-2.5 w-2.5" />
                  </span>
                ) : hasPartial ? (
                  <span title={`${node.mastery_pct}% complete`} className="bg-[var(--bg-surface)] rounded-full">
                    <ProgressRing pct={node.mastery_pct} color="var(--info)" />
                  </span>
                ) : (
                  <span
                    className="h-2.5 w-2.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)]"
                    title="Upcoming"
                  />
                )}
              </span>

              <div className="min-w-0 flex-1">
                <div
                  className={cn(
                    "truncate text-[13.5px] leading-snug transition-colors",
                    isActive
                      ? "font-semibold text-[var(--text-primary)]"
                      : isDone
                        ? "font-medium text-[var(--text-secondary)] group-hover:text-[var(--text-primary)]"
                        : "text-[var(--text-muted)] group-hover:text-[var(--text-secondary)]"
                  )}
                >
                  {node.title}
                </div>
                {isActive && (
                  <div className="truncate text-[11.5px] text-[var(--text-muted)]">
                    {node.subtitle}
                  </div>
                )}
              </div>

              {/* Show numeric progress only when active or on hover to eliminate visual noise */}
              <span
                className={cn(
                  "num shrink-0 font-mono text-[11px] transition-opacity",
                  isActive
                    ? "opacity-100 text-[var(--accent)]"
                    : "opacity-0 text-[var(--text-muted)] group-hover:opacity-100"
                )}
              >
                {node.mastery_pct}%
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
