import { BookOpen, Link2, Plus, Save, Search, Star } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { cn } from "../lib/api";
import type { SnapshotPayload } from "../types";

interface NotesViewProps {
  data: SnapshotPayload;
  onSaveNote: (payload: {
    id: string | null;
    title: string;
    category: string;
    content: string;
    tags: string[];
  }) => Promise<void>;
}

export function NotesView({ data, onSaveNote }: NotesViewProps) {
  const { notes } = data.state;
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string>(notes[0]?.id ?? "");
  const [mode, setMode] = useState<"preview" | "edit" | "split">("split");

  const activeNote = notes.find((n) => n.id === selectedId) ?? notes[0] ?? null;

  const [title, setTitle] = useState(activeNote?.title ?? "");
  const [category, setCategory] = useState(activeNote?.category ?? "Pattern");
  const [content, setContent] = useState(activeNote?.content ?? "");
  const [tagsText, setTagsText] = useState(activeNote?.tags.join(", ") ?? "");

  useEffect(() => {
    if (!activeNote) return;
    setTitle(activeNote.title);
    setCategory(activeNote.category);
    setContent(activeNote.content);
    setTagsText(activeNote.tags.join(", "));
  }, [activeNote?.id]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return notes;
    return notes.filter(
      (n) =>
        n.title.toLowerCase().includes(q) ||
        n.content.toLowerCase().includes(q) ||
        n.tags.some((t) => t.toLowerCase().includes(q))
    );
  }, [notes, search]);

  const handleSave = async () => {
    await onSaveNote({
      id: activeNote?.id ?? null,
      title,
      category,
      content,
      tags: tagsText
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean),
    });
  };

  const handleCreate = async () => {
    await onSaveNote({
      id: null,
      title: "New Study Note",
      category: "Pattern",
      content: "# New Note\n\nWrite your key invariants, Java snippets, or interview takeaways here.",
      tags: ["draft"],
    });
  };

  return (
    <div className="grid min-h-[calc(100vh-92px)] grid-cols-1 gap-4 xl:grid-cols-12">
      {/* Left: Notes List */}
      <div className="glass-panel flex flex-col gap-3 rounded-2xl p-4 xl:col-span-3">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search notes…"
              className="glass-input h-9 w-full rounded-xl pl-8 pr-2.5 text-xs"
            />
          </div>
          <button
            type="button"
            onClick={() => void handleCreate()}
            title="New note"
            className="gradient-accent flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-1.5 overflow-y-auto">
          {filtered.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => setSelectedId(n.id)}
              className={cn(
                "glass-subtle w-full rounded-xl p-3 text-left transition",
                activeNote?.id === n.id && "border-indigo-400/50 bg-indigo-500/15"
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-xs font-semibold">{n.title}</span>
                {n.favorite && <Star className="h-3 w-3 shrink-0 fill-amber-400 text-amber-400" />}
              </div>
              <div className="mt-1 flex items-center justify-between text-[10px] text-[var(--text-muted)]">
                <span>{n.category}</span>
                <span className="font-mono">{n.updated_at}</span>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Center: Editor / Preview */}
      <div className="glass-panel flex flex-col gap-3 rounded-2xl p-4 xl:col-span-6">
        <div className="flex flex-wrap items-center gap-2">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="glass-input h-9 min-w-[180px] flex-1 rounded-xl px-3 text-sm font-semibold"
          />
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="glass-input h-9 rounded-xl px-2.5 text-xs"
          >
            <option>Pattern</option>
            <option>Mistake</option>
            <option>Cheat Sheet</option>
            <option>Project</option>
            <option>Interview</option>
            <option>Java</option>
          </select>
          <div className="flex rounded-xl border border-[var(--glass-border)] p-0.5 text-[11px]">
            {(["edit", "split", "preview"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={cn(
                  "rounded-lg px-2.5 py-1 capitalize transition",
                  mode === m ? "bg-indigo-500/25 text-[var(--text-primary)]" : "text-[var(--text-muted)]"
                )}
              >
                {m}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => void handleSave()}
            className="gradient-accent inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold text-white"
          >
            <Save className="h-3.5 w-3.5" /> Save
          </button>
        </div>

        <input
          value={tagsText}
          onChange={(e) => setTagsText(e.target.value)}
          placeholder="Tags (comma-separated)…"
          className="glass-input h-8 rounded-xl px-3 font-mono text-[11px]"
        />

        <div
          className={cn(
            "grid min-h-[380px] flex-1 gap-3",
            mode === "split" ? "grid-cols-1 md:grid-cols-2" : "grid-cols-1"
          )}
        >
          {(mode === "edit" || mode === "split") && (
            <textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              className="glass-input h-full min-h-[360px] w-full resize-none rounded-xl p-3 font-mono text-xs leading-relaxed"
            />
          )}
          {(mode === "preview" || mode === "split") && (
            <div className="alpha-md glass-subtle h-full overflow-y-auto rounded-xl p-4 text-xs">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
            </div>
          )}
        </div>
      </div>

      {/* Right: Backlinks */}
      <div className="glass-panel flex flex-col gap-4 rounded-2xl p-4 xl:col-span-3">
        <div className="flex items-center gap-2">
          <Link2 className="h-4 w-4 text-cyan-400" />
          <h3 className="text-sm font-semibold">Backlinks &amp; Context</h3>
        </div>

        {activeNote ? (
          <div className="space-y-4 text-xs">
            <div>
              <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Linked Problems
              </div>
              {activeNote.linked_problems.length === 0 ? (
                <div className="text-[11px] text-[var(--text-muted)]">None linked yet</div>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {activeNote.linked_problems.map((p) => (
                    <span key={p} className="rounded-lg border border-cyan-400/25 bg-cyan-500/10 px-2 py-1 font-mono text-[10px] text-cyan-300">
                      {p}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div>
              <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Linked Companies
              </div>
              {activeNote.linked_companies.length === 0 ? (
                <div className="text-[11px] text-[var(--text-muted)]">None linked yet</div>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {activeNote.linked_companies.map((c) => (
                    <span key={c} className="rounded-lg border border-emerald-400/25 bg-emerald-500/10 px-2 py-1 text-[10px] text-emerald-300">
                      {c}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-indigo-400/20 bg-indigo-500/10 p-3 text-[11px] text-[var(--text-secondary)]">
              <BookOpen className="mb-1 h-4 w-4 text-indigo-400" />
              Phase 2 upgrades search to <strong>SQLite FTS5</strong> with instant full-text indexing across all notes, mistakes, and code snippets.
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
