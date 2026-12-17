"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import InfoTip from "@/components/InfoTip";
import { importInventoryCsv, importSalesCsv, type ImportResult } from "@/lib/actions";
import { CHUNK_BYTES, MAX_BACKUP_BYTES } from "@/lib/restore-limits";
import type { RestoreResult } from "@/lib/restore";

type RestoreReply = { error?: string } & Partial<Pick<RestoreResult, "counts" | "photoFiles" | "photoProblems">>;

// Kept outside the component: a restored menu layout or theme redraws the whole
// page, which would otherwise wipe the result (and any photo warning) off the screen.
let lastReply: RestoreReply | null = null;

const gb = (n: number) => `${(n / 1024 ** 3).toFixed(1)} GB`;

/** POST to the restore endpoint. With `retries`, tries again if the connection or
 *  server hiccups (not when the server has given a reason to stop). */
async function post(query: string, body?: Blob, retries = 0): Promise<RestoreReply> {
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(`/api/restore?${query}`, { method: "POST", body });
      const reply = (await res.json()) as RestoreReply;
      if (res.ok || reply.error) return reply;
    } catch {
      /* dropped connection, or a reply that isn't ours: retry below */
    }
    if (attempt >= retries) throw new Error("no reply");
    await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
  }
}

async function uploadAndRestore(file: File, onProgress: (text: string) => void): Promise<RestoreReply> {
  if (file.size > MAX_BACKUP_BYTES) {
    return { error: `That file is ${gb(file.size)}. The largest backup that can be restored here is ${gb(MAX_BACKUP_BYTES)}.` };
  }
  try {
    for (let offset = 0; offset < file.size; offset += CHUNK_BYTES) {
      onProgress(`Uploading… ${Math.floor((offset / file.size) * 100)}%`);
      const reply = await post(`offset=${offset}`, file.slice(offset, offset + CHUNK_BYTES), 4);
      if (reply.error) return reply;
    }
  } catch {
    return { error: "The upload was interrupted, so nothing was restored. Check your connection and try again." };
  }
  onProgress("Restoring…");
  try {
    return await post(`finish=${file.size}`);
  } catch {
    return { error: "Lost contact with the server while it was restoring. Reload the page to see what came through, then restore the same file again: it only adds what's missing." };
  }
}

export function BackupRestore() {
  const router = useRouter();
  const [res, setRes] = useState<RestoreReply | null>(lastReply);
  const [busy, setBusy] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const file = new FormData(e.currentTarget).get("file") as File | null;
    if (!file || file.size === 0) return;
    if (!window.confirm("Restore this backup? It adds any records that are missing — it never deletes or overwrites what you already have.")) return;
    setBusy("Uploading…");
    setRes((lastReply = null));
    setRes((lastReply = await uploadAndRestore(file, setBusy)));
    setBusy(null);
    router.refresh();
  }

  const added = Object.entries(res?.counts ?? {}).filter(([, n]) => n > 0);
  const photoFiles = res?.photoFiles ?? 0;
  const problems = res?.photoProblems;

  return (
    <div className="rounded-lg border border-brand-100 bg-brand-50/40 p-3">
      <div className="text-sm font-medium">Full backup &amp; restore</div>
      <p className="mb-2 text-xs text-slate-500">
        A complete snapshot of all your records (lots, items, products, families, sales, expenses, locations, settings). The <b>.zip</b> also bundles your photo image files; the <b>.json</b> is data-only (smaller). Restore accepts either.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <a href="/api/export?type=backup-zip" className="btn-primary py-1.5 text-sm">Download .zip (with photos)</a>
        <a href="/api/export?type=backup" className="btn-ghost py-1.5 text-sm">Download .json (data only)</a>
        <form onSubmit={onSubmit} className="flex flex-wrap items-center gap-2">
          <input type="file" name="file" accept=".json,.zip,application/json,application/zip" required className="text-sm" />
          <button className="btn-ghost py-1.5 text-sm" disabled={!!busy}>{busy ?? "Restore"}</button>
        </form>
      </div>
      {busy && <p className="mt-2 text-xs text-slate-500">Keep this page open until it finishes.</p>}
      {res?.error && <p className="mt-2 text-sm text-red-600">{res.error}</p>}
      {res?.counts && (
        <p className="mt-2 text-sm text-slate-600">
          {added.length === 0 && photoFiles === 0 ? (
            "✓ Nothing to add: everything in this backup is already here."
          ) : (
            <>
              ✓ Restored {added.reduce((a, [, n]) => a + n, 0)} records
              {photoFiles > 0 && ` and ${photoFiles} photo file${photoFiles === 1 ? "" : "s"}`}
              {added.length > 0 && <span className="text-slate-400"> ({added.map(([k, n]) => `${n} ${k === "saleItems" ? "sale lines" : k}`).join(", ")})</span>}
            </>
          )}
        </p>
      )}
      {problems && (
        <p className="mt-2 text-sm text-amber-700">
          ⚠ {problems.count} photo{problems.count === 1 ? "" : "s"} couldn&apos;t be restored, on: {problems.items.join(", ")}
          {problems.count > problems.items.length && problems.items.length >= 5 ? " and others" : ""}.{" "}
          {problems.dataOnly
            ? "A .json backup has no image files. If you have the .zip, restore that too."
            : "Missing or damaged in this backup. If you have another .zip, restore that too."}
        </p>
      )}
    </div>
  );
}

function Result({ res }: { res: ImportResult }) {
  if (res.error) return <p className="mt-2 text-sm text-red-600">{res.error}</p>;
  return (
    <p className="mt-2 text-sm text-slate-600">
      ✓ Created <b>{res.created}</b>.
      {res.skipped.length > 0 && (
        <> Skipped {res.skipped.length}: <span className="text-slate-400">{res.skipped.slice(0, 8).join(", ")}{res.skipped.length > 8 ? "…" : ""}</span></>
      )}
    </p>
  );
}

function ImportOne({
  label,
  hint,
  tip,
  action,
  templateHref
}: {
  label: string;
  hint: string;
  tip?: string;
  action: (fd: FormData) => Promise<ImportResult>;
  templateHref?: string;
}) {
  const [res, setRes] = useState<ImportResult | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setRes(null);
    const fd = new FormData(e.currentTarget);
    try {
      setRes(await action(fd));
    } catch {
      setRes({ created: 0, skipped: [], error: "Import failed — check the CSV format." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="rounded-lg border border-slate-100 p-3">
      <div className="flex items-center gap-1.5 text-sm font-medium">
        {label}
        {tip && <InfoTip text={tip} />}
      </div>
      <p className="mb-2 text-xs text-slate-400">{hint}</p>
      <div className="flex flex-wrap items-center gap-2">
        <input type="file" name="file" accept=".csv,text/csv" required className="text-sm" />
        <button className="btn-ghost py-1.5 text-sm" disabled={busy}>{busy ? "Importing…" : "Import"}</button>
        {templateHref && (
          <a href={templateHref} className="text-xs text-brand-600 hover:underline" title="A CSV with the right headers + two example rows to overwrite">
            ⬇ Download template
          </a>
        )}
      </div>
      {res && <Result res={res} />}
    </form>
  );
}

/** CSV imports (inventory + sales) with their templates. */
export function CsvImports() {
  return (
    <div className="space-y-3">
      <ImportOne
        label="Import inventory"
        tip="Imports are additive — they only create new records and never overwrite existing data. Start from the templates above — they include two example rows to overwrite."
        hint="CSV columns: title (required), sku, category, condition, status, source, location, costUsd, costJpy, estimatedValue, purchasedAt, dateApprox (yes = best-guess date), type (personal), notes. Each row creates a new single item."
        action={importInventoryCsv}
        templateHref="/api/export?type=template-inventory"
      />
      <ImportOne
        label="Import sales"
        hint="CSV columns: sku or title (to match an existing unsold item), salePrice, platform, soldAt, shippingFee, ebayFee, mercariFee, adFee. Each row records a sale."
        action={importSalesCsv}
        templateHref="/api/export?type=template-sales"
      />
    </div>
  );
}

export default function ImportPanel() {
  return (
    <div className="space-y-3">
      <BackupRestore />
      <CsvImports />
    </div>
  );
}
