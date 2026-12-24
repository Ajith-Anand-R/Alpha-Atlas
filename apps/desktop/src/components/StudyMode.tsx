import { java } from "@codemirror/lang-java";
import { oneDark } from "@codemirror/theme-one-dark";
import CodeMirror from "@uiw/react-codemirror";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ExternalLink,
  Eye,
  EyeOff,
  Lightbulb,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Terminal,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { api, cn } from "../lib/api";
import type {
  AttemptSource,
  JavaRunResult,
  Problem,
  ProblemStatus,
  RecallCard,
  SnapshotPayload,
} from "../types";
import { DifficultyDot, LayerTag } from "./SharedUI";

export type StudySessionMode = "learn" | "practice" | "revision" | "interview" | "timed" | "blind";

interface StudyModeProps {
  data: SnapshotPayload;
  queueProblemIds: string[];
  initialIndex?: number;
  initialMode?: StudySessionMode;
  isMobile: boolean;
  onExit: () => void;
  onLogAttempt: (payload: {
    problemId: string;
    durationMin: number;
    hintsUsed: number;
    confidence: number;
    source: AttemptSource;
    note: string;
    status: ProblemStatus;
  }) => Promise<void>;
}

const MODES: { id: StudySessionMode; label: string }[] = [
  { id: "practice", label: "Practice" },
  { id: "blind", label: "Blind Recall" },
  { id: "learn", label: "Learn" },
  { id: "timed", label: "Timed" },
  { id: "revision", label: "Revision" },
  { id: "interview", label: "Interview" },
];

export function StudyMode({
  data,
  queueProblemIds,
  initialIndex = 0,
  initialMode = "practice",
  isMobile,
  onExit,
  onLogAttempt,
}: StudyModeProps) {
  const { problems, recall_cards, settings } = data.state;
  const { jdk } = data;
  const [idx, setIdx] = useState(Math.min(initialIndex, Math.max(0, queueProblemIds.length - 1)));
  const [mode, setMode] = useState<StudySessionMode>(initialMode);
  const [secs, setSecs] = useState(0);
  const [running, setRunning] = useState(true);
  const [mobileTab, setMobileTab] = useState<"problem" | "code" | "notes" | "hints">("problem");
  const [revealedHints, setRevealedHints] = useState(0);
  const [showSolution, setShowSolution] = useState(false);
  const [notes, setNotes] = useState("");
  const [confidence, setConfidence] = useState(4);
  const [code, setCode] = useState("");
  const [stdin, setStdin] = useState("");
  const [runLoading, setRunLoading] = useState(false);
  const [runResult, setRunResult] = useState<JavaRunResult | null>(null);
  const [completedInSession, setCompletedInSession] = useState<Set<string>>(new Set());

  const problem: Problem | null =
    problems.find((p) => p.id === queueProblemIds[idx]) ?? problems[0] ?? null;
  const card: RecallCard | undefined = problem
    ? recall_cards.find((c) => c.problem_id === problem.id)
    : undefined;

  const isBlind = mode === "blind" && !showSolution;

  useEffect(() => {
    if (!running) return;
    const t = window.setInterval(() => setSecs((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [running]);

  useEffect(() => {
    if (!problem) return;
    setRevealedHints(0);
    setShowSolution(mode === "learn");
    setNotes(mode === "blind" ? "" : problem.mistakes || "");
    setRunResult(null);
    setSecs(0);
    setCode(
      mode === "learn" && problem.java_solution
        ? problem.java_solution
        : `import java.util.*;\n\npublic class Main {\n    public static void main(String[] args) {\n        // #${problem.leetcode_num} ${problem.title}\n        System.out.println("Ready");\n    }\n}\n`
    );
  }, [problem?.id, mode]);

  if (!problem) return null;

  const fmt = `${String(Math.floor(secs / 60)).padStart(2, "0")}:${String(secs % 60).padStart(2, "0")}`;
  const hints = card?.hints ?? [
    "Identify the brute-force bottleneck before optimizing.",
    "What invariant lets you discard work in O(1) or O(log n)?",
  ];

  const handleRun = async () => {
    if (runLoading) return;
    setRunLoading(true);
    try {
      setRunResult(await api.runJavaCode(code, stdin));
    } catch (err) {
      setRunResult({
        success: false,
        stage: "ipc",
        stdout: "",
        stderr: String(err),
        exit_code: null,
        duration_ms: 0,
        timed_out: false,
      });
    } finally {
      setRunLoading(false);
    }
  };

  const handleFinish = async (source: AttemptSource, status: ProblemStatus) => {
    const mins = Math.max(1, Math.round(secs / 60));
    await onLogAttempt({
      problemId: problem.id,
      durationMin: mins,
      hintsUsed: revealedHints,
      confidence,
      source,
      note: notes,
      status,
    });
    setCompletedInSession((prev) => new Set(prev).add(problem.id));
    if (idx < queueProblemIds.length - 1) setIdx(idx + 1);
  };

  return (
    <div className="surface-canvas fixed inset-0 z-50 flex flex-col">
      {/* Minimal Distraction-Free Top Bar */}
      <header className="surface-app divider-b pt-safe flex h-[50px] shrink-0 items-center justify-between gap-2 px-3 sm:px-4">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onExit}
            className="btn-ghost h-8 px-2 text-[12.5px]"
          >
            <X className="h-4 w-4" />
            <span className="hidden sm:inline">Exit</span>
          </button>
          <div className="h-4 w-px bg-[var(--border-default)]" />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="num font-mono text-[12px] text-[var(--text-muted)]">
                #{problem.leetcode_num}
              </span>
              <span className="truncate text-[14px] font-semibold text-[var(--text-primary)]">
                {problem.title}
              </span>
            </div>
          </div>
        </div>

        <div className="hidden items-center gap-0.5 rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] p-0.5 xl:flex">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setMode(m.id)}
              className={cn(
                "rounded-[4px] px-2.5 py-1 text-[11.5px] font-medium transition",
                mode === m.id
                  ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              )}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <span className="num font-mono text-[12px] text-[var(--text-muted)]">
            {idx + 1}/{queueProblemIds.length}
          </span>
          <button
            type="button"
            onClick={() => setRunning((v) => !v)}
            className="num flex h-8 items-center gap-1.5 rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 font-mono text-[12.5px] font-medium"
            style={{ color: running ? "var(--accent)" : "var(--text-secondary)" }}
          >
            {running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {fmt}
          </button>
          <button
            type="button"
            onClick={() => setSecs(0)}
            aria-label="Reset timer"
            className="btn-ghost h-8 w-8 p-0"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      {/* Mobile Tab Switcher */}
      {isMobile && (
        <div className="surface-app divider-b grid grid-cols-4 px-2 py-1">
          {(["problem", "code", "notes", "hints"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setMobileTab(t)}
              className={cn(
                "h-9 rounded-md text-[12.5px] font-medium capitalize",
                mobileTab === t ? "bg-[var(--bg-elevated)] text-[var(--text-primary)]" : "text-[var(--text-muted)]"
              )}
            >
              {t}
            </button>
          ))}
        </div>
      )}

      {/* Split Workspace */}
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {/* LEFT: Problem, Hints, Notes */}
        <div
          className={cn(
            "divider-r flex min-h-0 flex-col overflow-y-auto px-5 py-5 lg:w-[44%]",
            isMobile && mobileTab === "code" && "hidden"
          )}
        >
          <div className={cn("space-y-5", isMobile && mobileTab !== "problem" && "hidden")}>
            <div className="flex flex-wrap items-center gap-2.5">
              <DifficultyDot difficulty={problem.difficulty} />
              <span className="text-[var(--text-muted)]">·</span>
              <span className="text-[13px] text-[var(--text-secondary)]">
                {problem.topics.join(" · ")}
              </span>
              {problem.layers.map((l) => <LayerTag key={l} layer={l} />)}
            </div>

            <p className="text-[15px] leading-relaxed text-[var(--text-primary)]">
              {problem.prompt_summary}
            </p>

            <div className="flex flex-wrap gap-2">
              <a href={problem.url} target="_blank" rel="noreferrer" className="btn-secondary h-8 px-3">
                Open on LeetCode <ExternalLink className="h-3.5 w-3.5" />
              </a>
              <button
                type="button"
                onClick={() => setShowSolution((s) => !s)}
                className="btn-secondary h-8 px-3"
              >
                {showSolution ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                {showSolution ? "Hide saved solution" : "Reveal saved solution"}
              </button>
            </div>

            {mode === "blind" && !showSolution && (
              <div className="rounded-md border border-[var(--border-default)] bg-[var(--recall-soft)] px-3.5 py-2.5 text-[13px]" style={{ color: "var(--recall)" }}>
                Blind Recall active — previous solutions, mistakes, and notes stay hidden until revealed.
              </div>
            )}

            {showSolution && (
              <div className="space-y-2">
                <div className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
                  Saved Reference Solution
                </div>
                <pre className="code-surface overflow-x-auto rounded-md p-3.5 font-mono text-[12.5px] leading-relaxed">
                  <code>{problem.java_solution || "// No saved solution."}</code>
                </pre>
                {card?.variation_prompt && (
                  <p className="border-l-2 border-[var(--accent)] pl-3 text-[13px] text-[var(--text-secondary)]">
                    <strong className="text-[var(--text-primary)]">Follow-up: </strong>
                    {card.variation_prompt}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Progressive Hints */}
          <div className={cn("mt-6 border-t border-[var(--border-default)] pt-5", isMobile && mobileTab !== "hints" && "hidden", isMobile && "mt-0 border-t-0 pt-0")}>
            <div className="flex items-center justify-between pb-2.5">
              <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[var(--text-secondary)]">
                <Lightbulb className="h-3.5 w-3.5" style={{ color: "var(--warning)" }} />
                Hints ({revealedHints}/{hints.length})
              </span>
              <button
                type="button"
                disabled={revealedHints >= hints.length}
                onClick={() => setRevealedHints((h) => h + 1)}
                className="btn-secondary h-7 px-2.5 text-[12px]"
              >
                Reveal next hint
              </button>
            </div>
            {revealedHints === 0 ? (
              <p className="text-[13px] text-[var(--text-muted)]">Try working out the invariant first before revealing hints.</p>
            ) : (
              <div className="space-y-2">
                {hints.slice(0, revealedHints).map((h, i) => (
                  <div key={i} className="border-l-2 pl-3 text-[13.5px] text-[var(--text-secondary)]" style={{ borderColor: "var(--warning)" }}>
                    <span className="num mr-2 font-mono text-[11px] text-[var(--text-muted)]">H{i + 1}</span>
                    {h}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Personal Notes / Complexity */}
          <div className={cn("mt-6 border-t border-[var(--border-default)] pt-5", isMobile && mobileTab !== "notes" && "hidden", isMobile && "mt-0 border-t-0 pt-0")}>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[12.5px] font-semibold text-[var(--text-secondary)]">
                Session Notes &amp; Mistakes
              </span>
              <span className="num text-[12px] text-[var(--text-muted)]">
                Confidence:
                <select
                  value={confidence}
                  onChange={(e) => setConfidence(Number(e.target.value))}
                  className="input-field ml-1.5 h-6 px-1.5 font-mono text-[11.5px]"
                >
                  {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}/5</option>)}
                </select>
              </span>
            </div>
            <textarea
              value={isBlind ? "" : notes}
              disabled={isBlind}
              onChange={(e) => setNotes(e.target.value)}
              rows={4}
              placeholder={isBlind ? "Notes hidden during Blind Recall." : "Record key invariant, edge case, or mistake…"}
              className="input-field w-full p-3 text-[13.5px]"
            />
          </div>
        </div>

        {/* RIGHT: Distraction-Free Code Editor */}
        <div className={cn("flex min-h-0 flex-1 flex-col overflow-hidden", isMobile && mobileTab !== "code" && "hidden")}>
          <div className="divider-b flex h-10 shrink-0 items-center justify-between px-3 text-[12px] text-[var(--text-muted)]">
            <span className="font-mono">Main.java</span>
            <button
              type="button"
              disabled={runLoading}
              onClick={() => void handleRun()}
              className="btn-secondary h-7 px-2.5 text-[12px]"
            >
              {runLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Play className="h-3 w-3" />}
              Run {jdk.available ? "(JDK 21)" : "(Preview)"}
            </button>
          </div>

          <div className="min-h-0 flex-1 overflow-auto">
            <CodeMirror
              value={code}
              height="100%"
              minHeight="280px"
              extensions={[java()]}
              theme={settings.theme === "dark" ? oneDark : "light"}
              onChange={setCode}
              className="h-full text-[13px]"
            />
          </div>

          <div className="divider-t grid shrink-0 grid-cols-1 gap-2 bg-[var(--bg-surface)] p-3 sm:grid-cols-12">
            <textarea
              value={stdin}
              onChange={(e) => setStdin(e.target.value)}
              rows={2}
              placeholder="Custom stdin…"
              className="input-field p-2 font-mono text-[12px] sm:col-span-4"
            />
            <div className="code-surface flex items-start gap-2 overflow-auto rounded-md p-2 font-mono text-[12px] sm:col-span-8">
              <Terminal className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
              <div className="min-w-0 flex-1 whitespace-pre-wrap">
                {!runResult ? (
                  <span className="text-[var(--text-muted)]">Output appears here after running.</span>
                ) : (
                  <>
                    {runResult.stdout && <span style={{ color: "var(--success)" }}>{runResult.stdout}</span>}
                    {runResult.stderr && <span style={{ color: "var(--danger)" }}>{runResult.stderr}</span>}
                    {!runResult.stdout && !runResult.stderr && <span className="text-[var(--text-muted)]">(no output)</span>}
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Sticky Bottom Session Controls */}
      <footer className="surface-app divider-t pb-safe flex shrink-0 flex-wrap items-center justify-between gap-2 px-3 py-2.5 sm:px-4">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={idx === 0}
            onClick={() => setIdx(idx - 1)}
            className="btn-secondary h-9 px-2.5"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Prev</span>
          </button>
          <button
            type="button"
            disabled={idx >= queueProblemIds.length - 1}
            onClick={() => setIdx(idx + 1)}
            className="btn-secondary h-9 px-2.5"
          >
            <span className="hidden sm:inline">Next</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
          <span className="num ml-2 hidden text-[12px] text-[var(--text-muted)] md:inline">
            {completedInSession.size}/{queueProblemIds.length} completed this session
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => void handleFinish("assisted", "review")}
            className="btn-secondary h-9 px-3 text-[12.5px]"
          >
            Flag review
          </button>
          <button
            type="button"
            onClick={() => void handleFinish("assisted", "solved")}
            className="btn-secondary h-9 px-3 text-[12.5px]"
          >
            Solved (assisted)
          </button>
          <button
            type="button"
            onClick={() => void handleFinish("independent", "solved")}
            className="btn-primary h-9 px-4 text-[12.5px]"
          >
            <Check className="h-3.5 w-3.5" />
            Solved independently
          </button>
        </div>
      </footer>
    </div>
  );
}
