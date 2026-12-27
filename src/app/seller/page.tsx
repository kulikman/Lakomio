import { buttonVariants } from "@/components/ui/button";
import type { Metadata } from "next";
import Link from "next/link";
import { BadgeCheck, Pencil, Store } from "lucide-react";

export const metadata: Metadata = {
  title: "Кондитерам",
  description:
    "Персональная витрина кондитера, запросы клиентов, календарь, изделия, клиенты, рецептуры и этикетки в одном кабинете.",
};

const steps = [
  {
    icon: BadgeCheck,
    title: "Оформите заявку",
    text: "Выберите город и придумайте название своей витрины.",
  },
  {
    icon: Pencil,
    title: "Расскажите о себе",
    text: "Опишите свои десерты и отправьте заявку на проверку.",
  },
  {
    icon: Store,
    title: "Откройте витрину",
    text: "После одобрения делитесь ссылкой и получайте запросы клиентов.",
  },
];

const cabinetFeatures = [
  "Витрина и персональная ссылка для клиентов",
  "Входящие запросы и статусы заказов",
  "Календарь и лимиты по датам",
  "Изделия, фотографии и публикация",
  "Клиенты и история взаимодействия",
  "Рецептуры, себестоимость, состав, аллергены, КБЖУ и печать этикетки",
];

const faq = [
  {
    question: "Как проходит проверка?",
    answer:
      "Вы заполняете заявку, модератор проверяет данные витрины и подтверждает её или возвращает с комментарием.",
  },
  {
    question: "Нужна ли онлайн-оплата?",
    answer:
      "Нет. В пилоте оплата через сервис не проводится: стоимость и условия вы согласуете с клиентом напрямую.",
  },
  {
    question: "Откуда приходят клиенты?",
    answer:
      "Вы делитесь персональной ссылкой на витрину; часть покупателей приходит из каталога Lakomio.",
  },
  {
    question: "Что с данными клиента?",
    answer:
      "Телефон клиента передаётся вам только с его согласия в форме запроса, а заметки клиентов видите только вы.",
  },
];

export default function SellerPage(): React.ReactElement {
  return (
    <section className="px-4 py-14 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl space-y-16">
        <div className="max-w-3xl">
          <p className="text-primary font-bold">Lakomio Seller</p>
          <h1 className="text-foreground mt-3 text-5xl font-bold tracking-[-0.05em] sm:text-6xl">
            Создавай. Продавай. Расти.
          </h1>
          <p className="text-muted-foreground mt-5 text-xl leading-8">
            Персональная витрина и запросы на десерты в одном кабинете.
          </p>
          <Link
            href="/seller/school"
            className="text-primary mt-4 inline-flex min-h-11 items-center font-bold underline underline-offset-4"
          >
            Школа кондитера · от первой витрины до роста заказов
          </Link>
        </div>

        <div className="grid gap-5 md:grid-cols-3">
          {steps.map(({ icon: Icon, title, text }) => (
            <article key={title} className="border-border bg-card rounded-3xl border p-6">
              <Icon className="text-primary mt-6 size-7" aria-hidden />
              <h2 className="text-foreground mt-4 text-xl font-bold">{title}</h2>
              <p className="text-muted-foreground mt-2 leading-7">{text}</p>
            </article>
          ))}
        </div>

        <section aria-labelledby="cabinet-features">
          <p className="text-primary text-sm font-bold tracking-widest uppercase">Кабинет</p>
          <h2
            id="cabinet-features"
            className="text-foreground mt-2 text-3xl font-bold tracking-tight"
          >
            Что в кабинете
          </h2>
          <ul className="mt-6 grid gap-3 sm:grid-cols-2">
            {cabinetFeatures.map((feature) => (
              <li
                key={feature}
                className="border-border bg-card flex items-start gap-3 rounded-2xl border p-4"
              >
                <BadgeCheck className="text-primary mt-0.5 size-5 shrink-0" aria-hidden />
                <span>{feature}</span>
              </li>
            ))}
          </ul>
        </section>

        <section
          className="border-border bg-card rounded-3xl border p-6 sm:p-8"
          aria-labelledby="rules"
        >
          <h2 id="rules" className="text-foreground text-2xl font-bold">
            Кому подходит и правила
          </h2>
          <ul className="text-muted-foreground mt-4 list-disc space-y-2 pl-5 leading-7">
            <li>Кондитеры и небольшие кондитерские, готовящие десерты на заказ.</li>
            <li>Заявку проверяет модератор; витрина открывается после подтверждения.</li>
            <li>Только реальные изделия и собственные фотографии — AI-фото запрещены.</li>
            <li>Пилот проводится в Волгограде; оплата через сервис не проводится.</li>
          </ul>
        </section>

        <section aria-labelledby="faq">
          <h2 id="faq" className="text-foreground text-3xl font-bold tracking-tight">
            Частые вопросы
          </h2>
          <div className="mt-6 space-y-3">
            {faq.map((item) => (
              <details key={item.question} className="border-border bg-card rounded-2xl border p-5">
                <summary className="cursor-pointer font-bold">{item.question}</summary>
                <p className="text-muted-foreground mt-3 leading-7">{item.answer}</p>
              </details>
            ))}
          </div>
        </section>

        <div>
          <Link
            href="/seller/cabinet"
            className={buttonVariants({ variant: "default", size: "lg", className: "" })}
          >
            Открыть кабинет
          </Link>
        </div>
      </div>
    </section>
  );
}
