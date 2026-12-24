//! Shared domain models for Alpha Atlas.

use serde::{Deserialize, Serialize};

/// Composable placement preparation layer.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum PlacementLayer {
    /// Layer 1: Service & MNC drives (TCS Digital/Prime, Infosys SP, Cognizant, Accenture).
    ServiceMnc,
    /// Layer 2: Core SDE / Java Backend & startup roles (Zoho, Freshworks, FinTech).
    CoreSde,
    /// Layer 3: High-bar Product SDE-1 roles (Amazon, Atlassian, Swiggy, Razorpay).
    ProductSde,
}

impl PlacementLayer {
    /// Returns the short badge label for the layer.
    pub const fn short_label(self) -> &'static str {
        match self {
            Self::ServiceMnc => "L1",
            Self::CoreSde => "L2",
            Self::ProductSde => "L3",
        }
    }

    /// Returns all placement layers in ascending order.
    pub const fn all() -> [Self; 3] {
        [Self::ServiceMnc, Self::CoreSde, Self::ProductSde]
    }
}

/// Daily study workload mode.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum StudyMode {
    /// Standard balanced prep day (180 min).
    Normal,
    /// Exam / busy college day (60 min).
    Busy,
    /// Revision & overdue recall focus (120 min).
    Revision,
    /// Upcoming interview sprint (150 min).
    Interview,
    /// Deep weekend block (300 min).
    Weekend,
    /// User-defined target minutes.
    Custom,
}

impl StudyMode {
    /// Default target study minutes for this mode.
    pub const fn default_minutes(self) -> u32 {
        match self {
            Self::Normal => 180,
            Self::Busy => 60,
            Self::Revision | Self::Custom => 120,
            Self::Interview => 150,
            Self::Weekend => 300,
        }
    }
}

/// Problem difficulty tier.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Difficulty {
    /// Easy problem.
    Easy,
    /// Medium problem.
    Medium,
    /// Hard problem.
    Hard,
}

/// Solving status for a LeetCode problem.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ProblemStatus {
    /// Not started yet.
    Todo,
    /// Attempted but not cleanly solved.
    Attempted,
    /// Solved at least once.
    Solved,
    /// Flagged for targeted review.
    Review,
}

/// Provenance of a logged attempt.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum AttemptSource {
    /// Solved independently without viewing editorial.
    Independent,
    /// Solved using hints or editorial assistance.
    Assisted,
    /// Historical solve imported from CSV/GitHub/LeetCode.
    Imported,
}

/// Append-only attempt log entry.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AttemptLog {
    /// Unique attempt ID.
    pub id: String,
    /// Problem ID this attempt belongs to.
    pub problem_id: String,
    /// ISO date/timestamp of the attempt.
    pub timestamp: String,
    /// Duration spent in minutes.
    pub duration_min: u32,
    /// Number of hints used.
    pub hints_used: u32,
    /// Confidence score (1-5).
    pub confidence: u8,
    /// Provenance (independent vs assisted vs imported).
    pub source: AttemptSource,
    /// Mistake or takeaway note.
    pub note: String,
}

/// Tracked LeetCode / DSA problem.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Problem {
    /// Unique internal ID.
    pub id: String,
    /// LeetCode number.
    pub leetcode_num: u32,
    /// Problem title.
    pub title: String,
    /// External URL.
    pub url: String,
    /// Difficulty tier.
    pub difficulty: Difficulty,
    /// Preparation layers this problem belongs to.
    pub layers: Vec<PlacementLayer>,
    /// Topics / patterns (e.g., "Sliding Window", "Hash Map").
    pub topics: Vec<String>,
    /// Companies frequently asking this problem.
    pub companies: Vec<String>,
    /// Current status.
    pub status: ProblemStatus,
    /// Time complexity summary.
    pub time_complexity: String,
    /// Space complexity summary.
    pub space_complexity: String,
    /// Total logged attempts.
    pub attempts: u32,
    /// Number of independent solves.
    pub independent_solves: u32,
    /// Number of assisted solves.
    pub assisted_solves: u32,
    /// Average solve duration in minutes.
    pub avg_minutes: u32,
    /// Total hints used across attempts.
    pub hints_used: u32,
    /// Current confidence rating (1-5).
    pub confidence: u8,
    /// First solve date (YYYY-MM-DD).
    pub first_solved_at: Option<String>,
    /// Last solve date (YYYY-MM-DD).
    pub last_solved_at: Option<String>,
    /// Recorded mistake summary.
    pub mistakes: String,
    /// Reference Java solution / draft.
    pub java_solution: String,
    /// Optional concise problem prompt for hidden-solution recall.
    pub prompt_summary: String,
}

/// User rating during an adaptive recall session.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum RecallRating {
    /// Failed recall; reset interval.
    Again,
    /// Recalled with significant effort or hints.
    Hard,
    /// Recalled cleanly after expected effort.
    Good,
    /// Instant, effortless independent recall.
    Easy,
}

/// Coding-adapted FSRS-style spaced-repetition state.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RecallCard {
    /// Unique card ID.
    pub id: String,
    /// Associated problem ID.
    pub problem_id: String,
    /// Card display title.
    pub title: String,
    /// Primary pattern label.
    pub pattern: String,
    /// Difficulty tier of the underlying problem.
    pub difficulty: Difficulty,
    /// Associated placement layers.
    pub layers: Vec<PlacementLayer>,
    /// FSRS difficulty (1.0 - 10.0).
    pub fsrs_difficulty: f64,
    /// FSRS memory stability in days.
    pub stability_days: f64,
    /// Estimated retrievability (0.0 - 1.0).
    pub retrievability: f64,
    /// Days elapsed since last review.
    pub elapsed_days: u32,
    /// Current scheduled interval in days.
    pub interval_days: u32,
    /// Due date (YYYY-MM-DD).
    pub due_date: String,
    /// Negative means upcoming, positive means overdue.
    pub overdue_days: i32,
    /// Total reviews completed.
    pub reps: u32,
    /// Total lapses (`Again` ratings).
    pub lapses: u32,
    /// Independent mastery score (0-100), separate from retention.
    pub mastery_score: u8,
    /// Progressive hints (Hint 1, Hint 2, Approach).
    pub hints: Vec<String>,
    /// Unfamiliar variation prompt to prevent rote memorization.
    pub variation_prompt: String,
}

/// Previewed next intervals for each FSRS rating button.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct IntervalPreview {
    /// Days until next review for `Again`.
    pub again_days: u32,
    /// Days until next review for `Hard`.
    pub hard_days: u32,
    /// Days until next review for `Good`.
    pub good_days: u32,
    /// Days until next review for `Easy`.
    pub easy_days: u32,
}

/// Mastery state of a DSA Roadmap DAG node.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum DsaNodeStatus {
    /// Prerequisites incomplete.
    Locked,
    /// Ready to start.
    Ready,
    /// Actively studying.
    InProgress,
    /// Core patterns mastered.
    Mastered,
}

/// Topic node in the dependency-based DSA Roadmap.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DsaNode {
    /// Unique node slug ID.
    pub id: String,
    /// Display title.
    pub title: String,
    /// Short subtitle / pattern focus.
    pub subtitle: String,
    /// Prerequisite node IDs.
    pub prerequisites: Vec<String>,
    /// Layer relevance.
    pub layers: Vec<PlacementLayer>,
    /// Mastery status.
    pub status: DsaNodeStatus,
    /// Progress percentage (0-100).
    pub mastery_pct: u8,
    /// Graph X coordinate for initial layout.
    pub pos_x: f32,
    /// Graph Y coordinate for initial layout.
    pub pos_y: f32,
    /// Concise theory summary.
    pub theory: String,
    /// Reference Java pattern template.
    pub java_template: String,
    /// Common pitfalls and mistakes.
    pub common_mistakes: Vec<String>,
    /// Linked curated problem IDs.
    pub problem_ids: Vec<String>,
}

/// Java coding snippet / exercise in the Workspace.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct JavaSnippet {
    /// Unique snippet ID.
    pub id: String,
    /// Title.
    pub title: String,
    /// Category tag (e.g., "DSA Pattern", "Collections", "Concurrency").
    pub category: String,
    /// Java source code.
    pub code: String,
    /// Default custom stdin.
    pub stdin: String,
    /// Expected output hint.
    pub expected_hint: String,
}

/// Java / CS fundamentals revision module.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CsModule {
    /// Unique module ID.
    pub id: String,
    /// Module title (e.g., "JVM & Memory Model").
    pub title: String,
    /// Placement layers where this module matters most.
    pub layers: Vec<PlacementLayer>,
    /// Mastery percentage (0-100).
    pub mastery_pct: u8,
    /// Key bullet notes.
    pub key_points: Vec<String>,
    /// Rapid interview Q&A pairs `(question, answer)`.
    pub flashcards: Vec<(String, String)>,
}

/// Nested folder in the Resume & Document Vault.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ResumeFolder {
    /// Unique folder ID.
    pub id: String,
    /// Folder display name.
    pub name: String,
    /// Optional parent folder ID for unlimited nesting.
    pub parent_id: Option<String>,
    /// Accent color key.
    pub color: String,
}

/// Version history entry for a resume document.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ResumeVersion {
    /// Version label (e.g., "v2.4").
    pub version: String,
    /// ISO date string.
    pub updated_at: String,
    /// BLAKE3 hex digest.
    pub blake3_hash: String,
    /// File size in bytes.
    pub size_bytes: u64,
    /// Change summary.
    pub note: String,
}

/// Document stored in the Resume & Document Vault.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ResumeDocument {
    /// Unique document ID.
    pub id: String,
    /// Parent folder ID.
    pub folder_id: String,
    /// Filename / display title.
    pub name: String,
    /// File extension (`pdf`, `docx`, `md`, `txt`).
    pub ext: String,
    /// BLAKE3 content hash hex.
    pub blake3_hash: String,
    /// File size in bytes.
    pub size_bytes: u64,
    /// Local managed file path (present for real imported files).
    pub local_path: Option<String>,
    /// Whether this document is a real imported file vs seeded preview.
    pub is_imported: bool,
    /// Whether this is the default resume for its folder category.
    pub is_default: bool,
    /// Favorite toggle.
    pub favorite: bool,
    /// Soft-delete archive flag.
    pub archived: bool,
    /// Category/search tags.
    pub tags: Vec<String>,
    /// Target role label.
    pub target_role: String,
    /// Last updated ISO date.
    pub updated_at: String,
    /// Version history.
    pub versions: Vec<ResumeVersion>,
}

/// Placement application pipeline stage.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ApplicationStage {
    /// Bookmarked role.
    Saved,
    /// Application submitted.
    Applied,
    /// Online assessment scheduled/pending.
    Assessment,
    /// Technical/HR interview stage.
    Interview,
    /// Offer received.
    Offer,
    /// Rejected or closed.
    Rejected,
}

/// Preparation checklist item on a placement application.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChecklistItem {
    /// Item ID.
    pub id: String,
    /// Label.
    pub label: String,
    /// Completion flag.
    pub done: bool,
}

/// Placement company application record.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Application {
    /// Unique application ID.
    pub id: String,
    /// Company name.
    pub company: String,
    /// Role title.
    pub role: String,
    /// Placement layer.
    pub layer: PlacementLayer,
    /// Current pipeline stage.
    pub stage: ApplicationStage,
    /// Compensation range display string.
    pub ctc_band: String,
    /// Work location / mode.
    pub location: String,
    /// Application source (On-Campus, Off-Campus, Referral).
    pub channel: String,
    /// Next deadline or interview date (YYYY-MM-DD).
    pub deadline: Option<String>,
    /// Linked resume document ID.
    pub resume_id: Option<String>,
    /// Preparation checklist.
    pub checklist: Vec<ChecklistItem>,
    /// Dated preparation notes / source info.
    pub notes: String,
    /// Focus topics for this company.
    pub focus_topics: Vec<String>,
}

/// Knowledge & Notes Vault Markdown entry.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NoteItem {
    /// Unique note ID.
    pub id: String,
    /// Note title.
    pub title: String,
    /// Category (`Pattern`, `Mistake`, `Java`, `Interview`, `Cheat Sheet`, `Project`).
    pub category: String,
    /// Markdown content.
    pub content: String,
    /// Tags.
    pub tags: Vec<String>,
    /// Favorite flag.
    pub favorite: bool,
    /// Linked problem IDs / names.
    pub linked_problems: Vec<String>,
    /// Linked topic IDs.
    pub linked_topics: Vec<String>,
    /// Linked company names.
    pub linked_companies: Vec<String>,
    /// Last updated ISO date.
    pub updated_at: String,
}

/// Type of task in the daily study plan.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum StudyTaskKind {
    /// Spaced-repetition recall session.
    Recall,
    /// New problem practice.
    Practice,
    /// Java / CS fundamentals revision.
    Fundamentals,
    /// Resume / interview / application action.
    Placement,
}

/// Explainable task in the daily study plan.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StudyTask {
    /// Unique task ID.
    pub id: String,
    /// Display title.
    pub title: String,
    /// Task category.
    pub kind: StudyTaskKind,
    /// Associated placement layer.
    pub layer: PlacementLayer,
    /// Estimated minutes.
    pub duration_min: u32,
    /// Human-readable rationale for why the planner selected it.
    pub reason: String,
    /// Optional target view to navigate to.
    pub target_view: String,
    /// Completion flag.
    pub completed: bool,
    /// Priority rank (lower = higher priority).
    pub order: u32,
}

/// Theme polarity preference.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ThemeMode {
    /// Dark Glass Bento (default).
    Dark,
    /// Light Frosted Glass Bento.
    Light,
}

/// User configuration and sync preview settings.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UserSettings {
    /// Display name for greeting.
    pub user_name: String,
    /// Theme polarity.
    pub theme: ThemeMode,
    /// Currently active preparation layers.
    pub active_layers: Vec<PlacementLayer>,
    /// Default daily study mode.
    pub study_mode: StudyMode,
    /// Daily target study minutes.
    pub daily_target_minutes: u32,
    /// Current daily streak count.
    pub streak_days: u32,
    /// Alpha Cloud base URL placeholder (Phase 3).
    pub alpha_cloud_url: String,
    /// Local device identifier.
    pub device_id: String,
    /// Last JSON snapshot timestamp.
    pub last_snapshot_at: String,
}

/// Readiness breakdown for a single placement layer.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LayerReadiness {
    /// Layer evaluated.
    pub layer: PlacementLayer,
    /// Overall transparent score (0-100).
    pub overall_score: u8,
    /// Problem coverage score (0-100).
    pub problem_coverage: u8,
    /// Independent solve quality score (0-100).
    pub independence_score: u8,
    /// Recall retention score (0-100).
    pub retention_score: u8,
    /// Java & CS fundamentals score (0-100).
    pub fundamentals_score: u8,
    /// Count of solved problems in this layer.
    pub solved_count: usize,
    /// Count of total problems in this layer.
    pub total_count: usize,
}

/// Weekly study consistency data point.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WeeklyPoint {
    /// Day label (Mon..Sun).
    pub day: String,
    /// Study minutes logged.
    pub minutes: u32,
    /// Problems solved / reviewed.
    pub items: u32,
}

/// Complete analytics snapshot computed in Rust.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AnalyticsSummary {
    /// Layer-by-layer transparent readiness metrics.
    pub layer_readiness: Vec<LayerReadiness>,
    /// Unique problems solved.
    pub unique_solved: usize,
    /// Total problems tracked.
    pub total_problems: usize,
    /// Total independent solves.
    pub independent_solves: u32,
    /// Total assisted solves.
    pub assisted_solves: u32,
    /// Average recall retrievability percentage (0-100).
    pub avg_retention_pct: u8,
    /// Overdue recall card count.
    pub overdue_cards: usize,
    /// Weekly study series.
    pub weekly_activity: Vec<WeeklyPoint>,
    /// Active applications count.
    pub active_applications: usize,
}

/// Root serializable workspace state (Phase 1 snapshot + seed).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WorkspaceState {
    /// User preferences & device metadata.
    pub settings: UserSettings,
    /// LeetCode problem catalogue.
    pub problems: Vec<Problem>,
    /// Append-only attempt history.
    pub attempts: Vec<AttemptLog>,
    /// Adaptive recall queue.
    pub recall_cards: Vec<RecallCard>,
    /// DSA Roadmap DAG nodes.
    pub dsa_nodes: Vec<DsaNode>,
    /// Java workspace snippets.
    pub java_snippets: Vec<JavaSnippet>,
    /// Java & CS fundamentals modules.
    pub cs_modules: Vec<CsModule>,
    /// Resume Vault folders.
    pub resume_folders: Vec<ResumeFolder>,
    /// Resume Vault documents.
    pub resume_docs: Vec<ResumeDocument>,
    /// Placement applications.
    pub applications: Vec<Application>,
    /// Knowledge & Notes Vault.
    pub notes: Vec<NoteItem>,
    /// Current day's study plan.
    pub daily_plan: Vec<StudyTask>,
    /// Weekly study minutes seed/log.
    pub weekly_activity: Vec<WeeklyPoint>,
}
