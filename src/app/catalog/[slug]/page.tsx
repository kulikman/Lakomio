import { buttonVariants } from "@/components/ui/button";
import type { Metadata } from "next";
import { Composition } from "@/components/composition";
import { randomUUID } from "node:crypto";
import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { formatKopecks } from "@/domain/catalog/money";
import { getCatalogPage } from "@/features/catalog";
import { getStorefront, InquiryForm } from "@/features/seller";
import { getCurrentRoles } from "@/lib/auth/roles";
import { missingConsents, returnPath } from "@/lib/consent";
import { getAcceptedConsents } from "@/lib/consent-store";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const path = "/catalog/" + slug;
  if (returnPath(path) !== path) return { title: "Витрина не найдена" };
  try {
    const shop = await getStorefront(slug);
    if (!shop) return { title: "Витрина не найдена" };
    const about = shop.about?.trim();
    return {
      title: `${shop.display_name} — кондитер · ${shop.city}`,
      description: about
        ? about.slice(0, 160)
        : "Витрина кондитера Lakomio: десерты на заказ и индивидуальные запросы.",
      alternates: { canonical: path },
      openGraph: {
        title: `${shop.display_name} — кондитер · ${shop.city}`,
        description: about
          ? about.slice(0, 160)
          : "Витрина кондитера Lakomio: десерты на заказ и индивидуальные запросы.",
        url: path,
      },
    };
  } catch {
    return { title: "Витрина недоступна" };
  }
}

export default async function Shop({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const path = "/catalog/" + slug;
  if (returnPath(path) !== path) notFound();
  const shop = await getStorefront(slug);
  if (!shop) notFound();
  const [items, user] = await Promise.all([getCatalogPage(1, shop.id), getCurrentRoles()]);
  const next = !user.id
    ? "/login"
    : missingConsents(await getAcceptedConsents(user.id)).length
      ? "/consent"
      : null;
  return (
    <section className="text-foreground mx-auto grid w-full max-w-6xl items-start gap-10 px-5 py-12 lg:grid-cols-2">
      <div className="min-w-0">
        <Link href="/catalog" className="mb-6 inline-block underline">
          Все десерты
        </Link>
        <p className="text-primary text-sm font-bold tracking-widest uppercase">
          {shop.city} · Кондитер
        </p>
        <h1 className="mt-3 text-4xl font-bold tracking-tight wrap-anywhere">
          {shop.display_name}
        </h1>
        <p className="text-muted-foreground mt-4 wrap-anywhere whitespace-pre-line">{shop.about}</p>
        {items.length > 0 && (
          <>
            <h2 className="mt-9 text-xl font-bold">Примеры десертов</h2>
            <ul className="mt-4 space-y-3">
              {items.map((item) => (
                <li key={item.id} className="bg-card flex items-center gap-4 rounded-2xl p-3">
                  {item.photos[0] && (
                    <Image
                      alt={item.photos[0].alt}
                      src={item.photos[0].url}
                      unoptimized={item.photos[0].url.startsWith("/api/photos/")}
                      width={80}
                      height={80}
                      className="size-20 rounded-xl object-cover"
                    />
                  )}
                  <div className="min-w-0">
                    <h3 className="font-bold">{item.title}</h3>
                    {item.label && (
                      <details>
                        <summary className="cursor-pointer text-sm font-bold">
                          Состав и аллергены
                        </summary>
                        <Composition label={item.label} />
                      </details>
                    )}
                    <p>
                      {formatKopecks(item.price)} · от {item.leadTimeHours} ч
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
      <div className="border-border bg-card rounded-[2rem] border p-6 sm:p-8">
        <h2 className="text-2xl font-bold">Индивидуальный запрос</h2>
        <p className="mt-2 text-sm leading-6">
          Обсудите стоимость и дату с кондитером. Предоплата сейчас не требуется.
        </p>
        {next ? (
          <Link
            className={buttonVariants({ size: "lg", className: "mt-6" })}
            href={{ pathname: next, query: { to: path } }}
          >
            {user.id ? "Открыть документы" : "Войти для отправки запроса"}
          </Link>
        ) : (
          <InquiryForm slug={slug} today={shop.today} token={randomUUID()} />
        )}
      </div>
    </section>
  );
}
