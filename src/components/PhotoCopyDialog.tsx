"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { findPhotoSources, findBulkPhotoSources, copyPhotos, copyPhotosToItems, type PhotoSource } from "@/lib/actions";
import { StatusPill } from "@/components/ui";

/**
 * Copy photos from another item: pick an item, then tick which of its photos to
 * copy. Two uses:
 *  - item page (`itemId`): other units of the same product are listed first;
 *  - inventory list (`bulk`): the ticked items with photos are listed first, and
 *    the photos go to every ticked item that has none (`receivers` of them).
 * In both, search finds any other item.
 */
export default function PhotoCopyDialog({
  itemId,
  bulk,
  onClose,
  onDone
}: {
  itemId?: string;
  bulk?: { itemIds: string[]; receivers: number; skipped: number };
  onClose: () => void;
  onDone?: () => void;
}) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [sources, setSources] = useState<PhotoSource[] | null>(null);
  const [source, setSource] = useState<PhotoSource | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const bulkKey = bulk?.itemIds.join(",") ?? "";

  // Look up sources as the search changes (debounced; ignores stale answers).
  useEffect(() => {
    let live = true;
    const t = setTimeout(() => {
      (bulk ? findBulkPhotoSources(bulk.itemIds, q) : findPhotoSources(itemId ?? "", q))
        .then((r) => live && setSources(r))
        .catch(() => live && setSources([]));
    }, q ? 250 : 0);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [itemId, bulkKey, q]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  function choose(s: PhotoSource) {
    setSource(s);
    setPicked(new Set(s.photoIds));
  }

  function toggle(id: string) {
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function copy() {
    if (!source || picked.size === 0) return;
    setBusy(true);
    try {
      // Keep the source's photo order.
      const ids = source.photoIds.filter((id) => picked.has(id));
      if (bulk) await copyPhotosToItems(bulk.itemIds, ids);
      else await copyPhotos(itemId ?? "", ids);
      router.refresh();
      onDone?.();
      onClose();
    } finally {
      setBusy(false);
    }
  }

  const pinned = sources?.filter((s) => s.pinned) ?? [];
  const others = sources?.filter((s) => !s.pinned) ?? [];
  const n = picked.size;
  const photosLabel = `${n} photo${n === 1 ? "" : "s"}`;
  const copyLabel = bulk ? `Copy ${photosLabel} to ${bulk.receivers} item${bulk.receivers === 1 ? "" : "s"}` : `Copy ${photosLabel}`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="photo-copy-title"
        className="flex max-h-[85vh] w-full max-w-lg flex-col rounded-xl bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
          <h2 id="photo-copy-title" className="font-semibold">
            {source ? "Choose photos to copy" : bulk ? "Copy photos to items without photos" : "Copy photos from another item"}
          </h2>
          <button type="button" onClick={onClose} className="btn-ghost px-2 py-1 text-sm" aria-label="Close">✕</button>
        </div>

        {!source ? (
          <div className="flex min-h-0 flex-1 flex-col">
            {bulk && (
              <p className="px-4 pt-3 text-sm text-slate-600">
                {bulk.receivers} of the ticked items {bulk.receivers === 1 ? "has" : "have"} no photos and will get the copies.
                {bulk.skipped > 0 && ` ${bulk.skipped} already ${bulk.skipped === 1 ? "has" : "have"} photos and will be skipped.`} Pick the item to copy from:
              </p>
            )}
            <div className="px-4 pt-3">
              <input
                autoFocus
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search your items by name"
                className="input"
                aria-label="Search items"
              />
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
              {sources === null ? (
                <p className="text-sm text-slate-500">Loading…</p>
              ) : (
                <>
                  {pinned.length > 0 && <SourceList title={bulk ? "Ticked items with photos" : "Other units of this product"} items={pinned} onPick={choose} />}
                  {others.length > 0 && <SourceList title="Search results" items={others} onPick={choose} />}
                  {pinned.length === 0 && others.length === 0 && (
                    <p className="text-sm text-slate-500">
                      {q.trim()
                        ? "No items with photos match that name."
                        : bulk
                          ? "None of the ticked items have photos. Search for an item by name."
                          : "No other units of this product have photos. Search for an item by name."}
                    </p>
                  )}
                </>
              )}
            </div>
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
              <p className="mb-3 truncate text-sm text-slate-600">
                From <span className="font-medium text-slate-800">{source.title}</span>
              </p>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                {source.photoIds.map((id) => {
                  const on = picked.has(id);
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => toggle(id)}
                      aria-pressed={on}
                      className={clsx("relative aspect-square overflow-hidden rounded-lg border-2", on ? "border-brand-500" : "border-transparent opacity-50")}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={`/api/photo/${id}?size=thumb`} alt="" className="h-full w-full object-cover" />
                      <span
                        className={clsx(
                          "absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full text-xs",
                          on ? "bg-brand-500 text-white" : "border border-white bg-black/30"
                        )}
                      >
                        {on ? "✓" : ""}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="flex items-center justify-between gap-2 border-t border-slate-200 px-4 py-3">
              <button type="button" onClick={() => setSource(null)} className="btn-ghost py-1.5 text-sm">← Back</button>
              <button type="button" onClick={copy} disabled={busy || n === 0} className="btn-primary py-1.5 text-sm">
                {busy ? "Copying…" : copyLabel}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function SourceList({ title, items, onPick }: { title: string; items: PhotoSource[]; onPick: (s: PhotoSource) => void }) {
  return (
    <div className="mb-4">
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">{title}</h3>
      <ul className="space-y-1">
        {items.map((s) => (
          <li key={s.id}>
            <button type="button" onClick={() => onPick(s)} className="flex w-full items-center gap-3 rounded-lg p-2 text-left hover:bg-slate-100">
              <div className="flex shrink-0 gap-1">
                {s.photoIds.slice(0, 3).map((id) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={id} src={`/api/photo/${id}?size=thumb`} alt="" className="h-10 w-10 rounded object-cover" />
                ))}
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium text-slate-800">{s.title}</div>
                <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-500">
                  <StatusPill status={s.status} />
                  {s.photoIds.length} photo{s.photoIds.length === 1 ? "" : "s"}
                </div>
              </div>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
