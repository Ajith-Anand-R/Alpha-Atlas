# Alpha Atlas

Rust-first, local-first personal placement operating system for final-year engineering students preparing for Indian placements (Windows Desktop + planned Android companion, integrated with Alpha Cloud).

## Documentation

All product, architecture, UI, and technology decisions live in `docs/`:

- [PRODUCT_SPEC.md](docs/PRODUCT_SPEC.md) — Product vision, 3-layer placement system, and 10 desktop modules
- [TECH_STACK.md](docs/TECH_STACK.md) — Locked Phase 1 stack, evaluated Rust crates, and verified Alpha Cloud host details
- [ARCHITECTURE.md](docs/ARCHITECTURE.md) — Workspace layout, Phase 1 IPC flow, Java sandbox, BLAKE3 vault, and sync topology
- [DESKTOP_UI_SPEC.md](docs/DESKTOP_UI_SPEC.md) — Glass / Vibrant Bento design tokens, titlebar, shortcuts, and view layouts
- [ADR-001.md](docs/ADR-001.md) — Architecture decisions (Tauri 2 + React/TS, layered prep, JSON snapshot, JDK 21 sandbox)
- [ROADMAP.md](docs/ROADMAP.md) — Phased roadmap from Desktop UI to SQLite WAL, Alpha Cloud Sync, and Android

## Workspace Structure

- `crates/alpha-atlas-core` — Shared pure-Rust domain models, layered prep logic, deterministic planner, FSRS-style recall scheduler, analytics, and seed data
- `crates/alpha-atlas-db` — *(Phase 2)* Local-first database layer (SQLite WAL / Turso evaluation, migrations, FTS5, backups)
- `crates/alpha-atlas-sync` — *(Phase 3)* Durable outbox synchronization & Alpha Cloud client
- `crates/alpha-atlas-cloud-api` — *(Phase 3)* Isolated `/api/lc/v1/*` Axum router for Alpha Cloud
- `apps/desktop` — *(Phase 1)* Tauri 2 + React 19 + TypeScript + Tailwind CSS v4 Glass Bento desktop app
- `scripts/` — PowerShell environment setup & doctor scripts

## Quick Start

1. Load session environment variables (Android SDK/NDK, `adb`, Java, Cargo):

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
. .\scripts\setup-env.ps1
.\scripts\check-env.ps1
```

2. Run Rust workspace checks:

```powershell
cargo fmt-check
cargo check-all
cargo lint
cargo ntest
```

3. Run the Desktop app (requires `apps/desktop` dependencies installed):

```powershell
cd apps\desktop
npm.cmd install
npm.cmd run tauri dev
```

## Integration Target

Alpha Cloud repository: `C:\Users\ajith\Desktop\Alpha Cloud`
