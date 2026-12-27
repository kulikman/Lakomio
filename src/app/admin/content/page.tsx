import { MAX_PAGE } from "@/lib/navigation/pagination";
import type { Metadata, Route } from "next";
import Image from "next/image";
import Link from "next/link";

import { Composition } from "@/components/composition";
import { formatKopecks } from "@/domain/catalog/money";
import {
  ActionForm,
  formatDateRu,
  formatMoscow,
  getAdminProduct,
  listAdminContent,
  moderateProduct,
  parseAdminPage,
  type AdminProductDetail,
} from "@/features/admin";
import { requireRole } from "@/lib/auth/roles";

export const metadata: Metadata = { title: "Контент" };

type SearchParams = Promise<{
  status?: string | string[];
  q?: string | string[];
  seller?: string | string[];
  label?: string | string[];
  published?: string | string[];
  page?: string | string[];
  product?: string | string[];
}>;

function pageHref(
  filters: {
    status?: string;
    q?: string;
    seller?: string;
    label?: string;
    published?: string;
  },
  page: number
): Route {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value) params.set(key, value);
  }
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return (query ? `/admin/content?${query}` : "/admin/content") as Route;
}

function ProductCard({ product }: { product: AdminProductDetail }): React.ReactElement {
  const isPublished = product.status === "published";
  return (
    <section className="border-border bg-card rounded-3xl border p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-muted-foreground text-sm">Карточка изделия</p>
          <h2 className="text-2xl font-extrabold">{product.title}</h2>
          <p className="text-muted-foreground mt-1 text-sm">
            <Link href={`/admin/sellers/${product.seller_id}`} className="text-primary underline">
              {product.seller_display_name}
            </Link>{" "}
            · /catalog/{product.seller_slug}
          </p>
        </div>
        <span className="bg-accent/20 rounded-full px-3 py-1 text-sm font-bold">
          {product.status === "published"
            ? "На витрине"
            : product.status === "archived"
              ? "В архиве"
              : "Черновик"}
        </span>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        {isPublished ? (
          <Link
            href={`/catalog/${product.seller_slug}`}
            className="border-border rounded-full border px-4 py-2 text-sm font-bold"
          >
            На витрине ↗
          </Link>
        ) : null}
        <Link
          href="/admin/content"
          className="border-border rounded-full border px-4 py-2 text-sm font-bold"
        >
          ← К списку
        </Link>
      </div>
      <div className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
        <p>
          <span className="text-muted-foreground">Цена:</span>{" "}
          <strong>
            {formatKopecks({ amountKopecks: product.price_kopecks, currency: "RUB" })}
          </strong>
        </p>
        <p>
          <span className="text-muted-foreground">Публикация:</span>{" "}
          {product.published_at ? formatMoscow(product.published_at) : "—"}
        </p>
        <p>
          <span className="text-muted-foreground">Вес/порции:</span> {product.weight_grams ?? "—"} г
          / {product.portions ?? "—"}
        </p>
        <p>
          <span className="text-muted-foreground">Срок:</span> {product.lead_time_hours} ч
        </p>
      </div>
      <p className="mt-3 leading-7 whitespace-pre-line">{product.description}</p>

      {product.photos.length > 0 ? (
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {product.photos.map((photo) => (
            <figure key={photo.id} className="border-border overflow-hidden rounded-2xl border">
              <Image
                src={`/admin/content/photo/${photo.id}`}
                alt={photo.alt}
                width={480}
                height={360}
                unoptimized
                className="h-auto w-full object-cover"
              />
              <figcaption className="text-muted-foreground p-2 text-xs">
                {photo.position === 0 ? "Обложка" : `Фото ${photo.position + 1}`}
              </figcaption>
            </figure>
          ))}
        </div>
      ) : (
        <p className="text-muted-foreground mt-4 text-sm">Фотографий нет.</p>
      )}

      {product.label ? (
        <div className="bg-muted mt-4 rounded-2xl p-4">
          <h3 className="font-extrabold">Этикетка</h3>
          <Composition label={product.label} />
        </div>
      ) : (
        <p className="text-muted-foreground mt-4 text-sm">Подтверждённой этикетки нет.</p>
      )}

      {isPublished ? (
        <ActionForm
          action={moderateProduct}
          submitLabel="Скрыть с витрины"
          danger
          className="mt-5 space-y-3"
        >
          <input type="hidden" name="product_id" value={product.id} />
          <input type="hidden" name="action" value="hide" />
          <label className="block text-sm font-bold">
            Причина скрытия
            <textarea
              name="reason"
              required
              maxLength={1000}
              rows={3}
              className="border-input bg-background mt-1 block w-full rounded-2xl border px-4 py-2.5 text-sm"
            />
          </label>
          <label className="flex items-start gap-3 text-sm">
            <input type="checkbox" name="confirm" required className="size-5 shrink-0" />
            Подтверждаю скрытие изделия с витрины
          </label>
        </ActionForm>
      ) : null}
      {isPublished || product.status === "archived" ? (
        <ActionForm
          action={moderateProduct}
          submitLabel="Вернуть в черновики"
          className="mt-5 space-y-3"
        >
          <input type="hidden" name="product_id" value={product.id} />
          <input type="hidden" name="action" value="draft" />
          <label className="block text-sm font-bold">
            Причина возврата в черновики
            <textarea
              name="reason"
              required
              maxLength={1000}
              rows={3}
              className="border-input bg-background mt-1 block w-full rounded-2xl border px-4 py-2.5 text-sm"
            />
          </label>
        </ActionForm>
      ) : null}
    </section>
  );
}

export default async function AdminContentPage({
  searchParams,
}: {
  searchParams: SearchParams;
}): Promise<React.ReactElement> {
  await requireRole(["moderator", "admin"]);
  const params = await searchParams;
  const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
  const status = first(params.status) ?? "";
  const q = first(params.q) ?? "";
  const seller = first(params.seller) ?? "";
  const label = first(params.label) ?? "";
  const published = first(params.published) ?? "";
  const productId = first(params.product) ?? "";
  const page = parseAdminPage(params.page);
  const [result, detail] = await Promise.all([
    listAdminContent({
      status: status || undefined,
      q: q || undefined,
      seller: seller || undefined,
      label: label || undefined,
      published: published || undefined,
      page,
    }),
    productId ? getAdminProduct(productId) : Promise.resolve(null),
  ]);
  const filters = {
    status: status || undefined,
    q: q || undefined,
    seller: seller || undefined,
    label: label || undefined,
    published: published || undefined,
  };

  return (
    <section className="space-y-6">
      <header>
        <h1 className="text-3xl font-extrabold tracking-tight">Контент</h1>
        <p className="text-muted-foreground mt-2">
          Модерация опубликованных и архивных изделий. Черновики кондитеров сюда не попадают;
          этикетка и аллергены не проверяются платформой как медицинский факт.
        </p>
      </header>

      <form
        method="get"
        action="/admin/content"
        className="border-border bg-card grid gap-3 rounded-3xl border p-5 sm:grid-cols-2 lg:grid-cols-3"
      >
        <label className="text-sm font-bold">
          Статус
          <select
            name="status"
            defaultValue={status}
            className="border-input bg-background mt-1 block w-full rounded-2xl border px-3 py-2.5 text-sm"
          >
            <option value="">Все (кроме черновиков)</option>
            <option value="published">На витрине</option>
            <option value="archived">В архиве</option>
          </select>
        </label>
        <label className="text-sm font-bold">
          Название
          <input
            name="q"
            defaultValue={q}
            className="border-input bg-background mt-1 block w-full rounded-2xl border px-3 py-2.5 text-sm"
          />
        </label>
        <label className="text-sm font-bold">
          Кондитер
          <input
            name="seller"
            defaultValue={seller}
            placeholder="slug или название"
            className="border-input bg-background mt-1 block w-full rounded-2xl border px-3 py-2.5 text-sm"
          />
        </label>
        <label className="text-sm font-bold">
          Этикетка
          <select
            name="label"
            defaultValue={label}
            className="border-input bg-background mt-1 block w-full rounded-2xl border px-3 py-2.5 text-sm"
          >
            <option value="">Любая</option>
            <option value="yes">Есть</option>
            <option value="no">Нет</option>
          </select>
        </label>
        <label className="text-sm font-bold">
          Дата публикации
          <input
            type="date"
            name="published"
            defaultValue={published}
            className="border-input bg-background mt-1 block w-full rounded-2xl border px-3 py-2.5 text-sm"
          />
        </label>
        <div className="flex flex-wrap items-end gap-2">
          <button className="bg-primary text-primary-foreground rounded-full px-5 py-2.5 text-sm font-bold">
            Применить
          </button>
          <Link
            href="/admin/content"
            className="border-border rounded-full border px-4 py-2 text-sm font-bold"
          >
            Сбросить
          </Link>
        </div>
      </form>

      {productId ? (
        detail ? (
          <ProductCard product={detail} />
        ) : (
          <p className="border-border bg-card rounded-3xl border p-6">
            Изделие не найдено.{" "}
            <Link href="/admin/content" className="text-primary underline">
              ← К списку
            </Link>
          </p>
        )
      ) : null}

      {result === null ? (
        <p role="alert" className="border-border bg-card rounded-3xl border p-6">
          Не удалось загрузить изделия. Обновите страницу.
        </p>
      ) : result.rows.length === 0 ? (
        <div className="border-border bg-card rounded-3xl border border-dashed p-10 text-center">
          <p className="font-extrabold">Изделий не найдено</p>
          <p className="text-muted-foreground mt-1 text-sm">Измените фильтры или сбросьте поиск.</p>
        </div>
      ) : (
        <ul className="space-y-3">
          {result.rows.map((row) => (
            <li key={row.id} className="border-border bg-card rounded-3xl border p-5">
              <div className="flex flex-wrap items-start gap-4">
                {row.cover_id ? (
                  <Image
                    src={`/admin/content/photo/${row.cover_id}`}
                    alt={`Фото: ${row.title}`}
                    width={120}
                    height={90}
                    unoptimized
                    className="h-20 w-28 rounded-2xl object-cover"
                  />
                ) : (
                  <div className="bg-muted text-muted-foreground flex h-20 w-28 items-center justify-center rounded-2xl text-xs">
                    Нет фото
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <h2 className="text-lg font-extrabold">{row.title}</h2>
                  <p className="text-muted-foreground text-sm">
                    <Link
                      href={`/admin/sellers/${row.seller_id}`}
                      className="text-primary underline"
                    >
                      {row.seller_display_name}
                    </Link>{" "}
                    · {formatKopecks({ amountKopecks: row.price_kopecks, currency: "RUB" })}
                  </p>
                  <p className="text-muted-foreground mt-1 text-xs">
                    {row.status === "published" ? "На витрине" : "В архиве"}
                    {row.published_at ? ` · ${formatDateRu(row.published_at.slice(0, 10))}` : ""}
                    {row.has_label ? " · этикетка есть" : " · без этикетки"}
                  </p>
                  <Link
                    href={`/admin/content?product=${row.id}` as Route}
                    className="bg-primary text-primary-foreground mt-2 inline-block rounded-full px-4 py-2 text-sm font-bold"
                  >
                    Открыть карточку
                  </Link>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {result && (page > 1 || result.hasMore) ? (
        <nav className="flex items-center justify-between gap-3" aria-label="Страницы контента">
          {page > 1 ? (
            <Link
              href={pageHref(filters, page - 1)}
              className="text-primary text-sm font-bold underline"
            >
              ← Назад
            </Link>
          ) : (
            <span />
          )}
          {result.hasMore && page < MAX_PAGE ? (
            <Link
              href={pageHref(filters, page + 1)}
              className="text-primary text-sm font-bold underline"
            >
              Далее →
            </Link>
          ) : null}
        </nav>
      ) : null}
    </section>
  );
}
