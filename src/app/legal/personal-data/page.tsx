import type { Metadata } from "next";
import Link from "next/link";

import { CURRENT_LEGAL_VERSION } from "@/lib/consent";

export const metadata: Metadata = {
  title: "Согласие на обработку персональных данных",
  description:
    "Черновик согласия на обработку персональных данных сервиса Lakomio: какие данные обрабатываются и когда телефон передаётся кондитеру.",
};

export default function PersonalDataPage(): React.ReactElement {
  return (
    <article className="mx-auto w-full max-w-3xl px-4 py-12 sm:px-6 lg:px-8">
      <p className="text-primary text-sm font-bold tracking-wide uppercase">Правовые документы</p>
      <h1 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">
        Согласие на обработку персональных данных
      </h1>
      <p className="text-muted-foreground mt-3 text-sm">
        Редакция {CURRENT_LEGAL_VERSION} · черновик на согласовании · тестовый режим
      </p>
      <div className="border-border bg-card mt-8 space-y-6 rounded-3xl border p-6 leading-7">
        <section>
          <h2 className="text-xl font-extrabold">1. Статус документа</h2>
          <p className="text-muted-foreground mt-2">
            Это тестовая редакция согласия на обработку персональных данных. Окончательный текст,
            сроки хранения и порядок отзыва согласия будут закреплены в утверждённой владельцем
            редакции.
          </p>
        </section>
        <section>
          <h2 className="text-xl font-extrabold">2. Какие данные обрабатываются</h2>
          <ul className="text-muted-foreground mt-2 list-disc space-y-2 pl-5">
            <li>номер телефона и факт подтверждения входа по коду;</li>
            <li>данные профиля, которые вы указываете сами: имя, город, аватар;</li>
            <li>
              содержание запроса: дата выдачи, количество порций, бюджет, описание десерта и
              пожелания;
            </li>
            <li>
              факт и версия принятых документов, уведомления и служебные журналы без секретов.
            </li>
          </ul>
        </section>
        <section>
          <h2 className="text-xl font-extrabold">3. Зачем обрабатываются данные</h2>
          <p className="text-muted-foreground mt-2">
            Для входа и работы кабинета, передачи запроса выбранному кондитеру, связи с вами по
            запросу, работы уведомлений и обеспечения безопасности сервиса.
          </p>
        </section>
        <section>
          <h2 className="text-xl font-extrabold">4. Передача телефона кондитеру</h2>
          <p className="text-muted-foreground mt-2">
            Телефон передаётся выбранному кондитеру только по отдельному согласию: в форме запроса
            нужно отдельно отметить разрешение передать номер для ответа. Без этой отметки запрос не
            отправляется. Кондитер видит номер в своём кабинете и использует его только для ответа
            на запрос.
          </p>
        </section>
        <section>
          <h2 className="text-xl font-extrabold">5. Согласия и отзыв</h2>
          <p className="text-muted-foreground mt-2">
            Согласие добровольное; версия документа фиксируется при принятии. Обращения об отзыве
            согласия или удалении данных принимаются через поддержку после публикации её канала.
          </p>
        </section>
        <section>
          <h2 className="text-xl font-extrabold">6. Изменения</h2>
          <p className="text-muted-foreground mt-2">
            При выпуске новой редакции с существенными изменениями потребуется подтвердить согласие
            заново.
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
