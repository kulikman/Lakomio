import type { Metadata } from "next";
import Link from "next/link";

import { CURRENT_LEGAL_VERSION } from "@/lib/consent";

export const metadata: Metadata = {
  title: "Пользовательское соглашение",
  description:
    "Пользовательское соглашение сервиса Lakomio: витрины кондитеров и индивидуальные запросы на десерты.",
};

export default function TermsPage(): React.ReactElement {
  return (
    <article className="mx-auto w-full max-w-3xl px-4 py-12 sm:px-6 lg:px-8">
      <p className="text-primary text-sm font-bold tracking-wide uppercase">Правовые документы</p>
      <h1 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">
        Пользовательское соглашение
      </h1>
      <p className="text-muted-foreground mt-3 text-sm">
        Редакция {CURRENT_LEGAL_VERSION} · черновик на согласовании · тестовый режим
      </p>
      <div className="border-border bg-card mt-8 space-y-6 rounded-3xl border p-6 leading-7">
        <section>
          <h2 className="text-xl font-extrabold">1. Статус документа</h2>
          <p className="text-muted-foreground mt-2">
            Это тестовая редакция пользовательского соглашения. Окончательный текст готовится к
            утверждению владельцем сервиса; до публикации действующей редакции страница используется
            как ссылка из формы согласия и не заменяет согласованный документ.
          </p>
        </section>
        <section>
          <h2 className="text-xl font-extrabold">2. О сервисе</h2>
          <p className="text-muted-foreground mt-2">
            Lakomio — сервис витрин кондитеров и индивидуальных запросов на десерты. Платформа не
            готовит десерты и не выступает продавцом: витрину ведёт кондитер, прошедший проверку.
          </p>
        </section>
        <section>
          <h2 className="text-xl font-extrabold">3. Запросы и условия</h2>
          <p className="text-muted-foreground mt-2">
            Покупатель отправляет запрос выбранному кондитеру. Стоимость, состав, сроки и способ
            получения согласуются сторонами напрямую. В пилоте оплата через сервис не проводится;
            отправка запроса не бронирует дату и не создаёт платёж.
          </p>
        </section>
        <section>
          <h2 className="text-xl font-extrabold">4. Содержание витрин</h2>
          <p className="text-muted-foreground mt-2">
            Кондитер отвечает за достоверность описания изделий, состава, аллергенов, цен и
            фотографий. Платформа не проводит медицинскую экспертизу состава и не гарантирует
            отсутствие аллергенов — уточняйте условия у кондитера.
          </p>
        </section>
        <section>
          <h2 className="text-xl font-extrabold">5. Изменения</h2>
          <p className="text-muted-foreground mt-2">
            Новая редакция публикуется с указанием версии. При существенном изменении условий может
            потребоваться повторно подтвердить согласие.
          </p>
        </section>
        <section>
          <h2 className="text-xl font-extrabold">6. Обращения</h2>
          <p className="text-muted-foreground mt-2">
            Канал поддержки будет опубликован после его утверждения владельцем сервиса.
          </p>
        </section>
      </div>
      <div className="mt-6 flex flex-wrap gap-4 text-sm font-bold">
        <Link href="/consent" className="text-primary underline">
          ← Вернуться к согласиям
        </Link>
        <Link href="/catalog" className="text-primary underline">
          Каталог
        </Link>
      </div>
    </article>
  );
}
