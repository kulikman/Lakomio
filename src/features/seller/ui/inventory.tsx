import { ShopOptions } from "./shop-settings";
import Image from "next/image";
import Link from "next/link";
import { formatKopecks } from "@/domain/catalog/money";
import { createClient } from "@/lib/supabase/server";
import { getClientEnv } from "@/lib/env";
import type { Tables } from "@/types/database";
import { WorkForm } from "./work-form";
import { field, primary, quiet, panel } from "./work-styles";

type Item = Tables<"products">;
const labels = { draft: "Черновик", published: "На витрине", archived: "В архиве" };

function Editor({ item }: { item?: Item }) {
  const price = item
    ? Math.trunc(item.price_kopecks / 100) + "." + String(item.price_kopecks % 100).padStart(2, "0")
    : "";
  return (
    <WorkForm className="mt-4" reset={!item}>
      <input type="hidden" name="op" value="save" />
      {item && <input type="hidden" name="id" value={item.id} />}
      <div className="grid gap-4 text-sm font-bold sm:grid-cols-2">
        <label className="sm:col-span-2">
          Название
          <input
            className={field}
            name="title"
            placeholder="Например, масляный круассан"
            required
            minLength={2}
            maxLength={120}
            defaultValue={item?.title}
          />
        </label>
        <label className="sm:col-span-2">
          Описание
          <textarea
            className={field}
            name="description"
            rows={3}
            minLength={20}
            maxLength={2000}
            required
            placeholder="Состав, вкус и особенности оформления. От 20 символов."
            defaultValue={item?.description}
          />
        </label>
        <label>
          Цена, ₽
          <input
            className={field}
            name="price"
            inputMode="decimal"
            required
            defaultValue={price}
            placeholder="280"
          />
        </label>
        <label>
          Срок изготовления, ч
          <input
            className={field}
            type="number"
            name="hours"
            min={0}
            max={720}
            defaultValue={item?.lead_time_hours ?? 24}
            required
          />
        </label>
        <label>
          Вес, г · по желанию
          <input
            className={field}
            type="number"
            name="weight"
            min={1}
            max={1000000}
            defaultValue={item?.weight_grams ?? ""}
          />
        </label>
        <label>
          Порции · по желанию
          <input
            className={field}
            type="number"
            name="portions"
            min={1}
            max={1000000}
            defaultValue={item?.portions ?? ""}
          />
        </label>
        <button className={primary}>{item ? "Сохранить изменения" : "Создать черновик"}</button>
      </div>
    </WorkForm>
  );
}
export async function Inventory({ page }: { page: number }) {
  const db = await createClient();
  const items = await db
    .rpc("my_items", {})
    .order("created_at", { ascending: false })
    .order("id")
    .range((page - 1) * 12, page * 12);
  if (items.error) throw new Error("Не удалось загрузить изделия");
  const rows = items.data.slice(0, 12);
  const photos = rows.length
    ? await db
        .rpc("my_photos", {})
        .in(
          "product_id",
          rows.map((i) => i.id)
        )
        .order("position")
    : { data: [], error: null };
  if (photos.error || !photos.data) throw new Error("Не удалось загрузить фото");
  const all = photos.data;
  const base =
    getClientEnv().NEXT_PUBLIC_SUPABASE_URL.replace(/\/$/, "") +
    "/storage/v1/object/public/product-photos/";
  return (
    <section className="space-y-5">
      <h2 className="text-xl font-bold">Изделия витрины</h2>
      <details className={panel} open={!rows.length && page === 1}>
        <summary className="text-primary cursor-pointer font-extrabold">
          ＋ Добавить изделие
        </summary>
        <Editor />
      </details>
      {rows.map((item) => {
        const draft = item.status === "draft";
        const gallery = all.filter((p) => p.product_id === item.id);
        return (
          <article className={panel} key={item.id}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <h3 className="text-xl font-extrabold wrap-anywhere">{item.title}</h3>
              <span className="bg-accent/15 rounded-full px-3 py-1 text-xs font-bold">
                {labels[item.status]}
              </span>
            </div>
            {item.status !== "archived" && <ShopOptions product={item.id} />}
            <p className="mt-1 text-sm">
              {formatKopecks({ amountKopecks: item.price_kopecks, currency: "RUB" })} · от{" "}
              {item.lead_time_hours} ч {item.weight_grams && " · " + item.weight_grams + " г"}{" "}
              {item.portions && " · порций " + item.portions}
            </p>
            <Link
              href={{ query: { tab: "items", recipe: item.id, page } }}
              className="text-primary mt-4 inline-block text-sm font-bold underline"
            >
              Рецептура и этикетка
            </Link>
            <Link
              href={{ query: { tab: "items", recipe: item.id, practice: "price", page } }}
              className="text-primary ml-3 inline-flex min-h-11 items-center text-sm font-bold underline"
            >
              Посчитать цену и скидку
            </Link>
            {draft && (
              <details className="mt-4">
                <summary className="cursor-pointer text-sm font-bold underline">
                  Изменить описание и цену
                </summary>
                <Editor item={item} />
              </details>
            )}
            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {gallery.map((photo, index) => (
                <div key={photo.id}>
                  <Image
                    className="aspect-square w-full rounded-2xl object-cover"
                    width={240}
                    height={240}
                    unoptimized={photo.managed}
                    src={photo.managed ? "/api/photos/" + photo.id : base + photo.storage_path}
                    alt={photo.alt}
                  />
                  {index === 0 && <p className="mt-1 text-xs font-bold">Обложка</p>}
                  {draft && (
                    <WorkForm>
                      <input type="hidden" name="id" value={item.id} />
                      <input type="hidden" name="photo" value={photo.id} />
                      <div className="mt-2 flex flex-wrap gap-2 text-xs font-bold underline">
                        {index > 0 && (
                          <button name="op" value="cover">
                            На обложку
                          </button>
                        )}
                        <button name="op" value="remove" className="text-destructive">
                          Удалить фото
                        </button>
                      </div>
                    </WorkForm>
                  )}
                </div>
              ))}
            </div>
            {draft && gallery.length < 10 && (
              <WorkForm className="bg-muted mt-4 rounded-2xl p-4" reset>
                <input type="hidden" name="id" value={item.id} />
                <input type="hidden" name="op" value="upload" />
                <label className="text-sm font-bold">
                  Фото изделия · {gallery.length} из 10
                  <input
                    className="mt-2 block max-w-full text-xs file:mr-2 file:rounded-lg file:bg-white file:p-2"
                    name="photo"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    required
                  />
                </label>
                <p className="my-2 text-xs">
                  Только свои снимки. JPEG, PNG или WebP до 5 МБ и 32 Мп.
                </p>
                <button className={quiet}>Загрузить фото</button>
              </WorkForm>
            )}
            <WorkForm className="mt-5">
              <input type="hidden" name="id" value={item.id} />
              <div className="flex flex-wrap gap-2">
                {draft ? (
                  <button className={primary} disabled={!gallery.length} name="op" value="publish">
                    Опубликовать
                  </button>
                ) : (
                  <button className={quiet} name="op" value="restore">
                    {item.status === "archived"
                      ? "Вернуть в черновики"
                      : "Снять с витрины для правок"}
                  </button>
                )}
                {item.status !== "archived" && (
                  <button name="op" value="archive" className={quiet}>
                    В архив
                  </button>
                )}
              </div>
              {draft && !gallery.length && (
                <p className="mt-2 text-sm">Добавьте фото, чтобы открыть публикацию.</p>
              )}
            </WorkForm>
          </article>
        );
      })}
      <nav className="flex gap-4 font-bold">
        {page > 1 && <Link href={{ query: { tab: "items", page: page - 1 } }}>Назад</Link>}
        {items.data.length > 12 && (
          <Link href={{ query: { tab: "items", page: page + 1 } }}>Далее</Link>
        )}
      </nav>
    </section>
  );
}
