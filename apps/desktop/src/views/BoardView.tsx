import { Calendar, Check, ChevronLeft, ChevronRight, MapPin, Plus, X } from "lucide-react";
import { useMemo, useState } from "react";
import { LayerBadge, StageBadge } from "../components/SharedUI";
import { cn } from "../lib/api";
import type { Application, ApplicationStage, PlacementLayer, SnapshotPayload } from "../types";

interface BoardViewProps {
  data: SnapshotPayload;
  onMoveStage: (appId: string, stage: ApplicationStage) => Promise<void>;
  onToggleChecklist: (appId: string, itemId: string) => Promise<void>;
  onAddApplication: (payload: {
    company: string;
    role: string;
    layer: PlacementLayer;
    ctcBand: string;
    channel: string;
  }) => Promise<void>;
}

const STAGES: { id: ApplicationStage; label: string }[] = [
  { id: "saved", label: "Saved" },
  { id: "applied", label: "Applied" },
  { id: "assessment", label: "Assessment" },
  { id: "interview", label: "Interview" },
  { id: "offer", label: "Offer" },
];

export function BoardView({
  data,
  onMoveStage,
  onToggleChecklist,
  onAddApplication,
}: BoardViewProps) {
  const { applications, resume_docs } = data.state;
  const [layerFilter, setLayerFilter] = useState<string>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);

  const [company, setCompany] = useState("");
  const [role, setRole] = useState("SDE / Java Developer");
  const [layer, setLayer] = useState<PlacementLayer>("core_sde");
  const [ctcBand, setCtcBand] = useState("");
  const [channel, setChannel] = useState("Off-Campus");

  const filtered = useMemo(() => {
    if (layerFilter === "all") return applications;
    return applications.filter((a) => a.layer === layerFilter);
  }, [applications, layerFilter]);

  const activeApp: Application | null = selectedId
    ? applications.find((a) => a.id === selectedId) ?? null
    : null;

  const shiftStage = (app: Application, delta: -1 | 1) => {
    const idx = STAGES.findIndex((s) => s.id === app.stage);
    const next = STAGES[idx + delta];
    if (next) void onMoveStage(app.id, next.id);
  };

  return (
    <div className="space-y-4">
      <div className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl p-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: "all", label: "All Layers" },
            { id: "service_mnc", label: "L1 Service/MNC" },
            { id: "core_sde", label: "L2 Core SDE" },
            { id: "product_sde", label: "L3 Product" },
          ].map((l) => (
            <button
              key={l.id}
              type="button"
              onClick={() => setLayerFilter(l.id)}
              className={cn(
                "rounded-full border px-3 py-1 text-xs font-semibold transition",
                layerFilter === l.id
                  ? "gradient-accent border-transparent text-white"
                  : "border-[var(--glass-border)] text-[var(--text-secondary)]"
              )}
            >
              {l.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setShowAdd((v) => !v)}
          className="gradient-accent inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold text-white"
        >
          <Plus className="h-3.5 w-3.5" /> Add Company
        </button>
      </div>

      {showAdd && (
        <div className="glass-panel flex flex-wrap items-end gap-3 rounded-2xl p-4">
          <div className="min-w-[160px] flex-1">
            <label className="mb-1 block text-[10px] text-[var(--text-muted)]">Company</label>
            <input
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              placeholder="e.g. Atlassian"
              className="glass-input h-9 w-full rounded-xl px-3 text-xs"
            />
          </div>
          <div className="min-w-[160px] flex-1">
            <label className="mb-1 block text-[10px] text-[var(--text-muted)]">Role</label>
            <input
              value={role}
              onChange={(e) => setRole(e.target.value)}
              className="glass-input h-9 w-full rounded-xl px-3 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-[10px] text-[var(--text-muted)]">CTC Band</label>
            <input
              value={ctcBand}
              onChange={(e) => setCtcBand(e.target.value)}
              placeholder="12 – 18 LPA"
              className="glass-input h-9 w-32 rounded-xl px-2.5 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-[10px] text-[var(--text-muted)]">Layer</label>
            <select
              value={layer}
              onChange={(e) => setLayer(e.target.value as PlacementLayer)}
              className="glass-input h-9 rounded-xl px-2.5 text-xs"
            >
              <option value="service_mnc">L1 Service/MNC</option>
              <option value="core_sde">L2 Core SDE</option>
              <option value="product_sde">L3 Product</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[10px] text-[var(--text-muted)]">Channel</label>
            <select
              value={channel}
              onChange={(e) => setChannel(e.target.value)}
              className="glass-input h-9 rounded-xl px-2.5 text-xs"
            >
              <option value="On-Campus">On-Campus</option>
              <option value="Off-Campus">Off-Campus</option>
              <option value="Referral">Referral</option>
            </select>
          </div>
          <button
            type="button"
            onClick={async () => {
              if (!company.trim()) return;
              await onAddApplication({ company, role, layer, ctcBand, channel });
              setCompany("");
              setCtcBand("");
              setShowAdd(false);
            }}
            className="gradient-accent h-9 rounded-xl px-4 text-xs font-semibold text-white"
          >
            Save
          </button>
        </div>
      )}

      {/* Kanban Grid */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-5">
        {STAGES.map((col, colIdx) => {
          const cards = filtered.filter((a) => a.stage === col.id);
          return (
            <div key={col.id} className="glass-panel flex min-h-[420px] flex-col gap-2.5 rounded-2xl p-3">
              <div className="flex items-center justify-between px-1">
                <span className="text-xs font-bold">{col.label}</span>
                <span className="rounded-full bg-[var(--surface-subtle)] px-2 py-0.5 font-mono text-[10px] text-[var(--text-muted)]">
                  {cards.length}
                </span>
              </div>

              <div className="space-y-2.5">
                {cards.map((app) => {
                  const done = app.checklist.filter((c) => c.done).length;
                  return (
                    <div
                      key={app.id}
                      onClick={() => setSelectedId(app.id)}
                      className={cn(
                        "glass-subtle cursor-pointer rounded-xl p-3 transition hover:border-indigo-400/45",
                        selectedId === app.id && "border-indigo-400/60 bg-indigo-500/15"
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="text-xs font-bold">{app.company}</div>
                        <LayerBadge layer={app.layer} />
                      </div>
                      <div className="mt-0.5 text-[11px] text-[var(--text-secondary)]">{app.role}</div>
                      <div className="mt-2 font-mono text-[10px] text-emerald-400">{app.ctc_band}</div>
                      {app.deadline && (
                        <div className="mt-1 flex items-center gap-1 text-[10px] text-[var(--text-muted)]">
                          <Calendar className="h-3 w-3" />
                          <span>{app.deadline}</span>
                        </div>
                      )}
                      {app.checklist.length > 0 && (
                        <div className="mt-2 text-[10px] text-[var(--text-muted)]">
                          Checklist: {done}/{app.checklist.length} done
                        </div>
                      )}

                      <div className="mt-2.5 flex items-center justify-between border-t border-[var(--glass-border)] pt-2">
                        <span className="text-[10px] text-[var(--text-muted)]">{app.channel}</span>
                        <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            disabled={colIdx === 0}
                            onClick={() => shiftStage(app, -1)}
                            className="rounded p-0.5 text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] disabled:opacity-25"
                          >
                            <ChevronLeft className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={colIdx === STAGES.length - 1}
                            onClick={() => shiftStage(app, 1)}
                            className="rounded p-0.5 text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] disabled:opacity-25"
                          >
                            <ChevronRight className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Selected Company Detail Panel */}
      {activeApp && (
        <div className="glass-panel rounded-2xl p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-lg font-bold">{activeApp.company}</h3>
                <LayerBadge layer={activeApp.layer} />
                <StageBadge stage={activeApp.stage} />
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-[var(--text-secondary)]">
                <span>{activeApp.role}</span>
                <span className="font-mono text-emerald-400">{activeApp.ctc_band}</span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3 w-3" /> {activeApp.location}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSelectedId(null)}
              className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--surface-subtle)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <div className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Preparation Checklist
              </div>
              <div className="space-y-1.5">
                {activeApp.checklist.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => void onToggleChecklist(activeApp.id, item.id)}
                    className="glass-subtle flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs"
                  >
                    <span
                      className={cn(
                        "flex h-4 w-4 shrink-0 items-center justify-center rounded border",
                        item.done
                          ? "border-emerald-400 bg-emerald-500 text-white"
                          : "border-[var(--glass-border-strong)]"
                      )}
                    >
                      {item.done && <Check className="h-3 w-3" />}
                    </span>
                    <span className={cn(item.done && "line-through opacity-60")}>{item.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2.5 text-xs">
              <div>
                <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Linked Resume Version
                </div>
                <div className="glass-subtle rounded-xl px-3 py-2 font-mono text-[11px] text-indigo-300">
                  {resume_docs.find((r) => r.id === activeApp.resume_id)?.name ?? "Not linked yet"}
                </div>
              </div>
              <div>
                <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Focus Notes
                </div>
                <div className="glass-subtle rounded-xl px-3 py-2.5 text-[var(--text-secondary)]">
                  {activeApp.notes || "No notes recorded yet."}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
