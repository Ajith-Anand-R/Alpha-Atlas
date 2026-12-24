import {
  Background,
  Controls,
  Handle,
  Position,
  ReactFlow,
  type Edge,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import { ArrowRight, Check, ChevronLeft, GitBranch, List, Lock, Search, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { CodeBlock } from "../components/CodeBlock";
import { ConceptVisualizer, hasExactLesson, resolveLesson } from "../components/ConceptVisualizer";
import { LayerTag, MeterBar, SectionLabel } from "../components/SharedUI";
import { cn } from "../lib/api";
import type {
  DsaNode,
  DsaNodeStatus,
  FocusTarget,
  PlacementLayer,
  SnapshotPayload,
  ViewId,
} from "../types";

interface RoadmapViewProps {
  data: SnapshotPayload;
  isMobile: boolean;
  focusTarget: FocusTarget | null;
  onNavigate: (view: ViewId, target?: Omit<FocusTarget, "nonce">) => void;
  onUpdateNode: (nodeId: string, status: DsaNodeStatus, masteryPct: number) => Promise<void>;
}

const STATUS_META: Record<DsaNodeStatus, { label: string; color: string }> = {
  mastered: { label: "Mastered", color: "var(--success)" },
  in_progress: { label: "In progress", color: "var(--accent)" },
  ready: { label: "Up next", color: "var(--text-secondary)" },
  locked: { label: "Locked", color: "var(--text-muted)" },
};

function AtlasNode({ data }: NodeProps<Node<{ item: DsaNode; selected: boolean }>>) {
  const { item, selected } = data;
  const st = STATUS_META[item.status];
  return (
    <div
      className={cn(
        "min-w-[184px] rounded-md border bg-[var(--bg-surface)] px-3 py-2 transition",
        selected ? "border-[var(--accent)]" : "border-[var(--border-default)]"
      )}
    >
      <Handle type="target" position={Position.Left} className="!h-1.5 !w-1.5 !border-0 !bg-[var(--border-strong)]" />
      <div className="flex items-center justify-between gap-2 text-[10.5px]">
        <span className="inline-flex items-center gap-1.5" style={{ color: st.color }}>
          <span className="h-1.5 w-1.5 rounded-full" style={{ background: st.color }} />
          {st.label}
        </span>
        <span className="num font-mono text-[var(--text-muted)]">{item.mastery_pct}%</span>
      </div>
      <div className="mt-1 text-[12.5px] font-semibold text-[var(--text-primary)]">{item.title}</div>
      <div className="mt-1.5">
        <MeterBar value={item.mastery_pct} tone={item.status === "mastered" ? "success" : item.status === "in_progress" ? "accent" : "neutral"} height={2} />
      </div>
      <Handle type="source" position={Position.Right} className="!h-1.5 !w-1.5 !border-0 !bg-[var(--border-strong)]" />
    </div>
  );
}

const nodeTypes = { atlasNode: AtlasNode };

export function RoadmapView({ data, isMobile, focusTarget, onNavigate, onUpdateNode }: RoadmapViewProps) {
  const { dsa_nodes, problems } = data.state;
  const [layerFilter, setLayerFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [viewMode, setViewMode] = useState<"list" | "graph">("list");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    if (focusTarget?.entityId) setSelectedId(focusTarget.entityId);
  }, [focusTarget]);

  const recommendedNode = useMemo(
    () =>
      dsa_nodes.find((n) => n.status === "ready") ??
      [...dsa_nodes].filter((n) => n.status === "in_progress").sort((a, b) => a.mastery_pct - b.mastery_pct)[0] ??
      dsa_nodes[0],
    [dsa_nodes]
  );

  const visibleNodes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return dsa_nodes.filter((n) => {
      if (layerFilter !== "all" && !n.layers.includes(layerFilter as PlacementLayer)) return false;
      if (!q) return true;
      return n.title.toLowerCase().includes(q) || n.subtitle.toLowerCase().includes(q);
    });
  }, [dsa_nodes, layerFilter, search]);

  const visibleIds = useMemo(() => new Set(visibleNodes.map((n) => n.id)), [visibleNodes]);

  const flowNodes: Node<{ item: DsaNode; selected: boolean }>[] = useMemo(
    () =>
      visibleNodes.map((n) => ({
        id: n.id,
        type: "atlasNode",
        position: { x: n.pos_x, y: n.pos_y },
        data: { item: n, selected: n.id === selectedId },
      })),
    [visibleNodes, selectedId]
  );

  const flowEdges: Edge[] = useMemo(() => {
    const out: Edge[] = [];
    for (const node of visibleNodes) {
      for (const pre of node.prerequisites) {
        if (!visibleIds.has(pre)) continue;
        out.push({
          id: `${pre}->${node.id}`,
          source: pre,
          target: node.id,
          style: {
            stroke: node.status === "mastered" ? "var(--success)" : node.status === "in_progress" ? "var(--accent)" : "var(--border-strong)",
            strokeWidth: 1.25,
          },
        });
      }
    }
    return out;
  }, [visibleNodes, visibleIds]);

  const masteredCount = dsa_nodes.filter((n) => n.status === "mastered").length;
  const avgMastery = dsa_nodes.length ? Math.round(dsa_nodes.reduce((a, n) => a + n.mastery_pct, 0) / dsa_nodes.length) : 0;
  const selectedNode = dsa_nodes.find((n) => n.id === selectedId) ?? null;
  const unlocks = selectedNode ? dsa_nodes.filter((n) => n.prerequisites.includes(selectedNode.id)) : [];

  return (
    <div className="flex h-full min-h-0 flex-col lg:flex-row">
      {/* Main Pane */}
      <div className={cn("flex min-w-0 flex-1 flex-col overflow-hidden", isMobile && selectedNode && "hidden")}>
        <div className="divider-b shrink-0 px-4 py-3 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
            <div>
              <h1 className="text-[18px] font-semibold tracking-tight">DSA Roadmap</h1>
              <p className="num text-[12px] text-[var(--text-muted)]">
                {masteredCount}/{dsa_nodes.length} mastered · {avgMastery}% average mastery
              </p>
            </div>

            <div className="flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5">
              <button
                type="button"
                onClick={() => setViewMode("list")}
                className={cn("inline-flex h-7 items-center gap-1.5 rounded-[4px] px-2.5 text-[12px] font-medium", viewMode === "list" ? "bg-[var(--bg-elevated)] text-[var(--text-primary)]" : "text-[var(--text-muted)]")}
              >
                <List className="h-3.5 w-3.5" /> List
              </button>
              <button
                type="button"
                onClick={() => setViewMode("graph")}
                className={cn("inline-flex h-7 items-center gap-1.5 rounded-[4px] px-2.5 text-[12px] font-medium", viewMode === "graph" ? "bg-[var(--bg-elevated)] text-[var(--text-primary)]" : "text-[var(--text-muted)]")}
              >
                <GitBranch className="h-3.5 w-3.5" /> Graph
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[160px] flex-1 max-w-xs">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Filter topics…" className="input-field h-8 w-full pl-8 pr-2.5" />
            </div>
            <div className="flex items-center gap-1">
              {[{ id: "all", label: "All" }, { id: "service_mnc", label: "L1" }, { id: "core_sde", label: "L2" }, { id: "product_sde", label: "L3" }].map((l) => (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => setLayerFilter(l.id)}
                  className={cn(
                    "h-8 rounded-md border px-2.5 font-mono text-[11px] font-medium transition",
                    layerFilter === l.id ? "border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]" : "border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  )}
                >
                  {l.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {viewMode === "graph" ? (
            <div className="h-full min-h-[420px]">
              <ReactFlow
                nodes={flowNodes}
                edges={flowEdges}
                nodeTypes={nodeTypes}
                onNodeClick={(_, node) => setSelectedId(node.id)}
                fitView
                fitViewOptions={{ padding: 0.2 }}
              >
                <Background color="var(--border-subtle)" gap={24} />
                <Controls showInteractive={false} />
              </ReactFlow>
            </div>
          ) : (
            <div className="mx-auto max-w-[820px] space-y-5 px-4 py-5 sm:px-6">
              {recommendedNode && (
                <button
                  type="button"
                  onClick={() => setSelectedId(recommendedNode.id)}
                  className="surface-panel flex w-full items-center justify-between gap-4 rounded-lg p-4 text-left transition hover:border-[var(--border-strong)]"
                >
                  <div className="min-w-0">
                    <div className="text-[11px] font-medium uppercase tracking-[0.06em]" style={{ color: "var(--accent)" }}>
                      Recommended next topic
                    </div>
                    <div className="mt-0.5 text-[15px] font-semibold text-[var(--text-primary)]">
                      {recommendedNode.title}
                    </div>
                    <p className="mt-0.5 text-[12px] text-[var(--text-secondary)]">{recommendedNode.subtitle}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <span className="num font-mono text-[13px] font-medium text-[var(--text-primary)]">
                      {recommendedNode.mastery_pct}%
                    </span>
                    <ArrowRight className="h-4 w-4 text-[var(--accent)]" />
                  </div>
                </button>
              )}

              <div className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
                {visibleNodes.map((n, i) => {
                  const st = STATUS_META[n.status];
                  const active = n.id === selectedId;
                  return (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => setSelectedId(n.id)}
                      className={cn(
                        "row-interactive flex min-h-[54px] w-full items-center gap-3 px-2 py-2.5 text-left",
                        active && "bg-[var(--bg-elevated)]"
                      )}
                    >
                      <div
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[11px] font-mono"
                        style={{
                          borderColor: n.status === "mastered" ? "var(--success)" : n.status === "in_progress" ? "var(--accent)" : "var(--border-default)",
                          color: st.color,
                        }}
                      >
                        {n.status === "mastered" ? <Check className="h-3.5 w-3.5" /> : n.status === "locked" ? <Lock className="h-3 w-3" /> : <span className="num">{i + 1}</span>}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-[13.5px] font-medium text-[var(--text-primary)]">{n.title}</span>
                          <span className="hidden text-[11px] sm:inline" style={{ color: st.color }}>{st.label}</span>
                        </div>
                        <div className="truncate text-[12px] text-[var(--text-muted)]">
                          {n.subtitle}
                          {n.prerequisites.length > 0 && ` · Requires: ${n.prerequisites.map((id) => dsa_nodes.find((x) => x.id === id)?.title ?? id).join(", ")}`}
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-3">
                        <div className="hidden w-20 sm:block">
                          <MeterBar value={n.mastery_pct} tone={n.status === "mastered" ? "success" : n.status === "in_progress" ? "accent" : "neutral"} height={3} />
                        </div>
                        <span className="num w-9 text-right font-mono text-[12px] text-[var(--text-secondary)]">
                          {n.mastery_pct}%
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Topic Inspector */}
      {selectedNode && (
        <aside className="surface-app divider-l flex w-full shrink-0 flex-col overflow-hidden lg:w-[420px]">
          <div className="divider-b shrink-0 px-4 py-3">
            {isMobile && (
              <button type="button" onClick={() => setSelectedId(null)} className="mb-2 inline-flex items-center gap-1 text-[12px] font-medium text-[var(--accent)]">
                <ChevronLeft className="h-4 w-4" /> Back to roadmap
              </button>
            )}
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-[11px] font-medium uppercase tracking-[0.06em]" style={{ color: STATUS_META[selectedNode.status].color }}>
                  {STATUS_META[selectedNode.status].label}
                </div>
                <h2 className="mt-0.5 text-[16px] font-semibold tracking-tight">{selectedNode.title}</h2>
              </div>
              {!isMobile && (
                <button type="button" onClick={() => setSelectedId(null)} aria-label="Close" className="btn-ghost h-7 w-7 p-0">
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4">
            {/* Progress Controls */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-[12px]">
                <span className="text-[var(--text-secondary)]">Mastery</span>
                <span className="num font-mono font-semibold">{selectedNode.mastery_pct}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={selectedNode.mastery_pct}
                onChange={(e) => void onUpdateNode(selectedNode.id, selectedNode.status, Number(e.target.value))}
                className="w-full"
              />
              <div className="grid grid-cols-4 gap-1">
                {(["locked", "ready", "in_progress", "mastered"] as DsaNodeStatus[]).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => void onUpdateNode(selectedNode.id, st, st === "mastered" ? Math.max(85, selectedNode.mastery_pct) : selectedNode.mastery_pct)}
                    className={cn(
                      "rounded-[5px] border py-1 text-[10.5px] font-medium transition",
                      selectedNode.status === st
                        ? "border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]"
                        : "border-[var(--border-subtle)] text-[var(--text-muted)]"
                    )}
                  >
                    {st === "in_progress" ? "Active" : st === "ready" ? "Next" : st[0].toUpperCase() + st.slice(1)}
                  </button>
                ))}
              </div>
            </div>

            <p className="text-[12.5px] leading-relaxed text-[var(--text-secondary)]">{selectedNode.theory}</p>

            {hasExactLesson(selectedNode.id) && (
              <div className="divider-t pt-4">
                <SectionLabel>Interactive Dry Run</SectionLabel>
                <ConceptVisualizer lesson={resolveLesson(selectedNode.id)} compact />
              </div>
            )}

            {(selectedNode.prerequisites.length > 0 || unlocks.length > 0) && (
              <div className="space-y-2 divider-t pt-4">
                {selectedNode.prerequisites.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] text-[var(--text-muted)]">Requires:</span>
                    {selectedNode.prerequisites.map((id) => {
                      const n = dsa_nodes.find((x) => x.id === id);
                      if (!n) return null;
                      return (
                        <button key={id} type="button" onClick={() => setSelectedId(id)} className="btn-secondary h-6 px-2 text-[11px]">
                          {n.title}
                        </button>
                      );
                    })}
                  </div>
                )}
                {unlocks.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] text-[var(--text-muted)]">Unlocks:</span>
                    {unlocks.map((u) => (
                      <button key={u.id} type="button" onClick={() => setSelectedId(u.id)} className="btn-secondary h-6 px-2 text-[11px]">
                        {u.title} →
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="divider-t pt-4">
              <SectionLabel>Java Pattern Template</SectionLabel>
              <CodeBlock
                code={selectedNode.java_template}
                label={`${selectedNode.title}.java`}
                compact
              />
            </div>

            {selectedNode.common_mistakes.length > 0 && (
              <div className="border-l-2 pl-3" style={{ borderColor: "var(--warning)" }}>
                <div className="text-[11px] font-medium uppercase tracking-[0.05em]" style={{ color: "var(--warning)" }}>
                  Common mistakes
                </div>
                <ul className="mt-1 list-disc space-y-1 pl-4 text-[12px] text-[var(--text-secondary)]">
                  {selectedNode.common_mistakes.map((m) => <li key={m}>{m}</li>)}
                </ul>
              </div>
            )}

            <div className="divider-t pt-4">
              <SectionLabel>Curated Problems</SectionLabel>
              <div className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
                {selectedNode.problem_ids.map((pid) => {
                  const p = problems.find((x) => x.id === pid);
                  if (!p) return null;
                  return (
                    <button
                      key={pid}
                      type="button"
                      onClick={() => onNavigate("problems", { view: "problems", entityId: p.id })}
                      className="row-interactive flex w-full items-center justify-between gap-2 py-2 text-left text-[12.5px]"
                    >
                      <span className="truncate font-medium">
                        <span className="num mr-1.5 font-mono text-[11px] text-[var(--text-muted)]">#{p.leetcode_num}</span>
                        {p.title}
                      </span>
                      <span className="flex shrink-0 items-center gap-2">
                        {p.layers.slice(0, 1).map((l) => <LayerTag key={l} layer={l} />)}
                        <span className="text-[11px] capitalize text-[var(--text-muted)]">{p.status}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </aside>
      )}
    </div>
  );
}
