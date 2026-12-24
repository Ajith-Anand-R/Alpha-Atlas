import { java } from "@codemirror/lang-java";
import { oneDark } from "@codemirror/theme-one-dark";
import CodeMirror from "@uiw/react-codemirror";
import { Loader2, Play, Plus, Save, Terminal, Timer, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { LayerTag, MeterBar, SectionLabel } from "../components/SharedUI";
import { api, cn } from "../lib/api";
import type { JavaRunResult, SnapshotPayload } from "../types";

interface JavaStudioViewProps {
  data: SnapshotPayload;
  isMobile: boolean;
  onSaveSnippet: (id: string, code: string, stdin: string) => Promise<void>;
  onAddSnippet: (title: string, category: string) => Promise<void>;
  onDeleteSnippet: (snippetId: string) => Promise<void>;
  onUpdateCsMastery: (moduleId: string, pct: number) => Promise<void>;
}

interface RunEntry {
  id: string;
  at: string;
  snippet: string;
  ok: boolean;
  ms: number;
  preview: string;
}

export function JavaStudioView({
  data,
  isMobile,
  onSaveSnippet,
  onAddSnippet,
  onDeleteSnippet,
  onUpdateCsMastery,
}: JavaStudioViewProps) {
  const { java_snippets, cs_modules, settings } = data.state;
  const { jdk } = data;
  const [selectedId, setSelectedId] = useState(java_snippets[0]?.id ?? "");
  const activeSnippet = java_snippets.find((s) => s.id === selectedId) ?? java_snippets[0] ?? null;
  const [code, setCode] = useState(activeSnippet?.code ?? "");
  const [stdin, setStdin] = useState(activeSnippet?.stdin ?? "");
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<JavaRunResult | null>(null);
  const [runHistory, setRunHistory] = useState<RunEntry[]>([]);
  const [activeCsId, setActiveCsId] = useState(cs_modules[0]?.id ?? "");
  const [csLayer, setCsLayer] = useState("all");
  const [flippedIdx, setFlippedIdx] = useState<number | null>(null);
  const [mobileTab, setMobileTab] = useState<"editor" | "output" | "cs">(isMobile && !jdk.available ? "cs" : "editor");
  const [showNew, setShowNew] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newCat, setNewCat] = useState("DSA Pattern");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [timerSecs, setTimerSecs] = useState(0);
  const [timerOn, setTimerOn] = useState(false);

  const dirty = activeSnippet ? code !== activeSnippet.code || stdin !== activeSnippet.stdin : false;

  useEffect(() => {
    if (!activeSnippet) return;
    setCode(activeSnippet.code);
    setStdin(activeSnippet.stdin);
  }, [activeSnippet?.id]);

  useEffect(() => {
    if (!timerOn) return;
    const t = window.setInterval(() => setTimerSecs((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [timerOn]);

  const handleRun = async () => {
    if (running) return;
    setRunning(true);
    try {
      const res = await api.runJavaCode(code, stdin);
      setResult(res);
      setRunHistory((prev) => [
        {
          id: `${Date.now()}`,
          at: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
          snippet: activeSnippet?.title ?? "Untitled",
          ok: res.success,
          ms: res.duration_ms,
          preview: (res.stdout || res.stderr || "(no output)").trim().slice(0, 64),
        },
        ...prev.slice(0, 4),
      ]);
      if (isMobile) setMobileTab("output");
    } catch (err) {
      setResult({
        success: false,
        stage: "ipc",
        stdout: "",
        stderr: String(err),
        exit_code: null,
        duration_ms: 0,
        timed_out: false,
      });
    } finally {
      setRunning(false);
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && jdk.available && !running) {
        e.preventDefault();
        void handleRun();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [code, stdin, jdk.available, running]);

  const filteredCs = cs_modules.filter(
    (m) => csLayer === "all" || m.layers.includes(csLayer as "service_mnc" | "core_sde" | "product_sde")
  );
  const activeCs = filteredCs.find((m) => m.id === activeCsId) ?? filteredCs[0] ?? cs_modules[0];
  const fmtTimer = `${String(Math.floor(timerSecs / 60)).padStart(2, "0")}:${String(timerSecs % 60).padStart(2, "0")}`;

  return (
    <div className="flex h-full min-h-0 flex-col lg:flex-row">
      {/* Left IDE Workbench */}
      <div className={cn("flex min-w-0 flex-1 flex-col overflow-hidden", isMobile && mobileTab === "cs" && "hidden")}>
        {isMobile && (
          <div className="divider-b grid grid-cols-3 px-2 py-1">
            {(
              [
                { id: "editor", label: "Code" },
                { id: "output", label: "Output" },
                { id: "cs", label: "CS & Java" },
              ] as const
            ).map((t) => (
              <button key={t.id} type="button" onClick={() => setMobileTab(t.id)} className={cn("h-8 rounded-md text-[12px] font-medium", mobileTab === t.id ? "bg-[var(--bg-elevated)] text-[var(--text-primary)]" : "text-[var(--text-muted)]")}>
                {t.label}
              </button>
            ))}
          </div>
        )}

        {/* Minimal Editor Toolbar */}
        <div className="divider-b flex shrink-0 flex-wrap items-center justify-between gap-2 px-3 py-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <select
              value={activeSnippet?.id ?? ""}
              onChange={(e) => setSelectedId(e.target.value)}
              className="input-field h-8 max-w-[210px] px-2 font-medium"
            >
              {java_snippets.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
            </select>
            {dirty && (
              <span className="h-2 w-2 rounded-full" style={{ background: "var(--warning)" }} title="Unsaved changes" />
            )}
            <button type="button" onClick={() => setShowNew((v) => !v)} title="New snippet" className="btn-ghost h-8 w-8 p-0">
              <Plus className="h-3.5 w-3.5" />
            </button>
            {activeSnippet && (
              <button type="button" onClick={() => setConfirmDeleteId(activeSnippet.id)} title="Delete snippet" className="btn-ghost h-8 w-8 p-0">
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
            <button type="button" onClick={() => setTimerOn((v) => !v)} className="btn-ghost num h-8 px-2 font-mono text-[11.5px]">
              <Timer className="h-3.5 w-3.5" style={{ color: timerOn ? "var(--accent)" : undefined }} />
              {fmtTimer}
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button type="button" disabled={!activeSnippet} onClick={() => activeSnippet && void onSaveSnippet(activeSnippet.id, code, stdin)} className="btn-secondary h-8 px-2.5">
              <Save className="h-3.5 w-3.5" /> Save
            </button>
            <button type="button" disabled={running} onClick={() => void handleRun()} className="btn-primary h-8 px-3">
              {running ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
              Run
              <kbd className="ml-1 hidden rounded bg-black/20 px-1 py-0.5 font-mono text-[9.5px] sm:inline">Ctrl+↵</kbd>
            </button>
          </div>
        </div>

        {!jdk.available && (
          <div className="divider-b bg-[var(--bg-surface)] px-4 py-1.5 text-[11.5px] text-[var(--text-muted)]">
            {jdk.version} — editing, saving drafts, and CS revision remain available.
          </div>
        )}

        {showNew && (
          <div className="divider-b flex flex-wrap items-center gap-2 bg-[var(--bg-surface)] px-3 py-2">
            <input value={newTitle} onChange={(e) => setNewTitle(e.target.value)} placeholder="Snippet title" className="input-field h-8 min-w-[160px] flex-1 px-2.5" />
            <input value={newCat} onChange={(e) => setNewCat(e.target.value)} placeholder="Category" className="input-field h-8 w-32 px-2.5" />
            <button
              type="button"
              onClick={async () => {
                if (!newTitle.trim()) return;
                await onAddSnippet(newTitle, newCat);
                setNewTitle("");
                setShowNew(false);
              }}
              className="btn-primary h-8 px-3"
            >
              Create
            </button>
          </div>
        )}

        {/* Code Editor */}
        <div className={cn("min-h-[280px] flex-1 overflow-auto", isMobile && mobileTab !== "editor" && "hidden")}>
          <CodeMirror
            value={code}
            height="100%"
            minHeight="320px"
            extensions={[java()]}
            theme={settings.theme === "dark" ? oneDark : "light"}
            onChange={(val) => setCode(val)}
            className="h-full text-[12.5px]"
          />
        </div>

        {/* Stdin & Output Console */}
        <div className={cn("divider-t grid shrink-0 grid-cols-1 md:grid-cols-12", isMobile && mobileTab !== "output" && "hidden")}>
          <div className="divider-r border-b p-3 md:col-span-4 md:border-b-0">
            <div className="mb-1.5 flex items-center justify-between text-[11px] text-[var(--text-muted)]">
              <span className="font-medium uppercase tracking-[0.05em]">Stdin</span>
              {activeSnippet?.expected_hint && <span className="font-mono">Exp: {activeSnippet.expected_hint}</span>}
            </div>
            <textarea
              value={stdin}
              onChange={(e) => setStdin(e.target.value)}
              rows={4}
              placeholder="Optional input…"
              className="input-field w-full p-2 font-mono text-[12px]"
            />
          </div>

          <div className="flex flex-col p-3 md:col-span-8">
            <div className="mb-1.5 flex items-center justify-between text-[11px]">
              <span className="inline-flex items-center gap-1.5 font-medium uppercase tracking-[0.05em] text-[var(--text-muted)]">
                <Terminal className="h-3 w-3" /> Output
              </span>
              {result && (
                <span className="num font-mono" style={{ color: result.success ? "var(--success)" : "var(--danger)" }}>
                  {result.timed_out ? "TIMEOUT" : result.success ? `OK · ${result.duration_ms}ms` : `ERR (${result.stage}) · ${result.duration_ms}ms`}
                </span>
              )}
            </div>
            <pre className="code-surface min-h-[84px] flex-1 overflow-auto rounded-md p-2.5 font-mono text-[12px]">
              {!result ? (
                <span className="text-[var(--text-muted)]">Run Java (Ctrl+Enter) to compile in an isolated temp sandbox (5s, -Xmx128m, 64 KB cap).</span>
              ) : (
                <>
                  {result.stdout && <span style={{ color: "var(--success)" }}>{result.stdout}</span>}
                  {result.stderr && <span style={{ color: "var(--danger)" }}>{result.stderr}</span>}
                  {!result.stdout && !result.stderr && <span className="text-[var(--text-muted)]">(no output)</span>}
                </>
              )}
            </pre>

            {runHistory.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-3 text-[10.5px] font-mono text-[var(--text-muted)]">
                {runHistory.slice(0, 3).map((h) => (
                  <span key={h.id}>
                    <span style={{ color: h.ok ? "var(--success)" : "var(--danger)" }}>{h.ok ? "●" : "×"}</span> {h.snippet} ({h.ms}ms)
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Right CS & Java Reference Rail */}
      <aside className={cn("surface-app divider-l flex w-full shrink-0 flex-col overflow-hidden lg:w-[340px]", isMobile && mobileTab !== "cs" && "hidden")}>
        {isMobile && (
          <div className="divider-b grid grid-cols-3 px-2 py-1">
            {(
              [
                { id: "editor", label: "Code" },
                { id: "output", label: "Output" },
                { id: "cs", label: "CS & Java" },
              ] as const
            ).map((t) => (
              <button key={t.id} type="button" onClick={() => setMobileTab(t.id)} className={cn("h-8 rounded-md text-[12px] font-medium", mobileTab === t.id ? "bg-[var(--bg-elevated)] text-[var(--text-primary)]" : "text-[var(--text-muted)]")}>
                {t.label}
              </button>
            ))}
          </div>
        )}

        <div className="divider-b flex items-center justify-between gap-2 px-4 py-2.5">
          <span className="text-[12px] font-semibold">CS &amp; Java ({filteredCs.length})</span>
          <select value={csLayer} onChange={(e) => setCsLayer(e.target.value)} className="input-field h-7 px-2 text-[11px]">
            <option value="all">All layers</option>
            <option value="service_mnc">L1</option>
            <option value="core_sde">L2</option>
            <option value="product_sde">L3</option>
          </select>
        </div>

        <div className="divider-b max-h-[200px] overflow-y-auto divide-y divide-[var(--border-subtle)]">
          {filteredCs.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => { setActiveCsId(m.id); setFlippedIdx(null); }}
              className={cn(
                "row-interactive flex w-full items-center justify-between gap-2 px-4 py-2 text-left text-[12.5px]",
                activeCs?.id === m.id && "bg-[var(--bg-elevated)] font-medium"
              )}
            >
              <span className="truncate">{m.title}</span>
              <span className="num shrink-0 font-mono text-[11px] text-[var(--text-muted)]">{m.mastery_pct}%</span>
            </button>
          ))}
        </div>

        {activeCs && (
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
            <div>
              <div className="flex items-center justify-between">
                <h3 className="text-[14px] font-semibold">{activeCs.title}</h3>
                <span className="num font-mono text-[12px] text-[var(--text-muted)]">{activeCs.mastery_pct}%</span>
              </div>
              <div className="mt-1.5 flex gap-1">{activeCs.layers.map((l) => <LayerTag key={l} layer={l} />)}</div>
              <div className="mt-2.5 space-y-1">
                <MeterBar value={activeCs.mastery_pct} tone="accent" height={3} />
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={activeCs.mastery_pct}
                  onChange={(e) => void onUpdateCsMastery(activeCs.id, Number(e.target.value))}
                  className="w-full"
                />
              </div>
            </div>

            <div>
              <SectionLabel>Key Concepts</SectionLabel>
              <ul className="space-y-2 text-[12.5px] leading-relaxed text-[var(--text-secondary)]">
                {activeCs.key_points.map((pt) => (
                  <li key={pt} className="border-l border-[var(--border-strong)] pl-2.5">{pt}</li>
                ))}
              </ul>
            </div>

            <div>
              <SectionLabel>Flashcards</SectionLabel>
              <div className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
                {activeCs.flashcards.map(([q, a], idx) => {
                  const open = flippedIdx === idx;
                  return (
                    <button
                      key={q}
                      type="button"
                      onClick={() => setFlippedIdx(open ? null : idx)}
                      className="row-interactive block w-full py-2.5 text-left text-[12.5px]"
                    >
                      <div className="font-medium text-[var(--text-primary)]">{q}</div>
                      {open ? (
                        <div className="mt-1 text-[var(--text-secondary)]" style={{ color: "var(--success)" }}>{a}</div>
                      ) : (
                        <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">Tap to reveal</div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </aside>

      <ConfirmDialog
        open={confirmDeleteId !== null}
        onOpenChange={(o) => !o && setConfirmDeleteId(null)}
        title="Delete snippet?"
        description="Removes this Java snippet from your workspace."
        confirmLabel="Delete"
        onConfirm={async () => {
          if (confirmDeleteId) await onDeleteSnippet(confirmDeleteId);
        }}
      />
    </div>
  );
}
