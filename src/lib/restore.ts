import "server-only";
import { randomBytes } from "crypto";
import { existsSync } from "fs";
import { mkdir, open, readdir, readFile, rename, rm, stat, writeFile } from "fs/promises";
import path from "path";
import { crc32 } from "zlib";
import type { Entry, ZipFile } from "yauzl";
import { prisma } from "./db";
import { rebalanceBundles } from "./bundles";
import { isValidTz } from "./tz";
import { UPLOAD_DIR, encodePhoto, isPhotoId, isStoredPhoto, parsePhotoFileName, photoPath } from "./uploads";
import { MAX_BACKUP_BYTES } from "./restore-limits";

// Restoring a full backup (the files made by /api/export?type=backup and
// backup-zip). The browser sends the file in pieces (api/restore/route.ts), they
// are put together on disk, and the zip is then read one photo at a time, so a
// backup of many GB never has to fit in memory.

/** A problem to show the user as is. */
export class RestoreError extends Error {}

// ─────────────── receiving the file ───────────────

// Kept in the uploads folder because it's the only roomy writable place: the
// container's filesystem is read-only and its /tmp is memory.
const PART_PREFIX = ".restore-";
const STALE_MS = 24 * 60 * 60 * 1000;

const partPath = (userId: string) => path.join(UPLOAD_DIR, `${PART_PREFIX}${userId}.part`);

/** Remove what interrupted restores left behind. */
async function cleanUpStale() {
  for (const f of await readdir(UPLOAD_DIR)) {
    if (!f.startsWith(PART_PREFIX)) continue;
    const fp = path.join(UPLOAD_DIR, f);
    const s = await stat(fp).catch(() => null);
    if (s && Date.now() - s.mtimeMs > STALE_MS) await rm(fp, { force: true });
  }
}

/**
 * Save one piece of the backup at `offset`. Offset 0 starts over. Sending the same
 * piece again is harmless, so the browser can retry after a dropped connection.
 */
export async function saveChunk(userId: string, offset: number, chunk: Buffer): Promise<void> {
  if (offset + chunk.length > MAX_BACKUP_BYTES) throw new RestoreError("That backup is too large to restore");
  await mkdir(UPLOAD_DIR, { recursive: true });
  if (offset === 0) await cleanUpStale();
  try {
    const fh = await open(partPath(userId), offset === 0 ? "w" : "r+");
    try {
      if ((await fh.stat()).size < offset) throw new RestoreError("The upload was interrupted. Please try again.");
      await fh.truncate(offset);
      for (let done = 0; done < chunk.length; ) {
        done += (await fh.write(chunk, done, chunk.length - done, offset + done)).bytesWritten;
      }
    } finally {
      await fh.close();
    }
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    if (code === "ENOENT") throw new RestoreError("The upload was interrupted. Please try again.");
    if (code === "ENOSPC") {
      await rm(partPath(userId), { force: true });
      throw new RestoreError("The server doesn't have enough free disk space for this backup. Nothing was restored.");
    }
    throw e;
  }
}

// ─────────────── restoring it ───────────────

export interface RestoreResult {
  /** Records added, per kind. */
  counts: Record<string, number>;
  /** Photos whose image file was written (not counting ones already in place). */
  photoFiles: number;
  /** Photos left without a good image file: how many, and some of their items. */
  photoProblems: { count: number; items: string[]; dataOnly: boolean } | null;
}

const MAX_ENTRIES = 200_000;
const MAX_JSON = 200 * 1024 * 1024;
const MAX_PHOTO = 50 * 1024 * 1024;

/** Restore the uploaded file (all `size` bytes of it) into the user's account. */
export async function restoreUpload(userId: string, size: number): Promise<RestoreResult> {
  // Renamed first, so another upload starting now can't change it mid-read.
  const file = path.join(UPLOAD_DIR, `${PART_PREFIX}${userId}-${randomBytes(6).toString("hex")}.tmp`);
  try {
    await rename(partPath(userId), file);
  } catch {
    throw new RestoreError("The upload was interrupted. Please try again.");
  }
  try {
    if ((await stat(file)).size !== size) throw new RestoreError("The upload was incomplete. Please try again.");
    return await restoreFile(userId, file, size);
  } finally {
    await rm(file, { force: true });
  }
}

async function restoreFile(userId: string, file: string, size: number): Promise<RestoreResult> {
  if (!(await looksLikeZip(file))) {
    if (size > MAX_JSON) throw new RestoreError("That file isn't a ResellFlow backup (.zip or .json)");
    const data = parseBackup(await readFile(file), "That file isn't a ResellFlow backup (.zip or .json), or it's incomplete");
    return finish(userId, data, null);
  }

  const { openPromise } = await import("yauzl");
  const unreadable = "Couldn't read that .zip file. It may be incomplete or damaged.";
  const zip = await openPromise(file, { lazyEntries: true, autoClose: false }).catch(() => {
    throw new RestoreError(unreadable);
  });
  try {
    if (zip.entryCount > MAX_ENTRIES) throw new RestoreError("That .zip is too large to restore");
    let json: Entry | null = null;
    // Only "<photoId>.jpg" / "<photoId>.thumb.jpg" at the zip root are photo files;
    // everything else (other names, folders) is ignored.
    const photos = new Map<string, Entry>();
    let declared = 0;
    try {
      for await (const e of zip.eachEntry()) {
        declared += e.uncompressedSize;
        if (e.fileName === "backup.json") json ??= e;
        else {
          const p = parsePhotoFileName(e.fileName);
          if (p && !photos.has(e.fileName)) photos.set(e.fileName, e);
        }
      }
    } catch {
      throw new RestoreError(unreadable);
    }
    if (!json) throw new RestoreError("That .zip has no backup.json, so it isn't a ResellFlow backup");
    // Zip-bomb guard: declared sizes are checked before decompressing anything, and
    // yauzl stops an entry that goes past its declared size.
    if (declared > MAX_BACKUP_BYTES || json.uncompressedSize > MAX_JSON) throw new RestoreError("That .zip is too large to restore");
    const damaged = "The data in that backup is damaged. Nothing was restored.";
    const buf = await readEntry(zip, json).catch(() => {
      throw new RestoreError(damaged);
    });
    return await finish(userId, parseBackup(buf, damaged), { zip, photos });
  } finally {
    zip.close();
  }
}

async function looksLikeZip(file: string): Promise<boolean> {
  const fh = await open(file, "r");
  try {
    const b = Buffer.alloc(2);
    await fh.read(b, 0, 2, 0);
    return b.toString("latin1") === "PK";
  } finally {
    await fh.close();
  }
}

function parseBackup(buf: Buffer, invalid: string): any {
  let parsed: any;
  try {
    parsed = JSON.parse(buf.toString("utf8"));
  } catch {
    throw new RestoreError(invalid);
  }
  if (parsed?.app !== "resellflow" || !parsed.data) throw new RestoreError("That file isn't a ResellFlow backup");
  return parsed.data;
}

/** A zip entry's contents. Throws if they're damaged (yauzl doesn't check the checksum). */
async function readEntry(zip: ZipFile, entry: Entry): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const c of await zip.openReadStreamPromise(entry)) chunks.push(c as Buffer);
  const buf = Buffer.concat(chunks);
  if (crc32(buf) !== entry.crc32) throw new Error("checksum mismatch");
  return buf;
}

async function finish(userId: string, data: any, files: { zip: ZipFile; photos: Map<string, Entry> } | null): Promise<RestoreResult> {
  let counts: Record<string, number>;
  try {
    counts = await applyRestore(userId, data);
  } catch (e) {
    console.error("restore failed:", e);
    throw new RestoreError("The records in that backup couldn't be read. Nothing was restored.");
  }
  await rebalanceBundles(userId);
  return { counts, ...(await restorePhotos(userId, data, files)) };
}

/**
 * Put the backup's image files back, and work out which photos are left without
 * one. Only for photo records this user owns (a backup can't overwrite someone
 * else's photo), and only files in this app's stored format (JPEG ≤1600px, checked
 * from the header without decoding).
 */
async function restorePhotos(
  userId: string,
  data: any,
  files: { zip: ZipFile; photos: Map<string, Entry> } | null
): Promise<Pick<RestoreResult, "photoFiles" | "photoProblems">> {
  const inBackup = new Set((Array.isArray(data.photos) ? data.photos : []).map((p: any) => p?.id));
  const mine = (await prisma.photo.findMany({ where: { userId }, select: { id: true, item: { select: { title: true } } } })).filter((p) => inBackup.has(p.id));

  /** The file if it's in the zip and sound; null if it's absent; "damaged" otherwise. */
  const fromZip = async (id: string, thumb: boolean): Promise<Buffer | null | "damaged"> => {
    const entry = files?.photos.get(`${id}${thumb ? ".thumb" : ""}.jpg`);
    if (!files || !entry) return null;
    if (entry.uncompressedSize > MAX_PHOTO) return "damaged";
    try {
      const buf = await readEntry(files.zip, entry);
      return (await isStoredPhoto(buf)) ? buf : "damaged";
    } catch {
      return "damaged";
    }
  };

  let photoFiles = 0;
  const problems: string[] = [];
  for (const p of mine) {
    const dest = photoPath(p.id);
    const thumbDest = photoPath(p.id, true);
    if (!dest || !thumbDest) continue;
    const full = await fromZip(p.id, false);
    let thumb = await fromZip(p.id, true);
    // A lost thumbnail can be made again from the photo itself.
    if (Buffer.isBuffer(full) && !Buffer.isBuffer(thumb) && (thumb === "damaged" || !existsSync(thumbDest))) {
      thumb = await encodePhoto(full, true).catch(() => "damaged" as const);
    }
    try {
      if (Buffer.isBuffer(full) && (await writePhoto(dest, full))) photoFiles++;
      if (Buffer.isBuffer(thumb)) await writePhoto(thumbDest, thumb);
    } catch (e) {
      console.error("restore: couldn't save a photo:", e);
      throw new RestoreError(
        "Your records were restored, but the server couldn't save all the photos. Check its free disk space, then restore the same file again to add the rest."
      );
    }
    if (full === "damaged" || (full === null && !existsSync(dest))) problems.push(p.item.title);
  }
  return {
    photoFiles,
    photoProblems: problems.length ? { count: problems.length, items: [...new Set(problems)].slice(0, 5), dataOnly: !files } : null
  };
}

/** Write a photo unless that exact file is already there. Goes through a temporary
 *  file, so a full disk can't leave a half-written photo. True if written. */
async function writePhoto(dest: string, data: Buffer): Promise<boolean> {
  const current = await readFile(dest).catch(() => null);
  if (current?.equals(data)) return false;
  const tmp = path.join(UPLOAD_DIR, `${PART_PREFIX}${randomBytes(6).toString("hex")}.tmp`);
  try {
    await writeFile(tmp, data);
    await rename(tmp, dest);
  } catch (e) {
    await rm(tmp, { force: true }).catch(() => {});
    throw e;
  }
  return true;
}

// ─────────────── records ───────────────

/**
 * Insert a backup's records for a user. Non-destructive + idempotent: records go
 * in with their original IDs and skipDuplicates, so anything already present is
 * left untouched. Dangling references (to records that didn't come through) are
 * dropped so foreign keys stay valid.
 */
async function applyRestore(uid: string, d: any): Promise<Record<string, number>> {
  const D = (v: unknown) => (v ? new Date(v as string) : undefined);
  const counts: Record<string, number> = {};

  await prisma.$transaction(
    async (tx) => {
      const idsOf = async (model: "location" | "family" | "product" | "purchase" | "item" | "sale") =>
        new Set((await (tx as any)[model].findMany({ where: { userId: uid }, select: { id: true } })).map((r: any) => r.id));

      // 0) Locations (referenced by purchases)
      if (Array.isArray(d.locations) && d.locations.length) {
        const r = await tx.location.createMany({
          data: d.locations.map((l: any) => ({ id: l.id, userId: uid, name: l.name, kind: l.kind ?? null, notes: l.notes ?? null, createdAt: D(l.createdAt) })),
          skipDuplicates: true
        });
        counts.locations = r.count;
      }
      const locationIds = await idsOf("location");

      // 0b) Families (referenced by products). Older backups have none.
      if (Array.isArray(d.families) && d.families.length) {
        const r = await tx.family.createMany({
          data: d.families.map((f: any) => ({ id: f.id, userId: uid, name: String(f.name ?? "Family").slice(0, 200), createdAt: D(f.createdAt) })),
          skipDuplicates: true
        });
        counts.families = r.count;
      }
      const familyIds = await idsOf("family");

      // 1) Products
      if (Array.isArray(d.products) && d.products.length) {
        const r = await tx.product.createMany({
          data: d.products.map((p: any) => ({ id: p.id, userId: uid, name: p.name, normalizedKey: p.normalizedKey, category: p.category ?? null, sku: p.sku ?? null, compPrice: p.compPrice ?? null, compNotes: p.compNotes ?? null, familyId: p.familyId && familyIds.has(p.familyId) ? p.familyId : null, familyLabel: p.familyId && familyIds.has(p.familyId) ? p.familyLabel ?? null : null, notSameAs: Array.isArray(p.notSameAs) ? p.notSameAs.map(String) : [], notFamilyWith: Array.isArray(p.notFamilyWith) ? p.notFamilyWith.map(String) : [] })),
          skipDuplicates: true
        });
        counts.products = r.count;
      }
      const productIds = await idsOf("product");

      // 2) Purchases
      if (Array.isArray(d.purchases) && d.purchases.length) {
        const r = await tx.purchase.createMany({
          data: d.purchases.map((p: any) => ({ id: p.id, userId: uid, kind: p.kind, title: p.title, source: p.source, locationId: p.locationId && locationIds.has(p.locationId) ? p.locationId : null, isPersonal: !!p.isPersonal, purchasedAt: D(p.purchasedAt), purchasedAtApprox: !!p.purchasedAtApprox, costUsd: p.costUsd ?? 0, costJpy: p.costJpy ?? null, taxUsd: p.taxUsd ?? 0, taxJpy: p.taxJpy ?? null, fxRate: p.fxRate ?? null, notes: p.notes ?? null })),
          skipDuplicates: true
        });
        counts.purchases = r.count;
      }
      const purchaseIds = await idsOf("purchase");

      // 3) Items — need a valid lot; drop a missing product reference to null.
      const items = (d.items ?? []).filter((i: any) => purchaseIds.has(i.purchaseId));
      if (items.length) {
        const r = await tx.item.createMany({
          data: items.map((i: any) => ({ id: i.id, userId: uid, purchaseId: i.purchaseId, productId: i.productId && productIds.has(i.productId) ? i.productId : null, title: i.title, status: i.status, condition: i.condition ?? null, estimatedValue: i.estimatedValue ?? null, costOverrideUsd: i.costOverrideUsd ?? null, costOverrideJpy: i.costOverrideJpy ?? null, notes: i.notes ?? null, createdAt: D(i.createdAt), writtenOffAt: i.writtenOffAt ? D(i.writtenOffAt) : null })),
          skipDuplicates: true
        });
        counts.items = r.count;
      }
      const itemIds = await idsOf("item");

      // 4) Sales
      if (Array.isArray(d.sales) && d.sales.length) {
        const r = await tx.sale.createMany({
          data: d.sales.map((s: any) => ({ id: s.id, userId: uid, platform: s.platform, soldAt: D(s.soldAt), fxRate: s.fxRate ?? null, shippingFee: s.shippingFee ?? 0, ebayFee: s.ebayFee ?? 0, mercariFee: s.mercariFee ?? 0, adFee: s.adFee ?? 0, shippingFeeJpy: s.shippingFeeJpy ?? null, ebayFeeJpy: s.ebayFeeJpy ?? null, mercariFeeJpy: s.mercariFeeJpy ?? null, adFeeJpy: s.adFeeJpy ?? null, bundleTotal: s.bundleTotal ?? null, bundleTotalJpy: s.bundleTotalJpy ?? null, bundleReviewed: s.bundleReviewed ?? false, notes: s.notes ?? null })),
          skipDuplicates: true
        });
        counts.sales = r.count;
      }
      const saleIds = await idsOf("sale");

      // 5) Sale lines — both ends must exist.
      const lines = (d.saleItems ?? []).filter((l: any) => saleIds.has(l.saleId) && itemIds.has(l.itemId));
      if (lines.length) {
        const r = await tx.saleItem.createMany({
          data: lines.map((l: any) => ({ id: l.id, saleId: l.saleId, itemId: l.itemId, salePrice: l.salePrice ?? 0, priceJpy: l.priceJpy ?? null, allocated: l.allocated ?? false })),
          skipDuplicates: true
        });
        counts.saleItems = r.count;
      }

      // 6) Expenses — null out any attachment whose target didn't come through.
      if (Array.isArray(d.expenses) && d.expenses.length) {
        const r = await tx.expense.createMany({
          data: d.expenses.map((e: any) => ({ id: e.id, userId: uid, date: D(e.date), category: e.category, description: e.description ?? null, amountUsd: e.amountUsd ?? 0, amountJpy: e.amountJpy ?? null, purchaseId: e.purchaseId && purchaseIds.has(e.purchaseId) ? e.purchaseId : null, itemId: e.itemId && itemIds.has(e.itemId) ? e.itemId : null, saleId: e.saleId && saleIds.has(e.saleId) ? e.saleId : null, createdAt: D(e.createdAt) })),
          skipDuplicates: true
        });
        counts.expenses = r.count;
      }

      // 7) Photos — metadata only; the files are handled in restorePhotos().
      // Ids become file names, so only well-formed ids are accepted.
      const photos = (d.photos ?? []).filter((ph: any) => isPhotoId(ph.id) && itemIds.has(ph.itemId));
      if (photos.length) {
        const r = await tx.photo.createMany({
          data: photos.map((ph: any) => ({ id: ph.id, userId: uid, itemId: ph.itemId, order: ph.order ?? 0, createdAt: D(ph.createdAt) })),
          skipDuplicates: true
        });
        counts.photos = r.count;
      }

      // 8) Settings — taken from the backup only while the account's own settings
      // are still the untouched defaults (a new account, e.g. moving to a fresh
      // install). Settings someone has already changed are never overwritten.
      if (d.settings) {
        const restored = { ...settingsFromBackup(d.settings), ...(isValidTz(d.settings.timezone) ? { timezone: d.settings.timezone as string } : {}) };
        const current = await tx.settings.findUnique({ where: { userId: uid } });
        if (!current) {
          await tx.settings.create({ data: { userId: uid, ...restored } });
          counts.settings = 1;
        } else if (hasDefaultSettings(current)) {
          await tx.settings.update({ where: { userId: uid }, data: restored });
          counts.settings = 1;
        }
      }
    },
    { timeout: 120000, maxWait: 15000 }
  );

  return counts;
}

// Settings schema defaults (prisma/schema.prisma). An account whose settings all
// still match these has never changed them, so a restore may fill them in.
const DEFAULT_SETTINGS = {
  ebayFeePct: 0.1325,
  ebayFlatFee: 0.4,
  mercariFeePct: 0.1,
  adFeePct: 0.02,
  defaultShipping: 0,
  upcLookup: false,
  homeCurrency: "USD",
  fxMode: "live",
  singleCurrency: false,
  fxLive: false,
  fxManualRate: 150,
  theme: "light",
  navLayout: "top"
};

function hasDefaultSettings(s: Record<string, unknown>): boolean {
  return Object.entries(DEFAULT_SETTINGS).every(([k, v]) => s[k] === v);
}

/** A backup's settings, checked field by field. Anything missing or out of range
 *  (older backups lack the newer fields) falls back to the default. */
function settingsFromBackup(s: any): typeof DEFAULT_SETTINGS {
  const num = (v: unknown, def: number, max: number) => (typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= max ? v : def);
  const D = DEFAULT_SETTINGS;
  return {
    ebayFeePct: num(s.ebayFeePct, D.ebayFeePct, 1),
    ebayFlatFee: num(s.ebayFlatFee, D.ebayFlatFee, 1000),
    mercariFeePct: num(s.mercariFeePct, D.mercariFeePct, 1),
    adFeePct: num(s.adFeePct, D.adFeePct, 1),
    defaultShipping: num(s.defaultShipping, D.defaultShipping, 100000),
    upcLookup: s.upcLookup === true,
    homeCurrency: s.homeCurrency === "JPY" ? "JPY" : "USD",
    fxMode: s.fxMode === "historical" ? "historical" : "live",
    singleCurrency: s.singleCurrency === true,
    fxLive: s.fxLive === true,
    fxManualRate: typeof s.fxManualRate === "number" && Number.isFinite(s.fxManualRate) && s.fxManualRate > 0 ? s.fxManualRate : D.fxManualRate,
    theme: ["light", "cream", "dark", "system"].includes(s.theme) ? s.theme : D.theme,
    navLayout: s.navLayout === "side" ? "side" : D.navLayout
  };
}
