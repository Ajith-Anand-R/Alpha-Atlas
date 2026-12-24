import { Flame } from "lucide-react";
import type { WeeklyPoint } from "../types";

export function ActivityHeatmap({
  weekly,
  streakDays,
  isPreview,
}: {
  weekly: WeeklyPoint[];
  streakDays: number;
  isPreview: boolean;
}) {
  const maxMins = Math.max(1, ...weekly.map((w) => w.minutes));
  const totalMins = weekly.reduce((a, w) => a + w.minutes, 0);
  const activeDays = weekly.filter((w) => w.minutes > 0).length;

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-7 gap-1.5">
        {weekly.map((day) => {
          const r = day.minutes / maxMins;
          const bg =
            day.minutes === 0
              ? "var(--bg-secondary)"
              : r < 0.35
                ? "rgba(52, 211, 153, 0.22)"
                : r < 0.65
                  ? "rgba(52, 211, 153, 0.45)"
                  : r < 0.85
                    ? "rgba(52, 211, 153, 0.72)"
                    : "var(--success)";
          return (
            <div
              key={day.day}
              title={`${day.day}: ${day.minutes} min · ${day.items} completed`}
              className="group flex flex-col items-center gap-1.5"
            >
              <div
                className="h-7 w-full rounded-[5px] transition-transform duration-150 group-hover:scale-[1.06]"
                style={{
                  background: bg,
                  boxShadow: "inset 0 0 0 1px var(--border-hairline)",
                }}
              />
              <span className="text-[11px] font-medium text-[var(--text-muted)]">
                {day.day.slice(0, 2)}
              </span>
            </div>
          );
        })}
      </div>

      <div className="flex items-center justify-between text-[12px]">
        <span
          className="num inline-flex items-center gap-1.5 font-medium"
          style={{ color: streakDays > 0 ? "var(--accent)" : "var(--text-muted)" }}
        >
          <Flame className="h-3.5 w-3.5" />
          {streakDays}d streak
        </span>
        <span className="num font-mono text-[11.5px] text-[var(--text-muted)]">
          {activeDays}/7 days · {totalMins}m
        </span>
      </div>

      {isPreview && (
        <p className="text-[11px] text-[var(--text-muted)]">
          Preview sample activity
        </p>
      )}
    </div>
  );
}
