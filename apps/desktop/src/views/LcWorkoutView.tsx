import { java } from "@codemirror/lang-java";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { EditorView, keymap } from "@codemirror/view";
import { tags } from "@lezer/highlight";
import CodeMirror, { type ReactCodeMirrorRef } from "@uiw/react-codemirror";
import {
  AlignLeft,
  Bookmark,
  BookOpen,
  Braces,
  Bug,
  Check,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Cloud,
  CloudUpload,
  Code2,
  Copy,
  ExternalLink,
  FileCode2,
  FileText,
  FlaskConical,
  HelpCircle,
  History,
  List,
  Loader2,
  Lock,
  Maximize2,
  MessageSquare,
  Minimize2,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Settings,
  Shuffle,
  Sparkles,
  Star,
  StickyNote,
  Tag,
  Terminal,
  ThumbsDown,
  ThumbsUp,
  Timer,
  Trash2,
  Unlock,
  X,
  XCircle,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, cn, formatBytes, isTauriRuntime } from "../lib/api";
import type {
  AttemptSource,
  Difficulty,
  LcCatalogItem,
  LcCatalogStats,
  LcCatalogTag,
  LcProblemDetail,
  LcRunResponse,
  PlacementLayer,
  ProblemStatus,
  SnapshotPayload,
} from "../types";

interface LcWorkoutViewProps {
  data: SnapshotPayload;
  initialQuery?: string;
  onLogAttempt?: (payload: {
    problemId: string;
    durationMin: number;
    hintsUsed: number;
    confidence: number;
    source: AttemptSource;
    note: string;
    status: ProblemStatus;
  }) => Promise<void>;
  onAddProblem?: (payload: {
    leetcodeNum: number;
    title: string;
    difficulty: Difficulty;
    layers: PlacementLayer[];
    topics: string[];
    companies?: string[];
    url: string;
    promptSummary?: string;
    timeComplexity?: string;
    spaceComplexity?: string;
  }) => Promise<void>;
  onUpdateProblem?: (payload: {
    problemId: string;
    title: string;
    difficulty: Difficulty;
    status: ProblemStatus;
    layers: PlacementLayer[];
    topics: string[];
    companies: string[];
    url: string;
    timeComplexity: string;
    spaceComplexity: string;
    mistakes: string;
    javaSolution: string;
    promptSummary: string;
  }) => Promise<void>;
  onSaveNote?: (payload: {
    id: string | null;
    title: string;
    category: string;
    content: string;
    tags: string[];
    linkedProblems?: string[];
    linkedCompanies?: string[];
  }) => Promise<void>;
  onExit?: () => void;
}

interface SubmissionRecord {
  id: string;
  at: string;
  status: string;
  runtimeMs: number;
  passed: number;
  total: number;
  code: string;
  isSubmit: boolean;
}

interface EditorPrefs {
  fontSize: number;
  tabSize: 2 | 4;
  wordWrap: boolean;
  lineNumbers: boolean;
  autoSave: boolean;
}

const LC_DRAFT_PREFIX = "aa-lc-draft-v1:";
const LC_SUBS_PREFIX = "aa-lc-subs-v1:";
const LC_RECENT_KEY = "aa-lc-recent-v1";
const LC_STARS_KEY = "aa-lc-stars-v1";
const LC_VOTES_KEY = "aa-lc-votes-v1";
const LC_PREFS_KEY = "aa-lc-prefs-v1";

const DEFAULT_PREFS: EditorPrefs = {
  fontSize: 14,
  tabSize: 4,
  wordWrap: false,
  lineNumbers: true,
  autoSave: true,
};

const lcHighlightStyle = HighlightStyle.define([
  { tag: [tags.keyword, tags.controlKeyword, tags.modifier, tags.definitionKeyword], color: "#569cd6" },
  { tag: [tags.typeName, tags.className, tags.namespace], color: "#4ec9b0" },
  { tag: [tags.bool, tags.null, tags.atom], color: "#569cd6" },
  { tag: [tags.number, tags.integer, tags.float], color: "#b5cea8" },
  { tag: [tags.string, tags.character], color: "#ce9178" },
  { tag: [tags.comment, tags.lineComment, tags.blockComment], color: "#6a9955", fontStyle: "italic" },
  { tag: [tags.function(tags.variableName), tags.function(tags.propertyName)], color: "#dcdcaa" },
  { tag: [tags.variableName, tags.propertyName], color: "#9cdcfe" },
  { tag: [tags.operator, tags.punctuation, tags.bracket, tags.brace, tags.paren], color: "#d4d4d4" },
  { tag: [tags.meta, tags.annotation], color: "#d7ba7d" },
]);

const lcEditorTheme = EditorView.theme({
  "&": { color: "#d4d4d4", backgroundColor: "transparent" },
  ".cm-content": { caretColor: "#eff1f6", padding: "10px 0" },
});

const FALLBACK_912: LcProblemDetail = {
  question_id: "948",
  question_frontend_id: "912",
  title: "Sort an Array",
  title_slug: "sort-an-array",
  difficulty: "Medium",
  is_paid_only: false,
  likes: 7460,
  dislikes: 859,
  ac_rate: "55.4%",
  total_accepted: "1.3M",
  total_submission: "2.3M",
  topic_tags: ["Array", "Divide and Conquer", "Sorting", "Heap (Priority Queue)", "Merge Sort", "Bucket Sort", "Radix Sort", "Counting Sort"],
  hints: ["Try Merge Sort or Heap Sort for guaranteed O(n log n) worst-case time complexity."],
  content_html: `<p>Given an array of integers <code>nums</code>, sort the array in ascending order and return it.</p>
<p>You must solve the problem <strong>without using any built-in</strong> functions in <code>O(nlog(n))</code> time complexity and with the smallest space complexity possible.</p>
<p>&nbsp;</p>
<p><strong class="example">Example 1:</strong></p>
<pre><strong>Input:</strong> nums = [5,2,3,1]
<strong>Output:</strong> [1,2,3,5]
<strong>Explanation:</strong> After sorting the array, the positions of some numbers are not changed (for example, 2 and 3), while the positions of other numbers are changed (for example, 1 and 5).</pre>
<p><strong class="example">Example 2:</strong></p>
<pre><strong>Input:</strong> nums = [5,1,1,2,0,0]
<strong>Output:</strong> [0,0,1,1,2,5]
<strong>Explanation:</strong> Note that the values of nums are not necessarily unique.</pre>
<p>&nbsp;</p>
<p><strong>Constraints:</strong></p>
<ul>
<li><code>1 &lt;= nums.length &lt;= 5 * 10<sup>4</sup></code></li>
<li><code>-5 * 10<sup>4</sup> &lt;= nums[i] &lt;= 5 * 10<sup>4</sup></code></li>
</ul>`,
  java_code: `class Solution {\n    public int[] sortArray(int[] nums) {\n        \n    }\n}`,
  sample_testcase: "[5,2,3,1]",
  example_testcases: ["[5,2,3,1]", "[5,1,1,2,0,0]"],
  expected_outputs: ["[1,2,3,5]", "[0,0,1,1,2,5]"],
  meta_data: JSON.stringify({
    name: "sortArray",
    params: [{ name: "nums", type: "integer[]" }],
    return: { type: "integer[]" },
  }),
  method_name: "sortArray",
  params: [{ name: "nums", type: "integer[]" }],
  return_type: "integer[]",
  output_param_index: null,
  from_cache: false,
};

async function decodeGzipBase64Json<T>(b64: string): Promise<T> {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  // Check gzip magic header 0x1f 0x8b
  if (bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b) {
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
    const text = await new Response(stream).text();
    return JSON.parse(text) as T;
  }
  return JSON.parse(new TextDecoder().decode(bytes)) as T;
}

function sanitizeLcHtml(html: string): string {
  if (!html) return "";
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, "text/html");
    doc.querySelectorAll("script, iframe, object, embed, style, link, meta, form").forEach((el) => el.remove());
    doc.body.querySelectorAll("*").forEach((el) => {
      for (const attr of [...el.attributes]) {
        const name = attr.name.toLowerCase();
        const val = attr.value.trim().toLowerCase();
        if (name.startsWith("on") || ((name === "href" || name === "src") && val.startsWith("javascript:"))) {
          el.removeAttribute(attr.name);
        }
      }
      if (el.tagName === "A") {
        el.setAttribute("target", "_blank");
        el.setAttribute("rel", "noreferrer noopener");
      }
    });
    return doc.body.innerHTML;
  } catch {
    return html;
  }
}

function formatCompactCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

function lcTypeToJava(t: string): string {
  const map: Record<string, string> = {
    integer: "int",
    long: "long",
    double: "double",
    boolean: "boolean",
    character: "char",
    string: "String",
    "integer[]": "int[]",
    "long[]": "long[]",
    "double[]": "double[]",
    "boolean[]": "boolean[]",
    "character[]": "char[]",
    "string[]": "String[]",
    "integer[][]": "int[][]",
    "long[][]": "long[][]",
    "double[][]": "double[][]",
    "boolean[][]": "boolean[][]",
    "character[][]": "char[][]",
    "string[][]": "String[][]",
    "list<integer>": "List<Integer>",
    "list<long>": "List<Long>",
    "list<double>": "List<Double>",
    "list<boolean>": "List<Boolean>",
    "list<string>": "List<String>",
    "list<list<integer>>": "List<List<Integer>>",
    "list<list<string>>": "List<List<String>>",
    "list<list<double>>": "List<List<Double>>",
    ListNode: "ListNode",
    "ListNode[]": "ListNode[]",
    TreeNode: "TreeNode",
    void: "void",
  };
  return map[t] ?? t;
}

function autoIndentJava(src: string, tabSize = 4): string {
  const unit = " ".repeat(tabSize);
  let depth = 0;
  return src
    .split(/\r?\n/)
    .map((raw) => {
      const line = raw.trim();
      if (!line) return "";
      if (line.startsWith("}") || line.startsWith("]") || line.startsWith(")")) {
        depth = Math.max(0, depth - 1);
      }
      const out = `${unit.repeat(depth)}${line}`;
      const opens = (line.match(/\{/g) || []).length;
      const closes = (line.match(/\}/g) || []).length;
      const net = opens - closes;
      if (line.startsWith("}") && net >= 0) {
        depth += net + 1;
      } else {
        depth = Math.max(0, depth + net);
      }
      return out;
    })
    .join("\n");
}

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function saveJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore quota errors
  }
}

function LcLogoMark() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M16.102 17.93l-2.697 2.607c-.466.467-1.111.662-1.823.662s-1.357-.195-1.824-.662l-4.332-4.363c-.467-.467-.702-1.15-.702-1.863s.235-1.357.702-1.824l4.319-4.38c.467-.467 1.125-.645 1.837-.645s1.357.195 1.823.662l2.697 2.606c.514.515 1.365.497 1.9-.038.535-.536.553-1.387.039-1.901l-2.609-2.636a5.055 5.055 0 0 0-2.445-1.337l2.467-2.503c.516-.514.498-1.366-.037-1.901-.535-.535-1.387-.552-1.902-.038l-10.1 10.101c-.981.982-1.494 2.337-1.494 3.835 0 1.498.513 2.895 1.494 3.875l4.347 4.361c.981.979 2.337 1.452 3.834 1.452s2.853-.512 3.835-1.494l2.609-2.637c.514-.514.496-1.365-.039-1.9s-1.386-.553-1.899-.039z" fill="#FFA116" />
      <path d="M20.811 13.01H10.666c-.702 0-1.27.604-1.27 1.346s.568 1.346 1.27 1.346h10.145c.701 0 1.27-.604 1.27-1.346s-.569-1.346-1.27-1.346z" fill="#EFEFEF" />
    </svg>
  );
}

function firstDiffIndex(a: string, b: string): number {
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) {
    if (a[i] !== b[i]) return i;
  }
  return a.length === b.length ? -1 : n;
}

export function LcWorkoutView({
  data,
  initialQuery,
  onLogAttempt,
  onAddProblem,
  onUpdateProblem,
  onSaveNote,
  onExit,
}: LcWorkoutViewProps) {
  const { problems } = data.state;
  const { jdk } = data;

  const [queryInput, setQueryInput] = useState(initialQuery || "912");
  const [problem, setProblem] = useState<LcProblemDetail | null>(null);
  const [dataSource, setDataSource] = useState<"cloud" | "cache" | "live" | "preview">("preview");
  const [loading, setLoading] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);

  // Alpha Cloud catalog state
  const [catalogStats, setCatalogStats] = useState<LcCatalogStats | null>(null);
  const [catalogItems, setCatalogItems] = useState<LcCatalogItem[]>([]);
  const [catalogTotal, setCatalogTotal] = useState(0);
  const [catalogOffset, setCatalogOffset] = useState(0);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [catalogTags, setCatalogTags] = useState<LcCatalogTag[]>([]);
  const [drawerTab, setDrawerTab] = useState<"catalog" | "recent" | "starred" | "sheet">("catalog");
  const [catalogSearch, setCatalogSearch] = useState("");
  const [catalogDiff, setCatalogDiff] = useState("all");
  const [catalogTag, setCatalogTag] = useState("all");
  const [catalogPaid, setCatalogPaid] = useState("all");

  // Editor preferences & state
  const [prefs, setPrefs] = useState<EditorPrefs>(() => ({
    ...DEFAULT_PREFS,
    ...loadJson<Partial<EditorPrefs>>(LC_PREFS_KEY, {}),
  }));
  const editorRef = useRef<ReactCodeMirrorRef>(null);
  const noteTextareaRef = useRef<HTMLTextAreaElement>(null);
  const [code, setCode] = useState("");
  const [cursorPos, setCursorPos] = useState({ ln: 1, col: 1 });
  const [savedState, setSavedState] = useState<"saved" | "saving" | "dirty">("saved");
  const [inlineToast, setInlineToast] = useState<string | null>(null);

  // UI tabs & popovers
  const [leftTab, setLeftTab] = useState<"description" | "editorial" | "solutions" | "submissions">("description");
  const [rightTopTab, setRightTopTab] = useState<"code" | "resultTab">("code");
  const [bottomTab, setBottomTab] = useState<"testcase" | "result">("testcase");
  const [showResultTab, setShowResultTab] = useState(false);
  const [showListDrawer, setShowListDrawer] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showLangMenu, setShowLangMenu] = useState(false);
  const [showShareMenu, setShowShareMenu] = useState(false);
  const [showHelpModal, setShowHelpModal] = useState(false);
  const [showTestcaseHelp, setShowTestcaseHelp] = useState(false);
  const [showTopics, setShowTopics] = useState(false);
  const [showHints, setShowHints] = useState(false);
  const [showCompanies, setShowCompanies] = useState(false);
  const [newCompanyInput, setNewCompanyInput] = useState("");
  const [confirmResetCode, setConfirmResetCode] = useState(false);
  const [exampleLangMode, setExampleLangMode] = useState<"original" | "java">("original");
  const [maximizedPane, setMaximizedPane] = useState<"none" | "left" | "code" | "testcase">("none");
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Testcases
  const [testCases, setTestCases] = useState<string[]>([]);
  const [expectedList, setExpectedList] = useState<string[]>([]);
  const [activeCaseIdx, setActiveCaseIdx] = useState(0);
  const [sourceMode, setSourceMode] = useState(false);

  // Execution & history
  const [running, setRunning] = useState(false);
  const [runAction, setRunAction] = useState<"run" | "submit" | "debug" | null>(null);
  const [runResult, setRunResult] = useState<LcRunResponse | null>(null);
  const [debugBanner, setDebugBanner] = useState(false);
  const [resultCaseIdx, setResultCaseIdx] = useState(0);
  const [viewingSubId, setViewingSubId] = useState<string | null>(null);
  const [submissions, setSubmissions] = useState<SubmissionRecord[]>([]);
  const [recentNums, setRecentNums] = useState<Array<{ num: string; title: string; difficulty: string }>>(() =>
    loadJson(LC_RECENT_KEY, [])
  );
  const [stars, setStars] = useState<string[]>(() => loadJson(LC_STARS_KEY, []));
  const [votes, setVotes] = useState<Record<string, "up" | "down">>(() => loadJson(LC_VOTES_KEY, {}));
  const [scratchNote, setScratchNote] = useState("");

  // Stopwatch
  const [timerSecs, setTimerSecs] = useState(0);
  const [timerRunning, setTimerRunning] = useState(false);

  // Splitters
  const containerRef = useRef<HTMLDivElement>(null);
  const rightColRef = useRef<HTMLDivElement>(null);
  const [leftPct, setLeftPct] = useState(50);
  const [topRightPct, setTopRightPct] = useState(60);
  const dragModeRef = useRef<"vertical" | "horizontal" | null>(null);

  const flashToast = useCallback((msg: string) => {
    setInlineToast(msg);
    window.setTimeout(() => setInlineToast((cur) => (cur === msg ? null : cur)), 2400);
  }, []);

  const updatePrefs = useCallback((patch: Partial<EditorPrefs>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      saveJson(LC_PREFS_KEY, next);
      return next;
    });
  }, []);

  useEffect(() => {
    if (!timerRunning) return;
    const t = window.setInterval(() => setTimerSecs((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [timerRunning]);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (!dragModeRef.current) return;
      if (dragModeRef.current === "vertical" && containerRef.current) {
        const rect = containerRef.current.getBoundingClientRect();
        const pct = ((e.clientX - rect.left) / rect.width) * 100;
        setLeftPct(Math.max(24, Math.min(76, pct)));
      } else if (dragModeRef.current === "horizontal" && rightColRef.current) {
        const rect = rightColRef.current.getBoundingClientRect();
        const pct = ((e.clientY - rect.top) / rect.height) * 100;
        setTopRightPct(Math.max(24, Math.min(82, pct)));
      }
    };
    const onUp = () => {
      dragModeRef.current = null;
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, []);

  // Load Alpha Cloud catalog stats & tags once on mount
  const refreshCloudStats = useCallback(async () => {
    if (!isTauriRuntime()) return;
    try {
      const st = await api.lcCatalogStats();
      setCatalogStats(st);
      if (st.available) {
        const tagsList = await api.lcCatalogTags();
        setCatalogTags(tagsList);
      }
    } catch {
      setCatalogStats(null);
    }
  }, []);

  useEffect(() => {
    void refreshCloudStats();
  }, [refreshCloudStats]);

  // Query Alpha Cloud catalog list when drawer opens or filters change
  const loadCatalogPage = useCallback(
    async (offset = 0) => {
      if (!isTauriRuntime()) {
        setCatalogItems([]);
        setCatalogTotal(0);
        return;
      }
      setCatalogLoading(true);
      setCatalogError(null);
      try {
        const res = await api.lcCatalogList({
          q: catalogSearch,
          difficulty: catalogDiff,
          tag: catalogTag,
          paid: catalogPaid,
          limit: 50,
          offset,
        });
        setCatalogItems(res.items);
        setCatalogTotal(res.total);
        setCatalogOffset(res.offset);
      } catch (err) {
        setCatalogError(err instanceof Error ? err.message : String(err));
      } finally {
        setCatalogLoading(false);
      }
    },
    [catalogSearch, catalogDiff, catalogTag, catalogPaid]
  );

  useEffect(() => {
    if (!showListDrawer || drawerTab !== "catalog") return;
    const t = window.setTimeout(() => {
      void loadCatalogPage(0);
    }, 180);
    return () => window.clearTimeout(t);
  }, [showListDrawer, drawerTab, catalogSearch, catalogDiff, catalogTag, catalogPaid, loadCatalogPage]);

  // Primary problem loader: Alpha Cloud compressed DB -> local disk cache -> live leetcode.com/graphql
  const loadProblem = useCallback(
    async (rawQuery: string, forceLive = false) => {
      const q = rawQuery.trim();
      if (!q) return;
      setLoading(true);
      setFetchError(null);
      setShowTopics(false);
      setShowHints(false);
      setShowCompanies(false);
      setRunResult(null);
      setDebugBanner(false);
      setShowResultTab(false);
      setRightTopTab("code");
      setBottomTab("testcase");
      setActiveCaseIdx(0);
      setResultCaseIdx(0);
      setConfirmResetCode(false);
      setViewingSubId(null);

      try {
        let detail: LcProblemDetail | null = null;
        let source: "cloud" | "cache" | "live" | "preview" = "preview";

        if (isTauriRuntime()) {
          if (!forceLive) {
            try {
              const cloudGz = await api.lcCatalogFetchProblemGz(q);
              if (cloudGz) {
                detail = await decodeGzipBase64Json<LcProblemDetail>(cloudGz.gzip_b64);
                source = "cloud";
              }
            } catch {
              // Alpha Cloud offline or catalog not uploaded yet -> fall through cleanly
            }
          }
          if (!detail) {
            detail = await api.fetchLeetCodeProblem(q, forceLive);
            source = detail.from_cache ? "cache" : "live";
          }
        } else {
          detail = FALLBACK_912;
          source = "preview";
        }

        setProblem(detail);
        setDataSource(source);
        setQueryInput(detail.question_frontend_id || q);

        const draftKey = `${LC_DRAFT_PREFIX}${detail.question_frontend_id}`;
        const savedDraft = localStorage.getItem(draftKey);
        setCode(savedDraft !== null ? savedDraft : detail.java_code);
        setSavedState("saved");

        const tcs =
          detail.example_testcases.length > 0
            ? detail.example_testcases
            : detail.sample_testcase
              ? [detail.sample_testcase]
              : [""];
        setTestCases(tcs);
        const exp: string[] = [];
        for (let i = 0; i < tcs.length; i++) {
          exp.push(detail.expected_outputs[i] ?? "");
        }
        setExpectedList(exp);

        setSubmissions(loadJson<SubmissionRecord[]>(`${LC_SUBS_PREFIX}${detail.question_frontend_id}`, []));
        setScratchNote(localStorage.getItem(`aa-lc-note-${detail.question_frontend_id}`) ?? "");

        setRecentNums((prev) => {
          const next = [
            { num: detail!.question_frontend_id, title: detail!.title, difficulty: detail!.difficulty },
            ...prev.filter((r) => r.num !== detail!.question_frontend_id),
          ].slice(0, 20);
          saveJson(LC_RECENT_KEY, next);
          return next;
        });

        if (forceLive) flashToast(`Synced #${detail.question_frontend_id} live from LeetCode`);
      } catch (err) {
        setFetchError(err instanceof Error ? err.message : String(err));
      } finally {
        setLoading(false);
      }
    },
    [flashToast]
  );

  useEffect(() => {
    void loadProblem(initialQuery || "912");
  }, [initialQuery, loadProblem]);

  // Auto-save Java draft per question (respects Auto toggle)
  useEffect(() => {
    if (!problem) return;
    if (!prefs.autoSave) {
      setSavedState("dirty");
      return;
    }
    setSavedState("saving");
    const t = window.setTimeout(() => {
      try {
        localStorage.setItem(`${LC_DRAFT_PREFIX}${problem.question_frontend_id}`, code);
      } catch {
        // ignore
      }
      setSavedState("saved");
    }, 300);
    return () => window.clearTimeout(t);
  }, [code, problem, prefs.autoSave]);

  const forceSaveDraft = useCallback(() => {
    if (!problem) return;
    try {
      localStorage.setItem(`${LC_DRAFT_PREFIX}${problem.question_frontend_id}`, code);
      setSavedState("saved");
      flashToast("Draft saved");
    } catch {
      flashToast("Failed to save draft");
    }
  }, [problem, code, flashToast]);

  const workspaceMatch = useMemo(
    () => (problem ? problems.find((p) => String(p.leetcode_num) === problem.question_frontend_id) : undefined),
    [problem, problems]
  );

  const sanitizedHtml = useMemo(() => sanitizeLcHtml(problem?.content_html ?? ""), [problem?.content_html]);

  const handleExecute = useCallback(
    async (mode: "run" | "submit" | "debug") => {
      if (!problem || running) return;
      setRunning(true);
      setRunAction(mode);
      setDebugBanner(mode === "debug");
      setBottomTab("result");

      const activeCases =
        mode === "submit" && problem.example_testcases.length > 0
          ? problem.example_testcases
          : testCases;
      const activeExpected =
        mode === "submit" && problem.example_testcases.length > 0
          ? problem.example_testcases.map((_, i) => problem.expected_outputs[i] ?? "")
          : expectedList;

      try {
        let res: LcRunResponse;
        if (isTauriRuntime()) {
          res = await api.runLeetCodeJava(code, problem.meta_data, activeCases, activeExpected);
        } else {
          res = {
            status: "Compile Error",
            success: false,
            compile_error:
              "Local OpenJDK 21 execution is available inside the Alpha Atlas desktop app (Tauri). Launch with `npm.cmd run tauri dev`.",
            total_runtime_ms: 0,
            passed_count: 0,
            total_count: activeCases.length,
            cases: [],
            jdk_version: jdk.version || "Preview mode",
          };
        }

        setRunResult(res);
        setResultCaseIdx(0);
        setShowResultTab(true);
        setRightTopTab("resultTab");

        const entry: SubmissionRecord = {
          id: `${Date.now()}`,
          at: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
          status: res.status,
          runtimeMs: res.total_runtime_ms,
          passed: res.passed_count,
          total: res.total_count,
          code,
          isSubmit: mode === "submit",
        };
        setSubmissions((prev) => {
          const next = [entry, ...prev].slice(0, 40);
          saveJson(`${LC_SUBS_PREFIX}${problem.question_frontend_id}`, next);
          return next;
        });

        if (mode === "submit" && res.status === "Accepted" && workspaceMatch && onLogAttempt) {
          await onLogAttempt({
            problemId: workspaceMatch.id,
            durationMin: Math.max(1, Math.round(timerSecs / 60) || 15),
            hintsUsed: showHints ? 1 : 0,
            confidence: 4,
            source: "independent",
            note: `Accepted locally on JDK 21 (${res.total_runtime_ms} ms, ${res.passed_count}/${res.total_count} cases).`,
            status: "solved",
          });
        }
      } catch (err) {
        setRunResult({
          status: "Runtime Error",
          success: false,
          compile_error: err instanceof Error ? err.message : String(err),
          total_runtime_ms: 0,
          passed_count: 0,
          total_count: activeCases.length,
          cases: [],
          jdk_version: jdk.version,
        });
        setShowResultTab(true);
        setRightTopTab("resultTab");
      } finally {
        setRunning(false);
        setRunAction(null);
      }
    },
    [problem, running, testCases, expectedList, code, jdk.version, workspaceMatch, onLogAttempt, timerSecs, showHints]
  );

  const editorExtensions = useMemo(() => {
    const base = [
      java(),
      syntaxHighlighting(lcHighlightStyle),
      lcEditorTheme,
      keymap.of([
        { key: "Mod-Enter", run: () => { void handleExecute("run"); return true; } },
        { key: "Mod-Shift-Enter", run: () => { void handleExecute("submit"); return true; } },
        { key: "Mod-s", run: () => { forceSaveDraft(); return true; } },
      ]),
    ];
    if (prefs.wordWrap) base.push(EditorView.lineWrapping);
    return base;
  }, [handleExecute, forceSaveDraft, prefs.wordWrap]);

  const stepProblem = async (dir: "prev" | "next") => {
    const cur = problem?.question_frontend_id || queryInput;
    if (isTauriRuntime() && catalogStats?.available) {
      try {
        const nb = await api.lcCatalogNeighbor(cur, dir);
        void loadProblem(nb.frontend_id);
        return;
      } catch {
        // fall through to numeric step
      }
    }
    const n = Number.parseInt(cur, 10);
    if (!Number.isNaN(n)) {
      void loadProblem(String(Math.max(1, n + (dir === "next" ? 1 : -1))));
    }
  };

  const toggleStar = () => {
    if (!problem) return;
    const id = problem.question_frontend_id;
    setStars((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      saveJson(LC_STARS_KEY, next);
      flashToast(next.includes(id) ? `Starred #${id}` : `Removed star from #${id}`);
      return next;
    });
  };

  const toggleVote = (kind: "up" | "down") => {
    if (!problem) return;
    const id = problem.question_frontend_id;
    setVotes((prev) => {
      const next = { ...prev };
      if (next[id] === kind) delete next[id];
      else next[id] = kind;
      saveJson(LC_VOTES_KEY, next);
      return next;
    });
  };

  const addProblemToSheet = async () => {
    if (!problem || !onAddProblem) return;
    const diffLower = problem.difficulty.toLowerCase();
    const diff: Difficulty = diffLower === "easy" ? "easy" : diffLower === "hard" ? "hard" : "medium";
    const plain = problem.content_html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 220);
    await onAddProblem({
      leetcodeNum: Number.parseInt(problem.question_frontend_id, 10) || 0,
      title: problem.title,
      difficulty: diff,
      layers: ["core_sde"],
      topics: problem.topic_tags.slice(0, 4),
      companies: [],
      url: `https://leetcode.com/problems/${problem.title_slug}/`,
      promptSummary: plain,
    });
    flashToast(`Added #${problem.question_frontend_id} to DSA Sheet`);
  };

  const addCompanyTag = async () => {
    if (!workspaceMatch || !onUpdateProblem || !newCompanyInput.trim()) return;
    const nextCompanies = [...new Set([...workspaceMatch.companies, newCompanyInput.trim()])];
    await onUpdateProblem({
      problemId: workspaceMatch.id,
      title: workspaceMatch.title,
      difficulty: workspaceMatch.difficulty,
      status: workspaceMatch.status,
      layers: workspaceMatch.layers,
      topics: workspaceMatch.topics,
      companies: nextCompanies,
      url: workspaceMatch.url,
      timeComplexity: workspaceMatch.time_complexity,
      spaceComplexity: workspaceMatch.space_complexity,
      mistakes: workspaceMatch.mistakes,
      javaSolution: workspaceMatch.java_solution,
      promptSummary: workspaceMatch.prompt_summary,
    });
    setNewCompanyInput("");
    flashToast("Company tag saved");
  };

  const saveCodeToSheet = async () => {
    if (!workspaceMatch || !onUpdateProblem) return;
    await onUpdateProblem({
      problemId: workspaceMatch.id,
      title: workspaceMatch.title,
      difficulty: workspaceMatch.difficulty,
      status: workspaceMatch.status,
      layers: workspaceMatch.layers,
      topics: workspaceMatch.topics,
      companies: workspaceMatch.companies,
      url: workspaceMatch.url,
      timeComplexity: workspaceMatch.time_complexity,
      spaceComplexity: workspaceMatch.space_complexity,
      mistakes: scratchNote.trim() || workspaceMatch.mistakes,
      javaSolution: code,
      promptSummary: workspaceMatch.prompt_summary,
    });
    flashToast("Saved Java code to DSA Sheet");
  };

  const saveScratchToAtlasNotes = async () => {
    if (!problem || !onSaveNote || !scratchNote.trim()) return;
    await onSaveNote({
      id: null,
      title: `LC ${problem.question_frontend_id}. ${problem.title}`,
      category: "DSA Pattern",
      content: `# ${problem.question_frontend_id}. ${problem.title}\n\n${scratchNote.trim()}\n\n\`\`\`java\n${code}\n\`\`\`\n`,
      tags: problem.topic_tags.slice(0, 4),
      linkedProblems: workspaceMatch ? [workspaceMatch.id] : [],
      linkedCompanies: workspaceMatch?.companies ?? [],
    });
    flashToast("Saved to Alpha Atlas Notes");
  };

  const updateCaseParam = (caseIdx: number, paramIdx: number, value: string) => {
    setTestCases((prev) => {
      const next = [...prev];
      const lines = (next[caseIdx] ?? "").split(/\r?\n/);
      while (lines.length <= paramIdx) lines.push("");
      lines[paramIdx] = value;
      next[caseIdx] = lines.join("\n");
      return next;
    });
  };

  const addCustomCase = () => {
    const seed = testCases[activeCaseIdx] ?? problem?.sample_testcase ?? "";
    setTestCases((prev) => [...prev, seed]);
    setExpectedList((prev) => [...prev, ""]);
    setActiveCaseIdx(testCases.length);
  };

  const removeCustomCase = (idx: number) => {
    if (testCases.length <= 1) return;
    setTestCases((prev) => prev.filter((_, i) => i !== idx));
    setExpectedList((prev) => prev.filter((_, i) => i !== idx));
    setActiveCaseIdx((cur) => Math.max(0, cur >= idx ? cur - 1 : cur));
  };

  const openTagInCatalog = (tag: string) => {
    setCatalogTag(tag);
    setCatalogSearch("");
    setDrawerTab("catalog");
    setShowListDrawer(true);
  };

  const difficultyColor = (diff?: string) => {
    switch ((diff || "").toLowerCase()) {
      case "easy": return "#00b8a3";
      case "hard": return "#ff375f";
      default: return "#ffc01e";
    }
  };

  const verdictColor = (status?: string) => {
    if (!status) return "#eff1f6";
    if (status === "Accepted" || status === "Ran") return "#2cbb5d";
    return "#ff375f";
  };

  const fmtTimer = `${String(Math.floor(timerSecs / 60)).padStart(2, "0")}:${String(timerSecs % 60).padStart(2, "0")}`;
  const isStarred = problem ? stars.includes(problem.question_frontend_id) : false;
  const userVote = problem ? votes[problem.question_frontend_id] : undefined;
  const displayedLikes = problem ? problem.likes + (userVote === "up" ? 1 : 0) : 0;
  const activeProblemStatus: "Solved" | "Attempted" | null =
    submissions.some((s) => s.status === "Accepted") || workspaceMatch?.status === "solved"
      ? "Solved"
      : submissions.length > 0 || workspaceMatch?.status === "attempted"
        ? "Attempted"
        : null;

  const currentResultCase = runResult?.cases[resultCaseIdx] ?? null;
  const mismatchIdx =
    currentResultCase && currentResultCase.passed === false && currentResultCase.expected && !currentResultCase.error
      ? firstDiffIndex(currentResultCase.output, currentResultCase.expected)
      : -1;

  const filteredSheetProblems = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    return problems.filter((p) => !q || String(p.leetcode_num).includes(q) || p.title.toLowerCase().includes(q));
  }, [problems, catalogSearch]);

  const sourceBadgeLabel =
    dataSource === "cloud"
      ? "Alpha Cloud"
      : dataSource === "cache"
        ? "Local Cache"
        : dataSource === "live"
          ? "Live LC"
          : "Preview";

  return (
    <div
      className={cn(
        "lc-shell relative flex flex-col overflow-hidden text-[#eff1f6]",
        isFullscreen ? "fixed inset-0 z-50 h-[100dvh] w-screen" : "h-full w-full"
      )}
    >
      {/* Inline toast notification */}
      {inlineToast && (
        <div className="pointer-events-none fixed bottom-5 left-1/2 z-[70] -translate-x-1/2 rounded-lg border border-white/15 bg-[#2a2a2a] px-3.5 py-2 text-[12.5px] font-medium text-white shadow-2xl">
          {inlineToast}
        </div>
      )}

      {/* Top Navigation Bar (Matches LeetCode Screenshot) */}
      <header className="flex h-[48px] shrink-0 items-center justify-between gap-2 px-3">
        {/* Left */}
        <div className="flex min-w-0 items-center gap-1">
          <button
            type="button"
            onClick={() => (onExit ? onExit() : setShowListDrawer(true))}
            title={onExit ? "Back to Alpha Atlas DSA Sheet" : "Problem List"}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md hover:bg-white/10"
          >
            <LcLogoMark />
          </button>

          <div className="mx-1 hidden h-4 w-px bg-white/10 sm:block" />

          <button
            type="button"
            onClick={() => setShowListDrawer((v) => !v)}
            className="flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2 text-[13px] font-medium text-[#eff1f6] hover:bg-white/10"
          >
            <List className="h-4 w-4 text-white/70" />
            <span className="hidden md:inline">Problem List</span>
            {catalogStats?.available && (
              <span className="hidden rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-white/60 xl:inline">
                {catalogStats.total.toLocaleString()}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => void stepProblem("prev")}
            title="Previous Problem"
            className="flex h-7 w-7 items-center justify-center rounded text-white/70 hover:bg-white/10 hover:text-white"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => void stepProblem("next")}
            title="Next Problem"
            className="flex h-7 w-7 items-center justify-center rounded text-white/70 hover:bg-white/10 hover:text-white"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => void loadProblem("random")}
            title="Random Free Problem"
            className="flex h-7 w-7 items-center justify-center rounded text-white/70 hover:bg-white/10 hover:text-white"
          >
            <Shuffle className="h-3.5 w-3.5" />
          </button>

          {/* Direct Question # Jump */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void loadProblem(queryInput);
            }}
            className="ml-1 flex items-center"
          >
            <div className="relative flex items-center">
              <span className="pointer-events-none absolute left-2 font-mono text-[12px] text-white/40">#</span>
              <input
                value={queryInput}
                onChange={(e) => setQueryInput(e.target.value)}
                placeholder="912 or slug"
                title="Enter any LeetCode question number (1–4152), slug, or URL and press Enter"
                className="h-7 w-[84px] rounded-l-md border border-white/10 bg-[#2a2a2a] pl-5 pr-2 font-mono text-[12px] text-[#eff1f6] placeholder:text-white/30 focus:border-[#ffa116] focus:outline-none sm:w-[114px]"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="flex h-7 items-center rounded-r-md border border-l-0 border-white/10 bg-[#353535] px-2 text-[11.5px] font-medium text-white/85 hover:bg-[#424242] disabled:opacity-50"
            >
              {loading ? <Loader2 className="h-3 w-3 animate-spin" /> : "Go"}
            </button>
          </form>
        </div>

        {/* Center */}
        <div className="flex shrink-0 items-center gap-1">
          <div className="flex items-center overflow-hidden rounded-md bg-[#2a2a2a]">
            <button
              type="button"
              disabled={running || !problem}
              onClick={() => void handleExecute("debug")}
              title="Debug Trace Run (shows timing, params, stdout & exact diff)"
              className="flex h-8 w-8 items-center justify-center border-r border-black/40 text-[#ffa116] hover:bg-white/10 disabled:opacity-50"
            >
              {running && runAction === "debug" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Bug className="h-4 w-4" />}
            </button>
            <button
              type="button"
              disabled={running || !problem}
              onClick={() => void handleExecute("run")}
              title="Run Testcases on OpenJDK 21 (Ctrl+Enter)"
              className="flex h-8 items-center gap-1.5 border-r border-black/40 px-3 text-[13px] font-medium text-[#eff1f6] hover:bg-white/10 disabled:opacity-50"
            >
              {running && runAction === "run" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-white/70" />
              ) : (
                <Play className="h-3.5 w-3.5 fill-current text-white/85" />
              )}
              <span className="hidden lg:inline">Run</span>
            </button>
            <button
              type="button"
              disabled={running || !problem}
              onClick={() => void handleExecute("submit")}
              title="Submit all Example Cases (Ctrl+Shift+Enter)"
              className="flex h-8 items-center gap-1.5 px-3 text-[13px] font-semibold text-[#2cbb5d] hover:bg-[#2cbb5d]/15 disabled:opacity-50"
            >
              {running && runAction === "submit" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <CloudUpload className="h-4 w-4" />
              )}
              <span>Submit</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setLeftTab("solutions");
              window.setTimeout(() => noteTextareaRef.current?.focus(), 60);
            }}
            title="Open Notes Scratchpad"
            className="hidden h-8 w-8 items-center justify-center rounded-md bg-[#2a2a2a] text-white/75 hover:bg-white/10 hover:text-white md:flex"
          >
            <StickyNote className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setLeftTab("description");
              setShowHints(true);
              flashToast(problem?.hints.length ? `Showing ${problem.hints.length} hint(s)` : "No official hints for this question");
            }}
            title="Reveal Official Hints"
            className="hidden h-8 w-8 items-center justify-center rounded-md bg-[#2a2a2a] text-[#a78bfa] hover:bg-white/10 md:flex"
          >
            <Sparkles className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Right */}
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => void loadProblem(queryInput, true)}
            title="Force refresh latest problem data live from LeetCode"
            className="hidden h-8 items-center gap-1.5 rounded-md bg-[#2a2a2a] px-2 font-mono text-[11px] text-white/80 hover:bg-white/10 xl:flex"
          >
            <Cloud className={cn("h-3.5 w-3.5", catalogStats?.available ? "text-[#2cbb5d]" : "text-[#ffc01e]")} />
            <span>{sourceBadgeLabel}</span>
            <RefreshCw className={cn("h-3 w-3 text-white/45", loading && "animate-spin")} />
          </button>

          <button
            type="button"
            onClick={() => {
              setShowSettings((v) => !v);
              setShowLangMenu(false);
              setShowShareMenu(false);
            }}
            title="Editor settings"
            className="flex h-8 w-8 items-center justify-center rounded-md text-white/70 hover:bg-white/10 hover:text-white"
          >
            <Settings className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => setTimerRunning((v) => !v)}
            onDoubleClick={() => {
              setTimerRunning(false);
              setTimerSecs(0);
              flashToast("Timer reset");
            }}
            title="Click to start/pause · Double-click to reset"
            className={cn(
              "num flex h-8 items-center gap-1 rounded-md px-2 font-mono text-[12px] transition",
              timerRunning ? "bg-[#2f81f7]/20 text-[#58a6ff]" : "bg-[#2a2a2a] text-white/70 hover:bg-white/10"
            )}
          >
            <Timer className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{fmtTimer}</span>
          </button>

          <button
            type="button"
            onClick={() => setIsFullscreen((v) => !v)}
            title={isFullscreen ? "Exit Fullscreen" : "Fullscreen LC Workspace"}
            className="flex h-8 w-8 items-center justify-center rounded-md bg-[#2a2a2a] text-white/75 hover:bg-white/10 hover:text-white"
          >
            {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>

          <span className="hidden rounded-md bg-[#ffa116]/15 px-2.5 py-1 text-[12px] font-medium text-[#ffa116] lg:inline-flex">
            {jdk.available ? "JDK 21" : "Preview"}
          </span>
        </div>
      </header>

      {/* FULL 4,152-Problem Alpha Cloud Catalog Drawer */}
      {showListDrawer && (
        <div className="fixed inset-0 z-50 flex">
          <div className="fixed inset-0 bg-black/65" onClick={() => setShowListDrawer(false)} />
          <aside className="relative z-10 flex h-full w-[430px] max-w-[94vw] flex-col border-r border-white/10 bg-[#1e1e1e] shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
              <div className="flex items-center gap-2 font-semibold text-white">
                <LcLogoMark />
                <span>Problem List</span>
                {catalogStats?.available && (
                  <span className="rounded-full bg-[#2cbb5d]/15 px-2 py-0.5 font-mono text-[10.5px] font-medium text-[#2cbb5d]">
                    {catalogStats.total.toLocaleString()} synced
                  </span>
                )}
              </div>
              <button type="button" onClick={() => setShowListDrawer(false)} className="rounded p-1 text-white/60 hover:bg-white/10 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Tabs */}
            <div className="grid grid-cols-4 border-b border-white/10 bg-[#252525] p-1 text-[11.5px]">
              {(
                [
                  { id: "catalog", label: "All LC" },
                  { id: "recent", label: `Recent (${recentNums.length})` },
                  { id: "starred", label: `Starred (${stars.length})` },
                  { id: "sheet", label: `Sheet (${problems.length})` },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setDrawerTab(t.id)}
                  className={cn(
                    "rounded py-1.5 font-medium transition",
                    drawerTab === t.id ? "bg-white/15 text-white" : "text-white/55 hover:text-white"
                  )}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* Search & Filters */}
            <div className="space-y-2 border-b border-white/10 p-3">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const trimmed = catalogSearch.trim();
                  if (/^#?\d+$/.test(trimmed)) {
                    void loadProblem(trimmed);
                    setShowListDrawer(false);
                  } else if (drawerTab === "catalog") {
                    void loadCatalogPage(0);
                  }
                }}
                className="flex gap-1.5"
              >
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/40" />
                  <input
                    value={catalogSearch}
                    onChange={(e) => setCatalogSearch(e.target.value)}
                    placeholder="Search #, title, or topic across all LC…"
                    className="h-8 w-full rounded-md border border-white/10 bg-[#2a2a2a] pl-8 pr-2.5 text-[12.5px] text-white placeholder:text-white/35 focus:border-[#ffa116] focus:outline-none"
                  />
                </div>
                <button type="submit" className="h-8 rounded-md bg-[#ffa116] px-3 text-[12px] font-semibold text-black hover:bg-[#ffb340]">
                  Go
                </button>
              </form>

              {drawerTab === "catalog" && (
                <div className="grid grid-cols-3 gap-1.5 text-[11.5px]">
                  <select
                    value={catalogDiff}
                    onChange={(e) => setCatalogDiff(e.target.value)}
                    className="h-7 rounded border border-white/10 bg-[#2a2a2a] px-1.5 text-white"
                  >
                    <option value="all">All Levels</option>
                    <option value="easy">Easy</option>
                    <option value="medium">Medium</option>
                    <option value="hard">Hard</option>
                  </select>
                  <select
                    value={catalogTag}
                    onChange={(e) => setCatalogTag(e.target.value)}
                    className="h-7 rounded border border-white/10 bg-[#2a2a2a] px-1.5 text-white"
                  >
                    <option value="all">All Topics</option>
                    {catalogTags.map((t) => (
                      <option key={t.name} value={t.name}>
                        {t.name} ({t.count})
                      </option>
                    ))}
                  </select>
                  <select
                    value={catalogPaid}
                    onChange={(e) => setCatalogPaid(e.target.value)}
                    className="h-7 rounded border border-white/10 bg-[#2a2a2a] px-1.5 text-white"
                  >
                    <option value="all">All Access</option>
                    <option value="free">Free Only</option>
                    <option value="paid">Premium</option>
                  </select>
                </div>
              )}
            </div>

            {/* List Body */}
            <div className="min-h-0 flex-1 overflow-y-auto">
              {drawerTab === "catalog" && (
                <>
                  {catalogLoading ? (
                    <div className="flex items-center justify-center gap-2 py-12 text-[13px] text-white/55">
                      <Loader2 className="h-4 w-4 animate-spin text-[#ffa116]" />
                      Searching Alpha Cloud…
                    </div>
                  ) : catalogError ? (
                    <div className="p-4 text-[12.5px] text-[#ff8aa0]">
                      <div>Alpha Cloud catalog unavailable: {catalogError}</div>
                      <button
                        type="button"
                        onClick={() => void refreshCloudStats().then(() => loadCatalogPage(0))}
                        className="mt-2 rounded bg-white/10 px-2.5 py-1 text-white hover:bg-white/20"
                      >
                        Retry
                      </button>
                    </div>
                  ) : catalogItems.length === 0 ? (
                    <div className="py-12 text-center text-[13px] text-white/45">
                      {isTauriRuntime() ? "No matching problems." : "Open in desktop Tauri app to browse Alpha Cloud catalog."}
                    </div>
                  ) : (
                    <div className="divide-y divide-white/[0.06]">
                      {catalogItems.map((item) => {
                        const starred = stars.includes(item.frontend_id);
                        const inSheet = problems.find((p) => String(p.leetcode_num) === item.frontend_id);
                        return (
                          <button
                            key={item.frontend_id}
                            type="button"
                            onClick={() => {
                              void loadProblem(item.frontend_id);
                              setShowListDrawer(false);
                            }}
                            className={cn(
                              "flex w-full items-center justify-between gap-2 px-3.5 py-2 text-left text-[12.5px] transition hover:bg-white/[0.08]",
                              problem?.question_frontend_id === item.frontend_id && "bg-white/[0.11]"
                            )}
                          >
                            <div className="flex min-w-0 items-center gap-2">
                              <span
                                className={cn(
                                  "h-1.5 w-1.5 shrink-0 rounded-full",
                                  inSheet?.status === "solved"
                                    ? "bg-[#2cbb5d]"
                                    : inSheet?.status === "attempted"
                                      ? "bg-[#ffc01e]"
                                      : "bg-white/15"
                                )}
                              />
                              <span className="truncate text-white/90">
                                <span className="mr-1.5 font-mono text-white/45">{item.frontend_id}.</span>
                                {item.title}
                              </span>
                              {item.is_paid_only && <Lock className="h-3 w-3 shrink-0 text-[#ffa116]" />}
                              {starred && <Star className="h-3 w-3 shrink-0 fill-[#ffc01e] text-[#ffc01e]" />}
                            </div>
                            <div className="flex shrink-0 items-center gap-2">
                              <span className="num font-mono text-[10.5px] text-white/40">{item.ac_rate}</span>
                              <span className="w-12 text-right text-[11px] font-medium" style={{ color: difficultyColor(item.difficulty) }}>
                                {item.difficulty}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </>
              )}

              {drawerTab === "recent" && (
                <div className="divide-y divide-white/[0.06]">
                  {recentNums.length === 0 ? (
                    <p className="py-10 text-center text-[13px] text-white/45">No recent questions.</p>
                  ) : (
                    recentNums.map((r) => (
                      <button
                        key={r.num}
                        type="button"
                        onClick={() => {
                          void loadProblem(r.num);
                          setShowListDrawer(false);
                        }}
                        className="flex w-full items-center justify-between px-4 py-2.5 text-left text-[12.5px] hover:bg-white/10"
                      >
                        <span className="truncate text-white/90">
                          <span className="mr-1.5 font-mono text-white/45">{r.num}.</span>
                          {r.title}
                        </span>
                        <span className="text-[11px]" style={{ color: difficultyColor(r.difficulty) }}>{r.difficulty}</span>
                      </button>
                    ))
                  )}
                </div>
              )}

              {drawerTab === "starred" && (
                <div className="divide-y divide-white/[0.06]">
                  {stars.length === 0 ? (
                    <p className="py-10 text-center text-[13px] text-white/45">No starred questions yet. Click ☆ below any problem.</p>
                  ) : (
                    stars.map((num) => {
                      const rec = recentNums.find((r) => r.num === num);
                      return (
                        <button
                          key={num}
                          type="button"
                          onClick={() => {
                            void loadProblem(num);
                            setShowListDrawer(false);
                          }}
                          className="flex w-full items-center justify-between px-4 py-2.5 text-left text-[12.5px] hover:bg-white/10"
                        >
                          <span className="flex items-center gap-2 text-white/90">
                            <Star className="h-3.5 w-3.5 fill-[#ffc01e] text-[#ffc01e]" />
                            <span className="font-mono text-white/55">#{num}</span>
                            <span>{rec?.title ?? "Load from Alpha Cloud"}</span>
                          </span>
                          <ChevronRight className="h-3.5 w-3.5 text-white/40" />
                        </button>
                      );
                    })
                  )}
                </div>
              )}

              {drawerTab === "sheet" && (
                <div className="divide-y divide-white/[0.06]">
                  {filteredSheetProblems.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        void loadProblem(String(p.leetcode_num));
                        setShowListDrawer(false);
                      }}
                      className="flex w-full items-center justify-between gap-2 px-4 py-2.5 text-left text-[12.5px] hover:bg-white/10"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span
                          className={cn(
                            "h-1.5 w-1.5 shrink-0 rounded-full",
                            p.status === "solved" ? "bg-[#2cbb5d]" : p.status === "attempted" ? "bg-[#ffc01e]" : "bg-white/20"
                          )}
                        />
                        <span className="truncate text-white/90">
                          <span className="mr-1.5 font-mono text-white/45">{p.leetcode_num}.</span>
                          {p.title}
                        </span>
                      </span>
                      <span className="shrink-0 text-[11px] capitalize" style={{ color: difficultyColor(p.difficulty) }}>
                        {p.difficulty}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Drawer Pagination & Compression Footer */}
            <div className="flex items-center justify-between border-t border-white/10 bg-[#252525] px-3 py-2 text-[11px] text-white/55">
              {drawerTab === "catalog" ? (
                <>
                  <span className="num font-mono">
                    {catalogTotal > 0 ? `${catalogOffset + 1}–${Math.min(catalogOffset + 50, catalogTotal)} / ${catalogTotal.toLocaleString()}` : "0 results"}
                    {catalogStats?.available && ` · ${formatBytes(catalogStats.db_bytes)} gz`}
                  </span>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      disabled={catalogOffset === 0 || catalogLoading}
                      onClick={() => void loadCatalogPage(Math.max(0, catalogOffset - 50))}
                      className="rounded bg-white/10 px-2 py-1 text-white hover:bg-white/20 disabled:opacity-35"
                    >
                      Prev
                    </button>
                    <button
                      type="button"
                      disabled={catalogOffset + 50 >= catalogTotal || catalogLoading}
                      onClick={() => void loadCatalogPage(catalogOffset + 50)}
                      className="rounded bg-white/10 px-2 py-1 text-white hover:bg-white/20 disabled:opacity-35"
                    >
                      Next
                    </button>
                  </div>
                </>
              ) : (
                <span className="font-mono">
                  {catalogStats?.available
                    ? `Alpha Cloud · ${catalogStats.total.toLocaleString()} problems (${formatBytes(catalogStats.db_bytes)})`
                    : "Alpha Cloud catalog offline"}
                </span>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Editor Settings Popover */}
      {showSettings && (
        <div className="fixed right-4 top-[54px] z-50 w-[280px] rounded-lg border border-white/15 bg-[#262626] p-4 shadow-2xl">
          <div className="mb-3 flex items-center justify-between text-[13px] font-semibold text-white">
            <span>Workspace Settings</span>
            <button type="button" onClick={() => setShowSettings(false)} className="text-white/50 hover:text-white">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="space-y-3 text-[12.5px]">
            <div className="flex items-center justify-between">
              <span className="text-white/75">Font size</span>
              <select
                value={prefs.fontSize}
                onChange={(e) => updatePrefs({ fontSize: Number(e.target.value) })}
                className="rounded border border-white/15 bg-[#383838] px-2 py-1 text-white"
              >
                {[12, 13, 14, 15, 16, 18, 20].map((sz) => (
                  <option key={sz} value={sz}>{sz}px</option>
                ))}
              </select>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-white/75">Tab size</span>
              <select
                value={prefs.tabSize}
                onChange={(e) => updatePrefs({ tabSize: Number(e.target.value) as 2 | 4 })}
                className="rounded border border-white/15 bg-[#383838] px-2 py-1 text-white"
              >
                <option value={2}>2 spaces</option>
                <option value={4}>4 spaces</option>
              </select>
            </div>
            <label className="flex cursor-pointer items-center justify-between">
              <span className="text-white/75">Word wrap</span>
              <input type="checkbox" checked={prefs.wordWrap} onChange={(e) => updatePrefs({ wordWrap: e.target.checked })} />
            </label>
            <label className="flex cursor-pointer items-center justify-between">
              <span className="text-white/75">Line numbers</span>
              <input type="checkbox" checked={prefs.lineNumbers} onChange={(e) => updatePrefs({ lineNumbers: e.target.checked })} />
            </label>
            <label className="flex cursor-pointer items-center justify-between">
              <span className="text-white/75">Auto-save drafts</span>
              <input type="checkbox" checked={prefs.autoSave} onChange={(e) => updatePrefs({ autoSave: e.target.checked })} />
            </label>
            <div className="border-t border-white/10 pt-2.5 text-[11px] text-white/55">
              <div>JDK: <span className="font-mono text-white/85">{jdk.available ? jdk.version : "Unavailable"}</span></div>
              {catalogStats?.available && (
                <div className="mt-1">
                  Alpha Cloud: <span className="font-mono text-[#2cbb5d]">{catalogStats.total.toLocaleString()} Qs</span> ({formatBytes(catalogStats.raw_bytes)} → {formatBytes(catalogStats.db_bytes)})
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Help & Shortcuts Modal */}
      {showHelpModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4" onClick={() => setShowHelpModal(false)}>
          <div className="w-full max-w-[460px] rounded-xl border border-white/15 bg-[#242424] p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-[16px] font-semibold text-white">LC Workout Shortcuts &amp; Java Harness</h3>
              <button type="button" onClick={() => setShowHelpModal(false)} className="text-white/50 hover:text-white"><X className="h-4 w-4" /></button>
            </div>
            <div className="space-y-3 text-[12.5px] text-white/80">
              <div className="grid grid-cols-2 gap-2 rounded-lg bg-black/25 p-3 font-mono text-[11.5px]">
                <span className="text-white/50">Ctrl + Enter</span><span>Run Testcases</span>
                <span className="text-white/50">Ctrl + Shift + Enter</span><span>Submit All Examples</span>
                <span className="text-white/50">Ctrl + S</span><span>Save Java Draft</span>
                <span className="text-white/50">Double-click Timer</span><span>Reset Stopwatch</span>
              </div>
              <p className="leading-relaxed text-white/70">
                Write standard LeetCode <code className="rounded bg-white/10 px-1">class Solution</code> Java code. Alpha Atlas automatically wraps it and runs on your system&apos;s <strong>OpenJDK 21</strong> (<code className="rounded bg-white/10 px-1">javac</code> + <code className="rounded bg-white/10 px-1">java -Xmx128m</code>) with automatic support for primitives, 1D/2D arrays, <code className="rounded bg-white/10 px-1">List</code>, <code className="rounded bg-white/10 px-1">ListNode</code>, <code className="rounded bg-white/10 px-1">TreeNode</code>, and in-place <code className="rounded bg-white/10 px-1">void</code> methods.
              </p>
              {catalogStats?.available && (
                <div className="rounded-lg border border-[#2cbb5d]/25 bg-[#2cbb5d]/10 p-2.5 text-[11.5px] text-[#9de6b8]">
                  Alpha Cloud holds <strong>{catalogStats.total.toLocaleString()}</strong> problems compressed from <strong>{formatBytes(catalogStats.raw_bytes)}</strong> down to <strong>{formatBytes(catalogStats.db_bytes)}</strong> (SQLite + gzip).
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Main 3-Pane Split Workspace */}
      <div ref={containerRef} className="flex min-h-0 flex-1 flex-col gap-2 px-2 pb-2 lg:flex-row lg:gap-0">
        {/* LEFT PANEL */}
        <section
          className={cn(
            "lc-panel flex min-h-0 min-w-0 flex-col overflow-hidden",
            maximizedPane === "code" || maximizedPane === "testcase" ? "hidden" : "flex"
          )}
          style={{
            width: maximizedPane === "left" ? "100%" : undefined,
            flexBasis: maximizedPane === "left" ? "100%" : `${leftPct}%`,
            flexShrink: 0,
            flexGrow: maximizedPane === "left" ? 1 : 0,
          }}
        >
          <div className="lc-panel-header flex h-[38px] shrink-0 items-center justify-between px-2">
            <div className="no-scrollbar flex items-center gap-0.5 overflow-x-auto">
              {(
                [
                  { id: "description", label: "Description", icon: FileText, color: "#1e90ff" },
                  { id: "editorial", label: "Editorial", icon: BookOpen, color: "#ffa116" },
                  { id: "solutions", label: "Solutions", icon: FlaskConical, color: "#3b82f6" },
                  { id: "submissions", label: `Submissions`, icon: History, color: "#3b82f6" },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = leftTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setLeftTab(tab.id)}
                    className={cn(
                      "flex h-7 shrink-0 items-center gap-1.5 rounded px-2.5 text-[12.5px] font-medium transition",
                      active ? "bg-white/10 text-white" : "text-white/55 hover:bg-white/5 hover:text-white/85"
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" style={{ color: active ? tab.color : undefined }} />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => setMaximizedPane(maximizedPane === "left" ? "none" : "left")}
              className="flex h-6 w-6 items-center justify-center rounded text-white/50 hover:bg-white/10 hover:text-white"
            >
              {maximizedPane === "left" ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            </button>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
            {loading && (
              <div className="flex h-full min-h-[240px] flex-col items-center justify-center gap-2 text-white/55">
                <Loader2 className="h-5 w-5 animate-spin text-[#ffa116]" />
                <span className="text-[13px]">Loading LeetCode #{queryInput}…</span>
              </div>
            )}

            {!loading && fetchError && (
              <div className="rounded-lg border border-[#ff375f]/30 bg-[#ff375f]/10 p-4 text-[13px] text-[#ff8aa0]">
                <div className="font-semibold text-[#ff375f]">Failed to load question</div>
                <p className="mt-1">{fetchError}</p>
                <button
                  type="button"
                  onClick={() => void loadProblem("912")}
                  className="mt-3 rounded-md bg-white/10 px-3 py-1.5 text-[12px] text-white hover:bg-white/20"
                >
                  Load #912 Sort an Array
                </button>
              </div>
            )}

            {!loading && !fetchError && problem && leftTab === "description" && (
              <div>
                <div className="flex items-start justify-between gap-3">
                  <h1 className="text-[22px] font-semibold leading-tight text-white">
                    {problem.question_frontend_id}. {problem.title}
                  </h1>
                  <div className="mt-1 flex shrink-0 items-center gap-2">
                    {activeProblemStatus && (
                      <span className="flex items-center gap-1 text-[12.5px] font-medium text-white/75">
                        <span>{activeProblemStatus}</span>
                        {activeProblemStatus === "Solved" ? (
                          <CheckCircle2 className="h-3.5 w-3.5 text-[#2cbb5d]" />
                        ) : (
                          <span className="flex h-3.5 w-3.5 items-center justify-center rounded-full border border-[#ffc01e]">
                            <span className="h-1.5 w-1.5 rounded-full bg-[#ffc01e]" />
                          </span>
                        )}
                      </span>
                    )}
                    {!workspaceMatch && onAddProblem && (
                      <button
                        type="button"
                        onClick={() => void addProblemToSheet()}
                        title="Track this problem in your Alpha Atlas DSA Sheet"
                        className="rounded-full border border-white/15 bg-white/5 px-2.5 py-0.5 text-[11px] font-medium text-white/80 hover:bg-white/15"
                      >
                        + Sheet
                      </button>
                    )}
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <span
                    className="rounded-full bg-white/10 px-2.5 py-0.5 text-[12px] font-medium"
                    style={{ color: difficultyColor(problem.difficulty) }}
                  >
                    {problem.difficulty}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowTopics((v) => !v)}
                    className="flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-0.5 text-[12px] text-white/80 hover:bg-white/15"
                  >
                    <Tag className="h-3 w-3" />
                    <span>Topics</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowCompanies((v) => !v)}
                    className="flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-0.5 text-[12px] text-[#ffa116] hover:bg-white/15"
                  >
                    <Lock className="h-3 w-3" />
                    <span>Companies</span>
                  </button>
                  {problem.hints.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowHints((v) => !v)}
                      className="flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-0.5 text-[12px] text-white/75 hover:bg-white/15"
                    >
                      <Sparkles className="h-3 w-3 text-[#a78bfa]" />
                      <span>Hints ({problem.hints.length})</span>
                    </button>
                  )}
                </div>

                {showTopics && (
                  <div className="mt-3 flex flex-wrap gap-1.5 rounded-md border border-white/10 bg-black/25 p-2.5">
                    {problem.topic_tags.length === 0 ? (
                      <span className="text-[12px] text-white/50">No topic tags.</span>
                    ) : (
                      problem.topic_tags.map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => openTagInCatalog(t)}
                          title={`Browse all ${t} problems in Alpha Cloud`}
                          className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11.5px] text-white/85 hover:bg-[#ffa116]/25 hover:text-[#ffa116]"
                        >
                          {t}
                        </button>
                      ))
                    )}
                  </div>
                )}

                {showCompanies && (
                  <div className="mt-3 space-y-2 rounded-md border border-[#ffa116]/25 bg-[#ffa116]/10 p-3 text-[12px] text-[#ffd48a]">
                    {workspaceMatch ? (
                      <>
                        <div className="flex flex-wrap gap-1.5">
                          {workspaceMatch.companies.length === 0 ? (
                            <span className="text-white/60">No companies tagged yet.</span>
                          ) : (
                            workspaceMatch.companies.map((c) => (
                              <span key={c} className="rounded-full bg-black/30 px-2.5 py-0.5 text-white">{c}</span>
                            ))
                          )}
                        </div>
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            void addCompanyTag();
                          }}
                          className="flex gap-1.5"
                        >
                          <input
                            value={newCompanyInput}
                            onChange={(e) => setNewCompanyInput(e.target.value)}
                            placeholder="Add company (e.g. Zoho, Amazon)…"
                            className="h-7 flex-1 rounded bg-black/40 px-2.5 text-[12px] text-white placeholder:text-white/35 focus:outline-none"
                          />
                          <button type="submit" className="h-7 rounded bg-[#ffa116] px-2.5 text-[11.5px] font-semibold text-black">
                            Tag
                          </button>
                        </form>
                      </>
                    ) : (
                      <div className="flex items-center justify-between gap-2">
                        <span>Add this problem to your DSA Sheet to attach company tags.</span>
                        {onAddProblem && (
                          <button
                            type="button"
                            onClick={() => void addProblemToSheet()}
                            className="shrink-0 rounded bg-[#ffa116] px-2.5 py-1 text-[11.5px] font-semibold text-black"
                          >
                            + Add to Sheet
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {showHints && problem.hints.length > 0 && (
                  <div className="mt-3 space-y-2 rounded-md border border-white/10 bg-black/25 p-3">
                    {problem.hints.map((h, i) => (
                      <div key={i} className="text-[12.5px] text-white/80">
                        <span className="font-semibold text-[#a78bfa]">Hint {i + 1}: </span>
                        <span dangerouslySetInnerHTML={{ __html: sanitizeLcHtml(h) }} />
                      </div>
                    ))}
                  </div>
                )}

                {problem.is_paid_only && !problem.content_html && (
                  <div className="mt-4 rounded-lg border border-[#ffa116]/30 bg-[#ffa116]/10 p-4 text-[13px] text-[#ffd48a]">
                    <strong>LeetCode Premium Question:</strong> LeetCode keeps this statement behind Premium login, so its HTML body is not publicly exposed. Metadata, title, difficulty, and tags are loaded from Alpha Cloud.
                  </div>
                )}

                {problem.content_html && (
                  <>
                    <div className="mt-4 flex items-center justify-end gap-2">
                      <div className="inline-flex overflow-hidden rounded-md border border-white/10 bg-black/30 text-[11px]">
                        <button
                          type="button"
                          onClick={() => setExampleLangMode("original")}
                          className={cn(
                            "px-2 py-0.5 transition",
                            exampleLangMode === "original" ? "bg-white/15 font-medium text-white" : "text-white/50 hover:text-white/80"
                          )}
                        >
                          Original
                        </button>
                        <button
                          type="button"
                          onClick={() => setExampleLangMode("java")}
                          className={cn(
                            "px-2 py-0.5 transition",
                            exampleLangMode === "java" ? "bg-white/15 font-medium text-white" : "text-white/50 hover:text-white/80"
                          )}
                        >
                          Java
                        </button>
                      </div>
                    </div>

                    {exampleLangMode === "java" && problem.method_name && (
                      <div className="mt-2 rounded-md border border-[#4ec9b0]/25 bg-[#4ec9b0]/10 px-3 py-2 font-mono text-[12px] text-[#8be3d2]">
                        {lcTypeToJava(problem.return_type || "void")} <strong>{problem.method_name}</strong>(
                        {problem.params.map((p) => `${lcTypeToJava(p.type)} ${p.name}`).join(", ")})
                      </div>
                    )}

                    <div className="lc-content mt-1" dangerouslySetInnerHTML={{ __html: sanitizedHtml }} />
                  </>
                )}

                <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-white/10 pt-4 text-[12px] text-white/55">
                  <span>Accepted <strong className="ml-1 font-semibold text-white/90">{problem.total_accepted}</strong></span>
                  <span>Submissions <strong className="ml-1 font-semibold text-white/90">{problem.total_submission}</strong></span>
                  <span>Acceptance Rate <strong className="ml-1 font-semibold text-white/90">{problem.ac_rate}</strong></span>
                </div>

                <div className="mt-4 border-t border-white/10 pt-3">
                  <button
                    type="button"
                    onClick={() => setShowTopics((v) => !v)}
                    className="flex w-full items-center justify-between text-[13px] font-medium text-white/85 hover:text-white"
                  >
                    <span className="flex items-center gap-2"><Tag className="h-3.5 w-3.5 text-white/55" />Topics</span>
                    {showTopics ? <ChevronUp className="h-4 w-4 text-white/50" /> : <ChevronDown className="h-4 w-4 text-white/50" />}
                  </button>
                </div>
              </div>
            )}

            {!loading && problem && leftTab === "editorial" && (
              <div className="space-y-4">
                <h2 className="text-[16px] font-semibold text-white">Editorial &amp; Hints</h2>
                {problem.hints.length > 0 ? (
                  <div className="space-y-3">
                    {problem.hints.map((h, i) => (
                      <div key={i} className="rounded-lg border border-white/10 bg-black/25 p-3.5 text-[13.5px] leading-relaxed text-white/85">
                        <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-[#ffa116]">Hint {i + 1}</div>
                        <div dangerouslySetInnerHTML={{ __html: sanitizeLcHtml(h) }} />
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[13px] text-white/55">No official hints published for #{problem.question_frontend_id}.</p>
                )}

                {problem.params.length > 0 && (
                  <div className="rounded-lg border border-white/10 bg-black/25 p-3.5">
                    <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-white/55">Java Signature</div>
                    <code className="block font-mono text-[12.5px] text-[#4ec9b0]">
                      {lcTypeToJava(problem.return_type || "void")} {problem.method_name}({problem.params.map((p) => `${lcTypeToJava(p.type)} ${p.name}`).join(", ")})
                    </code>
                  </div>
                )}

                {workspaceMatch && (
                  <div className="rounded-lg border border-white/10 bg-black/25 p-3.5 text-[13px]">
                    <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-[#2cbb5d]">Alpha Atlas Record</div>
                    <div className="text-white/80">
                      Time: <code className="font-mono">{workspaceMatch.time_complexity}</code> · Space: <code className="font-mono">{workspaceMatch.space_complexity}</code>
                    </div>
                    {workspaceMatch.mistakes && <p className="mt-2 text-[#ffc01e]">Mistake logged: {workspaceMatch.mistakes}</p>}
                  </div>
                )}
              </div>
            )}

            {!loading && problem && leftTab === "solutions" && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-[16px] font-semibold text-white">Notes &amp; Saved Solutions</h2>
                  <div className="flex gap-1.5">
                    {onSaveNote && (
                      <button
                        type="button"
                        disabled={!scratchNote.trim()}
                        onClick={() => void saveScratchToAtlasNotes()}
                        className="rounded bg-[#2f81f7]/20 px-2.5 py-1 text-[11.5px] font-medium text-[#79c0ff] hover:bg-[#2f81f7]/30 disabled:opacity-40"
                      >
                        Save to Notes
                      </button>
                    )}
                    {workspaceMatch && onUpdateProblem && (
                      <button
                        type="button"
                        onClick={() => void saveCodeToSheet()}
                        className="rounded bg-[#2cbb5d]/20 px-2.5 py-1 text-[11.5px] font-medium text-[#4ede7e] hover:bg-[#2cbb5d]/30"
                      >
                        Save Code to Sheet
                      </button>
                    )}
                  </div>
                </div>
                <textarea
                  ref={noteTextareaRef}
                  value={scratchNote}
                  onChange={(e) => {
                    setScratchNote(e.target.value);
                    localStorage.setItem(`aa-lc-note-${problem.question_frontend_id}`, e.target.value);
                  }}
                  rows={8}
                  placeholder="Write your approach, invariant, edge cases, and time/space complexity…"
                  className="w-full rounded-lg border border-white/10 bg-black/30 p-3 text-[13px] text-white placeholder:text-white/30 focus:border-[#ffa116] focus:outline-none"
                />
                {workspaceMatch?.java_solution && (
                  <div>
                    <div className="mb-1.5 flex items-center justify-between text-[12px] text-white/60">
                      <span>Saved Solution in Alpha Atlas DSA Sheet</span>
                      <button
                        type="button"
                        onClick={() => {
                          setCode(workspaceMatch.java_solution);
                          flashToast("Loaded saved solution");
                        }}
                        className="rounded bg-white/10 px-2 py-0.5 text-[11px] text-white hover:bg-white/20"
                      >
                        Load into Editor
                      </button>
                    </div>
                    <pre className="overflow-x-auto rounded-lg border border-white/10 bg-black/40 p-3 font-mono text-[12px] text-white/85">
                      <code>{workspaceMatch.java_solution}</code>
                    </pre>
                  </div>
                )}
              </div>
            )}

            {!loading && problem && leftTab === "submissions" && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-[16px] font-semibold text-white">Local Submissions ({submissions.length})</h2>
                  {submissions.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setSubmissions([]);
                        saveJson(`${LC_SUBS_PREFIX}${problem.question_frontend_id}`, []);
                        setViewingSubId(null);
                        flashToast("Cleared submissions for this question");
                      }}
                      className="text-[11.5px] text-white/45 hover:text-[#ff375f]"
                    >
                      Clear all
                    </button>
                  )}
                </div>
                {submissions.length === 0 ? (
                  <p className="py-8 text-center text-[13px] text-white/50">No runs or submissions for #{problem.question_frontend_id} yet.</p>
                ) : (
                  <div className="divide-y divide-white/10 rounded-lg border border-white/10 bg-black/20">
                    {submissions.map((sub) => (
                      <div key={sub.id} className="px-3.5 py-2.5 text-[12.5px]">
                        <div className="flex items-center justify-between gap-3">
                          <button
                            type="button"
                            onClick={() => setViewingSubId(viewingSubId === sub.id ? null : sub.id)}
                            className="text-left"
                          >
                            <div className="flex items-center gap-2 font-semibold" style={{ color: verdictColor(sub.status) }}>
                              <span>{sub.status}</span>
                              {sub.isSubmit && <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-normal text-white/70">Submit</span>}
                            </div>
                            <div className="text-[11px] text-white/45">{sub.at} · {sub.passed}/{sub.total} cases</div>
                          </button>
                          <div className="flex items-center gap-2">
                            <span className="num flex items-center gap-1 font-mono text-[11.5px] text-white/70">
                              <Clock className="h-3 w-3" />{sub.runtimeMs} ms
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setCode(sub.code);
                                flashToast("Restored code snapshot");
                              }}
                              className="rounded bg-white/10 px-2 py-1 text-[11px] text-white/80 hover:bg-white/20"
                            >
                              Restore
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setSubmissions((prev) => {
                                  const next = prev.filter((s) => s.id !== sub.id);
                                  saveJson(`${LC_SUBS_PREFIX}${problem.question_frontend_id}`, next);
                                  return next;
                                });
                              }}
                              className="rounded p-1 text-white/40 hover:bg-white/10 hover:text-[#ff375f]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                        {viewingSubId === sub.id && (
                          <pre className="mt-2.5 overflow-x-auto rounded bg-black/50 p-2.5 font-mono text-[11.5px] text-white/80">
                            <code>{sub.code}</code>
                          </pre>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Left Bottom Bar */}
          <div className="relative flex h-[36px] shrink-0 items-center justify-between border-t border-white/10 px-3 text-[12px] text-white/60">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => toggleVote("up")}
                title="Upvote (saved locally)"
                className={cn(
                  "flex items-center gap-1 rounded px-2 py-0.5 transition",
                  userVote === "up" ? "bg-[#2cbb5d]/20 text-[#2cbb5d]" : "bg-white/10 text-white/85 hover:bg-white/15"
                )}
              >
                <ThumbsUp className="h-3.5 w-3.5" />
                <span className="num font-mono text-[11.5px]">{problem ? formatCompactCount(displayedLikes) : "—"}</span>
              </button>
              <button
                type="button"
                onClick={() => toggleVote("down")}
                title="Downvote (saved locally)"
                className={cn(
                  "flex items-center rounded px-1.5 py-0.5 transition",
                  userVote === "down" ? "bg-[#ff375f]/20 text-[#ff375f]" : "bg-white/10 text-white/65 hover:bg-white/15"
                )}
              >
                <ThumbsDown className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setLeftTab("submissions")}
                title="View local submissions"
                className="flex items-center gap-1 rounded px-2 py-0.5 hover:bg-white/10"
              >
                <MessageSquare className="h-3.5 w-3.5" />
                <span className="num font-mono text-[11.5px]">{submissions.length}</span>
              </button>
              <button type="button" onClick={toggleStar} title="Star question" className="rounded p-1 hover:bg-white/10">
                <Star className={cn("h-3.5 w-3.5", isStarred ? "fill-[#ffc01e] text-[#ffc01e]" : "")} />
              </button>
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setShowShareMenu((v) => !v);
                    setShowLangMenu(false);
                    setShowSettings(false);
                  }}
                  title="Share / Open on LeetCode"
                  className="rounded p-1 hover:bg-white/10 hover:text-white"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                </button>
                {showShareMenu && problem && (
                  <div className="absolute bottom-8 left-0 z-50 w-[190px] rounded-lg border border-white/15 bg-[#2a2a2a] p-1 text-[12px] shadow-xl">
                    <a
                      href={`https://leetcode.com/problems/${problem.title_slug}/`}
                      target="_blank"
                      rel="noreferrer"
                      onClick={() => setShowShareMenu(false)}
                      className="flex items-center gap-2 rounded px-2.5 py-1.5 text-white/90 hover:bg-white/10"
                    >
                      <ExternalLink className="h-3.5 w-3.5" /> Open on leetcode.com
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        const url = `https://leetcode.com/problems/${problem.title_slug}/`;
                        void navigator.clipboard?.writeText(`${problem.question_frontend_id}. ${problem.title} — ${url}`);
                        setShowShareMenu(false);
                        flashToast("Copied problem link");
                      }}
                      className="flex w-full items-center gap-2 rounded px-2.5 py-1.5 text-left text-white/90 hover:bg-white/10"
                    >
                      <Copy className="h-3.5 w-3.5" /> Copy problem link
                    </button>
                  </div>
                )}
              </div>
              <button type="button" onClick={() => setShowHelpModal(true)} title="Shortcuts & Java Harness Help" className="rounded p-1 hover:bg-white/10">
                <HelpCircle className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="flex items-center gap-1.5 text-[11.5px]">
              <span className={cn("h-1.5 w-1.5 rounded-full", jdk.available ? "bg-[#2cbb5d]" : "bg-[#ffc01e]")} />
              <span className="text-white/65">
                {catalogStats?.available ? `Cloud ${catalogStats.total.toLocaleString()}` : jdk.available ? "JDK 21 Ready" : "Preview"}
              </span>
            </div>
          </div>
        </section>

        {/* Vertical Splitter */}
        {maximizedPane === "none" && (
          <div
            role="separator"
            aria-orientation="vertical"
            onPointerDown={() => {
              dragModeRef.current = "vertical";
              document.body.style.cursor = "col-resize";
              document.body.style.userSelect = "none";
            }}
            className="group hidden w-[8px] shrink-0 cursor-col-resize items-center justify-center lg:flex"
          >
            <div className="h-8 w-[2px] rounded-full bg-white/20 transition-all group-hover:h-full group-hover:bg-[#1e90ff]" />
          </div>
        )}

        {/* RIGHT COLUMN */}
        <div
          ref={rightColRef}
          className={cn(
            "flex min-h-0 min-w-0 flex-1 flex-col gap-2 lg:gap-0",
            maximizedPane === "left" ? "hidden" : "flex"
          )}
        >
          {/* RIGHT-TOP: Code Editor */}
          <section
            className={cn(
              "lc-panel flex min-h-0 min-w-0 flex-col overflow-hidden",
              maximizedPane === "testcase" ? "hidden" : "flex"
            )}
            style={{
              flexBasis: maximizedPane === "code" ? "100%" : `${topRightPct}%`,
              flexShrink: 0,
              flexGrow: maximizedPane === "code" ? 1 : 0,
            }}
          >
            <div className="lc-panel-header flex h-[38px] shrink-0 items-center justify-between px-2">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setRightTopTab("code")}
                  className={cn(
                    "flex h-7 items-center gap-1.5 rounded px-2.5 text-[12.5px] font-medium",
                    rightTopTab === "code" ? "bg-white/10 text-white" : "text-white/55 hover:bg-white/5 hover:text-white/85"
                  )}
                >
                  <Code2 className="h-3.5 w-3.5 text-[#2cbb5d]" />
                  <span>Code</span>
                </button>
                {showResultTab && runResult && (
                  <div
                    className={cn(
                      "flex h-7 items-center gap-1.5 rounded px-2 text-[12px] font-medium",
                      rightTopTab === "resultTab" ? "bg-white/10 text-white" : "text-white/60 hover:bg-white/5"
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setRightTopTab("resultTab");
                        setBottomTab("result");
                      }}
                      className="flex items-center gap-1"
                    >
                      <History className="h-3 w-3" style={{ color: verdictColor(runResult.status) }} />
                      <span style={{ color: verdictColor(runResult.status) }}>{runResult.status}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowResultTab(false);
                        setRightTopTab("code");
                      }}
                      className="ml-0.5 text-white/40 hover:text-white"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => setMaximizedPane(maximizedPane === "code" ? "none" : "code")}
                className="flex h-6 w-6 items-center justify-center rounded text-white/50 hover:bg-white/10 hover:text-white"
              >
                {maximizedPane === "code" ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
              </button>
            </div>

            {/* Language Sub-toolbar */}
            <div className="relative flex h-[34px] shrink-0 items-center justify-between border-b border-white/10 px-3 text-[12px]">
              <div className="flex items-center gap-2.5">
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      setShowLangMenu((v) => !v);
                      setShowSettings(false);
                      setShowShareMenu(false);
                    }}
                    className="flex items-center gap-1 rounded px-1.5 py-0.5 font-medium text-white/85 hover:bg-white/10"
                  >
                    Java
                    <ChevronDown className="h-3 w-3 text-white/50" />
                  </button>
                  {showLangMenu && (
                    <div className="absolute left-0 top-7 z-50 w-[235px] rounded-lg border border-white/15 bg-[#2a2a2a] p-1 text-[12px] shadow-xl">
                      <div className="border-b border-white/10 px-2.5 py-1.5 font-mono text-[10.5px] text-white/55">
                        {jdk.available ? jdk.version : "OpenJDK 21 (Desktop only)"}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (!code.includes("import java.util.*;")) {
                            setCode((c) => `import java.util.*;\n\n${c}`);
                          }
                          setShowLangMenu(false);
                          flashToast("Added import java.util.*;");
                        }}
                        className="flex w-full items-center gap-2 rounded px-2.5 py-1.5 text-left text-white/90 hover:bg-white/10"
                      >
                        <Braces className="h-3.5 w-3.5 text-[#4ec9b0]" /> Add import java.util.*;
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCode((c) => autoIndentJava(c, prefs.tabSize));
                          setShowLangMenu(false);
                          flashToast("Formatted Java code");
                        }}
                        className="flex w-full items-center gap-2 rounded px-2.5 py-1.5 text-left text-white/90 hover:bg-white/10"
                      >
                        <AlignLeft className="h-3.5 w-3.5 text-[#569cd6]" /> Format Code
                      </button>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    updatePrefs({ autoSave: !prefs.autoSave });
                    flashToast(!prefs.autoSave ? "Auto-save enabled" : "Auto-save paused");
                  }}
                  title="Toggle auto-save"
                  className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[11.5px] text-white/50 hover:bg-white/10 hover:text-white/85"
                >
                  {prefs.autoSave ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3 text-[#ffc01e]" />}
                  <span>{prefs.autoSave ? "Auto" : "Manual"}</span>
                </button>
              </div>

              <div className="flex items-center gap-1 text-white/55">
                <button
                  type="button"
                  onClick={() => {
                    setCode((c) => autoIndentJava(c, prefs.tabSize));
                    flashToast("Formatted");
                  }}
                  title="Format Java code"
                  className="flex h-6 w-6 items-center justify-center rounded hover:bg-white/10 hover:text-white"
                >
                  <AlignLeft className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={forceSaveDraft}
                  title="Save draft now (Ctrl+S)"
                  className="flex h-6 w-6 items-center justify-center rounded hover:bg-white/10 hover:text-white"
                >
                  <Bookmark className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!code.includes("import java.util.*;")) {
                      setCode((c) => `import java.util.*;\n\n${c}`);
                      flashToast("Added java.util.*");
                    } else {
                      flashToast("java.util.* already imported");
                    }
                  }}
                  title="Add import java.util.*;"
                  className="flex h-6 w-6 items-center justify-center rounded hover:bg-white/10 hover:text-white"
                >
                  <Braces className="h-3.5 w-3.5" />
                </button>
                {confirmResetCode ? (
                  <div className="flex items-center gap-1 rounded bg-[#ff375f]/20 px-1.5 py-0.5 text-[10.5px]">
                    <span className="text-[#ff8aa0]">Reset?</span>
                    <button
                      type="button"
                      onClick={() => {
                        if (problem) {
                          setCode(problem.java_code);
                          localStorage.removeItem(`${LC_DRAFT_PREFIX}${problem.question_frontend_id}`);
                        }
                        setConfirmResetCode(false);
                        flashToast("Reset to starter template");
                      }}
                      className="rounded bg-[#ff375f] px-1 text-white"
                    >
                      <Check className="h-3 w-3" />
                    </button>
                    <button type="button" onClick={() => setConfirmResetCode(false)} className="text-white/70 hover:text-white">
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmResetCode(true)}
                    title="Reset to default LeetCode starter code"
                    className="flex h-6 w-6 items-center justify-center rounded hover:bg-white/10 hover:text-white"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setMaximizedPane(maximizedPane === "code" ? "none" : "code")}
                  title="Maximize editor"
                  className="flex h-6 w-6 items-center justify-center rounded hover:bg-white/10 hover:text-white"
                >
                  <Maximize2 className="h-3 w-3" />
                </button>
              </div>
            </div>

            {rightTopTab === "resultTab" && runResult ? (
              <div className="min-h-0 flex-1 overflow-y-auto p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    {runResult.success ? <CheckCircle2 className="h-5 w-5 text-[#2cbb5d]" /> : <XCircle className="h-5 w-5 text-[#ff375f]" />}
                    <h2 className="text-[20px] font-semibold" style={{ color: verdictColor(runResult.status) }}>
                      {runResult.status}
                    </h2>
                    <span className="text-[12.5px] text-white/55">
                      {runResult.passed_count} / {runResult.total_count} testcases passed
                    </span>
                  </div>
                  <div className="num rounded-md bg-white/10 px-2.5 py-1 font-mono text-[12px] text-white/85">
                    Runtime: <strong className="text-white">{runResult.total_runtime_ms} ms</strong>
                  </div>
                </div>

                {runResult.compile_error ? (
                  <pre className="mt-4 overflow-x-auto rounded-lg border border-[#ff375f]/30 bg-[#ff375f]/10 p-3.5 font-mono text-[12.5px] leading-relaxed text-[#ff9bb0]">
                    {runResult.compile_error}
                  </pre>
                ) : (
                  <div className="mt-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 bg-black/25 p-3 text-[12px] text-white/60">
                      <span>Executed on <span className="font-mono text-white/85">{runResult.jdk_version}</span></span>
                      {workspaceMatch && onUpdateProblem && (
                        <button
                          type="button"
                          onClick={() => void saveCodeToSheet()}
                          className="flex items-center gap-1 rounded bg-[#2cbb5d]/20 px-2 py-1 text-[11.5px] font-medium text-[#4ede7e] hover:bg-[#2cbb5d]/30"
                        >
                          <Save className="h-3 w-3" /> Save to DSA Sheet
                        </button>
                      )}
                    </div>
                    <pre className="overflow-x-auto rounded-lg border border-white/10 bg-black/35 p-3.5 font-mono text-[12.5px] leading-relaxed text-white/85">
                      <code>{code}</code>
                    </pre>
                  </div>
                )}
              </div>
            ) : (
              <div className="lc-editor min-h-0 flex-1 overflow-auto" style={{ fontSize: `${prefs.fontSize}px` }}>
                <CodeMirror
                  ref={editorRef}
                  value={code}
                  height="100%"
                  extensions={editorExtensions}
                  theme="none"
                  basicSetup={{
                    lineNumbers: prefs.lineNumbers,
                    highlightActiveLineGutter: true,
                    highlightActiveLine: true,
                    foldGutter: false,
                    autocompletion: true,
                    bracketMatching: true,
                    closeBrackets: true,
                    indentOnInput: true,
                    tabSize: prefs.tabSize,
                  }}
                  onChange={(val) => setCode(val)}
                  onUpdate={(update) => {
                    const pos = update.state.selection.main.head;
                    const line = update.state.doc.lineAt(pos);
                    const ln = line.number;
                    const col = pos - line.from + 1;
                    setCursorPos((prev) => (prev.ln === ln && prev.col === col ? prev : { ln, col }));
                  }}
                  className="h-full"
                />
              </div>
            )}

            <div className="flex h-[28px] shrink-0 items-center justify-between border-t border-white/10 px-3 text-[11px] text-white/50">
              <div className="flex items-center gap-3">
                <span className={savedState === "dirty" ? "text-[#ffc01e]" : undefined}>
                  {savedState === "saving" ? "Saving…" : savedState === "dirty" ? "Unsaved" : "Saved"}
                </span>
                <span className="flex items-center gap-1 text-[#ffa116]">
                  <FileCode2 className="h-3 w-3" />
                  <span>{jdk.available ? "OpenJDK 21 Local" : "Preview Mode"}</span>
                </span>
              </div>
              <span className="num font-mono">Ln {cursorPos.ln}, Col {cursorPos.col}</span>
            </div>
          </section>

          {/* Horizontal Splitter */}
          {maximizedPane === "none" && (
            <div
              role="separator"
              aria-orientation="horizontal"
              onPointerDown={() => {
                dragModeRef.current = "horizontal";
                document.body.style.cursor = "row-resize";
                document.body.style.userSelect = "none";
              }}
              className="group hidden h-[8px] shrink-0 cursor-row-resize items-center justify-center lg:flex"
            >
              <div className="h-[2px] w-8 rounded-full bg-white/20 transition-all group-hover:w-full group-hover:bg-[#1e90ff]" />
            </div>
          )}

          {/* RIGHT-BOTTOM: Testcase | Test Result */}
          <section
            className={cn(
              "lc-panel flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden",
              maximizedPane === "code" ? "hidden" : "flex"
            )}
          >
            <div className="lc-panel-header flex h-[38px] shrink-0 items-center justify-between px-2">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setBottomTab("testcase")}
                  className={cn(
                    "flex h-7 items-center gap-1.5 rounded px-2.5 text-[12.5px] font-medium",
                    bottomTab === "testcase" ? "bg-white/10 text-white" : "text-white/55 hover:bg-white/5 hover:text-white/85"
                  )}
                >
                  <CheckSquare className="h-3.5 w-3.5 text-[#2cbb5d]" />
                  <span>Testcase</span>
                </button>
                <div className="h-3.5 w-px bg-white/10" />
                <button
                  type="button"
                  onClick={() => setBottomTab("result")}
                  className={cn(
                    "flex h-7 items-center gap-1.5 rounded px-2.5 text-[12.5px] font-medium",
                    bottomTab === "result" ? "bg-white/10 text-white" : "text-white/55 hover:bg-white/5 hover:text-white/85"
                  )}
                >
                  <Terminal className="h-3.5 w-3.5 text-[#2cbb5d]" />
                  <span>Test Result</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => setMaximizedPane(maximizedPane === "testcase" ? "none" : "testcase")}
                className="flex h-6 w-6 items-center justify-center rounded text-white/50 hover:bg-white/10 hover:text-white"
              >
                {maximizedPane === "testcase" ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
              </button>
            </div>

            {bottomTab === "testcase" ? (
              <div className="flex min-h-0 flex-1 flex-col">
                <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    {testCases.map((_, idx) => (
                      <div key={idx} className="group relative flex items-center">
                        <button
                          type="button"
                          onClick={() => setActiveCaseIdx(idx)}
                          className={cn(
                            "rounded-md px-3 py-1 text-[12.5px] font-medium transition",
                            activeCaseIdx === idx ? "bg-white/15 text-white" : "bg-transparent text-white/60 hover:bg-white/10 hover:text-white"
                          )}
                        >
                          Case {idx + 1}
                        </button>
                        {testCases.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeCustomCase(idx)}
                            className="absolute -right-1 -top-1 hidden h-3.5 w-3.5 items-center justify-center rounded-full bg-[#444] text-white/80 hover:bg-[#ff375f] hover:text-white group-hover:flex"
                          >
                            <X className="h-2.5 w-2.5" />
                          </button>
                        )}
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={addCustomCase}
                      title="Add custom test case"
                      className="flex h-7 w-7 items-center justify-center rounded-md text-white/55 hover:bg-white/10 hover:text-white"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="mt-4 space-y-3">
                    {sourceMode ? (
                      <div>
                        <label className="mb-1.5 block font-mono text-[11.5px] text-white/60">Raw testcase input (one parameter per line)</label>
                        <textarea
                          value={testCases[activeCaseIdx] ?? ""}
                          onChange={(e) => {
                            const v = e.target.value;
                            setTestCases((prev) => prev.map((c, i) => (i === activeCaseIdx ? v : c)));
                          }}
                          rows={4}
                          className="w-full rounded-lg border border-white/10 bg-white/[0.07] px-3 py-2 font-mono text-[13px] text-white focus:border-[#ffa116] focus:outline-none"
                        />
                      </div>
                    ) : problem && problem.params.length > 0 ? (
                      problem.params.map((param, pIdx) => {
                        const lines = (testCases[activeCaseIdx] ?? "").split(/\r?\n/);
                        return (
                          <div key={param.name}>
                            <label className="mb-1.5 block font-mono text-[12px] text-white/55">{param.name} =</label>
                            <input
                              value={lines[pIdx] ?? ""}
                              onChange={(e) => updateCaseParam(activeCaseIdx, pIdx, e.target.value)}
                              className="w-full rounded-lg border border-transparent bg-white/[0.08] px-3.5 py-2.5 font-mono text-[13px] text-white focus:border-[#ffa116] focus:bg-white/[0.11] focus:outline-none"
                            />
                          </div>
                        );
                      })
                    ) : (
                      <textarea
                        value={testCases[activeCaseIdx] ?? ""}
                        onChange={(e) => {
                          const v = e.target.value;
                          setTestCases((prev) => prev.map((c, i) => (i === activeCaseIdx ? v : c)));
                        }}
                        rows={3}
                        placeholder="Enter test input…"
                        className="w-full rounded-lg bg-white/[0.08] px-3.5 py-2.5 font-mono text-[13px] text-white focus:outline-none"
                      />
                    )}

                    {/* Editable expected output for verifying custom cases too */}
                    <div>
                      <label className="mb-1 block font-mono text-[11px] text-white/45">expected (optional for custom cases)</label>
                      <input
                        value={expectedList[activeCaseIdx] ?? ""}
                        onChange={(e) => {
                          const v = e.target.value;
                          setExpectedList((prev) => prev.map((x, i) => (i === activeCaseIdx ? v : x)));
                        }}
                        placeholder="e.g. [1,2,3,5]"
                        className="w-full rounded-lg border border-transparent bg-white/[0.05] px-3 py-1.5 font-mono text-[12px] text-white/80 placeholder:text-white/25 focus:border-[#2cbb5d] focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                <div className="relative flex h-[32px] shrink-0 items-center justify-between border-t border-white/10 px-3 text-[11.5px] text-white/50">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSourceMode((v) => !v)}
                      className={cn(
                        "flex items-center gap-1 rounded px-1.5 py-0.5 hover:bg-white/10 hover:text-white",
                        sourceMode && "bg-white/10 text-white"
                      )}
                    >
                      <Code2 className="h-3.5 w-3.5" />
                      <span>Source</span>
                    </button>
                    <button type="button" onClick={() => setShowTestcaseHelp((v) => !v)} className="text-white/45 hover:text-white">
                      <HelpCircle className="h-3.5 w-3.5" />
                    </button>
                    {showTestcaseHelp && (
                      <div className="absolute bottom-8 left-3 z-50 w-[290px] rounded-lg border border-white/15 bg-[#2a2a2a] p-2.5 text-[11px] leading-relaxed text-white/80 shadow-xl">
                        Format inputs like LeetCode: arrays <code className="text-[#4ec9b0]">[5,2,3,1]</code>, strings <code className="text-[#ce9178]">&quot;abc&quot;</code>, 2D arrays <code className="text-[#4ec9b0]">[[1,2],[3,4]]</code>, trees <code className="text-[#4ec9b0]">[1,2,null,3]</code>.
                      </div>
                    )}
                  </div>
                  <span className="font-mono text-[11px] text-white/40">
                    {expectedList[activeCaseIdx] ? `Exp: ${expectedList[activeCaseIdx]}` : "No expected value"}
                  </span>
                </div>
              </div>
            ) : (
              <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
                {running ? (
                  <div className="flex h-full min-h-[120px] items-center justify-center gap-2 text-[13px] text-white/60">
                    <Loader2 className="h-4 w-4 animate-spin text-[#2cbb5d]" />
                    <span>Compiling &amp; running on OpenJDK 21…</span>
                  </div>
                ) : !runResult ? (
                  <div className="flex h-full min-h-[120px] items-center justify-center text-[13px] text-white/45">
                    You must run your code first
                  </div>
                ) : runResult.compile_error ? (
                  <div className="space-y-2.5">
                    <div className="text-[18px] font-semibold text-[#ff375f]">{runResult.status}</div>
                    <pre className="overflow-x-auto rounded-lg border border-[#ff375f]/30 bg-[#ff375f]/10 p-3 font-mono text-[12px] leading-relaxed text-[#ff9bb0]">
                      {runResult.compile_error}
                    </pre>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-baseline gap-3">
                      <span className="text-[18px] font-semibold" style={{ color: verdictColor(runResult.status) }}>
                        {runResult.status}
                      </span>
                      <span className="num font-mono text-[12px] text-white/55">Runtime: {runResult.total_runtime_ms} ms</span>
                      {debugBanner && (
                        <span className="rounded bg-[#ffa116]/20 px-1.5 py-0.5 text-[10.5px] font-medium text-[#ffa116]">
                          Debug Trace
                        </span>
                      )}
                      {runResult.total_count > 0 && (
                        <span className="num text-[12px] text-white/50">({runResult.passed_count}/{runResult.total_count} passed)</span>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {runResult.cases.map((c, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => setResultCaseIdx(i)}
                          className={cn(
                            "flex items-center gap-1.5 rounded-md px-3 py-1 text-[12px] font-medium",
                            resultCaseIdx === i ? "bg-white/15 text-white" : "text-white/60 hover:bg-white/10"
                          )}
                        >
                          <span
                            className="h-1.5 w-1.5 rounded-full"
                            style={{ background: c.passed === true ? "#2cbb5d" : c.passed === false ? "#ff375f" : "#ffc01e" }}
                          />
                          Case {i + 1}
                          {debugBanner && <span className="font-mono text-[10px] text-white/45">{c.runtime_ms}ms</span>}
                        </button>
                      ))}
                    </div>

                    {currentResultCase && (
                      <div className="space-y-2.5 text-[12.5px]">
                        <div>
                          <div className="mb-1 text-[11px] text-white/50">Input</div>
                          <div className="rounded-lg bg-white/[0.07] px-3 py-2 font-mono text-white/90">
                            {problem && problem.params.length > 0
                              ? currentResultCase.input.split(/\r?\n/).map((ln, idx) => (
                                  <div key={idx}>
                                    <span className="text-white/45">{problem.params[idx]?.name ?? `arg${idx}`} = </span>
                                    <span>{ln}</span>
                                  </div>
                                ))
                              : currentResultCase.input}
                          </div>
                        </div>

                        {currentResultCase.error && (
                          <div>
                            <div className="mb-1 text-[11px] text-[#ff375f]">Error</div>
                            <pre className="overflow-x-auto rounded-lg border border-[#ff375f]/30 bg-[#ff375f]/10 px-3 py-2 font-mono text-[#ff9bb0]">
                              {currentResultCase.error}
                            </pre>
                          </div>
                        )}

                        {currentResultCase.stdout && (
                          <div>
                            <div className="mb-1 text-[11px] text-white/50">Stdout</div>
                            <pre className="overflow-x-auto rounded-lg bg-white/[0.07] px-3 py-2 font-mono text-white/80">
                              {currentResultCase.stdout}
                            </pre>
                          </div>
                        )}

                        <div>
                          <div className="mb-1 flex items-center justify-between text-[11px] text-white/50">
                            <span>Output</span>
                            {mismatchIdx >= 0 && (
                              <span className="font-mono text-[#ffc01e]">First mismatch at char {mismatchIdx + 1}</span>
                            )}
                          </div>
                          <div
                            className="rounded-lg bg-white/[0.07] px-3 py-2 font-mono"
                            style={{
                              color:
                                currentResultCase.passed === true
                                  ? "#2cbb5d"
                                  : currentResultCase.passed === false
                                    ? "#ff375f"
                                    : "#eff1f6",
                            }}
                          >
                            {currentResultCase.output || "(empty)"}
                          </div>
                        </div>

                        {currentResultCase.expected && (
                          <div>
                            <div className="mb-1 text-[11px] text-white/50">Expected</div>
                            <div className="rounded-lg bg-white/[0.07] px-3 py-2 font-mono text-[#2cbb5d]">
                              {currentResultCase.expected}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
