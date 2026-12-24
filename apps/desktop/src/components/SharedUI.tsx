import type { ReactNode } from "react";
import { cn } from "../lib/api";
import {
  LAYER_META,
  type ApplicationStage,
  type Difficulty,
  type PlacementLayer,
  type ProblemStatus,
} from "../types";

export function AtlasMark({ size = 22 }: { size?: number }) {
  return (
    <img
      src="/logo.png"
      alt="Alpha Atlas"
      width={size}
      height={size}
      className="shrink-0 rounded-[5px] object-contain"
      style={{ width: size, height: size }}
    />
  );
}

/** Crisp segmented progress bar inspired by focused terminal/coding trackers. */
export function BlockProgress({
  value,
  segments = 28,
  color = "var(--accent)",
}: {
  value: number;
  segments?: number;
  color?: string;
}) {
  const clamped = Math.max(0, Math.min(100, value));
  const filled = Math.round((clamped / 100) * segments);
  return (
    <div
      className="flex flex-1 items-center gap-[3px]"
      role="progressbar"
      aria-valuenow={Math.round(clamped)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      {Array.from({ length: segments }).map((_, i) => (
        <span
          key={i}
          className="h-2.5 flex-1 rounded-[2px] transition-colors duration-150"
          style={{
            background: i < filled ? color : "var(--bg-elevated)",
          }}
        />
      ))}
    </div>
  );
}

export function LayerTag({ layer }: { layer: PlacementLayer }) {
  return (
    <span
      title={LAYER_META[layer].label}
      className="num inline-flex items-center rounded-[4px] border border-[var(--border-default)] px-1.5 py-0.5 font-mono text-[11px] font-medium text-[var(--text-secondary)]"
    >
      {LAYER_META[layer].short}
    </span>
  );
}

export const LayerBadge = LayerTag;

export function DifficultyDot({ difficulty, showLabel = true }: { difficulty: Difficulty; showLabel?: boolean }) {
  const color =
    difficulty === "easy"
      ? "var(--success)"
      : difficulty === "medium"
        ? "var(--warning)"
        : "var(--danger)";
  return (
    <span className="inline-flex items-center gap-1.5 text-[13px] font-medium capitalize" style={{ color }}>
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: color }} />
      {showLabel && <span>{difficulty}</span>}
    </span>
  );
}

export function DifficultyBadge({ difficulty }: { difficulty: Difficulty }) {
  return <DifficultyDot difficulty={difficulty} showLabel />;
}

export function StatusIndicator({ status }: { status: ProblemStatus }) {
  const map: Record<ProblemStatus, { label: string; dot: string; text: string }> = {
    solved: { label: "Solved", dot: "var(--success)", text: "var(--text-primary)" },
    review: { label: "Review", dot: "var(--warning)", text: "var(--warning)" },
    attempted: { label: "Attempted", dot: "var(--info)", text: "var(--text-secondary)" },
    todo: { label: "Todo", dot: "var(--border-strong)", text: "var(--text-muted)" },
  };
  const info = map[status];
  return (
    <span className="inline-flex items-center gap-1.5 text-[13px]" style={{ color: info.text }}>
      <span
        className="h-2 w-2 rounded-full"
        style={{
          background: status === "todo" ? "transparent" : info.dot,
          border: status === "todo" ? `1.5px solid ${info.dot}` : undefined,
        }}
      />
      <span>{info.label}</span>
    </span>
  );
}

export const StatusBadge = StatusIndicator;

export function StageText({ stage }: { stage: ApplicationStage }) {
  const map: Record<ApplicationStage, { label: string; color: string }> = {
    saved: { label: "Saved", color: "var(--text-muted)" },
    applied: { label: "Applied", color: "var(--text-secondary)" },
    assessment: { label: "Assessment", color: "var(--warning)" },
    interview: { label: "Interview", color: "var(--accent)" },
    offer: { label: "Offer", color: "var(--success)" },
    rejected: { label: "Rejected", color: "var(--danger)" },
  };
  const info = map[stage];
  return (
    <span className="inline-flex items-center gap-1.5 text-[13px] font-medium" style={{ color: info.color }}>
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: info.color }} />
      {info.label}
    </span>
  );
}

export const StageBadge = StageText;

export function SectionLabel({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2 pb-2.5">
      <h3 className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
        {children}
      </h3>
      {right}
    </div>
  );
}

export function MeterBar({ value, tone = "accent", height = 4 }: { value: number; tone?: "accent" | "success" | "warning" | "danger" | "neutral"; height?: number }) {
  const color =
    tone === "success"
      ? "var(--success)"
      : tone === "warning"
        ? "var(--warning)"
        : tone === "danger"
          ? "var(--danger)"
          : tone === "neutral"
            ? "var(--text-secondary)"
            : "var(--accent)";
  const clamped = Math.max(0, Math.min(100, value));
  return (
    <div className="w-full overflow-hidden rounded-[2px] bg-[var(--bg-elevated)]" style={{ height }}>
      <div
        className="h-full rounded-[2px]"
        style={{ width: `${clamped}%`, background: color, transition: "width 220ms var(--ease-ui)" }}
      />
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center gap-2.5 px-6 py-14 text-center", className)}>
      <div className="mb-1 flex h-10 w-10 items-center justify-center rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-muted)]">
        {icon}
      </div>
      <div className="text-[15px] font-semibold text-[var(--text-primary)]">{title}</div>
      <p className="max-w-sm text-[13.5px] leading-relaxed text-[var(--text-muted)]">{description}</p>
      {action && <div className="pt-2">{action}</div>}
    </div>
  );
}
