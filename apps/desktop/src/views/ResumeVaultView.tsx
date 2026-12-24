import { open } from "@tauri-apps/plugin-dialog";
import {
  Archive,
  ChevronLeft,
  Copy,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  LayoutGrid,
  List,
  Pencil,
  Search,
  Share2,
  Star,
  Trash2,
  Upload,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { EmptyState, SectionLabel } from "../components/SharedUI";
import { api, cn, formatBytes, isTauriRuntime } from "../lib/api";
import type { FocusTarget, ResumeDocument, SnapshotPayload } from "../types";

interface ResumeVaultViewProps {
  data: SnapshotPayload;
  isMobile: boolean;
  focusTarget: FocusTarget | null;
  onImportFile: (source: string | File, folderId: string, targetRole: string, tags?: string[]) => Promise<string | null>;
  onToggleFlag: (docId: string, flag: "default" | "favorite" | "archive") => Promise<void>;
  onUpdateDoc: (docId: string, folderId: string, targetRole: string, tags: string[], versionNote?: string) => Promise<void>;
  onDeleteDoc: (docId: string) => Promise<void>;
  onCreateFolder: (name: string, parentId: string | null, color: string) => Promise<void>;
  onDeleteFolder: (folderId: string) => Promise<void>;
}

export function ResumeVaultView({
  data,
  isMobile,
  focusTarget,
  onImportFile,
  onToggleFlag,
  onUpdateDoc,
  onDeleteDoc,
  onCreateFolder,
  onDeleteFolder,
}: ResumeVaultViewProps) {
  const { resume_folders, resume_docs } = data.state;
  const [activeFolder, setActiveFolder] = useState("all");
  const [search, setSearch] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [onlyFav, setOnlyFav] = useState(false);
  const [viewMode, setViewMode] = useState<"list" | "grid">("list");
  const [selectedId, setSelectedId] = useState<string>(resume_docs[0]?.id ?? "");
  const [mobilePane, setMobilePane] = useState<"folders" | "files" | "inspector">("files");
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [textPreview, setTextPreview] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const mobileFile = useRef<HTMLInputElement>(null);
  const [showNewFolder, setShowNewFolder] = useState(false);
  const [folderName, setFolderName] = useState("");
  const [folderParent, setFolderParent] = useState("");
  const [editDoc, setEditDoc] = useState(false);
  const [eRole, setERole] = useState("");
  const [eTags, setETags] = useState("");
  const [eFolder, setEFolder] = useState("");
  const [vNote, setVNote] = useState("");
  const [copiedHash, setCopiedHash] = useState(false);
  const [confirmDocId, setConfirmDocId] = useState<string | null>(null);
  const [confirmFolderId, setConfirmFolderId] = useState<string | null>(null);

  useEffect(() => {
    if (focusTarget?.entityId) {
      setSelectedId(focusTarget.entityId);
      if (isMobile) setMobilePane("inspector");
    }
  }, [focusTarget, isMobile]);

  const filteredDocs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return resume_docs.filter((doc) => {
      if (!showArchived && doc.archived) return false;
      if (showArchived && !doc.archived) return false;
      if (onlyFav && !doc.favorite) return false;
      if (activeFolder !== "all" && doc.folder_id !== activeFolder) return false;
      if (!q) return true;
      return (
        doc.name.toLowerCase().includes(q) ||
        doc.target_role.toLowerCase().includes(q) ||
        doc.tags.some((t) => t.toLowerCase().includes(q)) ||
        doc.blake3_hash.toLowerCase().includes(q)
      );
    });
  }, [resume_docs, activeFolder, search, showArchived, onlyFav]);

  const selectedDoc: ResumeDocument | null =
    resume_docs.find((d) => d.id === selectedId) ?? filteredDocs[0] ?? null;

  useEffect(() => {
    if (!selectedDoc) { setEditDoc(false); return; }
    setERole(selectedDoc.target_role);
    setETags(selectedDoc.tags.join(", "));
    setEFolder(selectedDoc.folder_id);
    setVNote("");
  }, [selectedDoc?.id]);

  useEffect(() => {
    setPdfUrl(null); setTextPreview(null);
    if (!selectedDoc || !selectedDoc.is_imported) return;
    if (selectedDoc.ext === "pdf") {
      api.readResumePreviewBase64(selectedDoc.id).then((b64) => setPdfUrl(`data:application/pdf;base64,${b64}`)).catch(() => setPdfUrl(null));
    } else if (selectedDoc.ext === "md" || selectedDoc.ext === "txt") {
      api.readResumeTextPreview(selectedDoc.id).then(setTextPreview).catch(() => setTextPreview(null));
    }
  }, [selectedDoc?.id, selectedDoc?.is_imported, selectedDoc?.ext]);

  const handleImport = async (file?: File) => {
    if (!file && data.platform === "mobile") {
      mobileFile.current?.click();
      return;
    }
    setImporting(true);
    try {
      const targetFolder = activeFolder === "all" ? (resume_folders[0]?.id ?? "f-java") : activeFolder;
      if (!isTauriRuntime()) {
        const id = await onImportFile("Resume_Preview_Sample.pdf", targetFolder, "Imported Resume", ["Sample"]);
        if (id) { setSelectedId(id); if (isMobile) setMobilePane("inspector"); }
        return;
      }
      const picked = file ?? await open({
        multiple: false,
        filters: [{ name: "Documents", extensions: ["pdf", "docx", "md", "txt"] }],
      });
      if (!picked || Array.isArray(picked)) return;
      const id = await onImportFile(picked, targetFolder, "General SDE", []);
      if (id) { setSelectedId(id); if (isMobile) setMobilePane("inspector"); }
    } finally {
      setImporting(false);
    }
  };

  const handleShare = async (doc: ResumeDocument) => {
    const text = `${doc.name} (${doc.target_role}) — BLAKE3: ${doc.blake3_hash}`;
    if (navigator.share) {
      try { await navigator.share({ title: doc.name, text }); return; } catch { /* cancelled */ }
    }
    await navigator.clipboard?.writeText(text);
    setCopiedHash(true);
    window.setTimeout(() => setCopiedHash(false), 1800);
  };

  const activeFolderLabel = showArchived
    ? "Archived"
    : onlyFav
      ? "Favorites"
      : activeFolder === "all"
        ? "All Documents"
        : resume_folders.find((f) => f.id === activeFolder)?.name ?? "Folder";

  return (
    <div className="flex h-full min-h-0 flex-col lg:flex-row">
      {/* Left Folder Sidebar */}
      <aside className={cn("surface-app divider-r flex w-full shrink-0 flex-col overflow-hidden lg:w-[220px]", isMobile && mobilePane !== "folders" && "hidden")}>
        <div className="p-3">
          <input type="file" ref={mobileFile} className="hidden" accept=".pdf,.docx,.md,.txt"
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (file) void handleImport(file);
            }} />
          <button type="button" disabled={importing} onClick={() => void handleImport()} className="btn-primary h-8 w-full">
            <Upload className="h-3.5 w-3.5" /> {importing ? "Importing…" : "Import file"}
          </button>
        </div>

        <nav className="flex-1 space-y-0.5 overflow-y-auto px-2 pb-3">
          <button
            type="button"
            onClick={() => { setActiveFolder("all"); setShowArchived(false); setOnlyFav(false); if (isMobile) setMobilePane("files"); }}
            className={cn("row-interactive flex h-8 w-full items-center justify-between rounded-md px-2 text-[12.5px]", activeFolder === "all" && !showArchived && !onlyFav ? "bg-[var(--bg-elevated)] font-medium text-[var(--text-primary)]" : "text-[var(--text-secondary)]")}
          >
            <span className="flex items-center gap-2"><FolderOpen className="h-3.5 w-3.5 text-[var(--text-muted)]" /> All files</span>
            <span className="num font-mono text-[11px] text-[var(--text-muted)]">{resume_docs.filter((d) => !d.archived).length}</span>
          </button>

          <button
            type="button"
            onClick={() => { setActiveFolder("all"); setShowArchived(false); setOnlyFav(true); if (isMobile) setMobilePane("files"); }}
            className={cn("row-interactive flex h-8 w-full items-center justify-between rounded-md px-2 text-[12.5px]", onlyFav ? "bg-[var(--bg-elevated)] font-medium text-[var(--text-primary)]" : "text-[var(--text-secondary)]")}
          >
            <span className="flex items-center gap-2"><Star className="h-3.5 w-3.5 text-[var(--text-muted)]" /> Favorites</span>
            <span className="num font-mono text-[11px] text-[var(--text-muted)]">{resume_docs.filter((d) => d.favorite && !d.archived).length}</span>
          </button>

          <div className="flex items-center justify-between px-2 pb-1 pt-4 text-[10.5px] font-medium uppercase tracking-[0.06em] text-[var(--text-muted)]">
            <span>Folders</span>
            <button type="button" onClick={() => setShowNewFolder((v) => !v)} aria-label="New folder" className="hover:text-[var(--text-primary)]">
              <FolderPlus className="h-3.5 w-3.5" />
            </button>
          </div>

          {showNewFolder && (
            <div className="surface-panel mb-2 space-y-2 rounded-md p-2">
              <input value={folderName} onChange={(e) => setFolderName(e.target.value)} placeholder="Folder name" className="input-field h-7 w-full px-2 text-[12px]" />
              <select value={folderParent} onChange={(e) => setFolderParent(e.target.value)} className="input-field h-7 w-full px-1.5 text-[11.5px]">
                <option value="">Root level</option>
                {resume_folders.map((f) => <option key={f.id} value={f.id}>In: {f.name}</option>)}
              </select>
              <button
                type="button"
                onClick={async () => {
                  if (!folderName.trim()) return;
                  await onCreateFolder(folderName.trim(), folderParent || null, "neutral");
                  setFolderName(""); setFolderParent(""); setShowNewFolder(false);
                }}
                className="btn-primary h-7 w-full text-[11.5px]"
              >
                Create
              </button>
            </div>
          )}

          {resume_folders.map((f) => {
            const count = resume_docs.filter((d) => d.folder_id === f.id && !d.archived).length;
            const nested = f.parent_id !== null;
            return (
              <div key={f.id} className="group flex items-center">
                <button
                  type="button"
                  onClick={() => { setActiveFolder(f.id); setShowArchived(false); setOnlyFav(false); if (isMobile) setMobilePane("files"); }}
                  className={cn(
                    "row-interactive flex h-8 min-w-0 flex-1 items-center justify-between rounded-md pr-2 text-[12.5px]",
                    nested ? "pl-6" : "pl-2",
                    activeFolder === f.id && !showArchived ? "bg-[var(--bg-elevated)] font-medium text-[var(--text-primary)]" : "text-[var(--text-secondary)]"
                  )}
                >
                  <span className="flex min-w-0 items-center gap-2 truncate">
                    <Folder className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                    <span className="truncate">{f.name}</span>
                  </span>
                  <span className="num font-mono text-[11px] text-[var(--text-muted)]">{count}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmFolderId(f.id)}
                  aria-label="Delete folder"
                  className="p-1 text-[var(--text-muted)] opacity-0 hover:text-[var(--danger)] group-hover:opacity-100"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            );
          })}

          <div className="pt-3">
            <button
              type="button"
              onClick={() => { setShowArchived((v) => !v); setOnlyFav(false); if (isMobile) setMobilePane("files"); }}
              className={cn("row-interactive flex h-8 w-full items-center justify-between rounded-md px-2 text-[12.5px]", showArchived ? "bg-[var(--bg-elevated)] font-medium text-[var(--text-primary)]" : "text-[var(--text-muted)]")}
            >
              <span className="flex items-center gap-2"><Archive className="h-3.5 w-3.5" /> Archive</span>
              <span className="num font-mono text-[11px]">{resume_docs.filter((d) => d.archived).length}</span>
            </button>
          </div>
        </nav>

        <div className="divider-t px-3 py-2 text-[10.5px] text-[var(--text-muted)]">
          BLAKE3 verified · Private on-device
        </div>
      </aside>

      {/* Centre Document Browser */}
      <div className={cn("flex min-w-0 flex-1 flex-col overflow-hidden", isMobile && mobilePane !== "files" && "hidden")}>
        <div className="divider-b flex shrink-0 flex-wrap items-center justify-between gap-2 px-4 py-3">
          <div className="flex min-w-0 items-center gap-2">
            {isMobile && (
              <button type="button" onClick={() => setMobilePane("folders")} className="btn-ghost h-8 w-8 p-0" aria-label="Folders">
                <Folder className="h-4 w-4" />
              </button>
            )}
            <div className="min-w-0">
              <div className="truncate text-[11px] text-[var(--text-muted)]">Resume Vault / {activeFolderLabel}</div>
              <h1 className="text-[16px] font-semibold tracking-tight">{activeFolderLabel}</h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative w-40 sm:w-52">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search files…" className="input-field h-8 w-full pl-8 pr-2.5" />
            </div>
            <div className="flex rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5">
              <button type="button" onClick={() => setViewMode("list")} aria-label="List view" className={cn("rounded-[4px] p-1", viewMode === "list" ? "bg-[var(--bg-elevated)] text-[var(--text-primary)]" : "text-[var(--text-muted)]")}>
                <List className="h-3.5 w-3.5" />
              </button>
              <button type="button" onClick={() => setViewMode("grid")} aria-label="Grid view" className={cn("rounded-[4px] p-1", viewMode === "grid" ? "bg-[var(--bg-elevated)] text-[var(--text-primary)]" : "text-[var(--text-muted)]")}>
                <LayoutGrid className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {filteredDocs.length === 0 ? (
            <EmptyState
              icon={<FileText className="h-4 w-4" />}
              title="No documents"
              description="Import a PDF, DOCX, MD, or TXT file to hash and organize it locally."
              action={<button type="button" onClick={() => void handleImport()} className="btn-primary h-8 px-3">Import file</button>}
            />
          ) : viewMode === "grid" ? (
            <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-3">
              {filteredDocs.map((doc) => (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => { setSelectedId(doc.id); if (isMobile) setMobilePane("inspector"); }}
                  className={cn(
                    "surface-panel row-interactive flex flex-col gap-2 rounded-md p-3 text-left",
                    selectedDoc?.id === doc.id && "border-[var(--accent)]"
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span className="rounded-[3px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1.5 py-0.5 font-mono text-[10px] uppercase text-[var(--text-muted)]">{doc.ext}</span>
                    {doc.favorite && <Star className="h-3 w-3 fill-current" style={{ color: "var(--warning)" }} />}
                  </div>
                  <div className="line-clamp-2 text-[12.5px] font-medium text-[var(--text-primary)]">{doc.name}</div>
                  <div className="num mt-auto text-[11px] text-[var(--text-muted)]">{formatBytes(doc.size_bytes)}</div>
                </button>
              ))}
            </div>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)]">
              {filteredDocs.map((doc) => (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => { setSelectedId(doc.id); if (isMobile) setMobilePane("inspector"); }}
                  className={cn(
                    "row-interactive flex min-h-[54px] w-full items-center justify-between gap-3 px-4 py-2.5 text-left",
                    selectedDoc?.id === doc.id && "bg-[var(--bg-elevated)]"
                  )}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <FileText className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-[13px] font-medium text-[var(--text-primary)]">{doc.name}</span>
                        {doc.is_default && <span className="text-[10.5px] font-medium" style={{ color: "var(--success)" }}>Default</span>}
                        {doc.favorite && <Star className="h-3 w-3 shrink-0 fill-current" style={{ color: "var(--warning)" }} />}
                      </div>
                      <div className="truncate text-[11.5px] text-[var(--text-muted)]">
                        {doc.target_role} · {doc.tags.join(", ")}
                      </div>
                    </div>
                  </div>
                  <div className="num shrink-0 text-right font-mono text-[11px] text-[var(--text-muted)]">
                    <div>{formatBytes(doc.size_bytes)}</div>
                    <div className="uppercase">{doc.ext}</div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Right Preview & Metadata Inspector */}
      <aside className={cn("surface-app divider-l flex w-full shrink-0 flex-col overflow-hidden lg:w-[360px] xl:w-[400px]", isMobile && mobilePane !== "inspector" && "hidden")}>
        {selectedDoc ? (
          <>
            <div className="divider-b shrink-0 px-4 py-3">
              {isMobile && (
                <button type="button" onClick={() => setMobilePane("files")} className="mb-2 inline-flex items-center gap-1 text-[12px] font-medium text-[var(--accent)]">
                  <ChevronLeft className="h-4 w-4" /> Back to files
                </button>
              )}
              <h2 className="truncate text-[14px] font-semibold">{selectedDoc.name}</h2>
              <p className="num text-[11.5px] text-[var(--text-muted)]">{selectedDoc.target_role} · {selectedDoc.updated_at}</p>

              <div className="mt-2.5 flex flex-wrap items-center gap-1">
                <button type="button" onClick={() => void handleShare(selectedDoc)} className="btn-secondary h-7 px-2 text-[11.5px]">
                  <Share2 className="h-3 w-3" /> {copiedHash ? "Copied" : "Share"}
                </button>
                <button type="button" onClick={() => void onToggleFlag(selectedDoc.id, "default")} className="btn-secondary h-7 px-2 text-[11.5px]">
                  {selectedDoc.is_default ? "Default ✓" : "Set default"}
                </button>
                <button type="button" onClick={() => void onToggleFlag(selectedDoc.id, "favorite")} aria-label="Favorite" className="btn-ghost h-7 w-7 p-0">
                  <Star className={cn("h-3.5 w-3.5", selectedDoc.favorite && "fill-current")} style={selectedDoc.favorite ? { color: "var(--warning)" } : undefined} />
                </button>
                <button type="button" onClick={() => setEditDoc((v) => !v)} aria-label="Edit metadata" className="btn-ghost h-7 w-7 p-0">
                  <Pencil className="h-3.5 w-3.5" />
                </button>
                <button type="button" onClick={() => void onToggleFlag(selectedDoc.id, "archive")} aria-label="Archive" className="btn-ghost h-7 w-7 p-0">
                  <Archive className="h-3.5 w-3.5" />
                </button>
                <button type="button" onClick={() => setConfirmDocId(selectedDoc.id)} aria-label="Delete" className="btn-ghost h-7 w-7 p-0" style={{ color: "var(--danger)" }}>
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
              {editDoc && (
                <div className="surface-panel space-y-2 rounded-md p-3">
                  <input value={eRole} onChange={(e) => setERole(e.target.value)} placeholder="Target role" className="input-field h-8 w-full px-2.5" />
                  <select value={eFolder} onChange={(e) => setEFolder(e.target.value)} className="input-field h-8 w-full px-2">
                    {resume_folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                  </select>
                  <input value={eTags} onChange={(e) => setETags(e.target.value)} placeholder="Tags" className="input-field h-8 w-full px-2.5" />
                  <input value={vNote} onChange={(e) => setVNote(e.target.value)} placeholder="Version note (optional)" className="input-field h-8 w-full px-2.5" />
                  <div className="flex gap-2">
                    <button type="button" onClick={() => setEditDoc(false)} className="btn-secondary h-7 flex-1">Cancel</button>
                    <button
                      type="button"
                      onClick={async () => {
                        await onUpdateDoc(selectedDoc.id, eFolder, eRole, eTags.split(",").map((t) => t.trim()).filter(Boolean), vNote);
                        setEditDoc(false);
                      }}
                      className="btn-primary h-7 flex-1"
                    >
                      Save
                    </button>
                  </div>
                </div>
              )}

              {/* Preview Box */}
              <div className="code-surface min-h-[220px] overflow-auto rounded-md">
                {pdfUrl ? (
                  <iframe src={pdfUrl} title={selectedDoc.name} className="h-[300px] w-full" />
                ) : textPreview !== null ? (
                  selectedDoc.ext === "md" ? (
                    <div className="alpha-md p-3.5 text-[12.5px]"><ReactMarkdown remarkPlugins={[remarkGfm]}>{textPreview}</ReactMarkdown></div>
                  ) : (
                    <pre className="whitespace-pre-wrap p-3.5 font-mono text-[11.5px]">{textPreview}</pre>
                  )
                ) : (
                  <div className="flex h-[200px] flex-col items-center justify-center gap-1.5 px-4 text-center">
                    <FileText className="h-6 w-6 text-[var(--text-muted)]" />
                    <div className="text-[12px] font-medium text-[var(--text-secondary)]">
                      {selectedDoc.is_imported ? "Binary preview unavailable" : "Sample metadata record"}
                    </div>
                    <p className="text-[11px] text-[var(--text-muted)]">Import a local PDF, MD, or TXT to preview inline.</p>
                  </div>
                )}
              </div>

              {/* BLAKE3 Hash */}
              <div>
                <SectionLabel
                  right={
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard?.writeText(selectedDoc.blake3_hash);
                        setCopiedHash(true);
                        window.setTimeout(() => setCopiedHash(false), 1500);
                      }}
                      className="inline-flex items-center gap-1 text-[11px] text-[var(--accent)] hover:underline"
                    >
                      <Copy className="h-3 w-3" /> {copiedHash ? "Copied" : "Copy"}
                    </button>
                  }
                >
                  BLAKE3 Digest
                </SectionLabel>
                <div className="code-surface break-all rounded-md px-2.5 py-2 font-mono text-[10.5px] text-[var(--text-secondary)]">
                  {selectedDoc.blake3_hash}
                </div>
              </div>

              {/* Versions */}
              <div>
                <SectionLabel>Versions ({selectedDoc.versions.length})</SectionLabel>
                <div className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
                  {selectedDoc.versions.map((v, i) => (
                    <div key={`${v.version}-${i}`} className="py-2 text-[12px]">
                      <div className="num flex justify-between font-mono text-[11px]">
                        <span className="font-medium text-[var(--text-primary)]">{v.version}</span>
                        <span className="text-[var(--text-muted)]">{v.updated_at} · {formatBytes(v.size_bytes)}</span>
                      </div>
                      <p className="mt-0.5 text-[var(--text-secondary)]">{v.note}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </>
        ) : (
          <EmptyState icon={<FileText className="h-4 w-4" />} title="No file selected" description="Pick a document to inspect metadata and preview." />
        )}
      </aside>

      <ConfirmDialog
        open={confirmDocId !== null}
        onOpenChange={(o) => !o && setConfirmDocId(null)}
        title="Delete document?"
        description="Removes the record from your vault and unlinks it from applications."
        confirmLabel="Delete"
        onConfirm={async () => { if (confirmDocId) { await onDeleteDoc(confirmDocId); setSelectedId(""); } }}
      />
      <ConfirmDialog
        open={confirmFolderId !== null}
        onOpenChange={(o) => !o && setConfirmFolderId(null)}
        title="Delete folder?"
        description="Only empty folders without subfolders or files can be deleted."
        confirmLabel="Delete"
        onConfirm={async () => { if (confirmFolderId) { await onDeleteFolder(confirmFolderId); if (activeFolder === confirmFolderId) setActiveFolder("all"); } }}
      />
    </div>
  );
}
