import type { Metadata } from "next";
import Link from "next/link";

import { CURRENT_LEGAL_VERSION } from "@/lib/consent";

export const metadata: Metadata = { title: "Пользовательское соглашение" };

export default function TermsPage(): React.ReactElement {
  return (
    <article className="mx-auto w-full max-w-3xl px-4 py-12 sm:px-6 lg:px-8">
      <p className="text-primary text-sm font-bold tracking-wide uppercase">Правовые документы</p>
      <h1 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">
        Пользовательское соглашение
      </h1>
      <p className="text-muted-foreground mt-3 text-sm">
        Редакция {CURRENT_LEGAL_VERSION} · Текст документа на согласовании
      </p>
      <div className="border-border bg-card mt-8 space-y-4 rounded-3xl border p-6 leading-7">
        <p>
          Официальная редакция пользовательского соглашения готовится к утверждению владельцем
          сервиса. До публикации окончательного текста эта страница используется только как ссылка
          из формы согласия и не заменяет согласованный документ.
        </p>
        <p>
          После утверждения текст будет опубликован здесь с указанием даты и версии; изменение
          согласия потребуется только при выпуске новой редакции.
        </p>
      </div>
      <Link href="/consent" className="text-primary mt-6 inline-block text-sm font-bold underline">
        ← Вернуться к согласиям
      </Link>
    </article>
  );
}
