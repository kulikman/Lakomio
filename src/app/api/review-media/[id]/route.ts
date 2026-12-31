import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
export const runtime = "nodejs";
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const absent = () =>
    new Response(null, { status: 404, headers: { "Cache-Control": "private, no-store" } });
  if (!z.uuid().safeParse(id).success) return absent();
  const db = await createClient();
  const { data, error } = await db.rpc("review_media_access", { p_id: id });
  const access = z.object({ review: z.uuid(), kind: z.enum(["photo", "video"]) }).safeParse(data);
  if (error || !access.success) return absent();
  const poster = new URL(req.url).searchParams.get("poster") === "1";
  const photo = poster || access.data.kind === "photo";
  const suffix = poster && access.data.kind === "video" ? "-poster.webp" : photo ? ".webp" : ".mp4";
  const { data: file } = await createAdminClient()
    .storage.from("review-media")
    .download(access.data.review + "/" + id + suffix);
  if (!file) return absent();
  const headers: Record<string, string> = {
    "Content-Type": photo ? "image/webp" : "video/mp4",
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
    "Accept-Ranges": "bytes",
    "Content-Length": String(file.size),
  };
  const range = req.headers.get("range");
  if (!range) return new Response(file, { headers });
  const match = /^bytes=(\d*)-(\d*)$/.exec(range);
  const start = match?.[1] ? Number(match[1]) : Math.max(0, file.size - Number(match?.[2]));
  const end = match?.[1] && match[2] ? Math.min(Number(match[2]), file.size - 1) : file.size - 1;
  if (
    !match ||
    (!match[1] && !match[2]) ||
    !Number.isSafeInteger(start) ||
    !Number.isSafeInteger(end) ||
    start < 0 ||
    start > end ||
    start >= file.size
  )
    return new Response(null, {
      status: 416,
      headers: { ...headers, "Content-Range": `bytes */${file.size}`, "Content-Length": "0" },
    });
  return new Response(file.slice(start, end + 1), {
    status: 206,
    headers: {
      ...headers,
      "Content-Range": `bytes ${start}-${end}/${file.size}`,
      "Content-Length": String(end - start + 1),
    },
  });
}
