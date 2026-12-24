import { AlertCircle, Loader2 } from "lucide-react";
import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { CommandPalette } from "./components/CommandPalette";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { MobileBottomNav, MobileTopBar } from "./components/MobileShell";
import { ToastStack } from "./components/ToastStack";
import { TopNav, workspaceForView, type WorkspaceMode } from "./components/TopNav";
import type { StudySessionMode } from "./components/StudyMode";
import { api, isAndroidUserAgent, isTauriRuntime } from "./lib/api";
import type {
  FocusTarget,
  PlacementLayer,
  SnapshotPayload,
  StudyMode,
  ToastItem,
  ViewId,
} from "./types";

const TodayView = lazy(() => import("./views/TodayView").then((m) => ({ default: m.TodayView })));
const ProblemsView = lazy(() => import("./views/ProblemsView").then((m) => ({ default: m.ProblemsView })));
const LcWorkoutView = lazy(() => import("./views/LcWorkoutView").then((m) => ({ default: m.LcWorkoutView })));
const RoadmapView = lazy(() => import("./views/RoadmapView").then((m) => ({ default: m.RoadmapView })));
const RecallView = lazy(() => import("./views/RecallView").then((m) => ({ default: m.RecallView })));
const JavaStudioView = lazy(() => import("./views/JavaStudioView").then((m) => ({ default: m.JavaStudioView })));
const ResumeVaultView = lazy(() => import("./views/ResumeVaultView").then((m) => ({ default: m.ResumeVaultView })));
const BoardView = lazy(() => import("./views/BoardView").then((m) => ({ default: m.BoardView })));
const NotesView = lazy(() => import("./views/NotesView").then((m) => ({ default: m.NotesView })));
const AnalyticsView = lazy(() => import("./views/AnalyticsView").then((m) => ({ default: m.AnalyticsView })));
const SettingsView = lazy(() => import("./views/SettingsView").then((m) => ({ default: m.SettingsView })));
const StudyModeOverlay = lazy(() => import("./components/StudyMode").then((m) => ({ default: m.StudyMode })));

const SHORTCUT_MAP: Record<string, ViewId> = {
  "1": "today",
  "2": "problems",
  "3": "roadmap",
  "4": "recall",
  "5": "java",
  "6": "notes",
  "7": "resumes",
  "8": "board",
  "9": "analytics",
  "0": "settings",
};

function useIsMobileLayout(backendPlatform?: string): boolean {
  const [narrow, setNarrow] = useState(
    () => typeof window !== "undefined" && (window.innerWidth < 768 || isAndroidUserAgent())
  );
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const update = () => setNarrow(mq.matches || isAndroidUserAgent());
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return narrow || backendPlatform === "mobile";
}

function isEditableTarget(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  const tag = el.tagName.toLowerCase();
  return tag === "input" || tag === "textarea" || tag === "select" || el.isContentEditable || Boolean(el.closest(".cm-editor"));
}

function ViewFallback() {
  return (
    <div className="flex h-full min-h-[240px] items-center justify-center gap-2 text-[13px] text-[var(--text-muted)]">
      <Loader2 className="h-4 w-4 animate-spin" />
      <span>Loading…</span>
    </div>
  );
}

export default function App() {
  const [data, setData] = useState<SnapshotPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [activeView, setActiveView] = useState<ViewId>("today");
  const [workspace, setWorkspace] = useState<WorkspaceMode>("study");
  const [focusTarget, setFocusTarget] = useState<FocusTarget | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  // Immersive Study Mode overlay state
  const [studyQueue, setStudyQueue] = useState<string[] | null>(null);
  const [studyModeKind, setStudyModeKind] = useState<StudySessionMode>("practice");

  // Persistent timer
  const [timerSecs, setTimerSecs] = useState(0);
  const [timerRunning, setTimerRunning] = useState(false);

  const isMobile = useIsMobileLayout(data?.platform);

  useEffect(() => {
    if (!timerRunning) return;
    const t = window.setInterval(() => setTimerSecs((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [timerRunning]);

  const notify = useCallback((message: string, kind: ToastItem["kind"] = "success") => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((cur) => [...cur.slice(-2), { id, message, kind }]);
    window.setTimeout(() => setToasts((cur) => cur.filter((t) => t.id !== id)), 3000);
  }, []);

  const applyPayload = useCallback((payload: SnapshotPayload) => {
    setData(payload);
    const html = document.documentElement;
    if (payload.state.settings.theme === "light") {
      html.classList.remove("dark");
      html.classList.add("light");
      document.querySelector('meta[name="theme-color"]')?.setAttribute("content", "#f5f6f8");
    } else {
      html.classList.remove("light");
      html.classList.add("dark");
      document.querySelector('meta[name="theme-color"]')?.setAttribute("content", "#0c0e12");
    }
  }, []);

  useEffect(() => {
    if (!isTauriRuntime()) return;
    let mounted = true;
    async function sync() {
      try {
        if (await api.workspaceSyncReady()) {
          const result = await api.syncWorkspace();
          if (mounted) applyPayload(result);
        }
      } catch {
        // The on-device workspace remains available. Settings can report the sync error on demand.
      }
    }
    void sync();
    const timer = window.setInterval(() => void sync(), 60_000);
    window.addEventListener("online", sync);
    return () => {
      mounted = false;
      window.clearInterval(timer);
      window.removeEventListener("online", sync);
    };
  }, [applyPayload]);

  const navigate = useCallback((view: ViewId, target?: Omit<FocusTarget, "nonce">) => {
    setActiveView(view);
    if (view !== "settings") {
      setWorkspace(workspaceForView(view));
    }
    if (target) setFocusTarget({ ...target, nonce: Date.now() });
  }, []);

  const switchWorkspace = useCallback((ws: WorkspaceMode) => {
    setWorkspace(ws);
    if (ws === "study" && (activeView === "board" || activeView === "resumes")) {
      setActiveView("today");
    } else if (ws === "career" && activeView !== "board" && activeView !== "resumes") {
      setActiveView("board");
    }
  }, [activeView]);

  useEffect(() => {
    api.getWorkspace().then(applyPayload).catch((err) => setError(`Failed to load workspace: ${String(err)}`));
  }, [applyPayload]);

  const handleToggleTheme = useCallback(async () => {
    if (!data) return;
    applyPayload(await api.setTheme(data.state.settings.theme === "dark" ? "light" : "dark"));
  }, [data, applyPayload]);

  const handleToggleLayer = useCallback(async (layer: PlacementLayer) => {
    if (!data) return;
    const cur = data.state.settings.active_layers;
    const next = cur.includes(layer) ? cur.filter((l) => l !== layer) : [...cur, layer];
    const safe = next.length > 0 ? next : [layer];
    applyPayload(await api.updateStudyPreferences(safe, data.state.settings.study_mode, data.state.settings.daily_target_minutes));
    notify(`Target: ${safe.map((l) => (l === "service_mnc" ? "L1" : l === "core_sde" ? "L2" : "L3")).join(" + ")}`, "info");
  }, [data, applyPayload, notify]);

  const handleSelectMode = useCallback(async (mode: StudyMode, mins?: number) => {
    if (!data) return;
    const target = mins ?? data.state.settings.daily_target_minutes;
    applyPayload(await api.updateStudyPreferences(data.state.settings.active_layers, mode, target));
    notify(`Budget: ${mode} (${target}m)`, "info");
  }, [data, applyPayload, notify]);

  const runAction = useCallback(
    async (fn: () => Promise<SnapshotPayload>, successMsg?: string, kind: ToastItem["kind"] = "success") => {
      try {
        applyPayload(await fn());
        if (successMsg) notify(successMsg, kind);
      } catch (err) {
        notify(err instanceof Error ? err.message : String(err), "error");
      }
    },
    [applyPayload, notify]
  );

  const startStudy = useCallback((problemIds: string[], mode: StudySessionMode = "practice") => {
    if (!problemIds.length) return;
    setStudyModeKind(mode);
    setStudyQueue(problemIds);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault(); setPaletteOpen((v) => !v); return;
      }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "l") {
        e.preventDefault(); void handleToggleTheme(); return;
      }
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && SHORTCUT_MAP[e.key] && !isEditableTarget(e.target)) {
        e.preventDefault(); navigate(SHORTCUT_MAP[e.key]);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleToggleTheme, navigate]);

  if (error) {
    return (
      <div className="surface-canvas flex h-full items-center justify-center p-6">
        <div className="surface-panel max-w-md space-y-3 rounded-lg p-6 text-center">
          <AlertCircle className="mx-auto h-6 w-6" style={{ color: "var(--danger)" }} />
          <h1 className="text-[15px] font-semibold">Alpha Atlas Runtime Error</h1>
          <p className="text-[13px] text-[var(--text-secondary)]">{error}</p>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="surface-canvas flex h-full items-center justify-center gap-2 text-[13.5px] text-[var(--text-muted)]">
        <Loader2 className="h-4 w-4 animate-spin" />
        <span>Loading Alpha Atlas…</span>
      </div>
    );
  }

  const overdueRecall = data.state.recall_cards.filter((c) => c.overdue_days >= 0).length;
  const defaultPracticeIds = data.state.problems
    .filter((p) => p.status !== "solved")
    .slice(0, 5)
    .map((p) => p.id);

  return (
    <div className="surface-canvas flex h-[100dvh] flex-col overflow-hidden text-[var(--text-primary)]">
      {isMobile ? (
        <MobileTopBar
          activeView={activeView}
          theme={data.state.settings.theme}
          timerSecs={timerSecs}
          timerRunning={timerRunning}
          onToggleTimer={() => setTimerRunning((v) => !v)}
          onToggleTheme={() => void handleToggleTheme()}
          onOpenPalette={() => setPaletteOpen(true)}
        />
      ) : (
        <TopNav
          activeView={activeView}
          workspace={workspace}
          theme={data.state.settings.theme}
          overdueRecall={overdueRecall}
          timerSecs={timerSecs}
          timerRunning={timerRunning}
          onSwitchWorkspace={switchWorkspace}
          onSelectView={(v) => navigate(v)}
          onStartPractice={() => startStudy(defaultPracticeIds.length ? defaultPracticeIds : data.state.problems.slice(0, 3).map((p) => p.id), "practice")}
          onToggleTimer={() => setTimerRunning((v) => !v)}
          onToggleTheme={() => void handleToggleTheme()}
          onOpenPalette={() => setPaletteOpen(true)}
        />
      )}

      <main className={`surface-canvas min-h-0 flex-1 overflow-x-hidden ${activeView === "workout" ? "overflow-hidden" : "overflow-y-auto"}`}>
        <ErrorBoundary viewKey={activeView}>
          <Suspense fallback={<ViewFallback />}>
            {activeView === "today" && (
              <TodayView
                data={data}
                onNavigate={navigate}
                onToggleTask={(id) => void runAction(() => api.toggleTaskComplete(id))}
                onRegeneratePlan={() => void runAction(() => api.regenerateDailyPlan(), "Plan updated.")}
                onChangeMode={(m, mins) => void handleSelectMode(m, mins)}
                onStartStudy={startStudy}
              />
            )}
            {activeView === "problems" && (
              <ProblemsView
                data={data}
                isMobile={isMobile}
                focusTarget={focusTarget?.view === "problems" ? focusTarget : null}
                onNavigate={navigate}
                onLogAttempt={async (payload) => runAction(() => api.logAttempt(payload), "Attempt saved.")}
                onAddProblem={async (payload) => runAction(() => api.addProblem(payload), `Added #${payload.leetcodeNum}`)}
                onUpdateProblem={async (payload) => runAction(() => api.updateProblem(payload), "Problem updated.")}
                onDeleteProblem={async (id) => runAction(() => api.deleteProblem(id), "Problem deleted.", "info")}
                onAddToRecall={async (id, pattern) => runAction(() => api.addRecallCard(id, pattern, [], ""), "Added to Revision.")}
              />
            )}
            {activeView === "workout" && (
              <LcWorkoutView
                data={data}
                initialQuery={focusTarget?.view === "workout" ? focusTarget.entityId : undefined}
                onLogAttempt={async (payload) => runAction(() => api.logAttempt(payload), "Accepted & logged to DSA Sheet.")}
                onAddProblem={async (payload) => runAction(() => api.addProblem(payload), `Added #${payload.leetcodeNum} to DSA Sheet.`)}
                onUpdateProblem={async (payload) => runAction(() => api.updateProblem(payload), "Problem updated in DSA Sheet.")}
                onSaveNote={async (payload) => runAction(() => api.upsertNote(payload), "Saved to Alpha Atlas Notes.")}
                onExit={() => navigate("problems")}
              />
            )}
            {activeView === "roadmap" && (
              <RoadmapView
                data={data}
                isMobile={isMobile}
                focusTarget={focusTarget?.view === "roadmap" ? focusTarget : null}
                onNavigate={navigate}
                onUpdateNode={async (nodeId, status, pct) => runAction(() => api.updateDsaNode(nodeId, status, pct), "Progress saved.")}
              />
            )}
            {activeView === "recall" && (
              <RecallView
                data={data}
                isMobile={isMobile}
                onSubmitReview={async (cardId, rating, hintsUsed) => runAction(() => api.submitRecallReview(cardId, rating, hintsUsed), `Rated ${rating}.`)}
                onAddCard={async (problemId, pattern) => runAction(() => api.addRecallCard(problemId, pattern, [], ""), "Card added.")}
                onDeleteCard={async (cardId) => runAction(() => api.deleteRecallCard(cardId), "Card removed.", "info")}
                onNavigate={navigate}
              />
            )}
            {activeView === "java" && (
              <JavaStudioView
                data={data}
                isMobile={isMobile}
                onSaveSnippet={async (id, code, stdin) => runAction(() => api.saveJavaSnippet(id, code, stdin), "Snippet saved.")}
                onAddSnippet={async (title, category) => runAction(() => api.addJavaSnippet(title, category), `Created "${title}"`)}
                onDeleteSnippet={async (id) => runAction(() => api.deleteJavaSnippet(id), "Snippet deleted.", "info")}
                onUpdateCsMastery={async (moduleId, pct) => runAction(() => api.updateCsModuleMastery(moduleId, pct))}
              />
            )}
            {activeView === "resumes" && (
              <ResumeVaultView
                data={data}
                isMobile={isMobile}
                focusTarget={focusTarget?.view === "resumes" ? focusTarget : null}
                onImportFile={async (sourcePath, folderId, targetRole, tags) => {
                  try {
                    const res = typeof sourcePath === "string"
                      ? await api.importResumeFile(sourcePath, folderId, targetRole, tags)
                      : await api.importResumeBytes(sourcePath, folderId, targetRole, tags);
                    applyPayload(res.payload);
                    notify(res.duplicate_hash ? "Imported (matching BLAKE3 already exists)." : "Imported & BLAKE3 verified.", res.duplicate_hash ? "warning" : "success");
                    return res.imported_id;
                  } catch (err) {
                    notify(err instanceof Error ? err.message : String(err), "error");
                    return null;
                  }
                }}
                onToggleFlag={async (docId, flag) => runAction(() => api.toggleResumeFlag(docId, flag))}
                onUpdateDoc={async (docId, folderId, targetRole, tags, versionNote) => runAction(() => api.updateResumeDoc(docId, folderId, targetRole, tags, versionNote), "Document updated.")}
                onDeleteDoc={async (docId) => runAction(() => api.deleteResumeDoc(docId), "Document deleted.", "info")}
                onCreateFolder={async (name, parentId, color) => runAction(() => api.createResumeFolder(name, parentId, color), `Folder "${name}" created.`)}
                onDeleteFolder={async (folderId) => runAction(() => api.deleteResumeFolder(folderId), "Folder deleted.", "info")}
              />
            )}
            {activeView === "board" && (
              <BoardView
                data={data}
                isMobile={isMobile}
                focusTarget={focusTarget?.view === "board" ? focusTarget : null}
                onMoveStage={async (appId, stage) => runAction(() => api.moveApplicationStage(appId, stage), `Moved to ${stage}.`)}
                onToggleChecklist={async (appId, itemId) => runAction(() => api.toggleAppChecklist(appId, itemId))}
                onAddChecklist={async (appId, label) => runAction(() => api.addAppChecklist(appId, label), "Item added.")}
                onDeleteChecklist={async (appId, itemId) => runAction(() => api.deleteAppChecklist(appId, itemId))}
                onAddApplication={async (payload) => runAction(() => api.addApplication(payload), `Added ${payload.company}.`)}
                onUpdateApplication={async (payload) => runAction(() => api.updateApplication(payload), "Application saved.")}
                onDeleteApplication={async (appId) => runAction(() => api.deleteApplication(appId), "Application deleted.", "info")}
              />
            )}
            {activeView === "notes" && (
              <NotesView
                data={data}
                isMobile={isMobile}
                focusTarget={focusTarget?.view === "notes" ? focusTarget : null}
                onNavigate={navigate}
                onSaveNote={async (payload) => runAction(() => api.upsertNote(payload), "Note saved.")}
                onToggleFavorite={async (id) => runAction(() => api.toggleNoteFavorite(id))}
                onDeleteNote={async (id) => runAction(() => api.deleteNote(id), "Note deleted.", "info")}
              />
            )}
            {activeView === "analytics" && <AnalyticsView data={data} />}
            {activeView === "settings" && (
              <SettingsView
                data={data}
                onToggleTheme={() => void handleToggleTheme()}
                onUpdateProfile={async (name, mins, streak) => runAction(() => api.updateProfileSettings(name, mins, streak), "Profile saved.")}
                onUpdatePrefs={async (layers, mode, mins) => runAction(() => api.updateStudyPreferences(layers, mode, mins), "Preferences updated.")}
                onCloudPayload={applyPayload}
                onSaveNow={async () => runAction(() => api.saveSnapshotNow(), "Snapshot saved.")}
                onImportJson={async (json) => runAction(() => api.importSnapshotJson(json), "Snapshot restored.")}
                onResetSeed={async () => runAction(() => api.resetWorkspaceSeed(), "Reset to seed data.", "warning")}
              />
            )}
          </Suspense>
        </ErrorBoundary>
      </main>

      {isMobile && (
        <MobileBottomNav
          activeView={activeView}
          overdueRecall={overdueRecall}
          activeLayers={data.state.settings.active_layers}
          streakDays={data.state.settings.streak_days}
          onSelect={(v) => navigate(v)}
          onStartPractice={() => startStudy(defaultPracticeIds.length ? defaultPracticeIds : data.state.problems.slice(0, 3).map((p) => p.id), "practice")}
          onToggleLayer={(l) => void handleToggleLayer(l)}
        />
      )}

      {/* Distraction-Free Immersive Study Mode Overlay */}
      {studyQueue && (
        <Suspense fallback={<div className="surface-canvas fixed inset-0 z-50 flex items-center justify-center"><Loader2 className="h-5 w-5 animate-spin" /></div>}>
          <StudyModeOverlay
            data={data}
            queueProblemIds={studyQueue}
            initialMode={studyModeKind}
            isMobile={isMobile}
            onExit={() => setStudyQueue(null)}
            onLogAttempt={async (payload) => runAction(() => api.logAttempt(payload), "Progress saved.")}
          />
        </Suspense>
      )}

      <CommandPalette
        open={paletteOpen}
        onOpenChange={setPaletteOpen}
        state={data.state}
        theme={data.state.settings.theme}
        onNavigate={navigate}
        onToggleTheme={() => void handleToggleTheme()}
        onToggleLayer={(l) => void handleToggleLayer(l)}
        onSelectMode={(m) => void handleSelectMode(m)}
        onRegeneratePlan={() => void runAction(() => api.regenerateDailyPlan(), "Plan updated.")}
      />

      <ToastStack
        toasts={toasts}
        onDismiss={(id) => setToasts((cur) => cur.filter((t) => t.id !== id))}
      />
    </div>
  );
}
