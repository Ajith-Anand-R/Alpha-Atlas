import { invoke } from "@tauri-apps/api/core";
import type {
  ApplicationStage,
  AttemptSource,
  Difficulty,
  IntervalPreview,
  JavaRunResult,
  PlacementLayer,
  ProblemStatus,
  RecallRating,
  SnapshotPayload,
  StudyMode,
  ThemeMode,
} from "../types";

export const api = {
  getWorkspace: () => invoke<SnapshotPayload>("get_workspace"),
  setTheme: (theme: ThemeMode) => invoke<SnapshotPayload>("set_theme", { theme }),
  updateStudyPreferences: (
    activeLayers: PlacementLayer[],
    studyMode: StudyMode,
    dailyTargetMinutes: number
  ) =>
    invoke<SnapshotPayload>("update_study_preferences", {
      activeLayers,
      studyMode,
      dailyTargetMinutes,
    }),
  toggleTaskComplete: (taskId: string) =>
    invoke<SnapshotPayload>("toggle_task_complete", { taskId }),
  reorderTask: (taskId: string, direction: "up" | "down") =>
    invoke<SnapshotPayload>("reorder_task", { taskId, direction }),
  logAttempt: (payload: {
    problemId: string;
    durationMin: number;
    hintsUsed: number;
    confidence: number;
    source: AttemptSource;
    note: string;
    status: ProblemStatus;
  }) => invoke<SnapshotPayload>("log_attempt", payload),
  addProblem: (payload: {
    leetcodeNum: number;
    title: string;
    difficulty: Difficulty;
    layers: PlacementLayer[];
    topics: string[];
    url: string;
  }) => invoke<SnapshotPayload>("add_problem", payload),
  getRecallPreview: (cardId: string) =>
    invoke<IntervalPreview>("get_recall_preview", { cardId }),
  submitRecallReview: (cardId: string, rating: RecallRating, hintsUsed: number) =>
    invoke<SnapshotPayload>("submit_recall_review", { cardId, rating, hintsUsed }),
  runJavaCode: (code: string, stdinData: string) =>
    invoke<JavaRunResult>("run_java_code", { code, stdinData }),
  saveJavaSnippet: (id: string, code: string, stdin: string) =>
    invoke<SnapshotPayload>("save_java_snippet", { id, code, stdin }),
  importResumeFile: (sourcePath: string, folderId: string, targetRole: string) =>
    invoke<SnapshotPayload>("import_resume_file", { sourcePath, folderId, targetRole }),
  readResumePreviewBase64: (docId: string) =>
    invoke<string>("read_resume_preview_base64", { docId }),
  toggleResumeFlag: (docId: string, flag: "default" | "favorite" | "archive") =>
    invoke<SnapshotPayload>("toggle_resume_flag", { docId, flag }),
  moveApplicationStage: (appId: string, stage: ApplicationStage) =>
    invoke<SnapshotPayload>("move_application_stage", { appId, stage }),
  toggleAppChecklist: (appId: string, itemId: string) =>
    invoke<SnapshotPayload>("toggle_app_checklist", { appId, itemId }),
  addApplication: (payload: {
    company: string;
    role: string;
    layer: PlacementLayer;
    ctcBand: string;
    channel: string;
  }) => invoke<SnapshotPayload>("add_application", payload),
  upsertNote: (payload: {
    id: string | null;
    title: string;
    category: string;
    content: string;
    tags: string[];
  }) => invoke<SnapshotPayload>("upsert_note", payload),
  updateCloudUrl: (url: string) => invoke<SnapshotPayload>("update_cloud_url", { url }),
  resetWorkspaceSeed: () => invoke<SnapshotPayload>("reset_workspace_seed"),
  exportSnapshotJson: () => invoke<string>("export_snapshot_json"),
};

export function cn(...classes: (string | false | null | undefined)[]): string {
  return classes.filter(Boolean).join(" ");
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}
