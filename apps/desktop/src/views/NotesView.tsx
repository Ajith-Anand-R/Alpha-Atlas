import {
  Bold,
  BookOpen,
  CheckSquare,
  ChevronLeft,
  Code,
  Heading2,
  List,
  Plus,
  Save,
  Search,
  Star,
  Table,
  Trash2,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { EmptyState, SectionLabel } from "../components/SharedUI";
import { cn } from "../lib/api";
import type { FocusTarget, SnapshotPayload, ViewId } from "../types";

interface NotesViewProps {
  data: SnapshotPayload;
  isMobile: boolean;
  focusTarget: FocusTarget | null;
  onNavigate: (view: ViewId, target?: Omit<FocusTarget, "nonce">) => void;
  onSaveNote: (payload: {
    id: string | null; title: string; category: string; content: string; tags: string[]; linkedProblems?: string[]; linkedCompanies?: string[];
  }) => Promise<void>;
  onToggleFavorite: (noteId: string) => Promise<void>;
  onDeleteNote: (noteId: string) => Promise<void>;
}

const CATEGORIES = ["All", "Pattern", "Mistake", "Cheat Sheet", "Project", "Interview", "Java"];

export function NotesView({
  data,
  isMobile,
  focusTarget,
  onNavigate,
  onSaveNote,
  onToggleFavorite,
  onDeleteNote,
}: NotesViewProps) {
  const { notes, problems, applications } = data.state;
  const [search, setSearch] = useState("");
  const [catFilter, setCatFilter] = useState("All");
  const [onlyFav, setOnlyFav] = useState(false);
  const [selectedId, setSelectedId] = useState<string>(notes[0]?.id ?? "");
  const [mode, setMode] = useState<"edit" | "split" | "preview">(isMobile ? "preview" : "split");
  const [mobilePane, setMobilePane] = useState<"list" | "editor">("list");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const taRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (focusTarget?.entityId) {
      setSelectedId(focusTarget.entityId);
      if (isMobile) setMobilePane("editor");
    }
  }, [focusTarget, isMobile]);

  const activeNote = notes.find((n) => n.id === selectedId) ?? notes[0] ?? null;

  const [title, setTitle] = useState(activeNote?.title ?? "");
  const [category, setCategory] = useState(activeNote?.category ?? "Pattern");
  const [content, setContent] = useState(activeNote?.content ?? "");
  const [tagsText, setTagsText] = useState(activeNote?.tags.join(", ") ?? "");
  const [linkedProbs, setLinkedProbs] = useState<string[]>(activeNote?.linked_problems ?? []);
  const [linkedComps, setLinkedComps] = useState<string[]>(activeNote?.linked_companies ?? []);

  useEffect(() => {
    if (!activeNote) return;
    setTitle(activeNote.title); setCategory(activeNote.category); setContent(activeNote.content);
    setTagsText(activeNote.tags.join(", ")); setLinkedProbs(activeNote.linked_problems); setLinkedComps(activeNote.linked_companies);
  }, [activeNote?.id]);

  const isDirty = activeNote
    ? title !== activeNote.title || category !== activeNote.category || content !== activeNote.content ||
      tagsText !== activeNote.tags.join(", ") || linkedProbs.join(",") !== activeNote.linked_problems.join(",") ||
      linkedComps.join(",") !== activeNote.linked_companies.join(",")
    : false;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return notes.filter((n) => {
      if (onlyFav && !n.favorite) return false;
      if (catFilter !== "All" && n.category !== catFilter) return false;
      if (!q) return true;
      return n.title.toLowerCase().includes(q) || n.content.toLowerCase().includes(q) || n.tags.some((t) => t.toLowerCase().includes(q));
    });
  }, [notes, search, catFilter, onlyFav]);

  const wordCount = content.trim() ? content.trim().split(/\s+/).length : 0;

  const insertSnippet = (snip: string) => {
    const el = taRef.current;
    if (!el) { setContent((c) => `${c}\n${snip}`); return; }
    const s = el.selectionStart; const e = el.selectionEnd;
    setContent(`${content.slice(0, s)}${snip}${content.slice(e)}`);
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(s + snip.length, s + snip.length); });
  };

  const handleSave = async () => {
    await onSaveNote({
      id: activeNote?.id ?? null, title, category, content,
      tags: tagsText.split(",").map((t) => t.trim()).filter(Boolean),
      linkedProblems: linkedProbs, linkedCompanies: linkedComps,
    });
  };

  const handleCreate = async () => {
    await onSaveNote({
      id: null, title: "Untitled note", category: "Pattern",
      content: "# Untitled note\n\nCapture invariants, Java snippets, or interview takeaways.",
      tags: ["draft"],
    });
    if (isMobile) setMobilePane("editor");
  };

  return (
    <div className="flex h-full min-h-0 flex-col lg:flex-row">
      {/* Left Notes List */}
      <aside className={cn("surface-app divider-r flex w-full shrink-0 flex-col overflow-hidden lg:w-[240px]", isMobile && mobilePane !== "list" && "hidden")}>
        <div className="divider-b space-y-2 p-3">
          <div className="flex items-center gap-1.5">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search notes…" className="input-field h-8 w-full pl-8 pr-2" />
            </div>
            <button type="button" onClick={() => setOnlyFav((v) => !v)} aria-label="Favorites" className="btn-ghost h-8 w-8 p-0">
              <Star className={cn("h-3.5 w-3.5", onlyFav && "fill-current")} style={onlyFav ? { color: "var(--warning)" } : undefined} />
            </button>
            <button type="button" onClick={() => void handleCreate()} aria-label="New note" className="btn-primary h-8 w-8 p-0">
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="no-scrollbar flex gap-1 overflow-x-auto">
            {CATEGORIES.map((c) => (
              <button key={c} type="button" onClick={() => setCatFilter(c)} className={cn("shrink-0 rounded-[4px] px-2 py-0.5 text-[11px]", catFilter === c ? "bg-[var(--bg-elevated)] font-medium text-[var(--text-primary)]" : "text-[var(--text-muted)]")}>
                {c}
              </button>
            ))}
          </div>
        </div>

        <div className="min-h-0 flex-1 divide-y divide-[var(--border-subtle)] overflow-y-auto">
          {filtered.length === 0 ? (
            <p className="py-8 text-center text-[12px] text-[var(--text-muted)]">No notes match.</p>
          ) : (
            filtered.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => { setSelectedId(n.id); if (isMobile) setMobilePane("editor"); }}
                className={cn(
                  "row-interactive block w-full px-3 py-2.5 text-left",
                  activeNote?.id === n.id && "bg-[var(--bg-elevated)]"
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-[13px] font-medium text-[var(--text-primary)]">{n.title}</span>
                  {n.favorite && <Star className="h-3 w-3 shrink-0 fill-current" style={{ color: "var(--warning)" }} />}
                </div>
                <div className="num mt-0.5 text-[11px] text-[var(--text-muted)]">{n.category} · {n.updated_at}</div>
              </button>
            ))
          )}
        </div>
      </aside>

      {/* Centre Calm Editor / Preview */}
      <div className={cn("flex min-w-0 flex-1 flex-col overflow-hidden", isMobile && mobilePane !== "editor" && "hidden")}>
        {!activeNote ? (
          <EmptyState icon={<BookOpen className="h-4 w-4" />} title="No notes yet" description="Capture patterns, mistakes, and interview Q&A in Markdown." action={<button type="button" onClick={() => void handleCreate()} className="btn-primary h-8 px-3">New note</button>} />
        ) : (
          <>
            <div className="divider-b flex shrink-0 flex-wrap items-center justify-between gap-2 px-4 py-2.5">
              <div className="flex min-w-0 flex-1 items-center gap-2">
                {isMobile && (
                  <button type="button" onClick={() => setMobilePane("list")} className="btn-ghost h-8 w-8 p-0" aria-label="All notes">
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                )}
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="min-w-0 flex-1 bg-transparent text-[15px] font-semibold tracking-tight text-[var(--text-primary)] focus:outline-none"
                />
                {isDirty && <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: "var(--warning)" }} title="Unsaved changes" />}
              </div>

              <div className="flex items-center gap-1.5">
                <select value={category} onChange={(e) => setCategory(e.target.value)} className="input-field hidden h-7 px-2 text-[11.5px] sm:block">
                  {CATEGORIES.slice(1).map((c) => <option key={c}>{c}</option>)}
                </select>
                <div className="flex rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5 text-[11px]">
                  {(isMobile ? (["edit", "preview"] as const) : (["edit", "split", "preview"] as const)).map((m) => (
                    <button key={m} type="button" onClick={() => setMode(m)} className={cn("rounded-[4px] px-2 py-0.5 capitalize", mode === m ? "bg-[var(--bg-elevated)] font-medium text-[var(--text-primary)]" : "text-[var(--text-muted)]")}>
                      {m}
                    </button>
                  ))}
                </div>
                <button type="button" onClick={() => void onToggleFavorite(activeNote.id)} aria-label="Favorite" className="btn-ghost h-7 w-7 p-0">
                  <Star className={cn("h-3.5 w-3.5", activeNote.favorite && "fill-current")} style={activeNote.favorite ? { color: "var(--warning)" } : undefined} />
                </button>
                <button type="button" onClick={() => setConfirmDeleteId(activeNote.id)} aria-label="Delete" className="btn-ghost h-7 w-7 p-0" style={{ color: "var(--danger)" }}>
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
                <button type="button" onClick={() => void handleSave()} className="btn-primary h-7 px-2.5 text-[11.5px]">
                  <Save className="h-3 w-3" /> Save
                </button>
              </div>
            </div>

            {(mode === "edit" || mode === "split") && (
              <div className="divider-b flex shrink-0 items-center justify-between gap-2 px-4 py-1 text-[11px] text-[var(--text-muted)]">
                <div className="flex items-center gap-0.5">
                  {[
                    { icon: Heading2, title: "Heading", snip: "\n## Heading\n" },
                    { icon: Bold, title: "Bold", snip: "**text**" },
                    { icon: Code, title: "Code block", snip: "\n```java\n// code\n```\n" },
                    { icon: List, title: "List", snip: "\n- item\n" },
                    { icon: CheckSquare, title: "Task", snip: "\n- [ ] task\n" },
                    { icon: Table, title: "Table", snip: "\n| A | B |\n| - | - |\n| 1 | 2 |\n" },
                  ].map((tb) => {
                    const Icon = tb.icon;
                    return (
                      <button key={tb.title} type="button" title={tb.title} onClick={() => insertSnippet(tb.snip)} className="rounded p-1.5 hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]">
                        <Icon className="h-3.5 w-3.5" />
                      </button>
                    );
                  })}
                </div>
                <span className="num font-mono">{wordCount} words</span>
              </div>
            )}

            <div className={cn("grid min-h-0 flex-1 overflow-hidden", mode === "split" && !isMobile ? "grid-cols-2" : "grid-cols-1")}>
              {(mode === "edit" || mode === "split") && (
                <textarea
                  ref={taRef}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  className={cn("h-full w-full resize-none bg-[var(--bg-canvas)] p-5 font-mono text-[12.5px] leading-relaxed text-[var(--text-primary)] focus:outline-none", mode === "split" && !isMobile && "divider-r")}
                />
              )}
              {(mode === "preview" || mode === "split") && (
                <div className="alpha-md h-full overflow-y-auto px-6 py-5 text-[13.5px]">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* Right Backlinks Rail (Desktop) */}
      {!isMobile && activeNote && (
        <aside className="surface-app divider-l hidden w-[240px] shrink-0 space-y-5 overflow-y-auto p-4 xl:block">
          <div>
            <SectionLabel>Tags</SectionLabel>
            <input value={tagsText} onChange={(e) => setTagsText(e.target.value)} placeholder="tag1, tag2" className="input-field h-8 w-full px-2 font-mono text-[11.5px]" />
          </div>

          <div className="divider-t pt-4">
            <SectionLabel>Linked Problems</SectionLabel>
            <div className="mb-2 flex flex-wrap gap-1.5">
              {linkedProbs.map((pid) => {
                const p = problems.find((x) => x.id === pid);
                return (
                  <span key={pid} className="inline-flex items-center gap-1 rounded-[4px] border border-[var(--border-default)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[11px]">
                    <button type="button" onClick={() => p && onNavigate("problems", { view: "problems", entityId: p.id })} className="text-[var(--accent)] hover:underline">
                      {p ? `#${p.leetcode_num}` : pid}
                    </button>
                    <button type="button" onClick={() => setLinkedProbs((a) => a.filter((x) => x !== pid))} className="text-[var(--text-muted)]">×</button>
                  </span>
                );
              })}
            </div>
            <select value="" onChange={(e) => { if (e.target.value && !linkedProbs.includes(e.target.value)) setLinkedProbs((a) => [...a, e.target.value]); }} className="input-field h-7 w-full px-1.5 text-[11px]">
              <option value="">+ Link problem…</option>
              {problems.map((p) => <option key={p.id} value={p.id}>#{p.leetcode_num} {p.title}</option>)}
            </select>
          </div>

          <div className="divider-t pt-4">
            <SectionLabel>Linked Companies</SectionLabel>
            <div className="mb-2 flex flex-wrap gap-1.5">
              {linkedComps.map((c) => {
                const app = applications.find((a) => a.company.toLowerCase() === c.toLowerCase());
                return (
                  <span key={c} className="inline-flex items-center gap-1 rounded-[4px] border border-[var(--border-default)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[11px]">
                    <button type="button" onClick={() => app && onNavigate("board", { view: "board", entityId: app.id })} className="text-[var(--text-primary)] hover:underline">{c}</button>
                    <button type="button" onClick={() => setLinkedComps((a) => a.filter((x) => x !== c))} className="text-[var(--text-muted)]">×</button>
                  </span>
                );
              })}
            </div>
            <select value="" onChange={(e) => { if (e.target.value && !linkedComps.includes(e.target.value)) setLinkedComps((a) => [...a, e.target.value]); }} className="input-field h-7 w-full px-1.5 text-[11px]">
              <option value="">+ Link company…</option>
              {applications.map((a) => <option key={a.id} value={a.company}>{a.company}</option>)}
            </select>
          </div>
        </aside>
      )}

      <ConfirmDialog
        open={confirmDeleteId !== null}
        onOpenChange={(o) => !o && setConfirmDeleteId(null)}
        title="Delete note?"
        description="Permanently removes this note from your local vault."
        confirmLabel="Delete"
        onConfirm={async () => { if (confirmDeleteId) { await onDeleteNote(confirmDeleteId); setSelectedId(""); if (isMobile) setMobilePane("list"); } }}
      />
    </div>
  );
}
