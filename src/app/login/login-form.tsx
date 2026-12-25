"use client";

import Link from "next/link";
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
      <div className="border-border bg-card w-full max-w-md rounded-3xl border p-7 shadow-xl sm:p-9">
        <LakomioLogo className="mb-8" />
        <h1 className="text-foreground text-3xl font-extrabold tracking-[-0.04em]">
          Вход по телефону
        </h1>
        <p className="text-muted-foreground mt-2">
          Тестовый режим. Используйте только тестовый номер телефона.
        </p>

        {isCodeStep ? (
          <form action={formAction} className="mt-8 space-y-4">
            <input type="hidden" name="to" value={destination} />
            <input type="hidden" name="intent" value="verify" />
            <input type="hidden" name="phone" value={phone} />
            <label className="block">
              <span className="text-foreground mb-2 block text-sm font-bold">Код из SMS</span>
              <input
                name="code"
                value={code}
                onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
                inputMode="numeric"
                autoComplete="one-time-code"
                minLength={6}
                maxLength={6}
                required
                className="border-border bg-background text-foreground focus:border-primary h-13 w-full rounded-2xl border px-4 text-center text-2xl tracking-[0.35em] outline-none"
              />
            </label>
            <button
              disabled={pending}
              className="bg-primary text-primary-foreground h-13 w-full rounded-2xl font-extrabold disabled:opacity-60"
            >
              {pending ? "Проверяем…" : "Войти"}
            </button>
          </form>
        ) : (
          <form action={formAction} className="mt-8 space-y-4">
            <input type="hidden" name="to" value={destination} />
            <input type="hidden" name="intent" value="request" />
            <label className="block">
              <span className="text-foreground mb-2 block text-sm font-bold">Номер телефона</span>
              <input
                name="phone"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                inputMode="tel"
                autoComplete="tel"
                required
                className="border-border bg-background text-foreground focus:border-primary h-13 w-full rounded-2xl border px-4 text-lg outline-none"
              />
            </label>
            <button
              disabled={pending}
              className="bg-primary text-primary-foreground h-13 w-full rounded-2xl font-extrabold disabled:opacity-60"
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
              className="text-muted-foreground w-full text-sm font-bold"
              onClick={() => setCode("")}
            >
              Изменить номер
            </button>
          </form>
        ) : null}

        {state.error ? (
          <p
            role="alert"
            className="bg-destructive/10 text-destructive mt-4 rounded-xl p-3 text-sm"
          >
            {state.error}
          </p>
        ) : null}

        <p className="text-muted-foreground mt-6 text-xs leading-5">
          Продолжая, вы соглашаетесь с{" "}
          <Link href="/legal/terms" className="text-primary font-bold underline">
            условиями сервиса
          </Link>{" "}
          и{" "}
          <Link href="/legal/personal-data" className="text-primary font-bold underline">
            обработкой персональных данных
          </Link>
          .
        </p>
      </div>
    </section>
  );
}
