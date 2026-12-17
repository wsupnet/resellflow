import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getSessionUser } from "@/lib/auth";
import { isCrossSite } from "@/lib/origin";
import { readBodyLimited } from "@/lib/body";
import { CHUNK_BYTES } from "@/lib/restore-limits";
import { RestoreError, restoreUpload, saveChunk } from "@/lib/restore";

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

/**
 * Restore a backup file, sent in pieces so its size isn't limited by what fits in
 * one request or in memory:
 *   POST ?offset=<bytes>  body = the next piece (at most CHUNK_BYTES); 0 starts over
 *   POST ?finish=<total>  restores the file once every piece has arrived
 */
export async function POST(req: Request) {
  if (isCrossSite(req)) return fail("Invalid request", 403);
  const user = await getSessionUser();
  if (!user) return fail("You've been signed out. Sign in and try again.", 401);

  const sp = new URL(req.url).searchParams;
  const bytes = (k: string) => (/^\d{1,15}$/.test(sp.get(k) ?? "") ? Number(sp.get(k)) : null);
  const offset = bytes("offset");
  const total = bytes("finish");

  try {
    if (offset !== null) {
      const body = await readBodyLimited(req, CHUNK_BYTES);
      if (!body.ok) return fail("Invalid request", body.status);
      await saveChunk(user.id, offset, body.data);
      return NextResponse.json({ ok: true });
    }
    if (total !== null) {
      const result = await restoreUpload(user.id, total);
      revalidatePath("/", "layout");
      return NextResponse.json(result);
    }
  } catch (e) {
    if (e instanceof RestoreError) return fail(e.message, 422);
    throw e;
  }
  return fail("Invalid request", 400);
}
