import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { sellerLessons } from "@/features/seller";
import { OpenLesson } from "./_components/bookmark";

export const metadata = {
  title: "Школа кондитера",
  description:
    "Восемь практических уроков для домашнего кондитера. От заявки на витрину и первого чека до цены, продвижения и роста.",
};

export default function SchoolPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-14">
      <Link
        href="/seller"
        className="text-primary text-sm font-semibold underline underline-offset-4"
      >
        Кондитерам
      </Link>
      <header className="border-border mt-6 border-b pb-8">
        <h1 className="text-4xl font-extrabold tracking-tight sm:text-6xl">Школа кондитера</h1>
        <p className="text-muted-foreground my-5 max-w-xl text-lg leading-relaxed">
          От первой витрины до заказов, которые окупают ваш труд. Восемь коротких уроков с примерами
          и заданиями для своей кондитерской.
        </p>
        <OpenLesson lessons={sellerLessons.map(({ slug, title }) => ({ slug, title }))} />
      </header>
      <section
        className="bg-card border-border mt-6 rounded-2xl border p-5 sm:p-6"
        aria-labelledby="practice-title"
      >
        <h2 id="practice-title" className="text-2xl font-bold">
          Мой первый заказ
        </h2>
        <p className="text-muted-foreground mt-2">
          Учебный аванс, чек и скидка на свой торт. Можно попробовать до регистрации.
        </p>
        <Link
          className="text-primary mt-2 inline-flex min-h-11 items-center font-bold underline underline-offset-4"
          href="/seller/school/pervyi-zakaz"
        >
          Начать практикум
        </Link>
      </section>
      <section aria-labelledby="lessons-title" className="mt-8">
        <h2 id="lessons-title" className="text-2xl font-bold">
          Программа курса
        </h2>
        <ol className="divide-border mt-4 divide-y">
          {sellerLessons.map((lesson, i) => (
            <li key={lesson.slug}>
              <Link
                href={`/seller/school/${lesson.slug}`}
                className="group focus-visible:outline-ring flex items-start gap-4 rounded-lg py-4 sm:gap-6"
              >
                <span aria-hidden className="text-primary pt-1 text-sm font-bold tabular-nums">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <span className="grow">
                  <span className="group-hover:text-primary block text-lg font-bold">
                    {lesson.title}
                  </span>
                  <span className="text-muted-foreground mt-1 block text-sm leading-6">
                    {lesson.outcome}
                  </span>
                </span>
                <ArrowUpRight aria-hidden className="text-primary mt-1 size-4 shrink-0" />
              </Link>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
