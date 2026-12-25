import type { Route } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { acceptConsents } from "@/features/consent";
import { requireUser } from "@/lib/auth/roles";
import { CONSENT_TYPES, CURRENT_LEGAL_VERSION, returnPath, missingConsents } from "@/lib/consent";
import { getAcceptedConsents } from "@/lib/consent-store";

const LABELS: Record<(typeof CONSENT_TYPES)[number], string> = {
  terms: "Пользовательское соглашение",
  personal_data: "Согласие на обработку персональных данных",
};

const DOCUMENTS: Record<(typeof CONSENT_TYPES)[number], string> = {
  terms: "/legal/terms",
  personal_data: "/legal/personal-data",
};

const ERRORS: Record<string, string> = {
  missing: "Примите все документы, чтобы продолжить.",
  write: "Не удалось сохранить согласие. Попробуйте ещё раз.",
};

interface ConsentPageProps {
  searchParams: Promise<{ error?: string; to?: string }>;
}

export const metadata = { title: "Согласие" };

export default async function ConsentPage({
  searchParams,
}: ConsentPageProps): Promise<React.ReactElement> {
  const user = await requireUser();
  const stillMissing = missingConsents(await getAcceptedConsents(user.id));

  const { error, to } = await searchParams;
  const destination = returnPath(to);
  if (!stillMissing.length) redirect(destination);

  return (
    <section className="flex flex-1 items-center justify-center px-4 py-12">
      <div className="border-border bg-card w-full max-w-xl rounded-3xl border p-7 shadow-xl sm:p-9">
        <p className="text-primary text-sm font-extrabold tracking-widest uppercase">
          Перед началом
        </p>
        <h1 className="text-foreground mt-2 text-3xl font-extrabold tracking-[-0.04em]">
          Нужно ваше согласие
        </h1>
        <p className="text-muted-foreground mt-3 leading-7">
          Тестовый режим. Используйте только тестовый номер и вымышленные данные. Документы ещё не
          утверждены.
        </p>

        <form action={acceptConsents} className="mt-7 space-y-4">
          <input type="hidden" name="to" value={destination} />
          {CONSENT_TYPES.map((type) => (
            <div key={type} className="bg-background border-border rounded-2xl border p-4">
              <label className="flex items-start gap-3">
                <input
                  type="checkbox"
                  name={`consent:${type}`}
                  className="accent-primary mt-1 size-5"
                />
                <span>
                  <span className="block font-bold">{LABELS[type]}</span>
                  <span className="text-muted-foreground mt-1 block text-xs">
                    Редакция от {CURRENT_LEGAL_VERSION} · текст на согласовании
                  </span>
                </span>
              </label>
              <Link
                href={DOCUMENTS[type] as Route}
                className="text-primary mt-2 inline-block text-sm font-bold underline"
              >
                Открыть текст документа
              </Link>
            </div>
          ))}

          <button className="bg-primary text-primary-foreground h-13 w-full rounded-2xl font-extrabold">
            Продолжить
          </button>
        </form>

        {error && ERRORS[error] ? (
          <p
            role="alert"
            className="bg-destructive/10 text-destructive mt-4 rounded-xl p-3 text-sm"
          >
            {ERRORS[error]}
          </p>
        ) : null}
      </div>
    </section>
  );
}
