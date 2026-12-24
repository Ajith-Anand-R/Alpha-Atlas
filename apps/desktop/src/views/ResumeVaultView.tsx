import { open } from "@tauri-apps/plugin-dialog";
import {
  Archive,
  FileText,
  Folder,
  FolderOpen,
  Search,
  ShieldCheck,
  Star,
  Upload,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { api, cn, formatBytes } from "../lib/api";
import type { ResumeDocument, SnapshotPayload } from "../types";

interface ResumeVaultViewProps {
  data: SnapshotPayload;
  onImportFile: (sourcePath: string, folderId: string, targetRole: string) => Promise<void>;
  onToggleFlag: (docId: string, flag: "default" | "favorite" | "archive") => Promise<void>;
}

export function ResumeVaultView({ data, onImportFile, onToggleFlag }: ResumeVaultViewProps) {
  const { resume_folders, resume_docs } = data.state;
  const [activeFolder, setActiveFolder] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [selectedId, setSelectedId] = useState<string>(resume_docs[0]?.id ?? "");
  const [pdfDataUrl, setPdfDataUrl] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);

  const filteredDocs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return resume_docs.filter((doc) => {
      if (!showArchived && doc.archived) return false;
      if (showArchived && !doc.archived) return false;
      if (activeFolder !== "all" && doc.folder_id !== activeFolder) return false;
      if (!q) return true;
      return (
        doc.name.toLowerCase().includes(q) ||
        doc.target_role.toLowerCase().includes(q) ||
        doc.tags.some((t) => t.toLowerCase().includes(q)) ||
        doc.blake3_hash.toLowerCase().includes(q)
      );
    });
  }, [resume_docs, activeFolder, search, showArchived]);

  const selectedDoc: ResumeDocument | null =
    resume_docs.find((d) => d.id === selectedId) ?? filteredDocs[0] ?? null;

  useEffect(() => {
    setPdfDataUrl(null);
    if (!selectedDoc || !selectedDoc.is_imported || selectedDoc.ext !== "pdf") return;
    api
      .readResumePreviewBase64(selectedDoc.id)
      .then((b64) => setPdfDataUrl(`data:application/pdf;base64,${b64}`))
      .catch(() => setPdfDataUrl(null));
  }, [selectedDoc?.id, selectedDoc?.is_imported, selectedDoc?.ext]);

  const handleImport = async () => {
    setImportError(null);
    try {
      const picked = await open({
        multiple: false,
        filters: [{ name: "Documents", extensions: ["pdf", "docx", "md", "txt"] }],
      });
      if (!picked || typeof picked !== "string") return;
      setImporting(true);
      const targetFolder = activeFolder === "all" ? (resume_folders[0]?.id ?? "f-java") : activeFolder;
      await onImportFile(picked, targetFolder, "Imported Resume");
    } catch (err) {
      setImportError(String(err));
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="grid min-h-[calc(100vh-92px)] grid-cols-1 gap-4 xl:grid-cols-12">
      {/* Left: Folder Tree */}
      <div className="glass-panel flex flex-col gap-3 rounded-2xl p-4 xl:col-span-3">
        <button
          type="button"
          disabled={importing}
          onClick={handleImport}
          className="gradient-accent flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-semibold text-white shadow-lg shadow-indigo-500/20"
        >
          <Upload className="h-3.5 w-3.5" />
          <span>{importing ? "Hashing & Importing…" : "Import Local File"}</span>
        </button>
        {importError && <div className="text-[11px] text-rose-400">{importError}</div>}

        <div className="space-y-1">
          <button
            type="button"
            onClick={() => {
              setActiveFolder("all");
              setShowArchived(false);
            }}
            className={cn(
              "flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-medium transition",
              activeFolder === "all" && !showArchived
                ? "bg-indigo-500/20 text-[var(--text-primary)] ring-1 ring-indigo-400/30"
                : "text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)]"
            )}
          >
            <span className="flex items-center gap-2">
              <FolderOpen className="h-3.5 w-3.5 text-indigo-400" /> All Documents
            </span>
            <span className="font-mono text-[10px] text-[var(--text-muted)]">
              {resume_docs.filter((d) => !d.archived).length}
            </span>
          </button>

          {resume_folders.map((folder) => {
            const count = resume_docs.filter((d) => d.folder_id === folder.id && !d.archived).length;
            const nested = folder.parent_id !== null;
            return (
              <button
                key={folder.id}
                type="button"
                onClick={() => {
                  setActiveFolder(folder.id);
                  setShowArchived(false);
                }}
                className={cn(
                  "flex w-full items-center justify-between rounded-xl py-2 pr-3 text-xs font-medium transition",
                  nested ? "pl-7" : "pl-3",
                  activeFolder === folder.id && !showArchived
                    ? "bg-indigo-500/20 text-[var(--text-primary)] ring-1 ring-indigo-400/30"
                    : "text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)]"
                )}
              >
                <span className="flex items-center gap-2 truncate">
                  <Folder className="h-3.5 w-3.5 shrink-0 text-cyan-400/80" />
                  <span className="truncate">{folder.name}</span>
                </span>
                <span className="font-mono text-[10px] text-[var(--text-muted)]">{count}</span>
              </button>
            );
          })}

          <div className="pt-2">
            <button
              type="button"
              onClick={() => setShowArchived((v) => !v)}
              className={cn(
                "flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-medium transition",
                showArchived
                  ? "bg-amber-500/20 text-amber-300"
                  : "text-[var(--text-muted)] hover:bg-[var(--surface-subtle)]"
              )}
            >
              <span className="flex items-center gap-2">
                <Archive className="h-3.5 w-3.5" /> Archived
              </span>
              <span className="font-mono text-[10px]">
                {resume_docs.filter((d) => d.archived).length}
              </span>
            </button>
          </div>
        </div>

        <div className="mt-auto rounded-xl border border-emerald-400/20 bg-emerald-500/10 p-3 text-[11px] text-emerald-300 light:text-emerald-700">
          <ShieldCheck className="mb-1 h-4 w-4" />
          <div className="font-semibold">BLAKE3 Verified Vault</div>
          <div className="mt-0.5 opacity-80">
            Imported files are hashed in Rust, deduplicated, and stored privately in app data.
          </div>
        </div>
      </div>

      {/* Center: Document List */}
      <div className="glass-panel flex flex-col gap-3 rounded-2xl p-4 xl:col-span-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search resumes, tags, BLAKE3 hash…"
            className="glass-input h-9 w-full rounded-xl pl-9 pr-3 text-xs"
          />
        </div>

        <div className="space-y-2 overflow-y-auto">
          {filteredDocs.length === 0 ? (
            <div className="py-12 text-center text-xs text-[var(--text-muted)]">
              No documents in this view. Import a local PDF/DOCX above.
            </div>
          ) : (
            filteredDocs.map((doc) => (
              <button
                key={doc.id}
                type="button"
                onClick={() => setSelectedId(doc.id)}
                className={cn(
                  "glass-subtle w-full rounded-xl p-3 text-left transition hover:border-indigo-400/35",
                  selectedDoc?.id === doc.id && "border-indigo-400/50 bg-indigo-500/15"
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <FileText className="h-4 w-4 shrink-0 text-indigo-400" />
                    <span className="truncate text-xs font-semibold">{doc.name}</span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {doc.favorite && <Star className="h-3 w-3 fill-amber-400 text-amber-400" />}
                    {doc.is_default && (
                      <span className="rounded-full bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-400">
                        Default
                      </span>
                    )}
                  </div>
                </div>
                <div className="mt-1.5 flex items-center justify-between text-[10px] text-[var(--text-muted)]">
                  <span>{doc.target_role}</span>
                  <span className="font-mono">{formatBytes(doc.size_bytes)} · {doc.ext.toUpperCase()}</span>
                </div>
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {doc.tags.slice(0, 3).map((t) => (
                    <span key={t} className="rounded bg-white/5 px-1.5 py-0.5 text-[9px] text-[var(--text-secondary)]">
                      {t}
                    </span>
                  ))}
                </div>
              </button>
            ))
          )}
        </div>
      </div>

      {/* Right: Inspector & PDF Preview */}
      <div className="glass-panel flex flex-col gap-4 rounded-2xl p-5 xl:col-span-5">
        {selectedDoc ? (
          <>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="truncate text-base font-bold">{selectedDoc.name}</h3>
                <div className="mt-0.5 text-xs text-[var(--text-muted)]">
                  {selectedDoc.target_role} · Updated {selectedDoc.updated_at}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void onToggleFlag(selectedDoc.id, "favorite")}
                  title="Toggle favorite"
                  className={cn(
                    "glass-subtle rounded-lg p-1.5",
                    selectedDoc.favorite && "text-amber-400"
                  )}
                >
                  <Star className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => void onToggleFlag(selectedDoc.id, "default")}
                  className="glass-subtle rounded-lg px-2.5 py-1.5 text-[11px] font-medium hover:border-emerald-400/40"
                >
                  {selectedDoc.is_default ? "Default ✓" : "Set Default"}
                </button>
                <button
                  type="button"
                  onClick={() => void onToggleFlag(selectedDoc.id, "archive")}
                  title={selectedDoc.archived ? "Restore" : "Archive"}
                  className="glass-subtle rounded-lg p-1.5 text-[var(--text-muted)] hover:text-amber-400"
                >
                  <Archive className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="glass-subtle rounded-xl p-3 font-mono text-[10px]">
              <div className="text-[var(--text-muted)]">BLAKE3 Content Digest</div>
              <div className="mt-0.5 break-all text-cyan-300 light:text-cyan-700">{selectedDoc.blake3_hash}</div>
            </div>

            {/* Preview Area */}
            <div className="min-h-[250px] flex-1 overflow-hidden rounded-xl border border-[var(--glass-border)] bg-black/35">
              {pdfDataUrl ? (
                <iframe src={pdfDataUrl} title={selectedDoc.name} className="h-full min-h-[250px] w-full" />
              ) : (
                <div className="flex h-full min-h-[250px] flex-col items-center justify-center gap-2 p-6 text-center">
                  <FileText className="h-10 w-10 text-indigo-400/60" />
                  <div className="text-xs font-semibold">
                    {selectedDoc.is_imported
                      ? "Preview unavailable for this file format"
                      : "Seeded sample document"}
                  </div>
                  <div className="max-w-xs text-[11px] text-[var(--text-muted)]">
                    Click &ldquo;Import Local File&rdquo; to select a real PDF resume from your PC — it will be hashed with BLAKE3 and rendered live right here.
                  </div>
                </div>
              )}
            </div>

            {/* Version History */}
            <div>
              <div className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Version History ({selectedDoc.versions.length})
              </div>
              <div className="space-y-1.5">
                {selectedDoc.versions.map((v) => (
                  <div key={v.version} className="glass-subtle rounded-lg px-3 py-2 text-[11px]">
                    <div className="flex justify-between font-mono text-[10px]">
                      <span className="font-semibold text-indigo-300">{v.version}</span>
                      <span className="text-[var(--text-muted)]">{v.updated_at} · {formatBytes(v.size_bytes)}</span>
                    </div>
                    <div className="mt-0.5 text-[var(--text-secondary)]">{v.note}</div>
                  </div>
                ))}
              </div>
            </div>
          </>
        ) : (
          <div className="flex flex-1 items-center justify-center text-xs text-[var(--text-muted)]">
            Select a document to inspect metadata &amp; preview.
          </div>
        )}
      </div>
    </div>
  );
}
