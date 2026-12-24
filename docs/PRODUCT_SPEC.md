# Alpha Atlas — Product Specification (`PRODUCT_SPEC.md`)

**Tagline:** Rust-first, local-first personal placement operating system for final-year engineering students preparing for Indian placements.

---

## 1. Vision & Primary User

Alpha Atlas unifies LeetCode tracking, DSA learning, adaptive spaced recall, intelligent daily planning, Java & CS interview mastery, resume/document management, placement application tracking, and personal knowledge management into a single ultra-responsive, offline-first desktop and mobile ecosystem backed by the user's private **Alpha Cloud** server.

- **Primary User:** Final-year ECE engineering student in India preparing simultaneously for on-campus, off-campus, internship, Java Developer, and SDE roles.
- **Core Constraint:** Must work 100% locally and offline on Windows and Android without paid APIs, external cloud lock-in, or reliance on fragile third-party scraping.

---

## 2. Layered Placement Preparation System

Instead of forcing one rigid track, Alpha Atlas organizes every problem, roadmap node, company profile, study plan, and readiness score into **composable preparation layers** that the user can toggle individually or combine at any time:

| Layer | Target Roles | Example Companies | Focus Areas |
| :--- | :--- | :--- | :--- |
| **Layer 1: Foundation / Service & MNC** | Systems Engineer, Digital/Prime, GenC Next, ASE | TCS Digital/Prime, Infosys SP, Cognizant GenC Next, Accenture, Wipro | Aptitude, Core Java, OOP, SQL/DBMS, Easy–Medium Arrays/Strings/Hashing, HR & CS basics |
| **Layer 2: Core SDE / Java Backend** | Java Developer, Backend SDE, Startup Intern/FTE | Zoho, Freshworks, Postman, Mid-tier Product & FinTech Startups | Collections, JVM, Concurrency, REST/Spring basics, Trees/Graphs/Sliding Window/DP, Projects |
| **Layer 3: Product / High-Bar SDE-1** | SDE-1, Product Engineer | Amazon, Atlassian, Swiggy, Razorpay, Flipkart, Adobe | Medium–Hard Patterns, Graphs/DSU/Tries/Advanced DP, System Design basics, Optimal complexity & edge cases |

Every view (Today, Problem Tracker, DSA Roadmap, Recall Queue, Placement Board, Analytics) supports filtering by one or more active layers (`All Layers`, `L1`, `L2`, `L3`, or custom combinations).

---

## 3. Core Product Modules (10 Desktop Views in Phase 1)

### 3.1 Today / Daily Command Center
- Deterministic, explainable daily study plan with **Study Modes**: `Normal` (180m), `Busy` (60m), `Revision` (120m), `Interview` (150m), `Weekend` (300m), `Custom`.
- Every recommended task displays a **clear reason badge** (e.g., *Overdue recall*, *Prerequisite unlock*, *Weak pattern: Sliding Window*, *Upcoming interview: Zoho*).
- Quick actions: start timed session, jump to overdue recall, log an attempt, reorder tasks, mark complete, adjust available minutes.
- Live streak, daily progress ring, active layer switcher, and Alpha Cloud sync indicator.

### 3.2 LeetCode Problem Tracker
- Comprehensive catalogue storing: Problem ID, title, slug/URL, difficulty (`Easy`/`Medium`/`Hard`), layers (`L1`/`L2`/`L3`), topics/patterns, status (`Todo`/`Attempted`/`Solved`/`Review`), best time & space complexity, solve count, independent vs. assisted solves, hint count, last solve date, confidence (1–5), mistakes, and Java code notes.
- Search, multi-facet filtering (difficulty, status, layer, topic, independence, company tag).
- Inline **Log Attempt** drawer separating *imported historical solves* from *verified independent solves*.
- Future Phase 2: CSV/JSON import, GitHub solution sync, permitted LeetCode metadata parsing.

### 3.3 DSA Roadmap (Interactive Prerequisite Graph)
- Dependency-based DAG covering: Java Fundamentals, Complexity, Arrays, Strings, Hashing, Sorting, Two Pointers, Sliding Window, Prefix Sum, Binary Search, Linked Lists, Stacks & Queues, Recursion & Backtracking, Trees & BST, Heaps / Priority Queue, Greedy, Graphs, DSU, Tries, Intervals, Dynamic Programming, Bit Manipulation.
- Interactive pan/zoom graph (`@xyflow/react`) colored by mastery state (`Locked`, `Ready`, `In Progress`, `Mastered`).
- Clicking a node opens a side inspector with theory summary, Java pattern template, common mistakes, curated problems by layer, prerequisites, and unlock status.

### 3.4 Adaptive Recall / FSRS Review Queue
- Coding-adapted spaced-repetition model tracking **Difficulty (`D`)**, **Stability (`S`)**, **Retrievability (`R`)**, solve duration, hint dependency, independent recall, and failure streaks.
- Separates **memory retention** from **actual problem-solving mastery**.
- Hidden-solution recall workflow:
  1. Problem prompt + constraints + optional timer shown (solution hidden).
  2. Progressive hint reveal (Hint 1 -> Hint 2 -> Approach -> Full Java solution).
  3. Post-attempt rating (`Again`, `Hard`, `Good`, `Easy`) + hint/independence tracking -> live FSRS preview of next due interval.
- Supports unfamiliar variation prompts to detect rote memorization.

### 3.5 Java & Interview Workspace
- Multi-pane coding & study cockpit with **CodeMirror 6** Java editor, custom stdin/test cases, timer, problem/topic selector, draft history, and instant output console.
- **Real local JDK 21 execution** (Windows desktop only, via Tauri Rust command):
  - Compiled & executed inside an isolated ephemeral temp directory.
  - Guardrails: `5s` timeout, `-Xmx128m`, `64 KB` stdout/stderr cap, guaranteed directory cleanup after run.
  - Never executes arbitrary Java inside the Alpha Cloud primary server process.
- Integrated tabs for Core Java, OOP, Collections, JVM, Concurrency, SQL/DBMS, OS, Networking, REST API, Git, and Aptitude quick-revision cards.

### 3.6 Resume & Document Vault
- Unlimited nested folders: `On-Campus`, `Off-Campus`, `Java Developer`, `SDE`, `Internships`, `Product Companies`, `MNC & Service`, `Startups`, `Certificates`, `Cover Letters`, `Archives`.
- Phase 1 desktop features:
  - Real local file import via native Tauri file dialog (PDF, DOCX, MD, TXT).
  - Real **BLAKE3** content hashing calculated in Rust for deduplication and integrity verification.
  - Embedded PDF preview + metadata inspector + version history + default resume badge per category.
  - Tags, favorites, search, soft delete/archive, and folder navigation.
- Phase 2: Encrypted local cache, JD matching (non-fabricating), diff comparison, private Alpha Cloud streaming sync.

### 3.7 Placement & Application Board
- Kanban pipeline: `Saved` -> `Applied` -> `Assessment` -> `Interview` -> `Offer` / `Rejected`.
- Tracks company, role, placement layer, location/CTC band, source URL, deadline, linked resume version, checklists, and follow-up dates.
- Drag-or-click stage transitions, search/filter by layer, company profile drawer with preparation checklist and dated notes.
- Future Phase 2: Calendar view, reminders, project portfolio & GitHub PR evidence tracker.

### 3.8 Knowledge & Notes Vault
- Markdown notes, Java code snippets, cheat sheets, mistake logs, pattern summaries, and interview Q&A.
- Bidirectional links to problems, roadmap topics, and companies.
- Tags, favorites, instant search, live edit/preview split mode.
- Phase 2: SQLite FTS5 indexing (Tantivy only if benchmark-justified).

### 3.9 Analytics & Readiness
- Transparent, configurable readiness scores by layer (`L1`, `L2`, `L3`) derived strictly from recorded evidence — **never represented as hiring guarantees**.
- Visualizations (`Recharts`):
  - Weekly study consistency & solve cadence.
  - Topic mastery radar/bar breakdown.
  - Independent vs. assisted solve ratio.
  - Recall retention & overdue load.
  - Placement funnel conversion (Applied -> Assessment -> Interview -> Offer).
  - Difficulty & time distribution.

### 3.10 Settings & Alpha Cloud Sync Status
- Theme switcher (Dark-first Glass Bento / Light Frosted Glass Bento).
- Active preparation layers & default daily study mode/minutes.
- Local persistence status (Phase 1 JSON snapshot path, manual save/export/reset seed data).
- Alpha Cloud integration panel (configured host URL placeholder, health status, sync protocol preview — outbox queue, device ID, revision cursor, conflict policy).
- Local JDK 21 detection & sandbox guardrail readout.

---

## 4. Non-Functional Requirements

- **Responsiveness:** Instant view switching, non-blocking UI, async Tauri IPC commands.
- **Data Integrity:** Zero silent loss of study history; append-only attempt/review events; BLAKE3 verification; safe backups.
- **Privacy & Security:** Local-first by default; no unrestricted public URLs for resumes; least-privilege Tauri capabilities; strict input & path validation; explicit consent before sending any personal data to external AI services.
- **No Unnecessary Cloud Cost:** Reuses existing Alpha Cloud server on Redmi A3x (zero recurring SaaS fees).
- **Honest Readiness & AI:** Never fabricate resume credentials; core app stays 100% usable without AI.
