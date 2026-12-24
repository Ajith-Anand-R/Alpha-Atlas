import { AnimatePresence, motion } from "framer-motion";
import { AlertCircle, Loader2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { CommandPalette } from "./components/CommandPalette";
import { Sidebar } from "./components/Sidebar";
import { Titlebar } from "./components/Titlebar";
import { api } from "./lib/api";
import type {
  PlacementLayer,
  SnapshotPayload,
  StudyMode,
  ViewId,
} from "./types";
import { AnalyticsView } from "./views/AnalyticsView";
import { BoardView } from "./views/BoardView";
import { JavaStudioView } from "./views/JavaStudioView";
import { NotesView } from "./views/NotesView";
import { ProblemsView } from "./views/ProblemsView";
import { RecallView } from "./views/RecallView";
import { ResumeVaultView } from "./views/ResumeVaultView";
import { RoadmapView } from "./views/RoadmapView";
import { SettingsView } from "./views/SettingsView";
import { TodayView } from "./views/TodayView";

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

export default function App() {
  const [data, setData] = useState<SnapshotPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [activeView, setActiveView] = useState<ViewId>("today");
  const [collapsed, setCollapsed] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2800);
  }, []);

  const applyPayload = useCallback((payload: SnapshotPayload) => {
    setData(payload);
    const html = document.documentElement;
    if (payload.state.settings.theme === "light") {
      html.classList.remove("dark");
      html.classList.add("light");
    } else {
      html.classList.remove("light");
      html.classList.add("dark");
    }
  }, []);

  useEffect(() => {
    api
      .getWorkspace()
      .then(applyPayload)
      .catch((err) =>
        setError(
          `Failed to load workspace from Tauri backend. Run this app inside the Tauri 2 window (npm.cmd run tauri dev). Details: ${String(err)}`
        )
      );
  }, [applyPayload]);

  const handleToggleTheme = useCallback(async () => {
    if (!data) return;
    const next = data.state.settings.theme === "dark" ? "light" : "dark";
    const updated = await api.setTheme(next);
    applyPayload(updated);
  }, [data, applyPayload]);

  const handleToggleLayer = useCallback(
    async (layer: PlacementLayer) => {
      if (!data) return;
      const cur = data.state.settings.active_layers;
      const exists = cur.includes(layer);
      const next = exists ? cur.filter((l) => l !== layer) : [...cur, layer];
      const safe = next.length > 0 ? next : [layer];
      const updated = await api.updateStudyPreferences(
        safe,
        data.state.settings.study_mode,
        data.state.settings.daily_target_minutes
      );
      applyPayload(updated);
      notify(`Updated active layers: ${safe.map((l) => (l === "service_mnc" ? "L1" : l === "core_sde" ? "L2" : "L3")).join(" + ")}`);
    },
    [data, applyPayload, notify]
  );

  const handleSelectMode = useCallback(
    async (mode: StudyMode, mins?: number) => {
      if (!data) return;
      const target = mins ?? data.state.settings.daily_target_minutes;
      const updated = await api.updateStudyPreferences(
        data.state.settings.active_layers,
        mode,
        target
      );
      applyPayload(updated);
      notify(`Study mode switched to ${mode.toUpperCase()} (${target}m)`);
    },
    [data, applyPayload, notify]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "l") {
        e.preventDefault();
        void handleToggleTheme();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && SHORTCUT_MAP[e.key]) {
        e.preventDefault();
        setActiveView(SHORTCUT_MAP[e.key]);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleToggleTheme]);

  if (error) {
    return (
      <div className="alpha-backdrop flex h-full items-center justify-center p-6">
        <div className="glass-panel max-w-md space-y-3 rounded-2xl p-6 text-center">
          <AlertCircle className="mx-auto h-8 w-8 text-rose-400" />
          <h1 className="text-base font-bold">Alpha Atlas Desktop Runtime</h1>
          <p className="text-xs leading-relaxed text-[var(--text-secondary)]">{error}</p>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="alpha-backdrop flex h-full items-center justify-center gap-3">
        <Loader2 className="h-5 w-5 animate-spin text-indigo-400" />
        <span className="text-sm font-medium text-[var(--text-secondary)]">
          Loading Alpha Atlas workspace…
        </span>
      </div>
    );
  }

  const completedTasks = data.state.daily_plan.filter((t) => t.completed).length;

  return (
    <div className="alpha-backdrop flex h-screen flex-col overflow-hidden text-[var(--text-primary)]">
      <Titlebar
        theme={data.state.settings.theme}
        activeLayers={data.state.settings.active_layers}
        lastSnapshotAt={data.state.settings.last_snapshot_at}
        onToggleTheme={() => void handleToggleTheme()}
        onOpenPalette={() => setPaletteOpen(true)}
        onToggleLayer={(l) => void handleToggleLayer(l)}
      />

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <Sidebar
          activeView={activeView}
          collapsed={collapsed}
          streakDays={data.state.settings.streak_days}
          completedTasks={completedTasks}
          totalTasks={data.state.daily_plan.length}
          overdueRecall={data.analytics.overdue_cards}
          onSelect={setActiveView}
          onToggleCollapse={() => setCollapsed((v) => !v)}
        />

        <main className="min-w-0 flex-1 overflow-y-auto p-4 md:p-5">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeView}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: "easeOut" }}
            >
              {activeView === "today" && (
                <TodayView
                  data={data}
                  onNavigate={setActiveView}
                  onToggleTask={(id) => void api.toggleTaskComplete(id).then(applyPayload)}
                  onReorderTask={(id, dir) => void api.reorderTask(id, dir).then(applyPayload)}
                  onChangeMode={(m, mins) => void handleSelectMode(m, mins)}
                />
              )}
              {activeView === "problems" && (
                <ProblemsView
                  data={data}
                  onLogAttempt={async (payload) => {
                    const updated = await api.logAttempt(payload);
                    applyPayload(updated);
                    notify("Attempt logged to append-only history.");
                  }}
                  onAddProblem={async (payload) => {
                    const updated = await api.addProblem(payload);
                    applyPayload(updated);
                    notify(`Added #${payload.leetcodeNum} ${payload.title}`);
                  }}
                />
              )}
              {activeView === "roadmap" && <RoadmapView data={data} />}
              {activeView === "recall" && (
                <RecallView
                  data={data}
                  onSubmitReview={async (cardId, rating, hintsUsed) => {
                    const updated = await api.submitRecallReview(cardId, rating, hintsUsed);
                    applyPayload(updated);
                    notify(`Recall rated ${rating.toUpperCase()} — FSRS interval updated.`);
                  }}
                />
              )}
              {activeView === "java" && (
                <JavaStudioView
                  data={data}
                  onSaveSnippet={async (id, code, stdin) => {
                    const updated = await api.saveJavaSnippet(id, code, stdin);
                    applyPayload(updated);
                    notify("Java snippet saved.");
                  }}
                />
              )}
              {activeView === "resumes" && (
                <ResumeVaultView
                  data={data}
                  onImportFile={async (sourcePath, folderId, targetRole) => {
                    const updated = await api.importResumeFile(sourcePath, folderId, targetRole);
                    applyPayload(updated);
                    notify("Document imported & BLAKE3-hashed in Rust vault.");
                  }}
                  onToggleFlag={async (docId, flag) => {
                    const updated = await api.toggleResumeFlag(docId, flag);
                    applyPayload(updated);
                  }}
                />
              )}
              {activeView === "board" && (
                <BoardView
                  data={data}
                  onMoveStage={async (appId, stage) => {
                    const updated = await api.moveApplicationStage(appId, stage);
                    applyPayload(updated);
                    notify(`Moved application to ${stage.toUpperCase()}.`);
                  }}
                  onToggleChecklist={async (appId, itemId) => {
                    const updated = await api.toggleAppChecklist(appId, itemId);
                    applyPayload(updated);
                  }}
                  onAddApplication={async (payload) => {
                    const updated = await api.addApplication(payload);
                    applyPayload(updated);
                    notify(`Added ${payload.company} to pipeline.`);
                  }}
                />
              )}
              {activeView === "notes" && (
                <NotesView
                  data={data}
                  onSaveNote={async (payload) => {
                    const updated = await api.upsertNote(payload);
                    applyPayload(updated);
                    notify("Note saved locally.");
                  }}
                />
              )}
              {activeView === "analytics" && <AnalyticsView data={data} />}
              {activeView === "settings" && (
                <SettingsView
                  data={data}
                  onToggleTheme={() => void handleToggleTheme()}
                  onUpdatePrefs={async (layers, mode, mins) => {
                    const updated = await api.updateStudyPreferences(layers, mode, mins);
                    applyPayload(updated);
                    notify("Study preferences updated & plan regenerated.");
                  }}
                  onUpdateCloudUrl={async (url) => {
                    const updated = await api.updateCloudUrl(url);
                    applyPayload(updated);
                  }}
                  onResetSeed={async () => {
                    const updated = await api.resetWorkspaceSeed();
                    applyPayload(updated);
                  }}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      <CommandPalette
        open={paletteOpen}
        onOpenChange={setPaletteOpen}
        state={data.state}
        theme={data.state.settings.theme}
        onNavigate={setActiveView}
        onToggleTheme={() => void handleToggleTheme()}
        onSelectMode={(m) => void handleSelectMode(m)}
      />

      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            className="glass-elevated fixed bottom-5 right-5 z-50 rounded-xl border-indigo-400/35 px-4 py-2.5 text-xs font-medium shadow-xl"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
