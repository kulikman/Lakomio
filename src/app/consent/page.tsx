import { redirect } from "next/navigation";

import { acceptConsents } from "@/features/consent";
import { requireUser } from "@/lib/auth/roles";
import { CONSENT_TYPES, CURRENT_LEGAL_VERSION, returnPath, missingConsents } from "@/lib/consent";
import { getAcceptedConsents } from "@/lib/consent-store";

const LABELS: Record<(typeof CONSENT_TYPES)[number], string> = {
  terms: "Пользовательское соглашение",
  personal_data: "Согласие на обработку персональных данных",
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
      <div className="w-full max-w-xl rounded-[2rem] border border-[#3A211B]/10 bg-white/70 p-7 shadow-[0_24px_70px_rgba(58,33,27,0.12)] sm:p-9">
        <p className="text-sm font-extrabold tracking-widest text-[#B93A4B] uppercase">
          Перед началом
        </p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-[-0.04em] text-[#3A211B]">
          Нужно ваше согласие
        </h1>
        <p className="mt-3 leading-7 text-[#6A3F32]">
          Тестовый режим. Используйте только тестовый номер и вымышленные данные. Документы ещё не
          утверждены.
        </p>

        <form action={acceptConsents} className="mt-7 space-y-4">
          <input type="hidden" name="to" value={destination} />
          {CONSENT_TYPES.map((type) => (
            <label
              key={type}
              className="flex items-start gap-3 rounded-2xl bg-[#FFF9F0] p-4 text-[#3A211B]"
            >
              <input
                type="checkbox"
                name={`consent:${type}`}
                className="mt-1 size-5 accent-[#B93A4B]"
              />
              <span>
                <span className="block font-bold">{LABELS[type]}</span>
                <span className="mt-1 block text-xs text-[#6A3F32]">
                  Редакция от {CURRENT_LEGAL_VERSION} · текст на согласовании
                </span>
              </span>
            </label>
          ))}

          <button className="h-13 w-full rounded-2xl bg-[#B93A4B] font-extrabold text-white">
            Продолжить
          </button>
        </form>

        {error && ERRORS[error] ? (
          <p role="alert" className="mt-4 rounded-xl bg-[#B93A4B]/10 p-3 text-sm text-[#8f2938]">
            {ERRORS[error]}
          </p>
        ) : null}
      </div>
    </section>
  );
}
