import {
  CheckCircle2,
  Code2,
  Minus,
  Moon,
  Search,
  Square,
  Sun,
  X,
} from "lucide-react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { cn, isTauriRuntime } from "../lib/api";
import { LAYER_META, type PlacementLayer, type ThemeMode } from "../types";

interface TitlebarProps {
  theme: ThemeMode;
  activeLayers: PlacementLayer[];
  lastSnapshotAt: string;
  onToggleTheme: () => void;
  onOpenPalette: () => void;
  onToggleLayer: (layer: PlacementLayer) => void;
}

export function Titlebar({
  theme,
  activeLayers,
  lastSnapshotAt,
  onToggleTheme,
  onOpenPalette,
  onToggleLayer,
}: TitlebarProps) {
  const handleMinimize = () => {
    if (isTauriRuntime()) void getCurrentWindow().minimize();
  };
  const handleMaximize = () => {
    if (isTauriRuntime()) void getCurrentWindow().toggleMaximize();
  };
  const handleClose = () => {
    if (isTauriRuntime()) void getCurrentWindow().close();
  };

  return (
    <header
      data-tauri-drag-region
      className="glass-panel relative z-30 flex h-[46px] shrink-0 select-none items-center justify-between border-x-0 border-t-0 px-3"
    >
      {/* Left: Brand & Layer pills */}
      <div className="flex items-center gap-3" data-tauri-drag-region>
        <div className="flex items-center gap-2 pr-1">
          <div className="gradient-accent flex h-7 w-7 items-center justify-center rounded-lg text-sm font-bold text-white shadow-lg shadow-indigo-500/25">
            α
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-sm font-semibold tracking-tight">Alpha Atlas</span>
            <span className="hidden text-[10px] font-medium uppercase tracking-widest text-[var(--text-muted)] sm:inline">
              OS
            </span>
          </div>
        </div>

        <div className="h-4 w-px bg-[var(--glass-border)]" />

        <div className="hidden items-center gap-1 md:flex">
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
                  "rounded-full border px-2 py-0.5 text-[11px] font-semibold transition",
                  active
                    ? "border-indigo-400/45 bg-indigo-500/20 text-indigo-200 shadow-sm shadow-indigo-500/20 light:text-indigo-700"
                    : "border-transparent text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-secondary)]"
                )}
              >
                {meta.short}
              </button>
            );
          })}
        </div>
      </div>

      {/* Center: Command Palette trigger */}
      <button
        type="button"
        onClick={onOpenPalette}
        className="glass-subtle group flex h-8 w-full max-w-[380px] items-center justify-between gap-2 rounded-xl px-3 text-xs text-[var(--text-muted)] transition hover:border-indigo-400/40 hover:text-[var(--text-secondary)]"
      >
        <span className="flex items-center gap-2 truncate">
          <Search className="h-3.5 w-3.5 shrink-0 text-indigo-400/80" />
          <span className="truncate">Search problems, notes, companies…</span>
        </span>
        <kbd className="hidden shrink-0 rounded-md border border-[var(--glass-border)] bg-[var(--surface-subtle)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-secondary)] sm:inline">
          Ctrl+K
        </kbd>
      </button>

      {/* Right: Sync indicator, theme toggle, window controls */}
      <div className="flex items-center gap-1.5">
        <div
          title={`Local snapshot saved: ${lastSnapshotAt} (Alpha Cloud sync wired in Phase 3)`}
          className="hidden items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-400 lg:flex"
        >
          <CheckCircle2 className="h-3 w-3" />
          <span>Local</span>
        </div>

        <div
          title="OpenJDK 21 Sandbox Ready"
          className="hidden items-center gap-1 rounded-full border border-cyan-500/20 bg-cyan-500/10 px-2 py-1 text-[11px] font-medium text-cyan-400 xl:flex"
        >
          <Code2 className="h-3 w-3" />
          <span>JDK 21</span>
        </div>

        <button
          type="button"
          onClick={onToggleTheme}
          title="Toggle Dark / Light Glass (Ctrl+Shift+L)"
          className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-secondary)] transition hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]"
        >
          {theme === "dark" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
        </button>

        <div className="mx-1 h-4 w-px bg-[var(--glass-border)]" />

        <div className="flex items-center">
          <button
            type="button"
            onClick={handleMinimize}
            aria-label="Minimize"
            className="flex h-7 w-8 items-center justify-center rounded-md text-[var(--text-secondary)] transition hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleMaximize}
            aria-label="Maximize"
            className="flex h-7 w-8 items-center justify-center rounded-md text-[var(--text-secondary)] transition hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]"
          >
            <Square className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close"
            className="flex h-7 w-8 items-center justify-center rounded-md text-[var(--text-secondary)] transition hover:bg-rose-500/85 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </header>
  );
}
