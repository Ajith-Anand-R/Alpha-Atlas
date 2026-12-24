import { CareerResources } from "../components/CareerResources";
import {
  CalendarDays,
  Check,
  ChevronLeft,
  Kanban,
  List,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { EmptyState, LayerTag, SectionLabel, StageText } from "../components/SharedUI";
import { cn } from "../lib/api";
import type {
  Application,
  ApplicationStage,
  FocusTarget,
  PlacementLayer,
  SnapshotPayload,
} from "../types";

interface BoardViewProps {
  data: SnapshotPayload;
  isMobile: boolean;
  focusTarget: FocusTarget | null;
  onMoveStage: (appId: string, stage: ApplicationStage) => Promise<void>;
  onToggleChecklist: (appId: string, itemId: string) => Promise<void>;
  onAddChecklist: (appId: string, label: string) => Promise<void>;
  onDeleteChecklist: (appId: string, itemId: string) => Promise<void>;
  onAddApplication: (payload: {
    company: string; role: string; layer: PlacementLayer; ctcBand: string; channel: string; location?: string; deadline?: string;
  }) => Promise<void>;
  onUpdateApplication: (payload: {
    appId: string; company: string; role: string; layer: PlacementLayer; stage: ApplicationStage;
    ctcBand: string; location: string; channel: string; deadline: string | null; resumeId: string | null; notes: string; focusTopics: string[];
  }) => Promise<void>;
  onDeleteApplication: (appId: string) => Promise<void>;
}

const STAGES: { id: ApplicationStage; label: string }[] = [
  { id: "saved", label: "Saved" },
  { id: "applied", label: "Applied" },
  { id: "assessment", label: "Assessment" },
  { id: "interview", label: "Interview" },
  { id: "offer", label: "Offer" },
  { id: "rejected", label: "Rejected" },
];

export function BoardView({
  data,
  isMobile,
  focusTarget,
  onMoveStage,
  onToggleChecklist,
  onAddChecklist,
  onDeleteChecklist,
  onAddApplication,
  onUpdateApplication,
  onDeleteApplication,
}: BoardViewProps) {
  const { applications, resume_docs } = data.state;
  const [layerFilter, setLayerFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [viewMode, setViewMode] = useState<"list" | "kanban" | "deadlines">("list");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [newCheck, setNewCheck] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [company, setCompany] = useState("");
  const [role, setRole] = useState("SDE / Java Developer");
  const [layer, setLayer] = useState<PlacementLayer>("core_sde");
  const [ctcBand, setCtcBand] = useState("");
  const [channel, setChannel] = useState("Off-Campus");
  const [deadline, setDeadline] = useState("");

  const [eCompany, setECompany] = useState("");
  const [eRole, setERole] = useState("");
  const [eLayer, setELayer] = useState<PlacementLayer>("core_sde");
  const [eStage, setEStage] = useState<ApplicationStage>("saved");
  const [eCtc, setECtc] = useState("");
  const [eLoc, setELoc] = useState("");
  const [eChan, setEChan] = useState("");
  const [eDeadline, setEDeadline] = useState("");
  const [eResume, setEResume] = useState("");
  const [eTopics, setETopics] = useState("");
  const [eNotes, setENotes] = useState("");

  useEffect(() => {
    if (focusTarget?.entityId) setSelectedId(focusTarget.entityId);
  }, [focusTarget]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return applications.filter((a) => {
      if (layerFilter !== "all" && a.layer !== layerFilter) return false;
      if (!q) return true;
      return a.company.toLowerCase().includes(q) || a.role.toLowerCase().includes(q) || a.location.toLowerCase().includes(q);
    });
  }, [applications, layerFilter, search]);

  const activeApp: Application | null = selectedId ? applications.find((a) => a.id === selectedId) ?? null : null;

  useEffect(() => {
    if (!activeApp) { setEditMode(false); return; }
    setECompany(activeApp.company); setERole(activeApp.role); setELayer(activeApp.layer);
    setEStage(activeApp.stage); setECtc(activeApp.ctc_band); setELoc(activeApp.location);
    setEChan(activeApp.channel); setEDeadline(activeApp.deadline ?? ""); setEResume(activeApp.resume_id ?? "");
    setETopics(activeApp.focus_topics.join(", ")); setENotes(activeApp.notes);
  }, [activeApp?.id]);

  const deadlineApps = useMemo(
    () => [...filtered].filter((a) => a.deadline).sort((a, b) => (a.deadline ?? "").localeCompare(b.deadline ?? "")),
    [filtered]
  );

  return (
    <div className="flex h-full min-h-0 flex-col lg:flex-row">
      {/* Main Pipeline Area */}
      <div className={cn("flex min-w-0 flex-1 flex-col overflow-hidden", isMobile && activeApp && "hidden")}>
        <div className="divider-b shrink-0 px-4 py-3 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
            <div>
              <h1 className="text-[18px] font-semibold tracking-tight">Applications</h1>
              <p className="num text-[12px] text-[var(--text-muted)]">
                {applications.filter((a) => a.stage !== "rejected").length} active · {applications.filter((a) => a.stage === "interview").length} interviewing · {applications.filter((a) => a.stage === "offer").length} offers
              </p>
            </div>
            <div className="flex items-center gap-2">
              <div className="flex rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5">
                <button type="button" onClick={() => setViewMode("list")} className={cn("inline-flex h-7 items-center gap-1 rounded-[4px] px-2 text-[11.5px] font-medium", viewMode === "list" ? "bg-[var(--bg-elevated)] text-[var(--text-primary)]" : "text-[var(--text-muted)]")}>
                  <List className="h-3.5 w-3.5" /> List
                </button>
                <button type="button" onClick={() => setViewMode("kanban")} className={cn("hidden h-7 items-center gap-1 rounded-[4px] px-2 text-[11.5px] font-medium md:inline-flex", viewMode === "kanban" ? "bg-[var(--bg-elevated)] text-[var(--text-primary)]" : "text-[var(--text-muted)]")}>
                  <Kanban className="h-3.5 w-3.5" /> Board
                </button>
                <button type="button" onClick={() => setViewMode("deadlines")} className={cn("inline-flex h-7 items-center gap-1 rounded-[4px] px-2 text-[11.5px] font-medium", viewMode === "deadlines" ? "bg-[var(--bg-elevated)] text-[var(--text-primary)]" : "text-[var(--text-muted)]")}>
                  <CalendarDays className="h-3.5 w-3.5" /> Dates
                </button>
              </div>
              <button type="button" onClick={() => setShowAdd((v) => !v)} className="btn-primary h-8 px-3">
                <Plus className="h-3.5 w-3.5" /> Add
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[160px] flex-1 max-w-xs">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search company or role…" className="input-field h-8 w-full pl-8 pr-2.5" />
            </div>
            <div className="flex gap-1">
              {[{ id: "all", label: "All" }, { id: "service_mnc", label: "L1" }, { id: "core_sde", label: "L2" }, { id: "product_sde", label: "L3" }].map((l) => (
                <button key={l.id} type="button" onClick={() => setLayerFilter(l.id)} className={cn("h-8 rounded-md border px-2.5 font-mono text-[11px]", layerFilter === l.id ? "border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]" : "border-[var(--border-subtle)] text-[var(--text-muted)]")}>
                  {l.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <CareerResources />

        {showAdd && (
          <div className="divider-b shrink-0 bg-[var(--bg-surface)] px-4 py-3 sm:px-6">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
              <input value={company} onChange={(e) => setCompany(e.target.value)} placeholder="Company" className="input-field h-8 px-2.5 sm:col-span-3" />
              <input value={role} onChange={(e) => setRole(e.target.value)} placeholder="Role" className="input-field h-8 px-2.5 sm:col-span-3" />
              <input value={ctcBand} onChange={(e) => setCtcBand(e.target.value)} placeholder="CTC band" className="input-field h-8 px-2.5 sm:col-span-2" />
              <select value={layer} onChange={(e) => setLayer(e.target.value as PlacementLayer)} className="input-field h-8 px-2 sm:col-span-2">
                <option value="service_mnc">L1</option><option value="core_sde">L2</option><option value="product_sde">L3</option>
              </select>
              <select value={channel} onChange={(e) => setChannel(e.target.value)} className="input-field h-8 px-2 sm:col-span-2">
                <option>On-Campus</option><option>Off-Campus</option><option>Referral</option>
              </select>
              <input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} className="input-field h-8 px-2 sm:col-span-4" />
              <button
                type="button"
                onClick={async () => {
                  if (!company.trim()) return;
                  await onAddApplication({ company, role, layer, ctcBand, channel, deadline: deadline || undefined });
                  setCompany(""); setCtcBand(""); setDeadline(""); setShowAdd(false);
                }}
                className="btn-primary h-8 sm:col-span-3"
              >
                Save application
              </button>
            </div>
          </div>
        )}

        <div className="min-h-0 flex-1 overflow-y-auto">
          {filtered.length === 0 ? (
            <EmptyState icon={<List className="h-4 w-4" />} title="No applications" description="Add a company drive to track stages, checklists, and deadlines." />
          ) : viewMode === "deadlines" ? (
            <div className="mx-auto max-w-[760px] divide-y divide-[var(--border-subtle)] px-4 py-4 sm:px-6">
              {deadlineApps.length === 0 ? (
                <p className="py-10 text-center text-[12.5px] text-[var(--text-muted)]">No dates attached yet.</p>
              ) : (
                deadlineApps.map((app) => (
                  <button key={app.id} type="button" onClick={() => setSelectedId(app.id)} className="row-interactive flex min-h-[52px] w-full items-center justify-between gap-3 py-2.5 text-left">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="num shrink-0 font-mono text-[12px] text-[var(--accent)]">{app.deadline}</span>
                      <div className="min-w-0">
                        <div className="truncate text-[13.5px] font-medium text-[var(--text-primary)]">{app.company}</div>
                        <div className="truncate text-[11.5px] text-[var(--text-muted)]">{app.role} · {app.channel}</div>
                      </div>
                    </div>
                    <StageText stage={app.stage} />
                  </button>
                ))
              )}
            </div>
          ) : viewMode === "kanban" && !isMobile ? (
            <div className="grid grid-cols-3 gap-3 p-4 2xl:grid-cols-6">
              {STAGES.map((col) => {
                const cards = filtered.filter((a) => a.stage === col.id);
                return (
                  <div
                    key={col.id}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => { if (dragId) { void onMoveStage(dragId, col.id); setDragId(null); } }}
                    className={cn("min-h-[360px] rounded-md border border-[var(--border-subtle)] bg-[var(--bg-app)] p-2", dragId && "border-dashed border-[var(--accent)]")}
                  >
                    <div className="mb-2 flex items-center justify-between px-1 text-[11.5px] font-medium text-[var(--text-secondary)]">
                      <span>{col.label}</span>
                      <span className="num font-mono text-[var(--text-muted)]">{cards.length}</span>
                    </div>
                    <div className="space-y-2">
                      {cards.map((app) => (
                        <div
                          key={app.id}
                          draggable
                          onDragStart={() => setDragId(app.id)}
                          onDragEnd={() => setDragId(null)}
                          onClick={() => setSelectedId(app.id)}
                          className={cn(
                            "surface-panel row-interactive cursor-pointer rounded-md p-2.5",
                            selectedId === app.id && "border-[var(--accent)]"
                          )}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="truncate text-[12.5px] font-medium">{app.company}</span>
                            <LayerTag layer={app.layer} />
                          </div>
                          <div className="truncate text-[11.5px] text-[var(--text-muted)]">{app.role}</div>
                          <div className="num mt-1.5 flex items-center justify-between font-mono text-[10.5px] text-[var(--text-secondary)]">
                            <span>{app.ctc_band}</span>
                            <span>{app.deadline ?? ""}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <table className="w-full border-collapse text-left">
              <thead className="sticky top-0 z-10 hidden bg-[var(--bg-canvas)] text-[11px] font-medium uppercase tracking-[0.05em] text-[var(--text-muted)] md:table-header-group">
                <tr className="divider-b">
                  <th className="py-2 pl-6 pr-2">Company</th>
                  <th className="px-2 py-2">Stage</th>
                  <th className="px-2 py-2">CTC</th>
                  <th className="hidden px-2 py-2 xl:table-cell">Channel</th>
                  <th className="py-2 pl-2 pr-6 text-right">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {filtered.map((app) => (
                  <tr
                    key={app.id}
                    onClick={() => setSelectedId(app.id)}
                    className={cn("row-interactive cursor-pointer text-[13px]", activeApp?.id === app.id && "bg-[var(--bg-elevated)]")}
                  >
                    <td className="py-2.5 pl-4 pr-2 sm:pl-6">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-[var(--text-primary)]">{app.company}</span>
                        <LayerTag layer={app.layer} />
                      </div>
                      <div className="text-[11.5px] text-[var(--text-muted)]">{app.role}</div>
                    </td>
                    <td className="px-2 py-2.5"><StageText stage={app.stage} /></td>
                    <td className="num hidden px-2 py-2.5 font-mono text-[12px] text-[var(--text-secondary)] md:table-cell">{app.ctc_band}</td>
                    <td className="hidden px-2 py-2.5 text-[12px] text-[var(--text-muted)] xl:table-cell">{app.channel}</td>
                    <td className="num py-2.5 pl-2 pr-4 text-right font-mono text-[11.5px] text-[var(--text-muted)] sm:pr-6">
                      {app.deadline ?? "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Right Detail Inspector */}
      {activeApp && (
        <aside className="surface-app divider-l flex w-full shrink-0 flex-col overflow-hidden lg:w-[370px]">
          <div className="divider-b shrink-0 px-4 py-3">
            {isMobile && (
              <button type="button" onClick={() => setSelectedId(null)} className="mb-2 inline-flex items-center gap-1 text-[12px] font-medium text-[var(--accent)]">
                <ChevronLeft className="h-4 w-4" /> Back to applications
              </button>
            )}
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-[16px] font-semibold tracking-tight">{activeApp.company}</h2>
                <p className="text-[12px] text-[var(--text-secondary)]">{activeApp.role}</p>
              </div>
              <div className="flex items-center gap-0.5">
                <button type="button" onClick={() => setEditMode((v) => !v)} aria-label="Edit" className="btn-ghost h-7 w-7 p-0"><Pencil className="h-3.5 w-3.5" /></button>
                <button type="button" onClick={() => setConfirmDeleteId(activeApp.id)} aria-label="Delete" className="btn-ghost h-7 w-7 p-0" style={{ color: "var(--danger)" }}><Trash2 className="h-3.5 w-3.5" /></button>
                {!isMobile && <button type="button" onClick={() => setSelectedId(null)} aria-label="Close" className="btn-ghost h-7 w-7 p-0"><X className="h-3.5 w-3.5" /></button>}
              </div>
            </div>
            <div className="mt-2.5 flex items-center gap-2">
              <select value={activeApp.stage} onChange={(e) => void onMoveStage(activeApp.id, e.target.value as ApplicationStage)} className="input-field h-8 flex-1 px-2">
                {STAGES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
              </select>
              <LayerTag layer={activeApp.layer} />
            </div>
          </div>

          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4">
            {editMode ? (
              <div className="space-y-2">
                <input value={eCompany} onChange={(e) => setECompany(e.target.value)} placeholder="Company" className="input-field h-8 w-full px-2.5" />
                <input value={eRole} onChange={(e) => setERole(e.target.value)} placeholder="Role" className="input-field h-8 w-full px-2.5" />
                <div className="grid grid-cols-2 gap-2">
                  <input value={eCtc} onChange={(e) => setECtc(e.target.value)} placeholder="CTC" className="input-field h-8 px-2.5" />
                  <input value={eLoc} onChange={(e) => setELoc(e.target.value)} placeholder="Location" className="input-field h-8 px-2.5" />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <select value={eLayer} onChange={(e) => setELayer(e.target.value as PlacementLayer)} className="input-field h-8 px-2">
                    <option value="service_mnc">L1</option><option value="core_sde">L2</option><option value="product_sde">L3</option>
                  </select>
                  <input type="date" value={eDeadline} onChange={(e) => setEDeadline(e.target.value)} className="input-field h-8 px-2" />
                </div>
                <select value={eResume} onChange={(e) => setEResume(e.target.value)} className="input-field h-8 w-full px-2">
                  <option value="">No linked resume</option>
                  {resume_docs.filter((d) => !d.archived).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
                <input value={eTopics} onChange={(e) => setETopics(e.target.value)} placeholder="Focus topics" className="input-field h-8 w-full px-2.5" />
                <textarea value={eNotes} onChange={(e) => setENotes(e.target.value)} rows={3} placeholder="Prep notes…" className="input-field w-full p-2.5" />
                <div className="flex gap-2">
                  <button type="button" onClick={() => setEditMode(false)} className="btn-secondary h-8 flex-1">Cancel</button>
                  <button
                    type="button"
                    onClick={async () => {
                      await onUpdateApplication({
                        appId: activeApp.id, company: eCompany, role: eRole, layer: eLayer, stage: eStage,
                        ctcBand: eCtc, location: eLoc, channel: eChan, deadline: eDeadline || null,
                        resumeId: eResume || null, notes: eNotes, focusTopics: eTopics.split(",").map((s) => s.trim()).filter(Boolean),
                      });
                      setEditMode(false);
                    }}
                    className="btn-primary h-8 flex-1"
                  >
                    Save
                  </button>
                </div>
              </div>
            ) : (
              <>
                <dl className="grid grid-cols-2 gap-y-2.5 text-[12px]">
                  <div><dt className="text-[11px] text-[var(--text-muted)]">CTC Band</dt><dd className="num font-mono text-[var(--text-primary)]">{activeApp.ctc_band}</dd></div>
                  <div><dt className="text-[11px] text-[var(--text-muted)]">Location</dt><dd className="text-[var(--text-primary)]">{activeApp.location}</dd></div>
                  <div><dt className="text-[11px] text-[var(--text-muted)]">Channel</dt><dd className="text-[var(--text-primary)]">{activeApp.channel}</dd></div>
                  <div><dt className="text-[11px] text-[var(--text-muted)]">Deadline</dt><dd className="num font-mono text-[var(--text-primary)]">{activeApp.deadline ?? "—"}</dd></div>
                </dl>

                <div className="divider-t pt-4">
                  <SectionLabel>Linked Resume</SectionLabel>
                  <div className="text-[12.5px] font-mono text-[var(--text-secondary)]">
                    {resume_docs.find((r) => r.id === activeApp.resume_id)?.name ?? "Not linked"}
                  </div>
                </div>

                <div className="divider-t pt-4">
                  <SectionLabel>Preparation Checklist</SectionLabel>
                  <div className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
                    {activeApp.checklist.map((item) => (
                      <div key={item.id} className="flex items-center gap-2 py-2 text-[12.5px]">
                        <button type="button" onClick={() => void onToggleChecklist(activeApp.id, item.id)} className="flex flex-1 items-center gap-2.5 text-left">
                          <span
                            className={cn("flex h-4 w-4 shrink-0 items-center justify-center rounded-full border", item.done ? "border-[var(--success)] bg-[var(--success)] text-[var(--text-inverse)]" : "border-[var(--border-strong)]")}
                          >
                            {item.done && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                          </span>
                          <span className={cn(item.done && "line-through text-[var(--text-muted)]")}>{item.label}</span>
                        </button>
                        <button type="button" onClick={() => void onDeleteChecklist(activeApp.id, item.id)} aria-label="Remove item" className="text-[var(--text-muted)] hover:text-[var(--danger)]">
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                  <div className="mt-2 flex gap-1.5">
                    <input
                      value={newCheck}
                      onChange={(e) => setNewCheck(e.target.value)}
                      onKeyDown={(e) => { if (e.key === "Enter" && newCheck.trim()) { void onAddChecklist(activeApp.id, newCheck.trim()); setNewCheck(""); } }}
                      placeholder="Add checklist item…"
                      className="input-field h-8 flex-1 px-2.5"
                    />
                    <button type="button" onClick={async () => { if (!newCheck.trim()) return; await onAddChecklist(activeApp.id, newCheck.trim()); setNewCheck(""); }} className="btn-secondary h-8 px-2.5">Add</button>
                  </div>
                </div>

                {activeApp.notes && (
                  <div className="divider-t pt-4">
                    <SectionLabel>Notes</SectionLabel>
                    <p className="text-[12.5px] leading-relaxed text-[var(--text-secondary)]">{activeApp.notes}</p>
                  </div>
                )}
              </>
            )}
          </div>
        </aside>
      )}

      <ConfirmDialog
        open={confirmDeleteId !== null}
        onOpenChange={(o) => !o && setConfirmDeleteId(null)}
        title="Delete application?"
        description="Removes this company record and checklist permanently."
        confirmLabel="Delete"
        onConfirm={async () => { if (confirmDeleteId) { await onDeleteApplication(confirmDeleteId); setSelectedId(null); } }}
      />
    </div>
  );
}
