# Alpha Atlas — System Architecture (`ARCHITECTURE.md`)

**Updated:** 2026-12-24  
**Scope:** Workspace layout, Phase 1 Desktop runtime architecture, and Phase 2–4 local-first Alpha Cloud sync topology.

---

## 1. Repository & Workspace Topology

```text
Alpha Atlas/
├── Cargo.toml                  # Shared Rust workspace (unsafe_code = "forbid", clippy::pedantic)
├── rust-toolchain.toml         # Pinned stable-x86_64-pc-windows-msvc + 5 targets
├── crates/
│   ├── alpha-atlas-core/          # Pure Rust domain models, layers, planner, FSRS recall, DSA graph, seed data
│   ├── alpha-atlas-db/            # (Phase 2) SQLite WAL (or validated Turso), migrations, FTS5, backups, outbox
│   ├── alpha-atlas-sync/          # (Phase 3) Durable outbox sync engine, conflict resolution, Alpha Cloud client
│   └── alpha-atlas-cloud-api/     # (Phase 3) Isolated Axum /api/lc/v1/* router mountable inside Alpha Cloud
├── apps/
│   ├── desktop/                # Phase 1: Tauri 2 + Vite + React 19 + TypeScript (Glass Bento Desktop)
│   │   ├── src/                # React views, Glass Bento design system, CodeMirror 6, React Flow, Recharts
│   │   └── src-tauri/          # Tauri 2 Rust host: AppState, IPC commands, JSON snapshot, BLAKE3, JDK 21 runner
│   └── android/                # (Phase 4) Mobile shell sharing crates/*
├── docs/                       # Product, tech stack, architecture, UI spec, ADRs, roadmap
└── scripts/                    # PowerShell environment setup & doctor scripts
```

---

## 2. Phase 1 Desktop Data Flow

```text
┌─────────────────────────────────────────────────────────────────────────┐
│ React 19 + TypeScript UI (WebView2 — Frameless Glass Bento Shell)      │
│  Today | Problems | Roadmap | Recall | Java | Resumes | Board | Notes  │
│  Analytics | Settings  +  Ctrl+K Command Palette  +  Theme Context     │
└───────────────────────────────┬─────────────────────────────────────────┘
                                │ Typed Tauri IPC (invoke / serde JSON)
┌───────────────────────────────▼─────────────────────────────────────────┐
│ Tauri 2 Rust Host (apps/desktop/src-tauri)                             │
│  • AppState (RwLock<WorkspaceState>) initialized from JSON snapshot    │
│    or alpha-atlas-core::seed::create_default_state()                      │
│  • Commands: snapshot, planning, attempts, recall rating, notes CRUD,  │
│    kanban stage transitions, layer/mode settings, BLAKE3 file import,  │
│    local PDF base64/asset preview, sandboxed JDK 21 compile & execute  │
│  • Persists atomic JSON snapshot to OS app_data_dir on mutations       │
└───────────────────────────────┬─────────────────────────────────────────┘
                                │ Calls pure-Rust domain logic
┌───────────────────────────────▼─────────────────────────────────────────┐
│ crates/alpha-atlas-core                                                    │
│  • Domain models (Problem, Attempt, RecallCard, DsaNode, ResumeItem,   │
│    Application, Note, JavaSnippet, StudyTask, CompanyProfile, Layer)   │
│  • Deterministic daily planner (modes + weakness + recall + prereqs)   │
│  • Coding-adapted FSRS scheduler (D, S, R, next interval preview)      │
│  • Analytics & transparent layer-wise readiness calculator             │
└─────────────────────────────────────────────────────────────────────────┘
```

### Java Execution Sandbox (Windows Desktop Only)
- Invoked exclusively via a dedicated Tauri command `run_java_code`.
- Creates an isolated temp directory under `%TEMP%\alpha-atlas-java-<uuid>`.
- Validates public class name extraction (defaults to `Main`) and writes `<ClassName>.java`.
- Runs `javac` with compile timeout (`5s`).
- Runs `java -Xmx128m -cp <temp> <ClassName>` with piped stdin, `5s` execution timeout, `64 KB` stdout/stderr truncation, and forced process kill on timeout.
- Removes the temp directory unconditionally when finished (RAII guard).
- **Hard Rule:** Arbitrary Java code is **never** executed inside the Alpha Cloud Redmi A3x server process.

### Resume Vault Local Import & Hashing
- Uses native Tauri file dialog (`tauri-plugin-dialog`) to pick real local `.pdf`, `.docx`, `.md`, or `.txt` files.
- Rust reads the file within size limits, computes its **BLAKE3** content hash, detects duplicate hashes, stores a local copy inside `app_data_dir/resumes/<blake3_prefix>_<sanitized_name>`, and updates metadata + version history.
- PDFs can be previewed directly in the desktop Vault inspector via Tauri asset protocol / safe byte data URL.

---

## 3. Target Alpha Cloud Integration Architecture (Phase 3)

Existing **Alpha Cloud** (`C:\Users\ajith\Desktop\Alpha Cloud`) remains isolated, safe, and resource-capped on the Redmi A3x (`~25 MiB` RSS baseline, media streaming & CCTV protected):

```text
  [Windows Desktop]                     [Android App (Phase 4)]
   Local DB (SQLite WAL)                 Local DB (SQLite WAL)
   Offline Doc Cache                     Offline Doc Cache
   Durable Outbox Queue                  Durable Outbox Queue
          │                                     │
          └──────────── HTTPS / LAN / ──────────┘
                   Tailscale WireGuard
                            ▼
 ┌─────────────────────────────────────────────────────────────────┐
 │ Alpha Cloud (Redmi A3x, existing pure-Rust Axum server)         │
 │  • Existing routes untouched: Drive, Media, Photos, WebDAV,     │
 │    WhatsApp Vault, Alpha Cam CCTV, Auth, TOTP, Backups          │
 │  • NEW isolated module: /api/lc/v1/* (alpha-atlas-cloud-api)       │
 │    ├─ Reuses Alpha Cloud auth (Argon2id/sessions/TOTP/CSRF)     │
 │    ├─ Dedicated SQLite DB file: alpha_atlas.db (WAL, bounded pool) │
 │    ├─ Private document blob store (BLAKE3 dedup, Zstd backup)   │
 │    ├─ Server-assigned revision cursor + idempotency key table   │
 │    └─ Strict rate limits, upload caps & low-priority CPU budget │
 └─────────────────────────────────────────────────────────────────┘
```

### Durable Outbox Sync Protocol (Phase 3 Design)
1. **Unique Operation ID (`op_id` UUIDv7/v4)** per local mutation written atomically in the same DB transaction as domain state.
2. **Append-Only Events:** Attempts and recall reviews are append-only; never silently overwritten.
3. **Device ID + Revision Cursor:** Clients pull delta changes `since_rev=<cursor>`.
4. **Idempotency:** Server deduplicates repeated `op_id` submissions safely.
5. **Conflict Detection & Resolution:** Mutable entities (notes, applications, tasks) carry `updated_rev` + `updated_at`; concurrent edits surface explicit merge/keep-local/keep-remote UI.
6. **Deletion Tombstones:** Soft deletes propagate reliably without resurrecting deleted rows.
7. **Retry & Integrity:** Exponential backoff with jitter; BLAKE3 hash verification for uploaded resume blobs; interrupted-transfer resume.

---

## 4. Security Boundaries

- **Tauri Capabilities:** Least-privilege window/plugin permissions in `src-tauri/capabilities/default.json` (no unrestricted shell execution; only targeted Rust commands).
- **Path Traversal Prevention:** File imports sanitize filenames and confine managed blobs strictly inside `app_data_dir/resumes/`.
- **Workspace Lint Policy:** `#![forbid(unsafe_code)]` enforced across all shared Rust crates.
- **No Secret Leakage:** Local data, snapshots, and Alpha Cloud configs are gitignored.
- **AI Privacy Gate:** Core app is 100% offline/AI-free; future external AI features require explicit user opt-in per request.
