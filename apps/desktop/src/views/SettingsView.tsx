import {
  Cloud,
  Code2,
  Database,
  Download,
  Moon,
  RotateCcw,
  ShieldCheck,
  Sun,
} from "lucide-react";
import { useState } from "react";
import { api, cn } from "../lib/api";
import {
  LAYER_META,
  STUDY_MODES,
  type PlacementLayer,
  type SnapshotPayload,
  type StudyMode,
} from "../types";

interface SettingsViewProps {
  data: SnapshotPayload;
  onToggleTheme: () => void;
  onUpdatePrefs: (layers: PlacementLayer[], mode: StudyMode, mins: number) => Promise<void>;
  onUpdateCloudUrl: (url: string) => Promise<void>;
  onResetSeed: () => Promise<void>;
}

export function SettingsView({
  data,
  onToggleTheme,
  onUpdatePrefs,
  onUpdateCloudUrl,
  onResetSeed,
}: SettingsViewProps) {
  const { settings } = data.state;
  const { jdk, snapshot_path } = data;
  const [cloudUrl, setCloudUrl] = useState(settings.alpha_cloud_url);
  const [targetMins, setTargetMins] = useState(settings.daily_target_minutes);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const toggleLayer = (layer: PlacementLayer) => {
    const exists = settings.active_layers.includes(layer);
    const next = exists
      ? settings.active_layers.filter((l) => l !== layer)
      : [...settings.active_layers, layer];
    void onUpdatePrefs(next.length > 0 ? next : [layer], settings.study_mode, targetMins);
  };

  const handleExport = async () => {
    const json = await api.exportSnapshotJson();
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "alpha-atlas-snapshot.json";
    a.click();
    URL.revokeObjectURL(url);
    setStatusMsg("Snapshot JSON exported.");
  };

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {/* Theme & Appearance */}
        <div className="glass-panel space-y-3 rounded-2xl p-5">
          <h3 className="text-sm font-bold">Appearance &amp; Theme</h3>
          <p className="text-xs text-[var(--text-muted)]">
            Glass / Vibrant Bento surface tokens with Indigo, Violet, and Cyan accents.
          </p>
          <button
            type="button"
            onClick={onToggleTheme}
            className="glass-subtle flex w-full items-center justify-between rounded-xl px-4 py-3 text-xs font-semibold hover:border-indigo-400/40"
          >
            <span className="flex items-center gap-2">
              {settings.theme === "dark" ? (
                <Moon className="h-4 w-4 text-indigo-400" />
              ) : (
                <Sun className="h-4 w-4 text-amber-400" />
              )}
              <span>
                {settings.theme === "dark" ? "Dark Glass Bento (Active)" : "Light Frosted Glass (Active)"}
              </span>
            </span>
            <span className="text-[var(--text-muted)]">Ctrl+Shift+L</span>
          </button>
        </div>

        {/* JDK 21 Sandbox */}
        <div className="glass-panel space-y-3 rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-bold">
              <Code2 className="h-4 w-4 text-cyan-400" /> Java Execution Sandbox
            </h3>
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-[10px] font-semibold",
                jdk.available ? "bg-emerald-500/20 text-emerald-400" : "bg-rose-500/20 text-rose-400"
              )}
            >
              {jdk.available ? "Ready" : "Missing"}
            </span>
          </div>
          <div className="glass-subtle rounded-xl p-3 font-mono text-[11px] text-[var(--text-secondary)]">
            <div>{jdk.version}</div>
            <div className="mt-1 text-[var(--text-muted)]">
              Timeout: {jdk.timeout_secs}s · Heap: {jdk.max_heap} · Output Cap: {jdk.output_cap_kb} KB
            </div>
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-emerald-400">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Isolated ephemeral temp directory; never runs inside Alpha Cloud.</span>
          </div>
        </div>
      </div>

      {/* Active Placement Layers */}
      <div className="glass-panel space-y-3 rounded-2xl p-5">
        <h3 className="text-sm font-bold">Active Preparation Layers</h3>
        <p className="text-xs text-[var(--text-muted)]">
          Combine any layers freely — the deterministic planner adapts your daily plan accordingly.
        </p>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {(["service_mnc", "core_sde", "product_sde"] as PlacementLayer[]).map((layer) => {
            const active = settings.active_layers.includes(layer);
            const meta = LAYER_META[layer];
            return (
              <button
                key={layer}
                type="button"
                onClick={() => toggleLayer(layer)}
                className={cn(
                  "glass-subtle rounded-xl p-3.5 text-left transition",
                  active && "border-indigo-400/50 bg-indigo-500/15"
                )}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold">{meta.short} · {meta.label}</span>
                  <span className={cn("h-2.5 w-2.5 rounded-full", active ? "bg-emerald-400" : "bg-slate-500")} />
                </div>
                <div className="mt-1 text-[11px] text-[var(--text-muted)]">{meta.desc}</div>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <div className="text-xs text-[var(--text-secondary)]">Default Mode:</div>
          {STUDY_MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => {
                setTargetMins(m.mins);
                void onUpdatePrefs(settings.active_layers, m.id, m.mins);
              }}
              className={cn(
                "rounded-full border px-3 py-1 text-xs transition",
                settings.study_mode === m.id
                  ? "gradient-accent border-transparent text-white"
                  : "border-[var(--glass-border)] text-[var(--text-secondary)]"
              )}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {/* Alpha Cloud Integration */}
      <div className="glass-panel space-y-3 rounded-2xl p-5">
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-sm font-bold">
            <Cloud className="h-4 w-4 text-indigo-400" /> Alpha Cloud Integration (Redmi A3x)
          </h3>
          <span className="rounded-full border border-amber-400/30 bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-amber-300">
            Phase 3 Planned
          </span>
        </div>
        <p className="text-xs text-[var(--text-muted)]">
          Sync endpoint mounts strictly at <code className="font-mono">/api/lc/v1/*</code> with a dedicated <code className="font-mono">alpha_atlas.db</code> SQLite WAL store, reusing Alpha Cloud auth &amp; Tailscale HTTPS without affecting CCTV or media streaming.
        </p>
        <div className="flex flex-wrap gap-2">
          <input
            value={cloudUrl}
            onChange={(e) => setCloudUrl(e.target.value)}
            className="glass-input h-9 min-w-[240px] flex-1 rounded-xl px-3 font-mono text-xs"
          />
          <button
            type="button"
            onClick={async () => {
              await onUpdateCloudUrl(cloudUrl);
              setStatusMsg("Alpha Cloud URL saved locally.");
            }}
            className="gradient-accent h-9 rounded-xl px-4 text-xs font-semibold text-white"
          >
            Save URL
          </button>
        </div>
        <div className="text-[11px] text-[var(--text-muted)]">
          Device ID: <code className="font-mono text-[var(--text-secondary)]">{settings.device_id}</code>
        </div>
      </div>

      {/* Local Data & Snapshot */}
      <div className="glass-panel space-y-3 rounded-2xl p-5">
        <h3 className="flex items-center gap-2 text-sm font-bold">
          <Database className="h-4 w-4 text-emerald-400" /> Local Persistence (Phase 1 Snapshot)
        </h3>
        <div className="glass-subtle rounded-xl p-3 font-mono text-[11px] text-[var(--text-secondary)]">
          <div className="break-all">{snapshot_path}</div>
          <div className="mt-1 text-[var(--text-muted)]">
            Last saved: {settings.last_snapshot_at} · Phase 2 upgrades transparently to SQLite WAL (+ Turso evaluation).
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void handleExport()}
            className="glass-subtle inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-xs font-medium hover:border-cyan-400/40"
          >
            <Download className="h-3.5 w-3.5" /> Export JSON Snapshot
          </button>
          <button
            type="button"
            onClick={async () => {
              await onResetSeed();
              setStatusMsg("Workspace reset to default seed data.");
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-rose-400/30 bg-rose-500/10 px-3.5 text-xs font-medium text-rose-300 hover:bg-rose-500/20"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset Seed Data
          </button>
        </div>
        {statusMsg && <div className="text-xs text-emerald-400">{statusMsg}</div>}
      </div>
    </div>
  );
}
