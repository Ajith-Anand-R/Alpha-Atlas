import { cn } from "../lib/api";
import {
  LAYER_META,
  type ApplicationStage,
  type Difficulty,
  type PlacementLayer,
  type ProblemStatus,
} from "../types";

export function LayerBadge({ layer }: { layer: PlacementLayer }) {
  const meta = LAYER_META[layer];
  const color =
    layer === "service_mnc"
      ? "border-sky-400/30 bg-sky-500/15 text-sky-400"
      : layer === "core_sde"
        ? "border-indigo-400/30 bg-indigo-500/15 text-indigo-400"
        : "border-violet-400/30 bg-violet-500/15 text-violet-400";
  return (
    <span className={cn("inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold", color)}>
      {meta.short}
    </span>
  );
}

export function DifficultyBadge({ difficulty }: { difficulty: Difficulty }) {
  const color =
    difficulty === "easy"
      ? "border-emerald-400/30 bg-emerald-500/15 text-emerald-400"
      : difficulty === "medium"
        ? "border-amber-400/30 bg-amber-500/15 text-amber-400"
        : "border-rose-400/30 bg-rose-500/15 text-rose-400";
  return (
    <span className={cn("inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold capitalize", color)}>
      {difficulty}
    </span>
  );
}

export function StatusBadge({ status }: { status: ProblemStatus }) {
  const map: Record<ProblemStatus, { label: string; cls: string }> = {
    solved: { label: "Solved", cls: "border-emerald-400/30 bg-emerald-500/15 text-emerald-400" },
    review: { label: "Review", cls: "border-amber-400/30 bg-amber-500/15 text-amber-400" },
    attempted: { label: "Attempted", cls: "border-cyan-400/30 bg-cyan-500/15 text-cyan-400" },
    todo: { label: "Todo", cls: "border-[var(--glass-border)] bg-[var(--surface-subtle)] text-[var(--text-muted)]" },
  };
  const info = map[status];
  return (
    <span className={cn("inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold", info.cls)}>
      {info.label}
    </span>
  );
}

export function StageBadge({ stage }: { stage: ApplicationStage }) {
  const map: Record<ApplicationStage, string> = {
    saved: "border-slate-400/30 bg-slate-500/15 text-slate-300",
    applied: "border-sky-400/30 bg-sky-500/15 text-sky-400",
    assessment: "border-amber-400/30 bg-amber-500/15 text-amber-400",
    interview: "border-violet-400/30 bg-violet-500/15 text-violet-400",
    offer: "border-emerald-400/30 bg-emerald-500/15 text-emerald-400",
    rejected: "border-rose-400/30 bg-rose-500/15 text-rose-400",
  };
  return (
    <span className={cn("inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold capitalize", map[stage])}>
      {stage}
    </span>
  );
}

export function ProgressRing({
  value,
  size = 64,
  stroke = 6,
  label,
}: {
  value: number;
  size?: number;
  stroke?: number;
  label?: string;
}) {
  const radius = (size - stroke) / 2;
  const circ = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, value));
  const offset = circ - (clamped / 100) * circ;

  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <defs>
          <linearGradient id="alphaRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#6366f1" />
            <stop offset="55%" stopColor="#8b5cf6" />
            <stop offset="100%" stopColor="#06b6d4" />
          </linearGradient>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgba(148,163,184,0.18)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="url(#alphaRingGrad)"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={offset}
          style={{ transition: "stroke-dashoffset 450ms ease" }}
        />
      </svg>
      <div className="absolute flex flex-col items-center leading-none">
        <span className="font-mono text-sm font-bold">{clamped}%</span>
        {label && <span className="mt-0.5 text-[9px] text-[var(--text-muted)]">{label}</span>}
      </div>
    </div>
  );
}
