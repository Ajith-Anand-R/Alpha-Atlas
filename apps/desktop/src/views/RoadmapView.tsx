import {
  Background,
  Controls,
  Handle,
  MiniMap,
  Position,
  ReactFlow,
  type Edge,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import { AlertTriangle, CheckCircle2, Lock, Sparkles, X } from "lucide-react";
import { useMemo, useState } from "react";
import { LayerBadge } from "../components/SharedUI";
import { cn } from "../lib/api";
import type { DsaNode, DsaNodeStatus, PlacementLayer, SnapshotPayload } from "../types";

interface RoadmapViewProps {
  data: SnapshotPayload;
}

const STATUS_STYLE: Record<DsaNodeStatus, { ring: string; dot: string; label: string }> = {
  mastered: { ring: "border-emerald-400/50 bg-emerald-500/12", dot: "bg-emerald-400", label: "Mastered" },
  in_progress: { ring: "border-indigo-400/55 bg-indigo-500/15", dot: "bg-indigo-400", label: "In Progress" },
  ready: { ring: "border-cyan-400/45 bg-cyan-500/10", dot: "bg-cyan-400", label: "Ready" },
  locked: { ring: "border-slate-500/30 bg-slate-500/10 opacity-70", dot: "bg-slate-400", label: "Locked" },
};

function DsaGlassNode({ data }: NodeProps<Node<{ item: DsaNode; selected: boolean }>>) {
  const { item, selected } = data;
  const st = STATUS_STYLE[item.status];
  return (
    <div
      className={cn(
        "glass-elevated min-w-[196px] rounded-2xl border px-3.5 py-2.5 transition",
        st.ring,
        selected && "ring-2 ring-cyan-400"
      )}
    >
      <Handle type="target" position={Position.Left} className="!h-2 !w-2 !bg-indigo-400" />
      <div className="flex items-center justify-between gap-2">
        <span className={cn("h-2 w-2 rounded-full", st.dot)} />
        <span className="font-mono text-[10px] font-semibold text-[var(--text-secondary)]">
          {item.mastery_pct}%
        </span>
      </div>
      <div className="mt-1 text-xs font-bold leading-snug text-[var(--text-primary)]">{item.title}</div>
      <div className="text-[10px] text-[var(--text-muted)]">{item.subtitle}</div>
      <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-white/10">
        <div
          className="gradient-accent h-full rounded-full"
          style={{ width: `${item.mastery_pct}%` }}
        />
      </div>
      <Handle type="source" position={Position.Right} className="!h-2 !w-2 !bg-cyan-400" />
    </div>
  );
}

const nodeTypes = { dsaNode: DsaGlassNode };

export function RoadmapView({ data }: RoadmapViewProps) {
  const { dsa_nodes, problems } = data.state;
  const [layerFilter, setLayerFilter] = useState<string>("all");
  const [selectedId, setSelectedId] = useState<string | null>(dsa_nodes[0]?.id ?? null);

  const visibleNodes = useMemo(() => {
    if (layerFilter === "all") return dsa_nodes;
    return dsa_nodes.filter((n) => n.layers.includes(layerFilter as PlacementLayer));
  }, [dsa_nodes, layerFilter]);

  const visibleIds = useMemo(() => new Set(visibleNodes.map((n) => n.id)), [visibleNodes]);

  const flowNodes: Node<{ item: DsaNode; selected: boolean }>[] = useMemo(
    () =>
      visibleNodes.map((n) => ({
        id: n.id,
        type: "dsaNode",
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
          animated: node.status === "in_progress" || node.status === "ready",
          style: {
            stroke:
              node.status === "mastered"
                ? "#10b981"
                : node.status === "in_progress"
                  ? "#818cf8"
                  : "#38bdf8",
            strokeWidth: 2,
          },
        });
      }
    }
    return out;
  }, [visibleNodes, visibleIds]);

  const selectedNode = dsa_nodes.find((n) => n.id === selectedId) ?? null;

  return (
    <div className="flex h-[calc(100vh-88px)] flex-col gap-3">
      {/* Top Bar */}
      <div className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-2.5">
        <div className="flex items-center gap-3">
          <h2 className="text-sm font-bold">Dependency DSA Roadmap</h2>
          <div className="hidden items-center gap-3 text-[11px] text-[var(--text-muted)] sm:flex">
            <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-emerald-400" /> Mastered</span>
            <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-indigo-400" /> In Progress</span>
            <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-cyan-400" /> Ready</span>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          {[
            { id: "all", label: "All Layers" },
            { id: "service_mnc", label: "L1" },
            { id: "core_sde", label: "L2" },
            { id: "product_sde", label: "L3" },
          ].map((l) => (
            <button
              key={l.id}
              type="button"
              onClick={() => setLayerFilter(l.id)}
              className={cn(
                "rounded-full border px-2.5 py-1 text-[11px] font-semibold transition",
                layerFilter === l.id
                  ? "gradient-accent border-transparent text-white"
                  : "border-[var(--glass-border)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              )}
            >
              {l.label}
            </button>
          ))}
        </div>
      </div>

      {/* DAG + Inspector */}
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 xl:grid-cols-12">
        <div className={cn("glass-panel relative min-h-[420px] overflow-hidden rounded-2xl", selectedNode ? "xl:col-span-8" : "xl:col-span-12")}>
          <ReactFlow
            nodes={flowNodes}
            edges={flowEdges}
            nodeTypes={nodeTypes}
            onNodeClick={(_, node) => setSelectedId(node.id)}
            fitView
            fitViewOptions={{ padding: 0.22 }}
          >
            <Background color="rgba(148,163,184,0.16)" gap={24} />
            <Controls showInteractive={false} />
            <MiniMap
              nodeColor={(n) => {
                const status = (n.data as { item?: DsaNode })?.item?.status;
                if (status === "mastered") return "#10b981";
                if (status === "in_progress") return "#818cf8";
                return "#38bdf8";
              }}
            />
          </ReactFlow>
        </div>

        {selectedNode && (
          <div className="glass-panel flex flex-col gap-4 overflow-y-auto rounded-2xl p-5 xl:col-span-4">
            <div className="flex items-start justify-between">
              <div>
                <div className="flex items-center gap-1.5">
                  {selectedNode.status === "mastered" ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  ) : selectedNode.status === "locked" ? (
                    <Lock className="h-4 w-4 text-slate-400" />
                  ) : (
                    <Sparkles className="h-4 w-4 text-indigo-400" />
                  )}
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    {STATUS_STYLE[selectedNode.status].label} · {selectedNode.mastery_pct}%
                  </span>
                </div>
                <h3 className="mt-1 text-lg font-bold">{selectedNode.title}</h3>
                <div className="mt-1 flex gap-1">
                  {selectedNode.layers.map((l) => (
                    <LayerBadge key={l} layer={l} />
                  ))}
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

            <p className="text-xs leading-relaxed text-[var(--text-secondary)]">{selectedNode.theory}</p>

            <div>
              <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Java Pattern Template
              </div>
              <pre className="overflow-x-auto rounded-xl border border-[var(--glass-border)] bg-black/45 p-3 font-mono text-[11px] text-cyan-200">
                <code>{selectedNode.java_template}</code>
              </pre>
            </div>

            {selectedNode.common_mistakes.length > 0 && (
              <div className="rounded-xl border border-amber-400/25 bg-amber-500/10 p-3">
                <div className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold text-amber-300">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  <span>Common Mistakes</span>
                </div>
                <ul className="list-disc space-y-1 pl-4 text-xs text-[var(--text-secondary)]">
                  {selectedNode.common_mistakes.map((m) => (
                    <li key={m}>{m}</li>
                  ))}
                </ul>
              </div>
            )}

            <div>
              <div className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Curated Problems
              </div>
              <div className="space-y-1.5">
                {selectedNode.problem_ids.map((pid) => {
                  const p = problems.find((x) => x.id === pid);
                  if (!p) return null;
                  return (
                    <div key={pid} className="glass-subtle flex items-center justify-between rounded-xl px-3 py-2 text-xs">
                      <span className="truncate font-medium">
                        <span className="mr-1 font-mono text-[var(--text-muted)]">#{p.leetcode_num}</span>
                        {p.title}
                      </span>
                      <span className="shrink-0 font-mono text-[10px] uppercase text-[var(--text-muted)]">
                        {p.status}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
