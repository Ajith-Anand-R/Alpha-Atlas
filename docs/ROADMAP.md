# Alpha Atlas — Implementation Roadmap (`ROADMAP.md`)

**Updated:** 2026-12-24

---

## Phase 1: Desktop Foundation & Full 10-View Glass Bento UI *(Current)*
- [x] Workspace toolchain setup (Rust `1.100.1`, MSVC, Android NDK, `cargo-tauri`, `dx`, `cargo-ndk`, `nextest`, `audit`, `deny`).
- [x] Complete Markdown documentation (`PRODUCT_SPEC.md`, `TECH_STACK.md`, `ARCHITECTURE.md`, `DESKTOP_UI_SPEC.md`, `ADR-001.md`, `ROADMAP.md`).
- [ ] Rich typed domain models, layered prep model, deterministic planner, FSRS-style scheduler, analytics, and realistic seed data in `crates/alpha-atlas-core`.
- [ ] Tauri 2 + React 19 + TS + Tailwind v4 desktop app in `apps/desktop/`.
- [ ] Frameless Glass Bento shell, Dark/Light toggle, `Ctrl+K` command palette, keyboard shortcuts.
- [ ] All 10 polished interactive desktop views wired to Rust IPC commands + atomic JSON snapshot persistence.
- [ ] Real local JDK 21 sandboxed Java execution (`5s`, `-Xmx128m`, `64 KB` cap).
- [ ] Real local Resume Vault import + BLAKE3 hashing + PDF preview.
- [ ] Automated checks: `cargo fmt-check`, `cargo lint`, `cargo ntest`, `tsc`, `vite build`.

## Phase 2: Durable Local Database (`alpha-atlas-db`)
- [ ] Benchmark & verify **Turso Database** vs **SQLite WAL** (`rusqlite`) on Windows & Android ARM64.
- [ ] Implement schema migrations, indexed queries, prepared statements, append-only attempt/review event log, and FTS5 search.
- [ ] Seamless one-time migration from Phase 1 JSON snapshot into SQLite WAL.
- [ ] Automated verified backups (`VACUUM INTO` + `zstd` + BLAKE3 manifest) and corruption recovery tests.
- [ ] Replace custom recall/graph helpers with validated `fsrs` / `petgraph` crates where advantageous.
- [ ] Add CSV/JSON & GitHub solution imports to LeetCode Tracker.

## Phase 3: Alpha Cloud Sync (`alpha-atlas-sync` & `alpha-atlas-cloud-api`)
- [ ] Build isolated `/api/lc/v1/*` Axum router mounted in Alpha Cloud with strict resource limits.
- [ ] Reuse Alpha Cloud authentication (Argon2id/sessions/TOTP) and private blob storage.
- [ ] Durable outbox sync engine: `op_id`, idempotent writes, device ID, revision cursors, tombstones, exponential backoff, conflict resolution UI.
- [ ] Streaming encrypted/deduplicated Resume Vault upload/download with BLAKE3 verification & interrupted-transfer resume.
- [ ] Generate OpenAPI documentation (`utoipa`).

## Phase 4: Android Mobile Companion (`apps/android/`)
- [ ] Decide Tauri 2 Android vs Dioxus 0.7 Android shell sharing `crates/*`.
- [ ] Mobile-first bottom navigation, one-handed recall review, quick attempt logging, offline cache, native file picker & share sheet, recall notifications.
- [ ] Real-device testing on ARM64 hardware (battery, thermals, process death recovery, safe areas).

## Phase 5: Intelligence, Benchmarks & Release Hardening
- [ ] Optional JD-to-resume matching (strictly non-fabricating), mistake pattern clustering, optional local Windows AI model evaluation (`candle` / `linfa`).
- [ ] Criterion benchmarks, memory/startup profiling, `cargo audit` & `cargo deny`.
- [ ] Windows installer (`.msi`/`.exe`) and signed Android APK builds, recovery guide, final test report.
