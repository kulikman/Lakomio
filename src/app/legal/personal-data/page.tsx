import type { Metadata } from "next";
import Link from "next/link";

import { CURRENT_LEGAL_VERSION } from "@/lib/consent";

export const metadata: Metadata = { title: "Согласие на обработку персональных данных" };

export default function PersonalDataPage(): React.ReactElement {
  return (
    <article className="mx-auto w-full max-w-3xl px-4 py-12 sm:px-6 lg:px-8">
      <p className="text-primary text-sm font-bold tracking-wide uppercase">Правовые документы</p>
      <h1 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">
        Согласие на обработку персональных данных
      </h1>
      <p className="text-muted-foreground mt-3 text-sm">
        Редакция {CURRENT_LEGAL_VERSION} · Текст документа на согласовании
      </p>
      <div className="border-border bg-card mt-8 space-y-4 rounded-3xl border p-6 leading-7">
        <p>
          Официальный текст согласия на обработку персональных данных готовится к утверждению
          владельцем сервиса. До публикации окончательной редакции эта страница используется только
          как ссылка из формы согласия и не заменяет согласованный документ.
        </p>
        <p>
          После утверждения текст будет опубликован здесь с указанием даты и версии; при изменении
          существенных условий согласие потребуется подтвердить заново.
        </p>
      </div>
      <Link href="/consent" className="text-primary mt-6 inline-block text-sm font-bold underline">
        ← Вернуться к согласиям
      </Link>
    </article>
  );
}
