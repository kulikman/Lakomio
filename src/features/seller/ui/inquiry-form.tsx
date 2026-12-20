"use client";
import { useActionState } from "react";
import { sendInquiry } from "../inquiry";

const field =
  "mt-2 block w-full min-w-0 rounded-xl border border-[#3A211B]/20 bg-white px-3 py-3 font-normal focus:outline-[#B93A4B]";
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
      <p role="status" className="mt-6 rounded-xl bg-[#FFF4E4] p-5">
        Запрос отправлен. Кондитер свяжется с вами для уточнения деталей. Дата пока не
        забронирована.
      </p>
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
        <input type="checkbox" className="size-5 shrink-0 accent-[#B93A4B]" name="share" required />
        Разрешаю передать этому кондитеру мой подтверждённый номер телефона для ответа на запрос.
      </label>
      {state.error && (
        <p role="alert" className="text-[#8f2938]">
          {state.error}
        </p>
      )}
      <button
        disabled={busy}
        className="w-full rounded-full bg-[#B93A4B] p-4 font-bold text-white disabled:opacity-60"
      >
        {busy ? "Отправляем…" : "Отправить запрос"}
      </button>
    </form>
  );
}
