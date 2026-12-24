import { java } from "@codemirror/lang-java";
import { oneDark } from "@codemirror/theme-one-dark";
import CodeMirror from "@uiw/react-codemirror";
import { BookOpen, Loader2, Play, Save, ShieldCheck, Terminal } from "lucide-react";
import { useEffect, useState } from "react";
import { api, cn } from "../lib/api";
import type { JavaRunResult, SnapshotPayload } from "../types";

interface JavaStudioViewProps {
  data: SnapshotPayload;
  onSaveSnippet: (id: string, code: string, stdin: string) => Promise<void>;
}

export function JavaStudioView({ data, onSaveSnippet }: JavaStudioViewProps) {
  const { java_snippets, cs_modules, settings } = data.state;
  const { jdk } = data;
  const [selectedId, setSelectedId] = useState(java_snippets[0]?.id ?? "");
  const activeSnippet = java_snippets.find((s) => s.id === selectedId) ?? java_snippets[0];
  const [code, setCode] = useState(activeSnippet?.code ?? "");
  const [stdin, setStdin] = useState(activeSnippet?.stdin ?? "");
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<JavaRunResult | null>(null);
  const [activeCsId, setActiveCsId] = useState(cs_modules[0]?.id ?? "");
  const [flippedIdx, setFlippedIdx] = useState<number | null>(null);

  useEffect(() => {
    if (!activeSnippet) return;
    setCode(activeSnippet.code);
    setStdin(activeSnippet.stdin);
  }, [activeSnippet?.id]);

  const handleRun = async () => {
    setRunning(true);
    try {
      const res = await api.runJavaCode(code, stdin);
      setResult(res);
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
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        void handleRun();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [code, stdin]);

  const activeCs = cs_modules.find((m) => m.id === activeCsId) ?? cs_modules[0];

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
      {/* Left: CodeMirror 6 Java Workspace */}
      <div className="flex flex-col gap-3 xl:col-span-8">
        <div className="glass-panel flex flex-wrap items-center justify-between gap-2 rounded-2xl p-3">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedId}
              onChange={(e) => setSelectedId(e.target.value)}
              className="glass-input h-9 rounded-xl px-3 text-xs font-medium"
            >
              {java_snippets.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title}
                </option>
              ))}
            </select>
            <div className="hidden items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-500/10 px-2.5 py-1 text-[10px] font-medium text-emerald-400 sm:flex">
              <ShieldCheck className="h-3 w-3" />
              <span>
                Sandbox: {jdk.timeout_secs}s · {jdk.max_heap} · {jdk.output_cap_kb} KB cap
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => activeSnippet && void onSaveSnippet(activeSnippet.id, code, stdin)}
              className="glass-subtle inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-xs font-medium hover:border-indigo-400/40"
            >
              <Save className="h-3.5 w-3.5" /> Save
            </button>
            <button
              type="button"
              disabled={running}
              onClick={handleRun}
              className="gradient-accent inline-flex h-9 items-center gap-1.5 rounded-xl px-4 text-xs font-semibold text-white shadow-lg shadow-indigo-500/20 disabled:opacity-60"
            >
              {running ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
              <span>Run Java</span>
              <kbd className="ml-1 hidden rounded bg-white/20 px-1 py-0.5 font-mono text-[9px] sm:inline">
                Ctrl+↵
              </kbd>
            </button>
          </div>
        </div>

        <div className="glass-panel overflow-hidden rounded-2xl border">
          <CodeMirror
            value={code}
            height="360px"
            extensions={[java()]}
            theme={settings.theme === "dark" ? oneDark : "light"}
            onChange={(val) => setCode(val)}
            className="text-xs"
          />
        </div>

        {/* Stdin & Output Split */}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="glass-panel rounded-2xl p-4 md:col-span-4">
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-[11px] font-semibold">Custom Stdin</span>
              {activeSnippet?.expected_hint && (
                <span className="text-[10px] text-cyan-400">Exp: {activeSnippet.expected_hint}</span>
              )}
            </div>
            <textarea
              value={stdin}
              onChange={(e) => setStdin(e.target.value)}
              rows={5}
              placeholder="Input piped to Scanner/System.in…"
              className="glass-input w-full rounded-xl p-2.5 font-mono text-xs"
            />
          </div>

          <div className="glass-panel flex flex-col rounded-2xl p-4 md:col-span-8">
            <div className="mb-1.5 flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-[11px] font-semibold">
                <Terminal className="h-3.5 w-3.5 text-cyan-400" />
                Execution Output ({jdk.available ? "OpenJDK 21" : "JDK Missing"})
              </span>
              {result && (
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold",
                    result.success
                      ? "bg-emerald-500/20 text-emerald-400"
                      : "bg-rose-500/20 text-rose-400"
                  )}
                >
                  {result.timed_out
                    ? "TIMEOUT"
                    : result.success
                      ? `OK · ${result.duration_ms}ms`
                      : `ERR (${result.stage}) · ${result.duration_ms}ms`}
                </span>
              )}
            </div>
            <pre className="min-h-[112px] flex-1 overflow-auto rounded-xl border border-[var(--glass-border)] bg-black/55 p-3 font-mono text-xs text-slate-200">
              {!result ? (
                <span className="text-slate-500">Click &ldquo;Run Java&rdquo; or press Ctrl+Enter to compile &amp; run locally inside an isolated temp sandbox.</span>
              ) : (
                <>
                  {result.stdout && <span className="text-emerald-300">{result.stdout}</span>}
                  {result.stderr && <span className="text-rose-300">{result.stderr}</span>}
                  {!result.stdout && !result.stderr && <span className="text-slate-400">(no output)</span>}
                </>
              )}
            </pre>
          </div>
        </div>
      </div>

      {/* Right: Java & CS Fundamentals Revision */}
      <div className="glass-panel flex flex-col gap-3 rounded-2xl p-4 xl:col-span-4">
        <div className="flex items-center gap-2">
          <BookOpen className="h-4 w-4 text-violet-400" />
          <h3 className="text-sm font-semibold">CS &amp; Java Mastery</h3>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          {cs_modules.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => {
                setActiveCsId(m.id);
                setFlippedIdx(null);
              }}
              className={cn(
                "glass-subtle rounded-xl p-2 text-left text-[11px] transition",
                activeCs?.id === m.id && "border-violet-400/45 bg-violet-500/15"
              )}
            >
              <div className="truncate font-semibold">{m.title}</div>
              <div className="mt-0.5 font-mono text-[10px] text-cyan-400">{m.mastery_pct}% mastery</div>
            </button>
          ))}
        </div>

        {activeCs && (
          <div className="space-y-3 pt-1">
            <div>
              <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Key Points
              </div>
              <ul className="space-y-1.5">
                {activeCs.key_points.map((pt) => (
                  <li key={pt} className="glass-subtle rounded-lg px-3 py-2 text-xs text-[var(--text-secondary)]">
                    {pt}
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Rapid Interview Flashcards (click to flip)
              </div>
              <div className="space-y-2">
                {activeCs.flashcards.map(([q, a], idx) => {
                  const open = flippedIdx === idx;
                  return (
                    <button
                      key={q}
                      type="button"
                      onClick={() => setFlippedIdx(open ? null : idx)}
                      className={cn(
                        "glass-subtle w-full rounded-xl p-3 text-left text-xs transition hover:border-indigo-400/40",
                        open && "border-emerald-400/35 bg-emerald-500/10"
                      )}
                    >
                      <div className="font-semibold text-[var(--text-primary)]">{q}</div>
                      {open ? (
                        <div className="mt-1.5 text-emerald-300 light:text-emerald-700">{a}</div>
                      ) : (
                        <div className="mt-1 text-[10px] text-[var(--text-muted)]">Click to reveal answer…</div>
                      )}
                    </button>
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
