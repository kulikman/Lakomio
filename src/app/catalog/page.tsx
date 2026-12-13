import Image from "next/image";
import { CalendarDays, MapPin, Search } from "lucide-react";

import { formatKopecks } from "@/domain/catalog/money";
import {
  dietTagLabel,
  getCatalogPage,
  parsePageParam,
  type CatalogProduct,
} from "@/features/catalog";

const filters = ["Без сахара", "Веганские", "ПП", "Постные", "Без глютена", "Для диабетиков"];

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
        <div className="mt-8 grid gap-3 rounded-3xl border border-[#3A211B]/10 bg-white/70 p-3 shadow-sm md:grid-cols-[1fr_1fr_auto]">
          <label className="flex items-center gap-3 rounded-2xl bg-[#FFF9F0] px-4 py-3 text-[#6A3F32]">
            <MapPin className="size-5" aria-hidden />
            <span>
              <span className="block text-xs font-bold uppercase">Адрес</span>
              <span className="text-sm">Укажите район или адрес</span>
            </span>
          </label>
          <label className="flex items-center gap-3 rounded-2xl bg-[#FFF9F0] px-4 py-3 text-[#6A3F32]">
            <CalendarDays className="size-5" aria-hidden />
            <span>
              <span className="block text-xs font-bold uppercase">Дата</span>
              <span className="text-sm">Сегодня или на заказ</span>
            </span>
          </label>
          <button
            type="button"
            className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[#B93A4B] px-7 py-4 font-extrabold text-white"
          >
            <Search className="size-5" aria-hidden />
            Найти
          </button>
        </div>
        <div className="mt-6 flex flex-wrap gap-2" aria-label="Пищевые фильтры">
          {filters.map((filter) => (
            <button
              key={filter}
              type="button"
              className="rounded-full border border-[#3A211B]/12 bg-white/55 px-4 py-2 text-sm font-bold text-[#6A3F32] hover:border-[#B93A4B]/40 hover:text-[#B93A4B]"
            >
              {filter}
            </button>
          ))}
        </div>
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
        <p className="text-sm font-bold text-[#B93A4B]">{product.seller.displayName}</p>
        <p className="line-clamp-3 text-sm leading-6 text-[#6A3F32]">{product.description}</p>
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
