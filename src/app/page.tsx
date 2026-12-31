import Image from "next/image";
import { buttonVariants } from "@/components/ui/button";
import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  CalendarDays,
  MapPin,
  Pencil,
  Sparkles,
  Store,
} from "lucide-react";

import { LakomioMark } from "@/components/brand/lakomio-logo";
import { routes } from "@/config/routes";
import { getCatalogPage, ProductCard } from "@/features/catalog";
import { getCurrentRoles } from "@/lib/auth/roles";
import { logger } from "@/lib/logger";

export const dynamic = "force-dynamic";

const benefits = [
  {
    icon: BadgeCheck,
    title: "Проверенные кондитеры",
    text: "Заявки на открытие витрин проходят модерацию.",
  },
  {
    icon: CalendarDays,
    title: "К нужной дате",
    text: "Выберите изделие и проверьте доступную дату получения.",
  },
  {
    icon: Sparkles,
    title: "Прямой контакт",
    text: "Состав, варианты и полная стоимость — на витрине.",
  },
];

const buyerSteps = [
  {
    title: "Найдите кондитера",
    text: "Откройте каталог и выберите витрину мастера, чьи десерты вам подходят.",
  },
  {
    title: "Выберите изделие",
    text: "Выберите пирожные, круассаны или другое изделие, вариант и дату получения.",
  },
  {
    title: "Обсудите условия",
    text: "Проверьте получение и полную стоимость. Кондитер подтвердит заказ и детали.",
  },
];

const sellerSteps = [
  {
    icon: BadgeCheck,
    title: "Оформите заявку",
    text: "Выберите город и придумайте название своей витрины.",
  },
  {
    icon: Pencil,
    title: "Расскажите о себе",
    text: "Опишите десерты и отправьте заявку на проверку.",
  },
  {
    icon: Store,
    title: "Откройте витрину",
    text: "После одобрения делитесь ссылкой и получайте запросы клиентов.",
  },
];

export default async function Home(): Promise<React.ReactElement> {
  const [catalogProducts, user] = await Promise.all([
    getCatalogPage(1).catch((error: unknown) => {
      logger.error("home new works query failed", error);
      return [];
    }),
    getCurrentRoles().catch(() => ({ id: null, roles: [] })),
  ]);
  const latest = catalogProducts.slice(0, 6);
  const featured = latest.find((product) => product.photos.length > 0);
  const photo = featured?.photos[0];

  return (
    <>
      <section className="relative overflow-hidden px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
        <div className="mx-auto grid max-w-7xl items-center gap-12 lg:grid-cols-[1.15fr_0.85fr]">
          <div className="relative">
            <div className="border-accent/35 bg-card text-muted-foreground mb-6 inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-bold">
              <MapPin className="text-primary size-4" aria-hidden />
              Первый город — Волгоград
            </div>
            <h1 className="text-foreground max-w-4xl text-4xl leading-[1.08] font-bold tracking-[-0.055em] sm:text-6xl lg:text-7xl">
              Пирожные и выпечка <span className="text-primary">рядом</span>
            </h1>
            <p className="text-muted-foreground mt-6 max-w-2xl text-lg leading-8 sm:text-xl">
              Пирожные, круассаны и кондитерские изделия в витринах проверенных мастеров. Кондитерам
              — своя витрина и запросы в одном кабинете.
            </p>
            <div className="mt-9 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              <Link
                href={routes.seller.href}
                className={buttonVariants({ variant: "default", size: "lg", className: "" })}
              >
                Открыть витрину <ArrowRight className="size-5" aria-hidden />
              </Link>
              <Link
                href={routes.catalog.href}
                className={buttonVariants({ variant: "outline", size: "lg", className: "" })}
              >
                Смотреть каталог
              </Link>
              {user.id ? (
                <Link
                  href="/account"
                  className="text-muted-foreground hover:text-foreground inline-flex items-center justify-center px-2 py-4 text-sm font-bold underline underline-offset-4"
                >
                  Личный кабинет
                </Link>
              ) : null}
            </div>
          </div>
          {featured && photo ? (
            <Link
              href={`/catalog/${featured.seller.slug}`}
              className="site-feature border-border bg-card block overflow-hidden rounded-3xl border"
            >
              <div className="relative aspect-[4/3]">
                <Image
                  src={photo.url}
                  alt={photo.alt}
                  fill
                  priority
                  sizes="(min-width: 1024px) 40vw, 100vw"
                  unoptimized={photo.url.startsWith("/api/photos/")}
                  className="object-cover"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 p-5">
                <span className="font-semibold">{featured.title}</span>
                <span className="text-primary text-sm">{featured.seller.displayName} →</span>
              </div>
            </Link>
          ) : (
            <div className="border-border bg-card mx-auto flex aspect-square w-full max-w-md items-center justify-center rounded-3xl border">
              <LakomioMark className="h-auto w-40" />
            </div>
          )}
        </div>
      </section>

      <section className="border-border bg-card border-y px-4 py-14 sm:px-6 lg:px-8">
        <div className="mx-auto grid max-w-7xl gap-5 md:grid-cols-3">
          {benefits.map(({ icon: Icon, title, text }) => (
            <article key={title} className="border-border bg-card rounded-3xl border p-6">
              <div className="bg-accent/15 text-muted-foreground mb-5 flex size-11 items-center justify-center rounded-2xl">
                <Icon className="size-5" aria-hidden />
              </div>
              <h2 className="text-foreground text-lg font-bold">{title}</h2>
              <p className="text-muted-foreground mt-2 leading-7">{text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="px-4 py-16 sm:px-6 lg:px-8" aria-labelledby="how-it-works">
        <div className="mx-auto max-w-7xl">
          <p className="text-primary text-sm font-bold tracking-widest uppercase">Покупателю</p>
          <h2 id="how-it-works" className="text-foreground mt-2 text-3xl font-bold tracking-tight">
            Как это работает
          </h2>
          <ol className="mt-8 grid gap-5 md:grid-cols-3">
            {buyerSteps.map((step) => (
              <li key={step.title} className="border-border bg-card rounded-3xl border p-6">
                <h3 className="text-foreground mt-3 text-lg font-bold">{step.title}</h3>
                <p className="text-muted-foreground mt-2 leading-7">{step.text}</p>
              </li>
            ))}
          </ol>
          <Link
            href="/catalog"
            className={buttonVariants({ variant: "default", size: "lg", className: "mt-8" })}
          >
            Перейти в каталог
          </Link>
        </div>
      </section>

      {latest.length > 0 ? (
        <section
          className="border-border bg-card border-y px-4 py-16 sm:px-6 lg:px-8"
          aria-labelledby="new-works"
        >
          <div className="mx-auto max-w-7xl">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-primary text-sm font-bold tracking-widest uppercase">Каталог</p>
                <h2
                  id="new-works"
                  className="text-foreground mt-2 text-3xl font-bold tracking-tight"
                >
                  Новые работы
                </h2>
              </div>
              <Link href="/catalog" className="text-primary text-sm font-bold underline">
                Весь каталог →
              </Link>
            </div>
            <ul className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {latest.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </ul>
          </div>
        </section>
      ) : null}

      <section className="px-4 py-16 sm:px-6 lg:px-8" aria-labelledby="for-sellers">
        <div className="mx-auto max-w-7xl">
          <p className="text-primary text-sm font-bold tracking-widest uppercase">Кондитерам</p>
          <h2 id="for-sellers" className="text-foreground mt-2 text-3xl font-bold tracking-tight">
            Своя витрина и запросы в одном кабинете
          </h2>
          <div className="mt-8 grid gap-5 md:grid-cols-3">
            {sellerSteps.map(({ icon: Icon, title, text }) => (
              <article key={title} className="border-border bg-card rounded-3xl border p-6">
                <Icon className="text-primary size-6" aria-hidden />
                <h3 className="text-foreground mt-4 text-lg font-bold">{title}</h3>
                <p className="text-muted-foreground mt-2 leading-7">{text}</p>
              </article>
            ))}
          </div>
          <Link
            href="/seller/cabinet"
            className={buttonVariants({ variant: "outline", size: "lg", className: "mt-8" })}
          >
            Открыть кабинет
          </Link>
        </div>
      </section>

      <section className="bg-foreground text-background px-4 py-16 sm:px-6 lg:px-8">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-6">
          <div className="max-w-2xl">
            <h2 className="text-3xl font-bold tracking-tight">Откройте свою витрину</h2>
            <p className="mt-3 opacity-80">
              Оставьте заявку, пройдите проверку и поделитесь персональной ссылкой с клиентами.
            </p>
          </div>
          <Link
            href="/seller/cabinet"
            className={buttonVariants({ variant: "outline", size: "lg", className: "" })}
          >
            Оставить заявку
          </Link>
        </div>
      </section>
    </>
  );
}
