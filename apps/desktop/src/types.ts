export type PlacementLayer = "service_mnc" | "core_sde" | "product_sde";
export type StudyMode = "normal" | "busy" | "revision" | "interview" | "weekend" | "custom";
export type Difficulty = "easy" | "medium" | "hard";
export type ProblemStatus = "todo" | "attempted" | "solved" | "review";
export type AttemptSource = "independent" | "assisted" | "imported";
export type RecallRating = "again" | "hard" | "good" | "easy";
export type DsaNodeStatus = "locked" | "ready" | "in_progress" | "mastered";
export type ApplicationStage = "saved" | "applied" | "assessment" | "interview" | "offer" | "rejected";
export type ThemeMode = "dark" | "light";
export type StudyTaskKind = "recall" | "practice" | "fundamentals" | "placement";
export type PlatformKind = "desktop" | "mobile";

export type ViewId =
  | "today"
  | "problems"
  | "workout"
  | "roadmap"
  | "recall"
  | "java"
  | "resumes"
  | "board"
  | "notes"
  | "analytics"
  | "settings";

export interface FocusTarget {
  view: ViewId;
  entityId?: string;
  action?: "new" | "log";
  nonce: number;
}

export interface ToastItem {
  id: string;
  message: string;
  kind: "info" | "success" | "warning" | "error";
}

export interface AttemptLog {
  id: string;
  problem_id: string;
  timestamp: string;
  duration_min: number;
  hints_used: number;
  confidence: number;
  source: AttemptSource;
  note: string;
}

export interface Problem {
  id: string;
  leetcode_num: number;
  title: string;
  url: string;
  difficulty: Difficulty;
  layers: PlacementLayer[];
  topics: string[];
  companies: string[];
  status: ProblemStatus;
  time_complexity: string;
  space_complexity: string;
  attempts: number;
  independent_solves: number;
  assisted_solves: number;
  avg_minutes: number;
  hints_used: number;
  confidence: number;
  first_solved_at: string | null;
  last_solved_at: string | null;
  mistakes: string;
  java_solution: string;
  prompt_summary: string;
}

export interface RecallCard {
  id: string;
  problem_id: string;
  title: string;
  pattern: string;
  difficulty: Difficulty;
  layers: PlacementLayer[];
  fsrs_difficulty: number;
  stability_days: number;
  retrievability: number;
  elapsed_days: number;
  interval_days: number;
  due_date: string;
  overdue_days: number;
  reps: number;
  lapses: number;
  mastery_score: number;
  hints: string[];
  variation_prompt: string;
}

export interface IntervalPreview {
  again_days: number;
  hard_days: number;
  good_days: number;
  easy_days: number;
}

export interface DsaNode {
  id: string;
  title: string;
  subtitle: string;
  prerequisites: string[];
  layers: PlacementLayer[];
  status: DsaNodeStatus;
  mastery_pct: number;
  pos_x: number;
  pos_y: number;
  theory: string;
  java_template: string;
  common_mistakes: string[];
  problem_ids: string[];
}

export interface JavaSnippet {
  id: string;
  title: string;
  category: string;
  code: string;
  stdin: string;
  expected_hint: string;
}

export interface CsModule {
  id: string;
  title: string;
  layers: PlacementLayer[];
  mastery_pct: number;
  key_points: string[];
  flashcards: [string, string][];
}

export interface ResumeFolder {
  id: string;
  name: string;
  parent_id: string | null;
  color: string;
}

export interface ResumeVersion {
  version: string;
  updated_at: string;
  blake3_hash: string;
  size_bytes: number;
  note: string;
}

export interface ResumeDocument {
  id: string;
  folder_id: string;
  name: string;
  ext: string;
  blake3_hash: string;
  size_bytes: number;
  local_path: string | null;
  is_imported: boolean;
  is_default: boolean;
  favorite: boolean;
  archived: boolean;
  tags: string[];
  target_role: string;
  updated_at: string;
  versions: ResumeVersion[];
}

export interface ChecklistItem {
  id: string;
  label: string;
  done: boolean;
}

export interface Application {
  id: string;
  company: string;
  role: string;
  layer: PlacementLayer;
  stage: ApplicationStage;
  ctc_band: string;
  location: string;
  channel: string;
  deadline: string | null;
  resume_id: string | null;
  checklist: ChecklistItem[];
  notes: string;
  focus_topics: string[];
}

export interface NoteItem {
  id: string;
  title: string;
  category: string;
  content: string;
  tags: string[];
  favorite: boolean;
  linked_problems: string[];
  linked_topics: string[];
  linked_companies: string[];
  updated_at: string;
}

export interface StudyTask {
  id: string;
  title: string;
  kind: StudyTaskKind;
  layer: PlacementLayer;
  duration_min: number;
  reason: string;
  target_view: ViewId;
  completed: boolean;
  order: number;
}

export interface UserSettings {
  user_name: string;
  theme: ThemeMode;
  active_layers: PlacementLayer[];
  study_mode: StudyMode;
  daily_target_minutes: number;
  streak_days: number;
  alpha_cloud_url: string;
  device_id: string;
  last_snapshot_at: string;
}

export interface LayerReadiness {
  layer: PlacementLayer;
  overall_score: number;
  problem_coverage: number;
  independence_score: number;
  retention_score: number;
  fundamentals_score: number;
  solved_count: number;
  total_count: number;
}

export interface WeeklyPoint {
  day: string;
  minutes: number;
  items: number;
}

export interface AnalyticsSummary {
  layer_readiness: LayerReadiness[];
  unique_solved: number;
  total_problems: number;
  independent_solves: number;
  assisted_solves: number;
  avg_retention_pct: number;
  overdue_cards: number;
  weekly_activity: WeeklyPoint[];
  active_applications: number;
}

export interface WorkspaceState {
  settings: UserSettings;
  problems: Problem[];
  attempts: AttemptLog[];
  recall_cards: RecallCard[];
  dsa_nodes: DsaNode[];
  java_snippets: JavaSnippet[];
  cs_modules: CsModule[];
  resume_folders: ResumeFolder[];
  resume_docs: ResumeDocument[];
  applications: Application[];
  notes: NoteItem[];
  daily_plan: StudyTask[];
  weekly_activity: WeeklyPoint[];
}

export interface JdkStatus {
  available: boolean;
  version: string;
  javac_path: string;
  java_path: string;
  timeout_secs: number;
  max_heap: string;
  output_cap_kb: number;
}

export interface JavaRunResult {
  success: boolean;
  stage: string;
  stdout: string;
  stderr: string;
  exit_code: number | null;
  duration_ms: number;
  timed_out: boolean;
}

export interface LcMetaParam {
  name: string;
  type: string;
}

export interface LcProblemDetail {
  question_id: string;
  question_frontend_id: string;
  title: string;
  title_slug: string;
  difficulty: string;
  is_paid_only: boolean;
  likes: number;
  dislikes: number;
  ac_rate: string;
  total_accepted: string;
  total_submission: string;
  topic_tags: string[];
  hints: string[];
  content_html: string;
  java_code: string;
  sample_testcase: string;
  example_testcases: string[];
  expected_outputs: string[];
  meta_data: string;
  method_name: string;
  params: LcMetaParam[];
  return_type: string;
  output_param_index: number | null;
  from_cache: boolean;
}

export interface LcCaseResult {
  index: number;
  input: string;
  expected: string;
  output: string;
  stdout: string;
  error: string;
  passed: boolean | null;
  runtime_ms: number;
}

export interface LcRunResponse {
  status: string;
  success: boolean;
  compile_error: string;
  total_runtime_ms: number;
  passed_count: number;
  total_count: number;
  cases: LcCaseResult[];
  jdk_version: string;
}

export interface LcCatalogStats {
  available: boolean;
  total: number;
  free_count: number;
  paid_count: number;
  updated_at: number;
  raw_bytes: number;
  compressed_bytes: number;
  db_bytes: number;
  archive_gz_bytes: number;
  compression: string;
}

export interface LcCatalogItem {
  frontend_id: string;
  title_slug: string;
  title: string;
  difficulty: string;
  is_paid_only: boolean;
  topic_tags: string[];
  ac_rate: string;
  likes: number;
  dislikes: number;
  has_content: boolean;
}

export interface LcCatalogListResponse {
  total: number;
  offset: number;
  limit: number;
  items: LcCatalogItem[];
}

export interface LcCatalogTag {
  name: string;
  count: number;
}

export interface LcCatalogNeighbor {
  frontend_id: string;
  title: string;
  difficulty: string;
}

export interface LcCloudProblemGz {
  frontend_id: string;
  gzip_b64: string;
}

export interface SnapshotPayload {
  state: WorkspaceState;
  analytics: AnalyticsSummary;
  snapshot_path: string;
  jdk: JdkStatus;
  platform: PlatformKind;
}

export interface ImportResumePayload {
  payload: SnapshotPayload;
  duplicate_hash: boolean;
  imported_id: string;
}

export const LAYER_META: Record<
  PlacementLayer,
  { short: string; label: string; desc: string; badgeClass: string }
> = {
  service_mnc: {
    short: "L1",
    label: "Service & MNC",
    desc: "TCS Digital/Prime, Infosys SP, Cognizant, Accenture",
    badgeClass: "border-[var(--border-default)] text-[var(--text-secondary)]",
  },
  core_sde: {
    short: "L2",
    label: "Core SDE / Java",
    desc: "Zoho, Freshworks, Backend Java & Startups",
    badgeClass: "border-[var(--accent-border)] text-[var(--accent)]",
  },
  product_sde: {
    short: "L3",
    label: "Product SDE-1",
    desc: "Amazon, Atlassian, Razorpay, Swiggy",
    badgeClass: "border-[var(--border-strong)] text-[var(--text-primary)]",
  },
};

export const STUDY_MODES: { id: StudyMode; label: string; mins: number }[] = [
  { id: "normal", label: "Normal", mins: 180 },
  { id: "busy", label: "Busy", mins: 60 },
  { id: "revision", label: "Revision", mins: 120 },
  { id: "interview", label: "Interview", mins: 150 },
  { id: "weekend", label: "Weekend", mins: 300 },
  { id: "custom", label: "Custom", mins: 120 },
];
