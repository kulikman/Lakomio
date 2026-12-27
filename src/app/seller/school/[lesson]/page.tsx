import Link from "next/link";
import { notFound } from "next/navigation";
import { buttonVariants } from "@/components/ui/button";
import { sellerLessons } from "@/features/seller";
import { BookmarkLesson } from "../_components/bookmark";
import { PriceCalculator } from "../_components/price-calculator";

type Props = { params: Promise<{ lesson: string }> };

export function generateStaticParams() {
  return sellerLessons.map(({ slug }) => ({ lesson: slug }));
}

export async function generateMetadata({ params }: Props) {
  const { lesson: slug } = await params;
  const lesson = sellerLessons.find((item) => item.slug === slug);
  if (!lesson) notFound();
  return { title: lesson.title + " · Школа кондитера", description: lesson.outcome };
}

export default async function SchoolLesson({ params }: Props) {
  const { lesson: slug } = await params;
  const index = sellerLessons.findIndex((item) => item.slug === slug);
  const lesson = sellerLessons[index];
  if (!lesson) notFound();
  const next = sellerLessons[index + 1];
  return (
    <article className="mx-auto max-w-2xl space-y-7 px-4 py-8 sm:px-6 sm:py-12">
      <BookmarkLesson slug={slug} />
      <header className="border-border space-y-3 border-b pb-6">
        <p className="text-muted-foreground flex flex-wrap items-baseline gap-x-3 text-sm">
          <Link
            className="text-primary font-semibold underline underline-offset-4"
            href="/seller/school"
          >
            Школа кондитера
          </Link>
          <span>
            Урок {index + 1} из {sellerLessons.length}
          </span>
        </p>
        <h1 className="text-3xl font-extrabold tracking-tight sm:text-5xl">{lesson.title}</h1>
        <p className="text-muted-foreground text-lg leading-relaxed">{lesson.outcome}</p>
      </header>
      <ol className="marker:text-primary list-decimal space-y-4 pl-6 leading-7 marker:font-bold">
        {lesson.steps.map((step) => (
          <li key={step} className="pl-1">
            {step}
          </li>
        ))}
      </ol>
      <section className="border-primary border-l-2 pl-4">
        <h2 className="font-bold">На примере</h2>
        <p className="mt-2 leading-7">{lesson.example}</p>
      </section>
      {slug === "cena" && <PriceCalculator />}
      <section className="bg-muted rounded-2xl p-5">
        <h2 className="text-lg font-bold">Попробуйте на своём заказе</h2>
        <p className="mt-2 leading-7">{lesson.practice}</p>
      </section>
      <ul className="text-primary text-sm font-semibold">
        {lesson.links.map(({ href, label }) => (
          <li key={href}>
            {href.startsWith("/") ? (
              <Link
                className="inline-flex min-h-11 items-center underline underline-offset-4"
                href={href}
              >
                {label}
              </Link>
            ) : (
              <a
                className="inline-flex min-h-11 items-center underline underline-offset-4"
                href={href}
              >
                {label}
              </a>
            )}
          </li>
        ))}
      </ul>
      <nav
        aria-label="Навигация по курсу"
        className="border-border flex flex-wrap gap-3 border-t pt-5"
      >
        <Link
          className={buttonVariants()}
          href={next ? `/seller/school/${next.slug}` : "/seller/school"}
        >
          {next ? `Дальше · ${next.title}` : "К программе курса"}
        </Link>
        {next && (
          <Link className={buttonVariants({ variant: "ghost" })} href="/seller/school">
            Все уроки
          </Link>
        )}
      </nav>
    </article>
  );
}
