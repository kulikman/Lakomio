"use client";
import { Button } from "@/components/ui/button";
import { useActionState } from "react";
import Link from "next/link";
import { sendInquiry } from "../inquiry";

const field =
  "mt-2 block w-full min-w-0 rounded-xl border border-input bg-white px-3 py-3 font-normal focus:outline-ring";
export function InquiryForm({
  slug,
  token,
  today,
}: {
  slug: string;
  token: string;
  today: string;
}) {
  const [state, submit, busy] = useActionState(sendInquiry.bind(null, slug, token), {
    sent: false,
    error: "",
  });
  if (state.sent)
    return (
      <div role="status" className="bg-secondary mt-6 rounded-xl p-5">
        <p>
          Запрос отправлен. Кондитер свяжется с вами для уточнения деталей. Дата пока не
          забронирована.
        </p>
        <Link
          href="/account/requests"
          className="mt-3 inline-flex min-h-11 items-center font-bold underline"
        >
          Открыть мои запросы
        </Link>
      </div>
    );
  return (
    <form action={submit} className="mt-6 space-y-5 font-semibold">
      <label className="block">
        Какой десерт вы хотите?
        <textarea
          className={field}
          required
          name="brief"
          minLength={3}
          maxLength={1000}
          rows={4}
          placeholder="Например, медовик с вишней, без надписи"
        />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label>
          К какой дате
          <input type="date" name="eventDate" required min={today} className={field} />
        </label>
        <label>
          Сколько порций
          <input type="number" name="portions" min={1} max={1000} required className={field} />
        </label>
      </div>
      <label className="block">
        Бюджет, ₽ <span className="font-normal">(по желанию)</span>
        <input type="number" name="budget" min={1} max={10000000} className={field} />
      </label>
      <label className="flex items-start gap-3 text-sm font-normal">
        <input type="checkbox" className="accent-primary size-5 shrink-0" name="share" required />
        Разрешаю передать этому кондитеру мой подтверждённый номер телефона для ответа на запрос.
      </label>
      {state.error && (
        <p role="alert" className="text-destructive">
          {state.error}
        </p>
      )}
      <Button disabled={busy} aria-busy={busy} size="lg" className="w-full">
        {busy ? "Отправляем…" : "Отправить запрос"}
      </Button>
    </form>
  );
}
