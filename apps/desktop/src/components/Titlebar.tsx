import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  Minus,
  Moon,
  PanelRight,
  Pause,
  Play,
  RotateCcw,
  Search,
  Square,
  Sun,
  X,
} from "lucide-react";
import { cn, isTauriRuntime } from "../lib/api";
import { LAYER_META, type JdkStatus, type PlacementLayer, type ThemeMode, type ViewId } from "../types";
import { AtlasMark } from "./SharedUI";
import { NAV_ITEMS } from "./Sidebar";

interface TitlebarProps {
  activeView: ViewId;
  theme: ThemeMode;
  activeLayers: PlacementLayer[];
  lastSnapshotAt: string;
  jdk: JdkStatus;
  inspectorOpen: boolean;
  showInspectorToggle: boolean;
  timerSecs: number;
  timerRunning: boolean;
  onToggleTimer: () => void;
  onResetTimer: () => void;
  onToggleInspector: () => void;
  onToggleTheme: () => void;
  onOpenPalette: () => void;
  onToggleLayer: (layer: PlacementLayer) => void;
}

export function Titlebar({
  activeView,
  theme,
  activeLayers,
  lastSnapshotAt,
  jdk,
  inspectorOpen,
  showInspectorToggle,
  timerSecs,
  timerRunning,
  onToggleTimer,
  onResetTimer,
  onToggleInspector,
  onToggleTheme,
  onOpenPalette,
  onToggleLayer,
}: TitlebarProps) {
  const inTauri = isTauriRuntime();
  const current = NAV_ITEMS.find((n) => n.id === activeView);
  const fmt = `${String(Math.floor(timerSecs / 60)).padStart(2, "0")}:${String(timerSecs % 60).padStart(2, "0")}`;

  return (
    <header
      data-tauri-drag-region
      className="surface-app divider-b relative z-30 flex h-[40px] shrink-0 select-none items-center justify-between gap-2 px-2.5"
    >
      {/* Left: Brand & Active View */}
      <div className="flex min-w-0 items-center gap-2.5" data-tauri-drag-region>
        <div className="flex items-center gap-2 pl-0.5">
          <AtlasMark size={20} />
          <span className="text-[13px] font-semibold tracking-tight text-[var(--text-primary)]">
            Alpha Atlas
          </span>
        </div>

        <span className="text-[var(--border-strong)]">/</span>
        <span className="truncate text-[12.5px] text-[var(--text-secondary)]">
          {current?.label ?? "Workspace"}
        </span>

        <div className="ml-2 hidden items-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-0.5 lg:flex">
          {(["service_mnc", "core_sde", "product_sde"] as PlacementLayer[]).map((layer) => {
            const active = activeLayers.includes(layer);
            const meta = LAYER_META[layer];
            return (
              <button
                key={layer}
                type="button"
                onClick={() => onToggleLayer(layer)}
                title={`${meta.label}: ${meta.desc}`}
                className={cn(
                  "rounded-[4px] px-2 py-0.5 font-mono text-[10.5px] font-medium transition",
                  active
                    ? "bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                    : "text-[var(--text-muted)] hover:text-[var(--text-secondary)]"
                )}
              >
                {meta.short}
              </button>
            );
          })}
        </div>
      </div>

      {/* Center: Compact Command Trigger */}
      <button
        type="button"
        onClick={onOpenPalette}
        className="flex h-[26px] w-full max-w-[300px] items-center justify-between gap-2 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 text-[12px] text-[var(--text-muted)] transition hover:border-[var(--border-default)] hover:text-[var(--text-secondary)]"
      >
        <span className="flex items-center gap-1.5 truncate">
          <Search className="h-3 w-3 shrink-0" />
          <span className="truncate">Command…</span>
        </span>
        <kbd className="kbd hidden sm:inline">Ctrl+K</kbd>
      </button>

      {/* Right: Timer, Status, Controls */}
      <div className="flex shrink-0 items-center gap-1">
        {/* Unobtrusive Persistent Study Timer */}
        <div className="mr-1 hidden items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-1.5 py-0.5 md:flex">
          <button
            type="button"
            onClick={onToggleTimer}
            aria-label={timerRunning ? "Pause study timer" : "Start study timer"}
            className="rounded p-0.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            {timerRunning ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
          </button>
          <span
            className="num font-mono text-[11px] font-medium"
            style={{ color: timerRunning ? "var(--accent)" : "var(--text-secondary)" }}
          >
            {fmt}
          </span>
          {timerSecs > 0 && (
            <button
              type="button"
              onClick={onResetTimer}
              aria-label="Reset study timer"
              className="rounded p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              <RotateCcw className="h-2.5 w-2.5" />
            </button>
          )}
        </div>

        {/* Honest Storage / Preview Indicator */}
        <div
          title={
            inTauri
              ? `Local snapshot: ${lastSnapshotAt}${jdk.available ? " · JDK 21 ready" : ""}`
              : "Browser Preview Mode (localStorage)"
          }
          className="hidden items-center gap-1.5 px-2 text-[11px] text-[var(--text-muted)] xl:flex"
        >
          <span
            className="h-1.5 w-1.5 rounded-full"
            style={{ background: inTauri ? "var(--success)" : "var(--warning)" }}
          />
          <span>{inTauri ? "Local" : "Preview"}</span>
        </div>

        {showInspectorToggle && (
          <button
            type="button"
            onClick={onToggleInspector}
            title="Toggle contextual panel (Ctrl+\)"
            aria-label="Toggle right panel"
            className={cn(
              "flex h-7 w-7 items-center justify-center rounded-md transition",
              inspectorOpen
                ? "bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                : "text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            )}
          >
            <PanelRight className="h-3.5 w-3.5" />
          </button>
        )}

        <button
          type="button"
          onClick={onToggleTheme}
          title="Toggle theme (Ctrl+Shift+L)"
          aria-label="Toggle theme"
          className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
        >
          {theme === "dark" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
        </button>

        {inTauri && (
          <>
            <div className="mx-1 h-3.5 w-px bg-[var(--border-subtle)]" />
            <div className="flex items-center">
              <button
                type="button"
                onClick={() => void getCurrentWindow().minimize()}
                aria-label="Minimize"
                className="flex h-7 w-8 items-center justify-center rounded text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => void getCurrentWindow().toggleMaximize()}
                aria-label="Maximize"
                className="flex h-7 w-8 items-center justify-center rounded text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              >
                <Square className="h-2.5 w-2.5" />
              </button>
              <button
                type="button"
                onClick={() => void getCurrentWindow().close()}
                aria-label="Close"
                className="flex h-7 w-8 items-center justify-center rounded text-[var(--text-muted)] hover:bg-[#dc2626] hover:text-white"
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
