"use client";

import { useActionState, useState } from "react";

import { LakomioLogo } from "@/components/brand/lakomio-logo";
import { INITIAL_LOGIN_STATE, loginAction } from "@/features/auth";

export default function LoginForm({ destination }: { destination: string }): React.ReactElement {
  const [state, formAction, pending] = useActionState(loginAction, INITIAL_LOGIN_STATE);
  const [phone, setPhone] = useState("+7");
  const [code, setCode] = useState("");
  const isCodeStep = state.step === "code";

  return (
    <section className="flex flex-1 items-center justify-center px-4 py-12">
      <div className="w-full max-w-md rounded-[2rem] border border-[#3A211B]/10 bg-white/70 p-7 shadow-[0_24px_70px_rgba(58,33,27,0.12)] sm:p-9">
        <LakomioLogo className="mb-8" />
        <h1 className="text-3xl font-extrabold tracking-[-0.04em] text-[#3A211B]">
          Вход по телефону
        </h1>
        <p className="mt-2 text-[#6A3F32]">
          Тестовый режим. Используйте только тестовый номер телефона.
        </p>

        {isCodeStep ? (
          <form action={formAction} className="mt-8 space-y-4">
            <input type="hidden" name="to" value={destination} />
            <input type="hidden" name="intent" value="verify" />
            <input type="hidden" name="phone" value={phone} />
            <label className="block">
              <span className="mb-2 block text-sm font-bold text-[#3A211B]">Код из SMS</span>
              <input
                name="code"
                value={code}
                onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
                inputMode="numeric"
                autoComplete="one-time-code"
                minLength={6}
                maxLength={6}
                required
                className="h-13 w-full rounded-2xl border border-[#3A211B]/15 bg-[#FFF9F0] px-4 text-center text-2xl tracking-[0.35em] text-[#3A211B] outline-none focus:border-[#B93A4B]"
              />
            </label>
            <button
              disabled={pending}
              className="h-13 w-full rounded-2xl bg-[#B93A4B] font-extrabold text-white disabled:opacity-60"
            >
              {pending ? "Проверяем…" : "Войти"}
            </button>
          </form>
        ) : (
          <form action={formAction} className="mt-8 space-y-4">
            <input type="hidden" name="to" value={destination} />
            <input type="hidden" name="intent" value="request" />
            <label className="block">
              <span className="mb-2 block text-sm font-bold text-[#3A211B]">Номер телефона</span>
              <input
                name="phone"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                inputMode="tel"
                autoComplete="tel"
                required
                className="h-13 w-full rounded-2xl border border-[#3A211B]/15 bg-[#FFF9F0] px-4 text-lg text-[#3A211B] outline-none focus:border-[#B93A4B]"
              />
            </label>
            <button
              disabled={pending}
              className="h-13 w-full rounded-2xl bg-[#B93A4B] font-extrabold text-white disabled:opacity-60"
            >
              {pending ? "Отправляем…" : "Получить код"}
            </button>
          </form>
        )}

        {isCodeStep ? (
          <form action={formAction} className="mt-3">
            <input type="hidden" name="to" value={destination} />
            <input type="hidden" name="intent" value="restart" />
            <button
              type="submit"
              className="w-full text-sm font-bold text-[#6A3F32]"
              onClick={() => setCode("")}
            >
              Изменить номер
            </button>
          </form>
        ) : null}

        {state.error ? (
          <p role="alert" className="mt-4 rounded-xl bg-[#B93A4B]/10 p-3 text-sm text-[#8f2938]">
            {state.error}
          </p>
        ) : null}

        <p className="mt-6 text-xs leading-5 text-[#6A3F32]">
          Продолжая, вы соглашаетесь с условиями сервиса и обработкой персональных данных.
        </p>
      </div>
    </section>
  );
}
