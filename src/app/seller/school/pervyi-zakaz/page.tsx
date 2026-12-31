import Link from "next/link";
import { PracticePricing, PracticeProgress, ReceiptExercise, TaxExercise } from "@/features/seller";

export const metadata = {
  title: "Мой первый заказ · Школа кондитера",
  description:
    "Попробуйте получить аванс, исправить учебный чек и рассчитать скидку на своём десерте.",
};
const section = "scroll-mt-24 space-y-4 border-t border-border pt-6";
const heading = "text-2xl font-bold tracking-tight";
const link =
  "text-primary inline-flex min-h-11 items-center font-semibold underline underline-offset-4";

export default function FirstOrderPage() {
  return (
    <article className="mx-auto w-full max-w-2xl space-y-8 px-4 py-8 sm:px-6 sm:py-12">
      <header className="space-y-3">
        <Link href="/seller/school" className={link}>
          Школа кондитера
        </Link>
        <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl">Мой первый заказ</h1>
        <p className="text-lg">
          Потренируйтесь на заказе медовика. Вы получите аванс, исправите чек и решите, какую скидку
          можете себе позволить.
        </p>
        <p className="text-muted-foreground text-sm">
          Это учебный заказ. Данные сохраняются на этом устройстве. Деньги не переводятся, сведения
          в ФНС не отправляются.
        </p>
      </header>
      <PracticeProgress />
      <section className={section} aria-labelledby="tax" data-practice-step="tax">
        <h2 className={heading} id="tax">
          1. Сколько налога я заплачу?
        </h2>
        <p>
          Представьте, что вы оформили самозанятость и платите налог на профессиональный доход
          (НПД). Выберите ситуацию и посмотрите, откуда берётся сумма.
        </p>
        <TaxExercise />
        <p className="text-sm leading-6">
          ФНС считает налог по зарегистрированному доходу. Для оформления НПД отдельный счёт не
          обязателен. Условия для своих изделий, упаковки и способа продажи можно проверить в{" "}
          <Link className="text-primary underline" href="/seller/school/samozanyatost">
            уроке о самозанятости
          </Link>
          .
        </p>
        <a className={link} href="#receipt">
          Попробовать выдать чек ↓
        </a>
      </section>
      <section
        className={section}
        aria-labelledby="receipt"
        id="receipt-section"
        data-practice-step="receipt"
      >
        <h2 className={heading + " scroll-mt-24"} id="receipt">
          2. Учебный чек на аванс
        </h2>
        <ReceiptExercise />
        <a
          className={link}
          href="https://www.nalog.gov.ru/rn19/news/activities_fts/16641019/"
          target="_blank"
          rel="noopener noreferrer"
        >
          Инструкция ФНС по исправлению чека ↗
        </a>
        <div>
          <a className={link} href="#pricing">
            Посчитать цену и скидку ↓
          </a>
        </div>
      </section>
      <section
        id="pricing"
        className={section}
        aria-labelledby="price-title"
        data-practice-step="pricing"
      >
        <h2 className={heading} id="price-title">
          3. Сколько останется после скидки?
        </h2>
        <p>
          Для этого расчёта берём всю цену выполненного заказа. Сравните, сколько останется после
          продуктов, оплаты вашего времени и налога.
        </p>
        <PracticePricing />
        <a className={link} href="#finish">
          Подвести итог ↓
        </a>
      </section>
      <section id="finish" className={section}>
        <h2 className={heading}>Перед настоящим заказом</h2>
        <p>
          Проверьте три числа: сколько заплатил клиент, на какую сумму нужен чек и сколько останется
          после расходов. Если скидка слишком велика, предложите меньший вес или более простой
          декор.
        </p>
        <Link className={link} href="/seller/school/samozanyatost">
          Проверить условия и выбрать ФНС или Т‑Банк
        </Link>
        <div>
          <Link className={link} href="/seller/school">
            Вернуться к программе школы
          </Link>
        </div>
      </section>
    </article>
  );
}
