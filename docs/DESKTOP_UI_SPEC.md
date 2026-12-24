# Alpha Atlas — Desktop UI Specification (`DESKTOP_UI_SPEC.md`)

**Design Language:** Glass / Vibrant Bento  
**Polarity:** Dark-first with working Light Frosted Glass toggle  
**Primary Accents:** Electric Indigo (`#6366F1`), Violet (`#8B5CF6`), Cyan (`#06B6D4`), with semantic Emerald (`#10B981`), Amber (`#F59E0B`), and Rose (`#F43F5E`).

---

## 1. Visual Identity & Surface Tokens

### Dark Mode (Default)
- **Canvas Backdrop:** Deep obsidian-slate (`#07090F`) layered with subtle radial mesh glows (top-left Indigo `rgba(99,102,241,0.14)`, bottom-right Cyan `rgba(6,182,212,0.10)`, mid Violet `rgba(139,92,246,0.08)`).
- **Glass Card:** `rgba(17, 22, 36, 0.62)` + `backdrop-filter: blur(20px)` + `1px solid rgba(255,255,255,0.08)` + soft inner highlight `inset 0 1px 0 rgba(255,255,255,0.06)`.
- **Elevated Glass:** `rgba(24, 30, 48, 0.78)` with brighter hairline border `rgba(255,255,255,0.13)`.
- **Typography:** `Inter` / `Segoe UI Variable` for UI, `JetBrains Mono` / `Cascadia Code` for code, metrics, complexity, and IDs.
- **Primary Text:** `#F8FAFC` | **Secondary:** `#94A3B8` | **Muted:** `#64748B`.

### Light Mode (Frosted Glass Toggle)
- **Canvas Backdrop:** Soft cool pearl (`#F2F5FB`) with pastel Indigo/Cyan/Violet radial washes.
- **Glass Card:** `rgba(255, 255, 255, 0.72)` + `backdrop-filter: blur(20px)` + `1px solid rgba(15, 23, 42, 0.08)` + soft diffused shadow.
- **Primary Text:** `#0F172A` | **Secondary:** `#475569` | **Muted:** `#64748B`.

---

## 2. Frameless Shell & Chrome

- **Custom Titlebar (`42px` height, `data-tauri-drag-region`):**
  - Left: Alpha Atlas glass monogram + brand wordmark + active preparation layer pill (`All` / `L1` / `L2` / `L3`).
  - Center: Integrated Search & Command bar (`Search problems, notes, companies...` with `Ctrl+K` keycap hint).
  - Right: Offline/Snapshot sync indicator dot, Theme toggle (Moon/Sun), Minimize / Maximize / Close window controls.
- **Collapsible Glass Sidebar (`232px` expanded / `68px` collapsed):**
  - Grouped navigation across all 10 views with active glowing gradient pill indicator.
  - Bottom card: Daily goal micro-ring + current streak badge.
- **Main Content Area:**
  - Smooth Framer Motion view transitions (`opacity` + subtle `y: 6 -> 0`), responsive Bento grid with generous spacing and zero cramped horizontal overflow.

---

## 3. Keyboard Shortcuts & Command Palette (`Ctrl+K`)

| Shortcut | Action |
| :--- | :--- |
| `Ctrl+K` | Open global Command Palette (jump to view, search problems/notes/companies, toggle theme, switch study mode, toggle layers) |
| `Ctrl+1` .. `Ctrl+9` | Switch directly to views 1–9 |
| `Ctrl+0` | Open Settings & Sync Status |
| `Ctrl+Shift+L` | Toggle Dark / Light Glass theme |
| `Ctrl+Enter` | Run Java code (inside Java Workspace) |
| `Esc` | Close active dialog, drawer, or Command Palette |

---

## 4. Layout Blueprint for All 10 Views

1. **Today (Daily Command Center):** Asymmetric Bento grid — Hero Focus Banner (mode selector, study progress ring, active layers, streak), Today's Adaptive Plan list (with *Why Selected* chips, reorder up/down, toggle done, time estimate), Due Recall spotlight card, Layer Readiness mini-gauges, Upcoming Deadlines card, Quick Action tiles.
2. **LeetCode Tracker:** Filter glass toolbar (search, layer pills, difficulty, status, independence) + summary stat strip + clean responsive table/cards + slide-over **Problem Detail & Log Attempt** drawer.
3. **DSA Roadmap:** Full-height glass canvas hosting `@xyflow/react` DAG with custom status-colored nodes + top legend/layer filter + right slide-in **Topic Inspector** (theory, Java template, mistakes, curated problems).
4. **Adaptive Recall Queue:** Split Bento session — Top due/overdue stats + active recall card with hidden solution, timer, progressive hint stepper, revealed Java solution syntax block, FSRS rating bar (`Again`/`Hard`/`Good`/`Easy`) with live next-interval preview + right queue sidebar.
5. **Java & Interview Workspace:** Split cockpit — Top toolbar (snippet selector, timer, Run button with `Ctrl+Enter`, sandbox badge) + CodeMirror 6 Java editor + Custom Stdin & Execution Output panel + Bottom/Side CS Fundamentals revision tabs (Java/OOP, Collections, JVM, Concurrency, SQL, OS, Networking, REST).
6. **Resume & Document Vault:** 3-column Bento — Nested folder tree (left) + Grid/List document browser with search, favorites, tags & Import File button (center) + Document Inspector with real PDF preview, BLAKE3 hash badge, version list, default-per-category toggle, and archive/restore (right).
7. **Placement & Application Board:** Layer/search toolbar + KPI strip + 5-column Kanban board (`Saved`, `Applied`, `Assessment`, `Interview`, `Offer/Closed`) with stage shift controls + Company Detail drawer (checklist, resume version link, dated prep notes).
8. **Knowledge & Notes Vault:** 3-pane glass workspace — Filterable notes list & tags (left) + Markdown editor / rendered preview toggle (center) + Backlinks & metadata panel (right).
9. **Analytics & Readiness:** Layer-scoped Bento charts (`Recharts`) — Transparent Readiness Score breakdown cards (L1/L2/L3, non-guarantee disclaimer), Weekly Study Minutes Area Chart, Topic Mastery Bar Chart, Independent vs Assisted Donut, Recall Retention Trend, Placement Funnel Chart.
10. **Settings & Sync Status:** Glass settings cards — Appearance & Theme, Active Preparation Layers, Default Study Mode & Target Minutes, Local Data & Snapshot (Save / Export JSON / Reset Seed), Local JDK 21 Sandbox status & limits, Alpha Cloud Sync Roadmap & Connection configuration.

---

## 5. Motion & Accessibility Principles

- Respect `prefers-reduced-motion`.
- Maintain WCAG AA contrast on all translucent glass surfaces (never rely solely on low-opacity text over bright gradients).
- Full keyboard focus rings (`focus-visible:ring-2 ring-indigo-400/70`) on interactive controls.
- Use Radix UI primitives for modals, tabs, tooltips, dropdowns, and switches so ARIA semantics and focus trapping work out of the box.
