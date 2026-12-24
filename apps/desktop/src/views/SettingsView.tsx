import { Download, Moon, RotateCcw, Save, Sun, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { SectionLabel } from "../components/SharedUI";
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
  onUpdateProfile: (userName: string, mins: number, streak: number) => Promise<void>;
  onUpdatePrefs: (layers: PlacementLayer[], mode: StudyMode, mins: number) => Promise<void>;
  onUpdateCloudUrl: (url: string) => Promise<void>;
  onSaveNow: () => Promise<void>;
  onImportJson: (json: string) => Promise<void>;
  onResetSeed: () => Promise<void>;
}

const SHORTCUTS = [
  ["Ctrl+K", "Command palette"],
  ["Ctrl+1 … 9", "Switch views"],
  ["Ctrl+0", "Settings"],
  ["Ctrl+\\", "Toggle right inspector (Today)"],
  ["Ctrl+Shift+L", "Toggle Dark / Light"],
  ["Ctrl+Enter", "Run Java (Java & CS)"],
  ["Space / H / 1–4", "Reveal / Hint / Rate (Recall)"],
];

export function SettingsView({
  data,
  onToggleTheme,
  onUpdateProfile,
  onUpdatePrefs,
  onUpdateCloudUrl,
  onSaveNow,
  onImportJson,
  onResetSeed,
}: SettingsViewProps) {
  const { settings } = data.state;
  const { jdk, snapshot_path } = data;
  const [userName, setUserName] = useState(settings.user_name);
  const [cloudUrl, setCloudUrl] = useState(settings.alpha_cloud_url);
  const [targetMins, setTargetMins] = useState(settings.daily_target_minutes);
  const [streakDays, setStreakDays] = useState(settings.streak_days);
  const [confirmReset, setConfirmReset] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const toggleLayer = (layer: PlacementLayer) => {
    const exists = settings.active_layers.includes(layer);
    const next = exists ? settings.active_layers.filter((l) => l !== layer) : [...settings.active_layers, layer];
    void onUpdatePrefs(next.length ? next : [layer], settings.study_mode, targetMins);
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
  };

  return (
    <div className="mx-auto max-w-[740px] space-y-8 px-4 py-6 sm:px-6">
      <div className="divider-b pb-4">
        <h1 className="text-[22px] font-semibold tracking-[-0.025em]">Settings</h1>
        <p className="mt-0.5 text-[12.5px] text-[var(--text-muted)]">
          Workspace preferences, preparation layers, local storage, and sync.
        </p>
      </div>

      {/* Profile & Target */}
      <section className="space-y-4">
        <SectionLabel>Profile &amp; Daily Budget</SectionLabel>
        <div className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
          <div className="flex flex-col justify-between gap-2 py-3 sm:flex-row sm:items-center">
            <span className="text-[13px] text-[var(--text-primary)]">Display name</span>
            <input value={userName} onChange={(e) => setUserName(e.target.value)} className="input-field h-8 w-full px-2.5 sm:w-56" />
          </div>
          <div className="flex flex-col justify-between gap-2 py-3 sm:flex-row sm:items-center">
            <span className="text-[13px] text-[var(--text-primary)]">Daily study target</span>
            <div className="flex items-center gap-3 sm:w-56">
              <input type="range" min={30} max={480} step={15} value={targetMins} onChange={(e) => setTargetMins(Number(e.target.value))} className="flex-1" />
              <span className="num w-11 text-right font-mono text-[12px]">{targetMins}m</span>
            </div>
          </div>
          <div className="flex flex-col justify-between gap-2 py-3 sm:flex-row sm:items-center">
            <span className="text-[13px] text-[var(--text-primary)]">Current streak (days)</span>
            <input type="number" min={0} value={streakDays} onChange={(e) => setStreakDays(Number(e.target.value))} className="input-field num h-8 w-full px-2.5 font-mono sm:w-56" />
          </div>
        </div>
        <div className="flex justify-end">
          <button type="button" onClick={() => void onUpdateProfile(userName, targetMins, streakDays)} className="btn-primary h-8 px-4">
            Save profile
          </button>
        </div>
      </section>

      {/* Appearance */}
      <section className="space-y-3">
        <SectionLabel>Appearance</SectionLabel>
        <div className="flex items-center justify-between border-y border-[var(--border-subtle)] py-3">
          <div>
            <div className="text-[13px] font-medium">Theme</div>
            <div className="text-[12px] text-[var(--text-muted)]">
              {settings.theme === "dark" ? "Dark graphite (Atlas Slate)" : "Light neutral stone"}
            </div>
          </div>
          <button type="button" onClick={onToggleTheme} className="btn-secondary h-8 px-3">
            {settings.theme === "dark" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            Switch to {settings.theme === "dark" ? "Light" : "Dark"}
          </button>
        </div>
      </section>

      {/* Preparation Layers & Default Mode */}
      <section className="space-y-3">
        <SectionLabel>Preparation Layers</SectionLabel>
        <div className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
          {(["service_mnc", "core_sde", "product_sde"] as PlacementLayer[]).map((layer) => {
            const active = settings.active_layers.includes(layer);
            const meta = LAYER_META[layer];
            return (
              <button
                key={layer}
                type="button"
                onClick={() => toggleLayer(layer)}
                className="row-interactive flex w-full items-center justify-between gap-3 py-3 text-left"
              >
                <div>
                  <div className="text-[13px] font-medium text-[var(--text-primary)]">
                    <span className="mr-2 font-mono text-[11.5px] text-[var(--text-muted)]">{meta.short}</span>
                    {meta.label}
                  </div>
                  <div className="text-[12px] text-[var(--text-muted)]">{meta.desc}</div>
                </div>
                <span
                  className={cn("h-2.5 w-2.5 shrink-0 rounded-full border", active ? "border-transparent" : "border-[var(--border-strong)]")}
                  style={active ? { background: "var(--accent)" } : undefined}
                />
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          <span className="mr-2 text-[12px] text-[var(--text-muted)]">Default mode:</span>
          {STUDY_MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => {
                const mins = m.id === "custom" ? targetMins : m.mins;
                setTargetMins(mins);
                void onUpdatePrefs(settings.active_layers, m.id, mins);
              }}
              className={cn(
                "h-7 rounded-md border px-2.5 text-[11.5px] font-medium transition",
                settings.study_mode === m.id
                  ? "border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]"
                  : "border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              )}
            >
              {m.label}
            </button>
          ))}
        </div>
      </section>

      {/* Java Sandbox & Alpha Cloud */}
      <section className="space-y-3">
        <SectionLabel>Runtime &amp; Synchronization</SectionLabel>
        <div className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)] text-[12.5px]">
          <div className="flex flex-wrap items-center justify-between gap-2 py-3">
            <div>
              <div className="font-medium">Java Sandbox</div>
              <div className="font-mono text-[11px] text-[var(--text-muted)]">
                {jdk.version} · {jdk.timeout_secs}s · {jdk.max_heap} · {jdk.output_cap_kb} KB
              </div>
            </div>
            <span className="text-[11.5px] font-medium" style={{ color: jdk.available ? "var(--success)" : "var(--text-muted)" }}>
              {jdk.available ? "Ready" : "Desktop only"}
            </span>
          </div>

          <div className="space-y-2 py-3">
            <div className="flex items-center justify-between">
              <div className="font-medium">Alpha Cloud Endpoint</div>
              <span className="text-[11px] text-[var(--text-muted)]">Phase 3 planned · /api/lc/v1/*</span>
            </div>
            <div className="flex gap-2">
              <input value={cloudUrl} onChange={(e) => setCloudUrl(e.target.value)} className="input-field h-8 flex-1 px-2.5 font-mono" />
              <button type="button" onClick={() => void onUpdateCloudUrl(cloudUrl)} className="btn-secondary h-8 px-3">Save</button>
            </div>
            <div className="font-mono text-[10.5px] text-[var(--text-muted)]">
              Device: {settings.device_id} · Platform: {data.platform}
            </div>
          </div>
        </div>
      </section>

      {/* Data & Backups */}
      <section className="space-y-3">
        <SectionLabel>Local Data &amp; Backups</SectionLabel>
        <div className="code-surface rounded-md px-3 py-2 font-mono text-[11px] text-[var(--text-secondary)]">
          <div className="break-all">{snapshot_path}</div>
          <div className="mt-0.5 text-[var(--text-muted)]">Last saved: {settings.last_snapshot_at}</div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => void onSaveNow()} className="btn-secondary h-8 px-3"><Save className="h-3.5 w-3.5" /> Save now</button>
          <button type="button" onClick={() => void handleExport()} className="btn-secondary h-8 px-3"><Download className="h-3.5 w-3.5" /> Export JSON</button>
          <button type="button" onClick={() => fileRef.current?.click()} className="btn-secondary h-8 px-3"><Upload className="h-3.5 w-3.5" /> Restore JSON</button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              await onImportJson(await f.text());
              e.target.value = "";
            }}
          />
          <button type="button" onClick={() => setConfirmReset(true)} className="btn-danger h-8 px-3">
            <RotateCcw className="h-3.5 w-3.5" /> Reset seed
          </button>
        </div>
      </section>

      {/* Shortcuts */}
      <section className="space-y-2 pb-6">
        <SectionLabel>Keyboard Shortcuts</SectionLabel>
        <div className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
          {SHORTCUTS.map(([k, desc]) => (
            <div key={k} className="flex items-center justify-between py-2 text-[12.5px]">
              <span className="text-[var(--text-secondary)]">{desc}</span>
              <kbd className="kbd">{k}</kbd>
            </div>
          ))}
        </div>
      </section>

      <ConfirmDialog
        open={confirmReset}
        onOpenChange={setConfirmReset}
        title="Reset workspace to seed data?"
        description="Replaces all custom problems, attempts, recall history, notes, and applications with default seed data."
        confirmLabel="Reset workspace"
        onConfirm={onResetSeed}
      />
    </div>
  );
}
