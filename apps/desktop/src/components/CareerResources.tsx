import { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { isTauriRuntime } from "../lib/api";

interface Resource {
  id: string;
  company: string;
  title: string;
  kind: "official" | "candidate_report";
  source: string;
  summary: string;
}

interface Catalog {
  records: Resource[];
  cached: boolean;
}

export function CareerResources() {
  const [catalog, setCatalog] = useState<Catalog>();
  const [filter, setFilter] = useState("All");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  if (!isTauriRuntime()) return null;

  async function refresh() {
    setBusy(true);
    setStatus("");
    try {
      setCatalog(await invoke<Catalog>("career_resources"));
    } catch (error) {
      setStatus(String(error));
    } finally {
      setBusy(false);
    }
  }

  const visible = catalog?.records.filter((record) => filter === "All" || record.company === filter);
  return (
    <details className="divider-b shrink-0 px-4 py-2 sm:px-6" onToggle={(event) => {
      if (event.currentTarget.open && !catalog && !busy) void refresh();
    }}>
      <summary className="cursor-pointer py-1 text-sm font-medium">TCS NQT and Zoho preparation</summary>
      <div className="max-h-80 space-y-3 overflow-y-auto pb-2 pt-2">
        <div className="flex flex-wrap items-center gap-2">
          <select aria-label="Filter preparation resources" className="input-field h-8 px-2"
            value={filter} onChange={(event) => setFilter(event.target.value)}>
            <option>All</option><option value="TCS">TCS NQT</option><option>Zoho</option>
          </select>
          <button type="button" className="btn-secondary h-8 px-2" disabled={busy}
            onClick={() => void refresh()}>Refresh</button>
          {catalog?.cached && <span className="text-xs text-[var(--text-muted)]">Saved sources</span>}
        </div>
        {(busy || status) && <p role="status" className="text-sm text-[var(--text-muted)]">{busy ? "Loading sources…" : status}</p>}
        {visible?.map((resource) => (
          <article key={resource.id} className="rounded-md border border-[var(--border-subtle)] p-2.5">
            <div className="text-xs text-[var(--text-muted)]">{resource.kind === "official" ? "Official source" : "Candidate report"}</div>
            <h3 className="text-sm font-medium">{resource.title}</h3>
            <p className="my-1 text-xs text-[var(--text-secondary)]">{resource.summary}</p>
            {resource.source.startsWith("https://") &&
              <a href={resource.source} target="_blank" rel="noreferrer" className="text-xs text-[var(--info)]">Open source</a>}
          </article>
        ))}
        {visible?.length === 0 && <p className="text-xs text-[var(--text-muted)]">No resources match this filter.</p>}
      </div>
    </details>
  );
}
