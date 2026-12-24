import { useEffect, useState } from "react";
import { api } from "../lib/api";
import type { SnapshotPayload } from "../types";
import { ConfirmDialog } from "./ConfirmDialog";

export function CloudSyncSettings({ apply }: { apply: (payload: SnapshotPayload) => void }) {
  const [paired, setPaired] = useState(false);
  const [busy, setBusy] = useState(false);
  const [join, setJoin] = useState(false);
  const [status, setStatus] = useState("");
  useEffect(() => { void api.workspaceSyncConfigured().then(setPaired); }, []);

  async function run(action: () => Promise<void>) {
    setStatus("");
    setBusy(true);
    try { await action(); }
    catch (error) { setStatus(String(error)); }
    finally { setBusy(false); }
  }
  const sync = (replace: boolean) => run(async () => {
    apply(await api.syncWorkspace(replace));
    setStatus("Workspace synchronized.");
  });

  return (
    <div className="space-y-2 py-3">
      <div className="font-medium">Alpha Cloud workspace sync</div>
      <div className="flex flex-wrap gap-2">
        <label className="btn-secondary cursor-pointer px-3 py-1.5 focus-within:ring-2">
          {paired ? "Replace pairing" : "Import pairing"}
          <input type="file" accept=".json" aria-label="Atlas pairing file" className="sr-only" disabled={busy}
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (file) void run(async () => {
                if (file.size > 24 * 1024) throw new Error("Atlas pairing file exceeds 24 KiB.");
                await api.pairWorkspace(await file.text());
                setPaired(true);
                setStatus("Paired. Use Sync now to publish or Join cloud workspace to download.");
              });
            }} />
        </label>
        {paired && <>
          <button className="btn-primary px-3 py-1.5" disabled={busy} onClick={() => void sync(false)}>Sync now</button>
          <button className="btn-secondary px-3 py-1.5" disabled={busy} onClick={() => setJoin(true)}>Join cloud workspace</button>
        </>}
      </div>
      <div role="status" className="text-[var(--text-muted)]">{busy ? "Connecting…" : status}</div>
      <ConfirmDialog open={join} onOpenChange={setJoin} title="Join cloud workspace"
        description="Atlas will save a recovery copy of this device's workspace and load the cloud version."
        confirmLabel="Save copy and join" onConfirm={() => sync(true)} />
    </div>
  );
}
