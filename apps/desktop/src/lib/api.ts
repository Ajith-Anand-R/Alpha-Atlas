import { invoke } from "@tauri-apps/api/core";
import type {
  ApplicationStage,
  AttemptSource,
  Difficulty,
  DsaNodeStatus,
  ImportResumePayload,
  IntervalPreview,
  JavaRunResult,
  LcCatalogListResponse,
  LcCatalogNeighbor,
  LcCatalogStats,
  LcCatalogTag,
  LcCloudProblemGz,
  LcProblemDetail,
  LcRunResponse,
  PlacementLayer,
  ProblemStatus,
  RecallRating,
  SnapshotPayload,
  StudyMode,
  StudyTaskKind,
  ThemeMode,
} from "../types";
import { previewBackend } from "./previewBackend";

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export function isAndroidUserAgent(): boolean {
  if (typeof navigator === "undefined") return false;
  return /android/i.test(navigator.userAgent);
}

const tauri = () => isTauriRuntime();

export const api = {
  workspaceSyncConfigured: () => invoke<boolean>("workspace_sync_configured"),
  workspaceSyncReady: () => invoke<boolean>("workspace_sync_ready"),
  pairWorkspace: (contents: string) => invoke<void>("pair_workspace", { contents }),
  syncWorkspace: (join = false) => invoke<SnapshotPayload>("sync_workspace", { join }),
  getWorkspace: (): Promise<SnapshotPayload> =>
    tauri() ? invoke<SnapshotPayload>("get_workspace") : previewBackend.getWorkspace(),
  saveSnapshotNow: (): Promise<SnapshotPayload> =>
    tauri() ? invoke<SnapshotPayload>("save_snapshot_now") : previewBackend.saveSnapshotNow(),
  setTheme: (theme: ThemeMode): Promise<SnapshotPayload> =>
    tauri() ? invoke<SnapshotPayload>("set_theme", { theme }) : previewBackend.setTheme(theme),
  updateProfileSettings: (userName: string, dailyTargetMinutes: number, streakDays: number) =>
    tauri()
      ? invoke<SnapshotPayload>("update_profile_settings", { userName, dailyTargetMinutes, streakDays })
      : previewBackend.updateProfileSettings(userName, dailyTargetMinutes, streakDays),
  updateStudyPreferences: (
    activeLayers: PlacementLayer[],
    studyMode: StudyMode,
    dailyTargetMinutes: number
  ) =>
    tauri()
      ? invoke<SnapshotPayload>("update_study_preferences", { activeLayers, studyMode, dailyTargetMinutes })
      : previewBackend.updateStudyPreferences(activeLayers, studyMode, dailyTargetMinutes),
  regenerateDailyPlan: () =>
    tauri() ? invoke<SnapshotPayload>("regenerate_daily_plan") : previewBackend.regenerateDailyPlan(),
  addCustomTask: (payload: {
    title: string;
    kind: StudyTaskKind;
    layer: PlacementLayer;
    durationMin: number;
    reason: string;
    targetView: string;
  }) =>
    tauri()
      ? invoke<SnapshotPayload>("add_custom_task", payload)
      : previewBackend.addCustomTask(payload),
  deleteTask: (taskId: string) =>
    tauri() ? invoke<SnapshotPayload>("delete_task", { taskId }) : previewBackend.deleteTask(taskId),
  toggleTaskComplete: (taskId: string) =>
    tauri()
      ? invoke<SnapshotPayload>("toggle_task_complete", { taskId })
      : previewBackend.toggleTaskComplete(taskId),
  reorderTask: (taskId: string, direction: "up" | "down") =>
    tauri()
      ? invoke<SnapshotPayload>("reorder_task", { taskId, direction })
      : previewBackend.reorderTask(taskId, direction),
  logAttempt: (payload: {
    problemId: string;
    durationMin: number;
    hintsUsed: number;
    confidence: number;
    source: AttemptSource;
    note: string;
    status: ProblemStatus;
  }) => (tauri() ? invoke<SnapshotPayload>("log_attempt", payload) : previewBackend.logAttempt(payload)),
  addProblem: (payload: {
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
  }) => (tauri() ? invoke<SnapshotPayload>("add_problem", payload) : previewBackend.addProblem(payload)),
  updateProblem: (payload: {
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
  }) =>
    tauri() ? invoke<SnapshotPayload>("update_problem", payload) : previewBackend.updateProblem(payload),
  deleteProblem: (problemId: string) =>
    tauri()
      ? invoke<SnapshotPayload>("delete_problem", { problemId })
      : previewBackend.deleteProblem(problemId),
  addRecallCard: (problemId: string, pattern: string, hints: string[], variationPrompt: string) =>
    tauri()
      ? invoke<SnapshotPayload>("add_recall_card", { problemId, pattern, hints, variationPrompt })
      : previewBackend.addRecallCard(problemId, pattern, hints, variationPrompt),
  deleteRecallCard: (cardId: string) =>
    tauri()
      ? invoke<SnapshotPayload>("delete_recall_card", { cardId })
      : previewBackend.deleteRecallCard(cardId),
  updateDsaNode: (nodeId: string, status: DsaNodeStatus, masteryPct: number) =>
    tauri()
      ? invoke<SnapshotPayload>("update_dsa_node", { nodeId, status, masteryPct })
      : previewBackend.updateDsaNode(nodeId, status, masteryPct),
  getRecallPreview: (cardId: string) =>
    tauri()
      ? invoke<IntervalPreview>("get_recall_preview", { cardId })
      : previewBackend.getRecallPreview(cardId),
  submitRecallReview: (cardId: string, rating: RecallRating, hintsUsed: number) =>
    tauri()
      ? invoke<SnapshotPayload>("submit_recall_review", { cardId, rating, hintsUsed })
      : previewBackend.submitRecallReview(cardId, rating, hintsUsed),
  runJavaCode: (code: string, stdinData: string): Promise<JavaRunResult> =>
    tauri()
      ? invoke<JavaRunResult>("run_java_code", { code, stdinData })
      : previewBackend.runJavaCode(code, stdinData),
  fetchLeetCodeProblem: (query: string, forceRefresh = false): Promise<LcProblemDetail> =>
    tauri()
      ? invoke<LcProblemDetail>("fetch_leetcode_problem", { query, forceRefresh })
      : Promise.reject(new Error("Live LeetCode fetch requires the desktop Tauri runtime.")),
  runLeetCodeJava: (
    code: string,
    metaData: string,
    testCases: string[],
    expectedOutputs: string[]
  ): Promise<LcRunResponse> =>
    tauri()
      ? invoke<LcRunResponse>("run_leetcode_java", { code, metaData, testCases, expectedOutputs })
      : Promise.reject(new Error("Local JDK 21 execution requires the desktop Tauri runtime.")),
  lcCatalogStats: (): Promise<LcCatalogStats> =>
    invoke<LcCatalogStats>("lc_catalog_stats"),
  lcCatalogList: (params: {
    q?: string;
    difficulty?: string;
    tag?: string;
    paid?: string;
    limit?: number;
    offset?: number;
  }): Promise<LcCatalogListResponse> =>
    invoke<LcCatalogListResponse>("lc_catalog_list", params),
  lcCatalogTags: (): Promise<LcCatalogTag[]> =>
    invoke<LcCatalogTag[]>("lc_catalog_tags"),
  lcCatalogNeighbor: (id: string, dir: "prev" | "next"): Promise<LcCatalogNeighbor> =>
    invoke<LcCatalogNeighbor>("lc_catalog_neighbor", { id, dir }),
  lcCatalogFetchProblemGz: (query: string): Promise<LcCloudProblemGz | null> =>
    invoke<LcCloudProblemGz | null>("lc_catalog_fetch_problem_gz", { query }),
  saveJavaSnippet: (id: string, code: string, stdin: string) =>
    tauri()
      ? invoke<SnapshotPayload>("save_java_snippet", { id, code, stdin })
      : previewBackend.saveJavaSnippet(id, code, stdin),
  addJavaSnippet: (title: string, category: string, code?: string, stdin?: string) =>
    tauri()
      ? invoke<SnapshotPayload>("add_java_snippet", { title, category, code, stdin })
      : previewBackend.addJavaSnippet(title, category),
  deleteJavaSnippet: (snippetId: string) =>
    tauri()
      ? invoke<SnapshotPayload>("delete_java_snippet", { snippetId })
      : previewBackend.deleteJavaSnippet(snippetId),
  updateCsModuleMastery: (moduleId: string, masteryPct: number) =>
    tauri()
      ? invoke<SnapshotPayload>("update_cs_module_mastery", { moduleId, masteryPct })
      : previewBackend.updateCsModuleMastery(moduleId, masteryPct),
  createResumeFolder: (name: string, parentId: string | null, color: string) =>
    tauri()
      ? invoke<SnapshotPayload>("create_resume_folder", { name, parentId, color })
      : previewBackend.createResumeFolder(name, parentId, color),
  deleteResumeFolder: (folderId: string) =>
    tauri()
      ? invoke<SnapshotPayload>("delete_resume_folder", { folderId })
      : previewBackend.deleteResumeFolder(folderId),
  importResumeFile: (
    sourcePath: string,
    folderId: string,
    targetRole: string,
    tags?: string[]
  ): Promise<ImportResumePayload> =>
    tauri()
      ? invoke<ImportResumePayload>("import_resume_file", { sourcePath, folderId, targetRole, tags })
      : previewBackend.importResumeFile(sourcePath, folderId, targetRole, tags),
  importResumeBytes: async (file: File, folderId: string, targetRole: string, tags?: string[]) => {
    if (file.size > 25 * 1024 * 1024) throw new Error("File exceeds 25 MiB.");
    const content = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(",", 2)[1] ?? "");
      reader.onerror = () => reject(reader.error ?? new Error("Unable to read the resume."));
      reader.readAsDataURL(file);
    });
    return invoke<ImportResumePayload>("import_resume_bytes", { name: file.name, content, folderId, targetRole, tags });
  },
  updateResumeDoc: (
    docId: string,
    folderId: string,
    targetRole: string,
    tags: string[],
    versionNote?: string
  ) =>
    tauri()
      ? invoke<SnapshotPayload>("update_resume_doc", { docId, folderId, targetRole, tags, versionNote })
      : previewBackend.updateResumeDoc(docId, folderId, targetRole, tags, versionNote),
  deleteResumeDoc: (docId: string) =>
    tauri()
      ? invoke<SnapshotPayload>("delete_resume_doc", { docId })
      : previewBackend.deleteResumeDoc(docId),
  readResumePreviewBase64: (docId: string) =>
    tauri()
      ? invoke<string>("read_resume_preview_base64", { docId })
      : Promise.reject(new Error("PDF preview unavailable in browser preview mode")),
  readResumeTextPreview: (docId: string) =>
    tauri()
      ? invoke<string>("read_resume_text_preview", { docId })
      : Promise.reject(new Error("No local file in browser preview mode")),
  toggleResumeFlag: (docId: string, flag: "default" | "favorite" | "archive") =>
    tauri()
      ? invoke<SnapshotPayload>("toggle_resume_flag", { docId, flag })
      : previewBackend.toggleResumeFlag(docId, flag),
  moveApplicationStage: (appId: string, stage: ApplicationStage) =>
    tauri()
      ? invoke<SnapshotPayload>("move_application_stage", { appId, stage })
      : previewBackend.moveApplicationStage(appId, stage),
  toggleAppChecklist: (appId: string, itemId: string) =>
    tauri()
      ? invoke<SnapshotPayload>("toggle_app_checklist", { appId, itemId })
      : previewBackend.toggleAppChecklist(appId, itemId),
  addAppChecklist: (appId: string, label: string) =>
    tauri()
      ? invoke<SnapshotPayload>("add_app_checklist", { appId, label })
      : previewBackend.addAppChecklist(appId, label),
  deleteAppChecklist: (appId: string, itemId: string) =>
    tauri()
      ? invoke<SnapshotPayload>("delete_app_checklist", { appId, itemId })
      : previewBackend.deleteAppChecklist(appId, itemId),
  addApplication: (payload: {
    company: string;
    role: string;
    layer: PlacementLayer;
    ctcBand: string;
    channel: string;
    location?: string;
    deadline?: string;
  }) =>
    tauri()
      ? invoke<SnapshotPayload>("add_application", payload)
      : previewBackend.addApplication(payload),
  updateApplication: (payload: {
    appId: string;
    company: string;
    role: string;
    layer: PlacementLayer;
    stage: ApplicationStage;
    ctcBand: string;
    location: string;
    channel: string;
    deadline: string | null;
    resumeId: string | null;
    notes: string;
    focusTopics: string[];
  }) =>
    tauri()
      ? invoke<SnapshotPayload>("update_application", payload)
      : previewBackend.updateApplication(payload),
  deleteApplication: (appId: string) =>
    tauri()
      ? invoke<SnapshotPayload>("delete_application", { appId })
      : previewBackend.deleteApplication(appId),
  upsertNote: (payload: {
    id: string | null;
    title: string;
    category: string;
    content: string;
    tags: string[];
    linkedProblems?: string[];
    linkedCompanies?: string[];
  }) => (tauri() ? invoke<SnapshotPayload>("upsert_note", payload) : previewBackend.upsertNote(payload)),
  toggleNoteFavorite: (noteId: string) =>
    tauri()
      ? invoke<SnapshotPayload>("toggle_note_favorite", { noteId })
      : previewBackend.toggleNoteFavorite(noteId),
  deleteNote: (noteId: string) =>
    tauri() ? invoke<SnapshotPayload>("delete_note", { noteId }) : previewBackend.deleteNote(noteId),
  updateCloudUrl: (url: string) =>
    tauri() ? invoke<SnapshotPayload>("update_cloud_url", { url }) : previewBackend.updateCloudUrl(url),
  resetWorkspaceSeed: () =>
    tauri() ? invoke<SnapshotPayload>("reset_workspace_seed") : previewBackend.resetWorkspaceSeed(),
  exportSnapshotJson: () =>
    tauri() ? invoke<string>("export_snapshot_json") : previewBackend.exportSnapshotJson(),
  importSnapshotJson: (json: string) =>
    tauri() ? invoke<SnapshotPayload>("import_snapshot_json", { json }) : previewBackend.importSnapshotJson(json),
};

export function cn(...classes: (string | false | null | undefined)[]): string {
  return classes.filter(Boolean).join(" ");
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
