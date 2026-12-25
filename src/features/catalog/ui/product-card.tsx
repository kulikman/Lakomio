import Image from "next/image";
import Link from "next/link";

import { Composition } from "@/components/composition";
import { formatKopecks } from "@/domain/catalog/money";

import type { CatalogProduct } from "@/domain/catalog/product";
import { dietTagLabel } from "../lib/diet-tags";

export function ProductCard({ product }: { product: CatalogProduct }): React.ReactElement {
  const [photo] = product.photos;
  return (
    <li className="border-border bg-card flex flex-col overflow-hidden rounded-3xl border">
      <div className="bg-muted relative aspect-[4/3]">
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
          <div className="text-muted-foreground flex size-full items-center justify-center px-6 text-center text-sm font-bold">
            Фотографии пока нет
          </div>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-3 p-6">
        <h2 className="text-foreground text-xl font-extrabold tracking-[-0.02em]">
          {product.title}
        </h2>
        <Link
          href={`/catalog/${product.seller.slug}`}
          className="text-primary text-sm font-bold underline"
        >
          {product.seller.displayName}
        </Link>
        <p className="text-muted-foreground line-clamp-3 text-sm leading-6">
          {product.description}
        </p>
        {product.label ? (
          <details>
            <summary className="cursor-pointer text-sm font-bold">Состав и аллергены</summary>
            <Composition label={product.label} />
          </details>
        ) : null}
        {product.dietTags.length > 0 ? (
          <div>
            <p className="text-muted-foreground text-xs">Заявлено кондитером</p>
            <ul className="mt-1 flex flex-wrap gap-2" aria-label="Заявленные особенности">
              {product.dietTags.map((tag) => (
                <li
                  key={tag}
                  className="bg-accent/15 text-muted-foreground rounded-full px-3 py-1 text-xs font-bold"
                >
                  {dietTagLabel(tag)}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        <div className="mt-auto flex items-end justify-between gap-3 pt-2">
          <span className="text-foreground text-lg font-extrabold">
            {formatKopecks(product.price)}
          </span>
          <span className="text-muted-foreground text-xs font-bold">
            на заказ · от {product.leadTimeHours} ч
          </span>
        </div>
      </div>
    </li>
  );
}
