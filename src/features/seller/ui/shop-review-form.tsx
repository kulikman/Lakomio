"use client";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ReviewMedia, type ReviewMediaItem } from "@/components/review-media";
import {
  beginShopReview,
  listOwnReviewMedia,
  publishShopReview,
  removeOwnReviewMedia,
} from "../review-actions";
import { field, primary, quiet } from "./work-styles";
export function ShopReviewForm({
  order,
  initialReview,
  initialMedia,
}: {
  order: string;
  initialReview: string | null;
  initialMedia: ReviewMediaItem[];
}) {
  const [review, setReview] = useState(initialReview);
  const [media, setMedia] = useState(initialMedia);
  const [stars, setStars] = useState(5);
  const [body, setBody] = useState("");
  const [status, setStatus] = useState("");
  const [published, setPublished] = useState(false);
  const [pending, start] = useTransition();
  const fileInput = useRef<HTMLInputElement>(null);
  const router = useRouter();
  async function ensureReview() {
    const id = review ?? (await beginShopReview(order));
    if (!id) throw new Error("Заказ ещё не выдан или отзыв недоступен.");
    setReview(id);
    return id;
  }
  async function refreshMedia(id: string) {
    const current = await listOwnReviewMedia(id);
    if (!current) throw new Error("Не удалось обновить вложения");
    setMedia(current);
  }
  return (
    <section className="border-border bg-card rounded-3xl border p-5">
      <h2 className="text-xl font-bold">Как вам десерт?</h2>
      <p className="text-muted-foreground mt-2 text-sm">
        Один отзыв об этом заказе. Фото и видео — по желанию. Публикуйте свои материалы без чужих
        личных данных; для узнаваемых людей получите согласие.
      </p>
      {published ? (
        <p className="text-success mt-4" role="status">
          Отзыв опубликован. Спасибо!
        </p>
      ) : (
        <form
          className="mt-4 space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (pending) return;
            setStatus("");
            start(async () => {
              try {
                const id = await ensureReview();
                const result = await publishShopReview(id, stars, body);
                setStatus(result.message);
                if (result.ok) {
                  setPublished(true);
                  router.refresh();
                }
              } catch {
                setStatus("Не удалось опубликовать. Текст сохранён в форме — повторите попытку.");
              }
            });
          }}
        >
          <fieldset className="min-w-0 space-y-4" disabled={pending}>
            <label className="block">
              Ваша оценка
              <select
                aria-label="Ваша оценка"
                className={field}
                value={stars}
                onChange={(event) => setStars(Number(event.target.value))}
              >
                {[5, 4, 3, 2, 1].map((n) => (
                  <option key={n} value={n}>
                    {n} из 5 · {"★".repeat(n)}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              Отзыв
              <textarea
                aria-label="Отзыв"
                className={field}
                value={body}
                onChange={(event) => setBody(event.target.value)}
                required
                minLength={3}
                maxLength={3000}
                rows={5}
              />
            </label>
            <div className="rounded-2xl border p-3">
              <p className="text-sm">
                До 5 фото (JPEG/PNG/WebP, 5 МБ) и 1 видео (MP4/MOV/WebM, 25 МБ, 30 сек.). Добавляйте
                по одному файлу.
              </p>
              <label className="mt-3 block">
                Фото или видео
                <input
                  aria-label="Фото или видео"
                  ref={fileInput}
                  className={field}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime"
                />
              </label>
              <button
                type="button"
                className={quiet + " mt-3"}
                onClick={() => {
                  const file = fileInput.current?.files?.[0];
                  if (!file) {
                    setStatus("Сначала выберите фото или видео.");
                    return;
                  }
                  if (file.size > (file.type.startsWith("video/") ? 25 : 5) * 1024 * 1024) {
                    setStatus("Файл слишком большой: фото до 5 МБ, видео до 25 МБ.");
                    return;
                  }
                  setStatus("Загружаем и обрабатываем файл…");
                  start(async () => {
                    let id: string | null = null;
                    try {
                      id = await ensureReview();
                      const form = new FormData();
                      form.set("review", id);
                      form.set("file", file);
                      const response = await fetch("/api/review-media", {
                        method: "POST",
                        body: form,
                      });
                      const result = await response.json();
                      await refreshMedia(id);
                      if (!response.ok) {
                        setStatus(result.message ?? "Файл не добавлен.");
                        return;
                      }
                      if (fileInput.current) fileInput.current.value = "";
                      setStatus("Вложение добавлено. Текст отзыва сохранён в форме.");
                    } catch {
                      if (id) await refreshMedia(id).catch(() => undefined);
                      setStatus("Ответ не получен. Проверьте вложения перед повтором.");
                    }
                  });
                }}
              >
                Добавить вложение
              </button>
              {media.map((item) => (
                <div key={item.id} className="mt-3">
                  <ReviewMedia media={[item]} />
                  <button
                    type="button"
                    className="min-h-11 text-sm underline"
                    onClick={() =>
                      start(async () => {
                        if (await removeOwnReviewMedia(item.id).catch(() => false))
                          setMedia((items) => items.filter((m) => m.id !== item.id));
                        else setStatus("Не удалось убрать вложение. Обновите список и повторите.");
                      })
                    }
                  >
                    Убрать {item.kind === "photo" ? "фото" : "видео"}
                  </button>
                </div>
              ))}
              {review && (
                <button
                  className="mt-3 block min-h-11 text-sm underline"
                  type="button"
                  onClick={() =>
                    start(async () => {
                      try {
                        await refreshMedia(review);
                        setStatus("Список вложений обновлён.");
                      } catch {
                        setStatus("Не удалось обновить вложения. Повторите попытку.");
                      }
                    })
                  }
                >
                  Обновить список вложений
                </button>
              )}
            </div>
            <button className={primary}>{pending ? "Сохраняем…" : "Опубликовать отзыв"}</button>
          </fieldset>
          {status && (
            <p className="text-sm" role="status">
              {status}
            </p>
          )}
        </form>
      )}
    </section>
  );
}
