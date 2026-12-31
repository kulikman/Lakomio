import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { limit } from "@/lib/rate-limit";
import { getPublicMetadataEnv } from "@/lib/env";
import { normalizePhoto } from "./lib/photo";
import { normalizeReviewVideo } from "./lib/review-video";

export async function uploadReviewMedia(req: Request) {
  const fail = (message: string, status = 400) =>
    Response.json({ message }, { status, headers: { "Cache-Control": "no-store" } });
  const source = z.url().safeParse(req.headers.get("origin"));
  const origin = source.success ? new URL(source.data) : null;
  const canonical = new URL(getPublicMetadataEnv().NEXT_PUBLIC_APP_URL).origin;
  const sameHost =
    origin?.host === req.headers.get("host") && origin?.protocol === new URL(req.url).protocol;
  if (!origin || (!sameHost && origin.origin !== canonical))
    return fail("Недопустимый источник загрузки.", 403);
  const db = await createClient();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user) return fail("Войдите в аккаунт.", 401);
  if (!(await limit("review-upload:" + user.id, { limit: 12, windowMs: 600000 })).success)
    return fail("Много загрузок. Повторите позже.", 429);
  const max = 26 * 1024 * 1024;
  if (Number(req.headers.get("content-length")) > max) return fail("Файл слишком большой.", 413);
  const reader = req.body?.getReader();
  if (!reader) return fail("Выберите файл.");
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    for (;;) {
      const part = await reader.read();
      if (part.done) break;
      length += part.value.byteLength;
      if (length > max) {
        await reader.cancel();
        return fail("Файл слишком большой.", 413);
      }
      chunks.push(part.value);
    }
  } catch {
    return fail("Загрузка прервалась. Попробуйте ещё раз.");
  } finally {
    reader.releaseLock();
  }
  let form: FormData;
  try {
    form = await new Request(req.url, {
      method: "POST",
      headers: { "content-type": req.headers.get("content-type") ?? "" },
      body: new Uint8Array(Buffer.concat(chunks)),
    }).formData();
  } catch {
    return fail("Не удалось прочитать файл.");
  }
  const review = z.uuid().safeParse(form.get("review"));
  const file = form.get("file");
  if (!review.success || !(file instanceof File)) return fail("Выберите фото или видео.");
  const own = await db.from("shop_reviews").select("id,status").eq("id", review.data).maybeSingle();
  if (own.error || own.data?.status !== "draft") return fail("Отзыв недоступен для вложений.", 403);
  const kind = file.type.startsWith("video/") ? "video" : "photo";
  let bytes: Buffer,
    poster: Buffer | null = null,
    duration: number | null = null;
  try {
    if (kind === "video") {
      const video = await normalizeReviewVideo(file);
      bytes = video.bytes;
      poster = video.poster;
      duration = video.duration;
    } else bytes = await normalizePhoto(file);
  } catch (error) {
    return fail(
      error && typeof error === "object" && "code" in error && error.code === "ENOENT"
        ? "Приём видео временно недоступен. Отзыв и фото можно сохранить сейчас."
        : "Не удалось обработать файл. Фото: JPEG/PNG/WebP до 5 МБ; видео: MP4/MOV/WebM до 25 МБ и 30 секунд."
    );
  }
  const id = randomUUID();
  const path = review.data + "/" + id;
  const storage = createAdminClient().storage.from("review-media");
  const main = path + (kind === "video" ? ".mp4" : ".webp");
  const paths = [main, ...(poster ? [path + "-poster.webp"] : [])];
  const uploaded = await storage.upload(main, bytes, {
    contentType: kind === "video" ? "video/mp4" : "image/webp",
    upsert: false,
  });
  if (uploaded.error) return fail("Хранилище недоступно. Повторите загрузку.", 503);
  if (
    poster &&
    (await storage.upload(paths[1]!, poster, { contentType: "image/webp", upsert: false })).error
  ) {
    await storage.remove(paths);
    return fail("Не удалось сохранить обложку видео. Повторите загрузку.", 503);
  }
  const attached = await createAdminClient().rpc("attach_review_media", {
    p_actor: user.id,
    p_review: review.data,
    p_id: id,
    p_kind: kind,
    p_duration: duration,
  });
  if (attached.error) {
    const check = await db.rpc("review_media_access", { p_id: id });
    if (check.error)
      return fail("Ответ не получен. Обновите список вложений перед повторной загрузкой.", 503);
    if (!check.data) {
      await storage.remove(paths);
      return fail("Не удалось добавить вложение.", 503);
    }
  } else if (attached.data !== "ok") {
    await storage.remove(paths);
    return fail(
      attached.data === "limit"
        ? "Можно добавить до 5 фото и 1 видео."
        : "Отзыв уже опубликован или недоступен."
    );
  }
  return Response.json({ id, kind, duration }, { headers: { "Cache-Control": "no-store" } });
}
