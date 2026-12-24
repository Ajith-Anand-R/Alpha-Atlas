# Alpha Atlas — Technology Stack (`TECH_STACK.md`)

**Status:** Phase 1 Desktop Locked In  
**Updated:** 2026-12-24

---

## 1. Active Stack (Phase 1 Desktop)

| Layer | Technology | Version / Status | Rationale |
| :--- | :--- | :--- | :--- |
| **Desktop Shell** | **Tauri 2** (`tauri-cli 2.13.1`, WebView2 `159.x`) | Active | Native Windows shell, tiny binary, strict capability/IPC permissions, direct Rust backend access |
| **Desktop Frontend** | **React 19 + TypeScript + Vite** | Active | Fastest mature ecosystem for complex Bento UI, CodeMirror 6, React Flow DAG, and Recharts |
| **Styling & Design System** | **Tailwind CSS v4** | Active | Zero-runtime CSS variables, clean Dark/Light Glass Bento tokens, backdrop-blur & gradient utilities |
| **Accessible UI Primitives** | **Radix UI** (`@radix-ui/react-*`) | Active | Unstyled, keyboard-accessible dialogs, dropdowns, tabs, tooltips, switches, popovers |
| **Icons** | **Lucide React** | Active | Crisp, consistent stroke iconography across all 10 views |
| **Motion** | **Framer Motion** | Active | Smooth panel transitions, command palette spring, Bento card hover micro-interactions |
| **Code Editor** | **CodeMirror 6** (`@codemirror/lang-java`, `@uiw/react-codemirror`) | Active | Fast, lightweight, extensible, easy Glass Bento theming, far smaller bundle than Monaco |
| **Interactive Graph (DSA DAG)** | **React Flow** (`@xyflow/react`) | Active | Smooth pan/zoom, custom glass nodes, animated prerequisite edges, minimap |
| **Analytics Charts** | **Recharts** | Active | Declarative, responsive React charts with custom glass tooltips |
| **Core Domain Crate** | **Rust** (`alpha-atlas-core`, `serde`, `serde_json`, `chrono`, `uuid`) | Active | Shared pure-Rust models, deterministic planner, FSRS-style recall math, DSA graph, seed data |
| **Integrity Hashing** | **BLAKE3** (`blake3`) | Active | Fast content-addressed deduplication & verification for Resume Vault imports |
| **Java Execution Sandbox** | **Local OpenJDK 21** (`javac` / `java` via Rust `std::process::Command`) | Active (Windows) | Isolated temp dir, 5s timeout, `-Xmx128m`, 64 KB output cap, guaranteed cleanup |
| **Phase 1 Persistence** | **In-memory Rust `AppState` + JSON snapshot** | Active | Validates UX rapidly before locking final SQL schema; survives restarts in local app data dir |
| **Toolchain & QA** | `rustc 1.100.1` (`stable-x86_64-pc-windows-msvc`), `cargo-nextest`, `cargo-audit`, `cargo-deny`, `clippy` (pedantic), `rustfmt` | Active | Strict `unsafe_code = "forbid"` at workspace root |

---

## 2. Planned / Evaluated Rust Ecosystem (Phase 2+)

These crates are explicitly scoped for subsequent phases (after Phase 1 UX validation and benchmarking):

| Category | Primary Candidate | Fallback / Alternative | Adoption Criteria |
| :--- | :--- | :--- | :--- |
| **Local Database** | **SQLite WAL** (`rusqlite`, matches Alpha Cloud's `rusqlite 0.41`) | **Turso Database** (Rust-native SQL) | Adopt Turso only after passing durability, migration, backup, recovery, and Windows + Android ARM64 tests |
| **Server-Side DB (Future)** | Alpha Cloud SQLite WAL | `pgrust` | Do not deploy Postgres/pgrust on Redmi A3x; only reconsider for dedicated server hardware |
| **Spaced Repetition** | **FSRS-rs** (or verified pure-Rust FSRS-5 port) | Custom SM-2/FSRS-lite in `alpha-atlas-core` | Phase 1 uses pure-Rust FSRS-inspired algorithm; Phase 2 evaluates `fsrs` crate parity |
| **Graph Algorithms** | **Petgraph** | Lightweight built-in DAG helpers | Use `petgraph` for topological sort, cycle checks, shortest prerequisite paths in `alpha-atlas-core` |
| **Search (Notes/Problems)** | **SQLite FTS5** | **Tantivy** | Start with FTS5 (already proven in Alpha Cloud); adopt Tantivy only if corpus size & benchmarks demand it |
| **Cloud Backend API** | **Axum 0.7 + Tokio 1 + Hyper + Tower + Rustls** | — | Mounted as an isolated versioned module (`/api/lc/v1/*`) inside Alpha Cloud |
| **Compression** | **Zstandard** (`zstd 0.13`) | — | Backup snapshots & note/code version compression (matches Alpha Cloud) |
| **Encryption & Auth** | **RustCrypto** (`argon2`, `chacha20poly1305`, `hmac`, `sha2`) | — | Matches Alpha Cloud's existing XChaCha20-Poly1305 + Argon2id stack |
| **P2P / Storage (Evaluated)** | **Iroh**, **OpenDAL** | Direct HTTP/Tailscale sync to Alpha Cloud | Not needed for MVP; Alpha Cloud over LAN/Tailscale is simpler and lower-memory |
| **Optional Local AI / ML** | **Candle**, **Burn**, **Linfa** | External opt-in API | Never run heavy inference on Redmi A3x; optional Windows-local execution only |
| **OpenAPI Docs** | **Utoipa** | Hand-authored OpenAPI YAML | Generate API docs once `/api/lc/v1/*` routes stabilize |
| **Key-Value / Embedded Alt** | `redb`, `Native DB`, `SurrealDB`, `DataFusion`, `libSQL` | SQLite WAL | Rejected for primary data store to avoid multi-engine complexity without benchmarked benefit |
| **Android Mobile App** | **Tauri 2 Android** or **Dioxus 0.7 Android** sharing `crates/*` | Native Kotlin shell for WorkManager/SAF | Decided in Phase 4 after desktop domain crates stabilize; `cargo-ndk` + NDK `28.2` already installed |

---

## 3. Verified Alpha Cloud Host Stack

Verified from `C:\Users\ajith\Desktop\Alpha Cloud\rust-server\Cargo.toml` and `ARCHITECTURE.md`:

- **Target Hardware:** Redmi A3x (`EM420H008268`, Android 16, `arm64-v8a`, Unisoc T603 8× Cortex-A55, `2.74 GiB` usable RAM)
- **Process:** Single pure-Rust binary (`alpha-cloud v2.0.0`, `~25 MiB` RSS) running under Termux (unrooted)
- **Shared Dependencies:** `axum 0.7`, `tokio 1`, `tower-http 0.5`, `rusqlite 0.41` (bundled), `blake3 1.5`, `zstd 0.13`, `argon2 0.5`, `chacha20poly1305 0.10`, `moka 0.12`, `serde 1`, `reqwest 0.12` (rustls-tls), `tracing 0.1`
- **Remote Access:** LAN + Tailscale WireGuard (`tailscale serve` HTTPS) / optional Cloudflare Tunnel

---

## 4. Installed Local Toolchains

- `rustc 1.100.1` / `cargo 1.100.1` (`stable-x86_64-pc-windows-msvc` default, VS Community 2026 linker)
- Targets: `x86_64-pc-windows-msvc`, `wasm32-unknown-unknown`, `aarch64-linux-android`, `armv7-linux-androideabi`, `x86_64-linux-android`
- CLIs: `cargo-tauri 2.13.1`, `dx 0.7.12`, `cargo-ndk 4.1.2`, `cargo-nextest 0.9.154`, `cargo-audit 0.23.0`, `cargo-deny 0.22.3`, `cargo-bloat`, `cargo-llvm-cov`, `cargo-outdated`
- `node v24.20.0`, `npm.cmd 11.19.0`, OpenJDK `21.0.12.1`, Android SDK/NDK `28.2.13676358`, `adb 1.0.41`, WebView2 `159.0.4402.78`
