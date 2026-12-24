import { invoke } from "@tauri-apps/api/core";
import { useEffect, useState } from "react";

interface LeetCodeSummary {
  submissions: number;
  solved: number;
  active_days: number;
  current_streak: number;
}

export function LeetCodeActivity() {
  const [summary, setSummary] = useState<LeetCodeSummary>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    invoke<LeetCodeSummary>("leetcode_summary").then(
      (value) => { if (active) setSummary(value); },
      (cause: unknown) => { if (active) setError(String(cause)); },
    );
    return () => { active = false; };
  }, []);

  async function importHistory(file: File) {
    setBusy(true);
    setError(undefined);
    try {
      if (file.size > 25 * 1024 * 1024) throw new Error("LeetCode export exceeds 25 MiB.");
      setSummary(await invoke<LeetCodeSummary>("import_leetcode", { contents: await file.text() }));
    } catch (cause) {
      setError(String(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-4 border-t border-[var(--border-hairline)] pt-3 text-[12px]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold text-[var(--text-secondary)]">LeetCode history on this device</h3>
        <label className="cursor-pointer rounded px-2 py-1 text-[var(--info)] focus-within:ring-2">
          {busy ? "Importing…" : "Import history"}
          <input
            type="file"
            accept=".json,application/json"
            className="sr-only"
            aria-label="Import LeetCode history"
            disabled={busy || (!summary && !error)}
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (file) void importHistory(file);
            }}
          />
        </label>
      </div>
      {error && <p role="alert" className="mt-2 text-[var(--danger)]">{error}</p>}
      {summary && (
        <p className="mt-1 text-[var(--text-muted)]" aria-live="polite">
          {summary.submissions > 0
            ? `${summary.solved} solved · ${summary.submissions} submissions · ${summary.active_days} active days · ${summary.current_streak}d streak`
            : "Import a LeetCode JSON export to see your activity."}
        </p>
      )}
    </div>
  );
}
