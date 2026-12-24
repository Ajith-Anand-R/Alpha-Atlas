import {
  ArrowUpRight,
  BrainCircuit,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Code2,
  ExternalLink,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { ConfirmDialog } from "../components/ConfirmDialog";
import {
  BlockProgress,
  DifficultyDot,
  EmptyState,
  LayerTag,
  MeterBar,
  SectionLabel,
  StatusIndicator,
} from "../components/SharedUI";
import { cn } from "../lib/api";
import {
  LAYER_META,
  type AttemptSource,
  type Difficulty,
  type FocusTarget,
  type PlacementLayer,
  type Problem,
  type ProblemStatus,
  type SnapshotPayload,
  type ViewId,
} from "../types";

interface ProblemsViewProps {
  data: SnapshotPayload;
  isMobile: boolean;
  focusTarget: FocusTarget | null;
  onNavigate: (view: ViewId, target?: Omit<FocusTarget, "nonce">) => void;
  onLogAttempt: (payload: {
    problemId: string; durationMin: number; hintsUsed: number; confidence: number;
    source: AttemptSource; note: string; status: ProblemStatus;
  }) => Promise<void>;
  onAddProblem: (payload: {
    leetcodeNum: number; title: string; difficulty: Difficulty; layers: PlacementLayer[];
    topics: string[]; companies?: string[]; url: string; promptSummary?: string;
    timeComplexity?: string; spaceComplexity?: string;
  }) => Promise<void>;
  onUpdateProblem: (payload: {
    problemId: string; title: string; difficulty: Difficulty; status: ProblemStatus;
    layers: PlacementLayer[]; topics: string[]; companies: string[]; url: string;
    timeComplexity: string; spaceComplexity: string; mistakes: string; javaSolution: string; promptSummary: string;
  }) => Promise<void>;
  onDeleteProblem: (problemId: string) => Promise<void>;
  onAddToRecall: (problemId: string, pattern: string) => Promise<void>;
}

const ALL_LAYERS: PlacementLayer[] = ["service_mnc", "core_sde", "product_sde"];

export function ProblemsView({
  data,
  isMobile,
  focusTarget,
  onNavigate,
  onLogAttempt,
  onAddProblem,
  onUpdateProblem,
  onDeleteProblem,
  onAddToRecall,
}: ProblemsViewProps) {
  const { problems, attempts, recall_cards } = data.state;
  const [search, setSearch] = useState("");
  const [diffFilter, setDiffFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [layerFilter, setLayerFilter] = useState("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detailTab, setDetailTab] = useState<"overview" | "code" | "log" | "history">("overview");
  const [collapsedTopics, setCollapsedTopics] = useState<Set<string>>(new Set());
  const [showAdd, setShowAdd] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [durationMin, setDurationMin] = useState(25);
  const [hintsUsed, setHintsUsed] = useState(0);
  const [confidence, setConfidence] = useState(4);
  const [source, setSource] = useState<AttemptSource>("independent");
  const [status, setStatus] = useState<ProblemStatus>("solved");
  const [note, setNote] = useState("");

  const [newNum, setNewNum] = useState("15");
  const [newTitle, setNewTitle] = useState("");
  const [newDiff, setNewDiff] = useState<Difficulty>("medium");
  const [newTopics, setNewTopics] = useState("Sliding Window");
  const [newCompanies, setNewCompanies] = useState("");
  const [newUrl, setNewUrl] = useState("");
  const [newPrompt, setNewPrompt] = useState("");
  const [newLayers, setNewLayers] = useState<PlacementLayer[]>(["core_sde"]);

  const [eTitle, setETitle] = useState("");
  const [eDiff, setEDiff] = useState<Difficulty>("medium");
  const [eStatus, setEStatus] = useState<ProblemStatus>("todo");
  const [eLayers, setELayers] = useState<PlacementLayer[]>(["core_sde"]);
  const [eTopics, setETopics] = useState("");
  const [eCompanies, setECompanies] = useState("");
  const [eUrl, setEUrl] = useState("");
  const [eTime, setETime] = useState("");
  const [eSpace, setESpace] = useState("");
  const [ePrompt, setEPrompt] = useState("");
  const [eMistakes, setEMistakes] = useState("");
  const [eJava, setEJava] = useState("");

  useEffect(() => {
    if (!focusTarget) return;
    if (focusTarget.action === "new") setShowAdd(true);
    else if (focusTarget.entityId) setSelectedId(focusTarget.entityId);
  }, [focusTarget]);

  const recallByProb = useMemo(() => new Map(recall_cards.map((c) => [c.problem_id, c])), [recall_cards]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return problems.filter((p) => {
      if (diffFilter !== "all" && p.difficulty !== diffFilter) return false;
      if (statusFilter === "independent" && p.independent_solves === 0) return false;
      else if (statusFilter === "assisted" && p.assisted_solves === 0) return false;
      else if (statusFilter === "unsolved" && p.status !== "todo" && p.status !== "attempted") return false;
      else if (statusFilter !== "all" && statusFilter !== "independent" && statusFilter !== "assisted" && statusFilter !== "unsolved" && p.status !== statusFilter) return false;
      if (layerFilter !== "all" && !p.layers.includes(layerFilter as PlacementLayer)) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        String(p.leetcode_num).includes(q) ||
        p.topics.some((t) => t.toLowerCase().includes(q)) ||
        p.companies.some((c) => c.toLowerCase().includes(q))
      );
    });
  }, [problems, search, diffFilter, statusFilter, layerFilter]);

  // Group problems by primary topic (Striver A2Z / NeetCode style!)
  const grouped = useMemo(() => {
    const map = new Map<string, Problem[]>();
    for (const p of filtered) {
      const topic = p.topics[0] ?? "General";
      const arr = map.get(topic) ?? [];
      arr.push(p);
      map.set(topic, arr);
    }
    return [...map.entries()].map(([topic, items]) => ({
      topic,
      items: items.sort((a, b) => a.leetcode_num - b.leetcode_num),
    }));
  }, [filtered]);

  const activeProblem: Problem | null = selectedId ? problems.find((p) => p.id === selectedId) ?? null : null;

  useEffect(() => {
    if (!activeProblem) { setEditMode(false); return; }
    setETitle(activeProblem.title); setEDiff(activeProblem.difficulty); setEStatus(activeProblem.status);
    setELayers(activeProblem.layers); setETopics(activeProblem.topics.join(", "));
    setECompanies(activeProblem.companies.join(", ")); setEUrl(activeProblem.url);
    setETime(activeProblem.time_complexity); setESpace(activeProblem.space_complexity);
    setEPrompt(activeProblem.prompt_summary); setEMistakes(activeProblem.mistakes); setEJava(activeProblem.java_solution);
    setDetailTab("overview");
  }, [activeProblem?.id]);

  const solvedTotal = problems.filter((p) => p.status === "solved" || p.status === "review").length;
  const pctTotal = problems.length ? Math.round((solvedTotal / problems.length) * 1000) / 10 : 0;
  const easyCount = (onlySolved: boolean) => problems.filter((p) => p.difficulty === "easy" && (!onlySolved || p.status === "solved" || p.status === "review")).length;
  const medCount = (onlySolved: boolean) => problems.filter((p) => p.difficulty === "medium" && (!onlySolved || p.status === "solved" || p.status === "review")).length;
  const hardCount = (onlySolved: boolean) => problems.filter((p) => p.difficulty === "hard" && (!onlySolved || p.status === "solved" || p.status === "review")).length;

  const toggleTopic = (t: string) => {
    setCollapsedTopics((prev) => {
      const next = new Set(prev);
      if (next.has(t)) next.delete(t);
      else next.add(t);
      return next;
    });
  };

  const toggleQuickSolve = (p: Problem) => {
    const nextStatus: ProblemStatus = p.status === "solved" ? "todo" : "solved";
    void onLogAttempt({
      problemId: p.id,
      durationMin: p.avg_minutes || 20,
      hintsUsed: 0,
      confidence: nextStatus === "solved" ? 4 : 1,
      source: "independent",
      note: "",
      status: nextStatus,
    });
  };

  const problemAttempts = activeProblem ? attempts.filter((a) => a.problem_id === activeProblem.id) : [];
  const activeRecall = activeProblem ? recallByProb.get(activeProblem.id) : undefined;

  const toggleLayer = (arr: PlacementLayer[], set: (v: PlacementLayer[]) => void, layer: PlacementLayer) => {
    const next = arr.includes(layer) ? arr.filter((l) => l !== layer) : [...arr, layer];
    set(next.length ? next : [layer]);
  };

  return (
    <div className="flex h-full min-h-0 flex-col lg:flex-row">
      {/* Main Sheet */}
      <div className={cn("min-w-0 flex-1 overflow-y-auto", isMobile && activeProblem && "hidden")}>
        <div className="mx-auto w-full max-w-[1060px] px-4 py-7 sm:px-8">
          {/* DSA Master Sheet Header */}
          <div className="flex flex-wrap items-end justify-between gap-4 pb-5">
            <div>
              <div className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)]">
                DSA MASTER SHEET
              </div>
              <div className="mt-1 flex items-baseline gap-3">
                <h1 className="num font-mono text-[28px] font-bold tracking-tight text-[var(--text-primary)] sm:text-[32px]">
                  {solvedTotal} / {problems.length}
                </h1>
                <span className="num font-mono text-[15px] font-semibold" style={{ color: "var(--accent)" }}>
                  {pctTotal}%
                </span>
              </div>
            </div>
            <button type="button" onClick={() => setShowAdd((v) => !v)} className="btn-primary h-9 px-4">
              <Plus className="h-4 w-4" /> Add problem
            </button>
          </div>

          <BlockProgress value={pctTotal} segments={36} color="var(--accent)" />

          {/* Easy / Medium / Hard inline stats */}
          <div className="mt-4 flex flex-wrap gap-6 text-[13px]">
            <span className="num inline-flex items-center gap-2">
              <span className="h-2 w-2 rounded-full" style={{ background: "var(--success)" }} />
              <span className="text-[var(--text-secondary)]">Easy</span>
              <strong className="font-mono text-[var(--text-primary)]">{easyCount(true)}/{easyCount(false)}</strong>
            </span>
            <span className="num inline-flex items-center gap-2">
              <span className="h-2 w-2 rounded-full" style={{ background: "var(--warning)" }} />
              <span className="text-[var(--text-secondary)]">Medium</span>
              <strong className="font-mono text-[var(--text-primary)]">{medCount(true)}/{medCount(false)}</strong>
            </span>
            <span className="num inline-flex items-center gap-2">
              <span className="h-2 w-2 rounded-full" style={{ background: "var(--danger)" }} />
              <span className="text-[var(--text-secondary)]">Hard</span>
              <strong className="font-mono text-[var(--text-primary)]">{hardCount(true)}/{hardCount(false)}</strong>
            </span>
          </div>

          {/* Search & Filters */}
          <div className="divider-b mt-6 flex flex-wrap items-center gap-2 pb-4">
            <div className="relative min-w-[200px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search #, problem name, topic, company…"
                className="input-field h-9 w-full pl-9 pr-3"
              />
            </div>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="input-field h-9 px-2.5">
              <option value="all">All status</option>
              <option value="unsolved">Unsolved</option>
              <option value="solved">Solved</option>
              <option value="independent">Independent</option>
              <option value="assisted">Assisted</option>
              <option value="review">Needs revision</option>
            </select>
            <select value={diffFilter} onChange={(e) => setDiffFilter(e.target.value)} className="input-field h-9 px-2.5">
              <option value="all">Difficulty</option>
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </select>
            <select value={layerFilter} onChange={(e) => setLayerFilter(e.target.value)} className="input-field h-9 px-2.5">
              <option value="all">All layers</option>
              <option value="service_mnc">L1</option>
              <option value="core_sde">L2</option>
              <option value="product_sde">L3</option>
            </select>
          </div>

          {showAdd && (
            <div className="surface-panel mt-4 grid grid-cols-1 gap-2.5 rounded-lg p-4 sm:grid-cols-12">
              <input type="number" value={newNum} onChange={(e) => setNewNum(e.target.value)} placeholder="#" className="input-field num h-9 px-2.5 font-mono sm:col-span-2" />
              <input value={newTitle} onChange={(e) => setNewTitle(e.target.value)} placeholder="Problem title" className="input-field h-9 px-3 sm:col-span-5" />
              <select value={newDiff} onChange={(e) => setNewDiff(e.target.value as Difficulty)} className="input-field h-9 px-2 sm:col-span-2">
                <option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option>
              </select>
              <div className="flex gap-1 sm:col-span-3">
                {ALL_LAYERS.map((l) => (
                  <button key={l} type="button" onClick={() => toggleLayer(newLayers, setNewLayers, l)} className={cn("flex-1 rounded-[5px] border font-mono text-[11px]", newLayers.includes(l) ? "border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]" : "border-[var(--border-default)] text-[var(--text-muted)]")}>
                    {LAYER_META[l].short}
                  </button>
                ))}
              </div>
              <input value={newTopics} onChange={(e) => setNewTopics(e.target.value)} placeholder="Topic (e.g. Sliding Window)" className="input-field h-9 px-3 sm:col-span-4" />
              <input value={newCompanies} onChange={(e) => setNewCompanies(e.target.value)} placeholder="Companies" className="input-field h-9 px-3 sm:col-span-4" />
              <input value={newUrl} onChange={(e) => setNewUrl(e.target.value)} placeholder="LeetCode URL" className="input-field h-9 px-3 sm:col-span-4" />
              <input value={newPrompt} onChange={(e) => setNewPrompt(e.target.value)} placeholder="Concise prompt summary…" className="input-field h-9 px-3 sm:col-span-9" />
              <div className="flex gap-2 sm:col-span-3">
                <button type="button" onClick={() => setShowAdd(false)} className="btn-ghost h-9 flex-1">Cancel</button>
                <button
                  type="button"
                  onClick={async () => {
                    if (!newTitle.trim()) return;
                    await onAddProblem({
                      leetcodeNum: Number(newNum) || 0, title: newTitle.trim(), difficulty: newDiff, layers: newLayers,
                      topics: newTopics.split(",").map((s) => s.trim()).filter(Boolean),
                      companies: newCompanies.split(",").map((s) => s.trim()).filter(Boolean),
                      url: newUrl.trim(), promptSummary: newPrompt.trim(),
                    });
                    setNewTitle(""); setNewPrompt(""); setNewUrl(""); setNewCompanies(""); setShowAdd(false);
                  }}
                  className="btn-primary h-9 flex-1"
                >
                  Save
                </button>
              </div>
            </div>
          )}

          {/* Expandable Topic Sections (Striver A2Z / NeetCode Style) */}
          <div className="mt-5 space-y-3">
            {grouped.length === 0 ? (
              <EmptyState icon={<Search className="h-4 w-4" />} title="No problems match" description="Try clearing search or changing filters." />
            ) : (
              grouped.map(({ topic, items }, idx) => {
                const done = items.filter((p) => p.status === "solved" || p.status === "review").length;
                const pct = Math.round((done / items.length) * 100);
                const open = !collapsedTopics.has(topic);
                return (
                  <section key={topic} className="surface-panel overflow-hidden rounded-lg">
                    <button
                      type="button"
                      onClick={() => toggleTopic(topic)}
                      className="row-interactive flex w-full items-center justify-between gap-4 px-4 py-3.5 text-left"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        {open ? <ChevronDown className="h-4 w-4 shrink-0 text-[var(--text-muted)]" /> : <ChevronRight className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />}
                        <span className="num font-mono text-[12.5px] font-semibold" style={{ color: "var(--accent)" }}>
                          {String(idx + 1).padStart(2, "0")}
                        </span>
                        <span className="truncate text-[15px] font-semibold text-[var(--text-primary)]">
                          {topic}
                        </span>
                      </div>

                      <div className="flex shrink-0 items-center gap-4">
                        <div className="hidden w-28 sm:block">
                          <MeterBar value={pct} tone={done === items.length ? "success" : "accent"} height={4} />
                        </div>
                        <span className="num w-12 text-right font-mono text-[13px] font-semibold text-[var(--text-secondary)]">
                          {done}/{items.length}
                        </span>
                      </div>
                    </button>

                    {open && (
                      <div className="divider-t divide-y divide-[var(--border-subtle)]">
                        {items.map((p) => {
                          const rc = recallByProb.get(p.id);
                          const isDone = p.status === "solved";
                          return (
                            <div
                              key={p.id}
                              className={cn(
                                "row-interactive flex min-h-[50px] items-center gap-3 px-4 py-2.5",
                                activeProblem?.id === p.id && "bg-[var(--bg-elevated)]"
                              )}
                            >
                              <button
                                type="button"
                                onClick={() => toggleQuickSolve(p)}
                                aria-label={isDone ? "Mark todo" : "Mark solved"}
                                className={cn(
                                  "flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border transition",
                                  isDone ? "border-[var(--success)] bg-[var(--success)] text-[var(--text-inverse)]" : "border-[var(--border-strong)] hover:border-[var(--accent)]"
                                )}
                              >
                                {isDone && <Check className="h-3 w-3 stroke-[3]" />}
                              </button>

                              <span className="num w-10 shrink-0 font-mono text-[12.5px] text-[var(--text-muted)]">
                                {p.leetcode_num}
                              </span>

                              <button
                                type="button"
                                onClick={() => setSelectedId(p.id)}
                                className="min-w-0 flex-1 text-left"
                              >
                                <span className={cn("text-[14.5px] font-medium text-[var(--text-primary)]", isDone && "text-[var(--text-secondary)]")}>
                                  {p.title}
                                </span>
                              </button>

                              <div className="hidden shrink-0 items-center gap-4 md:flex">
                                <DifficultyDot difficulty={p.difficulty} />
                                <span className="num w-16 text-right font-mono text-[12px]" style={{ color: rc && rc.overdue_days >= 0 ? "var(--warning)" : "var(--text-muted)" }}>
                                  {rc ? (rc.overdue_days > 0 ? `+${rc.overdue_days}d` : rc.overdue_days === 0 ? "Due" : `${Math.abs(rc.overdue_days)}d`) : "—"}
                                </span>
                                <span className="num w-12 text-right font-mono text-[12px]">
                                  <span style={{ color: p.independent_solves > 0 ? "var(--success)" : "var(--text-muted)" }}>{p.independent_solves}</span>
                                  <span className="text-[var(--text-muted)]">/</span>
                                  <span className="text-[var(--text-secondary)]">{p.assisted_solves}</span>
                                </span>
                              </div>

                              <a
                                href={p.url}
                                target="_blank"
                                rel="noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                aria-label="Open LeetCode"
                                className="text-[var(--text-muted)] hover:text-[var(--accent)]"
                              >
                                <ArrowUpRight className="h-4 w-4" />
                              </a>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Right Detail Drawer */}
      {activeProblem && (
        <aside className="surface-app divider-l flex w-full shrink-0 flex-col overflow-hidden lg:w-[410px]">
          <div className="divider-b shrink-0 px-4 py-3">
            {isMobile && (
              <button type="button" onClick={() => setSelectedId(null)} className="mb-2 inline-flex items-center gap-1 text-[13px] font-medium text-[var(--accent)]">
                <ChevronLeft className="h-4 w-4" /> Back to sheet
              </button>
            )}
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-[12px]">
                  <span className="num font-mono text-[var(--text-muted)]">#{activeProblem.leetcode_num}</span>
                  <DifficultyDot difficulty={activeProblem.difficulty} />
                  <StatusIndicator status={activeProblem.status} />
                </div>
                <h2 className="mt-1 text-[16px] font-semibold leading-snug">{activeProblem.title}</h2>
              </div>
              <div className="flex shrink-0 gap-0.5">
                <button type="button" onClick={() => setEditMode((v) => !v)} aria-label="Edit" className="btn-ghost h-8 w-8 p-0"><Pencil className="h-3.5 w-3.5" /></button>
                <button type="button" onClick={() => setConfirmDeleteId(activeProblem.id)} aria-label="Delete" className="btn-ghost h-8 w-8 p-0" style={{ color: "var(--danger)" }}><Trash2 className="h-3.5 w-3.5" /></button>
                {!isMobile && <button type="button" onClick={() => setSelectedId(null)} aria-label="Close" className="btn-ghost h-8 w-8 p-0"><X className="h-4 w-4" /></button>}
              </div>
            </div>
            {!editMode && (
              <div className="mt-3 flex gap-1 border-t border-[var(--border-subtle)] pt-2">
                {(["overview", "code", "log", "history"] as const).map((tab) => (
                  <button key={tab} type="button" onClick={() => setDetailTab(tab)} className={cn("rounded-md px-2.5 py-1 text-[12px] font-medium capitalize", detailTab === tab ? "bg-[var(--bg-elevated)] text-[var(--text-primary)]" : "text-[var(--text-muted)]")}>
                    {tab === "history" ? `Log (${problemAttempts.length})` : tab}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto p-4">
            {editMode ? (
              <div className="space-y-2.5">
                <input value={eTitle} onChange={(e) => setETitle(e.target.value)} className="input-field h-9 w-full px-3" />
                <div className="grid grid-cols-2 gap-2">
                  <select value={eDiff} onChange={(e) => setEDiff(e.target.value as Difficulty)} className="input-field h-9 px-2"><option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option></select>
                  <select value={eStatus} onChange={(e) => setEStatus(e.target.value as ProblemStatus)} className="input-field h-9 px-2"><option value="todo">Todo</option><option value="attempted">Attempted</option><option value="solved">Solved</option><option value="review">Review</option></select>
                </div>
                <input value={eTopics} onChange={(e) => setETopics(e.target.value)} placeholder="Topics" className="input-field h-9 w-full px-3" />
                <input value={eCompanies} onChange={(e) => setECompanies(e.target.value)} placeholder="Companies" className="input-field h-9 w-full px-3" />
                <div className="grid grid-cols-2 gap-2">
                  <input value={eTime} onChange={(e) => setETime(e.target.value)} placeholder="Time O(...)" className="input-field h-9 px-2.5 font-mono" />
                  <input value={eSpace} onChange={(e) => setESpace(e.target.value)} placeholder="Space O(...)" className="input-field h-9 px-2.5 font-mono" />
                </div>
                <textarea value={ePrompt} onChange={(e) => setEPrompt(e.target.value)} rows={2} className="input-field w-full p-2.5" />
                <textarea value={eMistakes} onChange={(e) => setEMistakes(e.target.value)} rows={2} placeholder="Mistakes" className="input-field w-full p-2.5" />
                <textarea value={eJava} onChange={(e) => setEJava(e.target.value)} rows={5} className="input-field w-full p-2.5 font-mono text-[12px]" />
                <div className="flex gap-2">
                  <button type="button" onClick={() => setEditMode(false)} className="btn-secondary h-9 flex-1">Cancel</button>
                  <button type="button" onClick={async () => { await onUpdateProblem({ problemId: activeProblem.id, title: eTitle, difficulty: eDiff, status: eStatus, layers: eLayers, topics: eTopics.split(",").map((s) => s.trim()).filter(Boolean), companies: eCompanies.split(",").map((s) => s.trim()).filter(Boolean), url: eUrl, timeComplexity: eTime, spaceComplexity: eSpace, mistakes: eMistakes, javaSolution: eJava, promptSummary: ePrompt }); setEditMode(false); }} className="btn-primary h-9 flex-1">Save</button>
                </div>
              </div>
            ) : detailTab === "overview" ? (
              <div className="space-y-5">
                <p className="text-[14px] leading-relaxed text-[var(--text-secondary)]">{activeProblem.prompt_summary}</p>
                <dl className="grid grid-cols-2 gap-y-3 border-y border-[var(--border-default)] py-3 text-[13px]">
                  <div><dt className="text-[11.5px] text-[var(--text-muted)]">Complexity</dt><dd className="font-mono">{activeProblem.time_complexity} · {activeProblem.space_complexity}</dd></div>
                  <div><dt className="text-[11.5px] text-[var(--text-muted)]">Avg time</dt><dd className="num font-mono">{activeProblem.avg_minutes} min</dd></div>
                  <div><dt className="text-[11.5px] text-[var(--text-muted)]">Ind / Assisted</dt><dd className="num font-mono"><span style={{ color: "var(--success)" }}>{activeProblem.independent_solves}</span> / {activeProblem.assisted_solves}</dd></div>
                  <div><dt className="text-[11.5px] text-[var(--text-muted)]">Confidence</dt><dd className="num font-mono">{activeProblem.confidence}/5</dd></div>
                </dl>
                {activeProblem.mistakes && (
                  <div className="border-l-2 pl-3" style={{ borderColor: "var(--warning)" }}>
                    <div className="text-[11.5px] font-semibold uppercase" style={{ color: "var(--warning)" }}>Recorded mistake</div>
                    <p className="mt-1 text-[13px] text-[var(--text-secondary)]">{activeProblem.mistakes}</p>
                  </div>
                )}
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => onNavigate("workout", { view: "workout", entityId: String(activeProblem.leetcode_num) })}
                    className="btn-primary h-8 px-3"
                  >
                    <Code2 className="h-3.5 w-3.5" /> LC Workout
                  </button>
                  <a href={activeProblem.url} target="_blank" rel="noreferrer" className="btn-secondary h-8 px-3">LeetCode <ExternalLink className="h-3 w-3" /></a>
                  <button type="button" disabled={Boolean(activeRecall)} onClick={() => void onAddToRecall(activeProblem.id, activeProblem.topics[0] ?? "DSA")} className="btn-secondary h-8 px-3">
                    <BrainCircuit className="h-3.5 w-3.5" /> {activeRecall ? "In Revision" : "Add to Revision"}
                  </button>
                  <button type="button" onClick={() => onNavigate("java")} className="btn-secondary h-8 px-3"><Code2 className="h-3.5 w-3.5" /> Java Studio</button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {activeProblem.layers.map((l) => <LayerTag key={l} layer={l} />)}
                  {activeProblem.topics.map((t) => <span key={t} className="rounded-[4px] border border-[var(--border-default)] px-2 py-0.5 text-[11.5px] text-[var(--text-secondary)]">{t}</span>)}
                </div>
              </div>
            ) : detailTab === "code" ? (
              <pre className="code-surface overflow-x-auto rounded-md p-3.5 font-mono text-[12.5px] leading-relaxed"><code>{activeProblem.java_solution || "// No saved solution."}</code></pre>
            ) : detailTab === "log" ? (
              <div className="space-y-3">
                <SectionLabel>Log Attempt</SectionLabel>
                <div className="grid grid-cols-3 gap-2">
                  <div><label className="text-[11px] text-[var(--text-muted)]">Minutes</label><input type="number" min={1} value={durationMin} onChange={(e) => setDurationMin(Number(e.target.value))} className="input-field num mt-1 h-9 w-full px-2 font-mono" /></div>
                  <div><label className="text-[11px] text-[var(--text-muted)]">Hints</label><input type="number" min={0} value={hintsUsed} onChange={(e) => setHintsUsed(Number(e.target.value))} className="input-field num mt-1 h-9 w-full px-2 font-mono" /></div>
                  <div><label className="text-[11px] text-[var(--text-muted)]">Conf (1–5)</label><input type="number" min={1} max={5} value={confidence} onChange={(e) => setConfidence(Number(e.target.value))} className="input-field num mt-1 h-9 w-full px-2 font-mono" /></div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <select value={source} onChange={(e) => setSource(e.target.value as AttemptSource)} className="input-field h-9 px-2"><option value="independent">Independent</option><option value="assisted">Assisted</option><option value="imported">Imported</option></select>
                  <select value={status} onChange={(e) => setStatus(e.target.value as ProblemStatus)} className="input-field h-9 px-2"><option value="solved">Solved</option><option value="review">Review</option><option value="attempted">Attempted</option></select>
                </div>
                <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={4} placeholder="Mistake or key invariant…" className="input-field w-full p-2.5" />
                <button type="button" onClick={async () => { await onLogAttempt({ problemId: activeProblem.id, durationMin, hintsUsed, confidence, source, note, status }); setNote(""); setDetailTab("history"); }} className="btn-primary h-9 w-full">Save attempt</button>
              </div>
            ) : (
              <div className="divide-y divide-[var(--border-subtle)]">
                {problemAttempts.length === 0 ? <p className="py-6 text-center text-[13px] text-[var(--text-muted)]">No attempts yet.</p> : problemAttempts.map((a) => (
                  <div key={a.id} className="py-3">
                    <div className="num flex justify-between font-mono text-[11.5px] text-[var(--text-muted)]"><span>{a.timestamp}</span><span className="capitalize">{a.source} · {a.duration_min}m</span></div>
                    {a.note && <p className="mt-1 text-[13px] text-[var(--text-secondary)]">{a.note}</p>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>
      )}

      <ConfirmDialog open={confirmDeleteId !== null} onOpenChange={(o) => !o && setConfirmDeleteId(null)} title="Delete problem?" description="Removes this problem, attempt logs, recall card, and any linked task in Today." confirmLabel="Delete" onConfirm={async () => { if (confirmDeleteId) { await onDeleteProblem(confirmDeleteId); setSelectedId(null); } }} />
    </div>
  );
}
