import { Composition } from "@/components/composition";
import Link from "next/link";
import Image from "next/image";

import { formatKopecks } from "@/domain/catalog/money";
import {
  dietTagLabel,
  getCatalogPage,
  parsePageParam,
  type CatalogProduct,
} from "@/features/catalog";

export const metadata = { title: "Каталог десертов" };

interface CatalogPageProps {
  searchParams: Promise<{ page?: string | string[] }>;
}

export default async function CatalogPage({
  searchParams,
}: CatalogPageProps): Promise<React.ReactElement> {
  const page = parsePageParam((await searchParams).page);
  const products = await getCatalogPage(page);

  return (
    <section className="px-4 py-10 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <p className="text-sm font-extrabold tracking-widest text-[#B93A4B] uppercase">Волгоград</p>
        <h1 className="mt-2 text-4xl font-extrabold tracking-[-0.04em] text-[#3A211B]">
          Какой десерт вы ищете?
        </h1>
        <p className="mt-4 text-[#6A3F32]">
          Нажмите на имя кондитера, чтобы посмотреть витрину и отправить запрос на свою дату.
        </p>
        {products.length === 0 ? (
          <div className="mt-12 rounded-[2rem] border border-dashed border-[#C8894B]/50 bg-[#C8894B]/8 px-6 py-16 text-center">
            <h2 className="text-2xl font-extrabold text-[#3A211B]">Каталог готовится к запуску</h2>
            <p className="mx-auto mt-3 max-w-xl leading-7 text-[#6A3F32]">
              Здесь появятся только реальные изделия проверенных кондитеров. Мы не заполняем витрину
              вымышленными карточками.
            </p>
          </div>
        ) : (
          <ul className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {products.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

function ProductCard({ product }: { product: CatalogProduct }): React.ReactElement {
  const [photo] = product.photos;

  return (
    <li className="flex flex-col overflow-hidden rounded-[2rem] border border-[#3A211B]/10 bg-white/70 shadow-[0_18px_50px_rgba(58,33,27,0.08)]">
      <div className="relative aspect-[4/3] bg-[#FFF9F0]">
        {photo ? (
          <Image
            src={photo.url}
            unoptimized={photo.url.startsWith("/api/photos/")}
            alt={photo.alt}
            fill
            sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
            className="object-cover"
          />
        ) : (
          <div className="flex size-full items-center justify-center px-6 text-center text-sm font-bold text-[#6A3F32]">
            Фотографии пока нет
          </div>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-3 p-6">
        <h2 className="text-xl font-extrabold tracking-[-0.02em] text-[#3A211B]">
          {product.title}
        </h2>
        <Link
          href={`/catalog/${product.seller.slug}`}
          className="text-sm font-bold text-[#B93A4B] underline"
        >
          {product.seller.displayName}
        </Link>
        <p className="line-clamp-3 text-sm leading-6 text-[#6A3F32]">{product.description}</p>
        {product.label && (
          <details>
            <summary className="cursor-pointer text-sm font-bold">Состав и аллергены</summary>
            <Composition label={product.label} />
          </details>
        )}
        {product.dietTags.length > 0 ? (
          <ul className="flex flex-wrap gap-2" aria-label="Заявленные особенности">
            {product.dietTags.map((tag) => (
              <li
                key={tag}
                className="rounded-full bg-[#C8894B]/12 px-3 py-1 text-xs font-bold text-[#6A3F32]"
              >
                {dietTagLabel(tag)}
              </li>
            ))}
          </ul>
        ) : null}
        <div className="mt-auto flex items-end justify-between gap-3 pt-2">
          <span className="text-lg font-extrabold text-[#3A211B]">
            {formatKopecks(product.price)}
          </span>
          <span className="text-xs font-bold text-[#6A3F32]">
            на заказ · от {product.leadTimeHours} ч
          </span>
        </div>
      </div>
    </li>
  );
}
