import { MAX_PAGE } from "@/lib/navigation/pagination";
import { buttonVariants } from "@/components/ui/button";
import type { Metadata, Route } from "next";
import Link from "next/link";

import { getCatalogPageWithMore, parsePageParam, ProductCard } from "@/features/catalog";

export const metadata: Metadata = {
  title: "Каталог десертов",
  description:
    "Десерты проверенных кондитеров Волгограда: витрины мастеров и индивидуальные запросы на нужную дату.",
};

interface CatalogPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function CatalogPage({
  searchParams,
}: CatalogPageProps): Promise<React.ReactElement> {
  const params = await searchParams;
  const page = parsePageParam(params.page);
  const { products, hasMore } = await getCatalogPageWithMore(page);

  const pageHref = (target: number): Route => {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (key === "page" || value === undefined) continue;
      if (Array.isArray(value)) {
        for (const item of value) query.append(key, item);
      } else {
        query.set(key, value);
      }
    }
    if (target > 1) query.set("page", String(target));
    const suffix = query.toString();
    return (suffix ? `/catalog?${suffix}` : "/catalog") as Route;
  };

  return (
    <section className="px-4 py-10 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <p className="text-primary text-sm font-bold tracking-widest uppercase">Волгоград</p>
        <h1 className="text-foreground mt-2 text-4xl font-bold tracking-[-0.04em]">
          Какой десерт вы ищете?
        </h1>
        <p className="text-muted-foreground mt-4">
          Нажмите на имя кондитера, чтобы посмотреть витрину и отправить запрос на свою дату.
        </p>
        {products.length === 0 ? (
          <div className="border-border bg-card mt-12 rounded-3xl border border-dashed px-6 py-16 text-center">
            {page > 1 ? (
              <>
                <h2 className="text-foreground text-2xl font-bold">На этой странице изделий нет</h2>
                <p className="text-muted-foreground mx-auto mt-3 max-w-xl leading-7">
                  Возможно, страница устарела или изделия были скрыты.
                </p>
                <Link
                  href="/catalog"
                  className={buttonVariants({ variant: "default", size: "lg", className: "mt-6" })}
                >
                  В начало каталога
                </Link>
              </>
            ) : (
              <>
                <h2 className="text-foreground text-2xl font-bold">Каталог готовится к запуску</h2>
                <p className="text-muted-foreground mx-auto mt-3 max-w-xl leading-7">
                  Здесь появятся только реальные изделия проверенных кондитеров. Мы не заполняем
                  витрину вымышленными карточками.
                </p>
                <Link
                  href="/seller"
                  className={buttonVariants({ variant: "default", size: "lg", className: "mt-6" })}
                >
                  Кондитерам
                </Link>
              </>
            )}
          </div>
        ) : (
          <ul className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {products.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </ul>
        )}

        {page > 1 || hasMore ? (
          <nav
            className="mt-10 flex items-center justify-between gap-4"
            aria-label="Страницы каталога"
          >
            {page > 1 ? (
              <Link href={pageHref(page - 1)} className="text-primary text-sm font-bold underline">
                ← Назад
              </Link>
            ) : (
              <span />
            )}
            <span className="text-muted-foreground text-xs">Страница {page}</span>
            {hasMore && page < MAX_PAGE ? (
              <Link href={pageHref(page + 1)} className="text-primary text-sm font-bold underline">
                Далее →
              </Link>
            ) : null}
          </nav>
        ) : null}
      </div>
    </section>
  );
}
