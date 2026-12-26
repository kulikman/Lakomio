"use client";

import { useActionState } from "react";

import { submitApplication } from "../actions";
import { INITIAL_APPLICATION_STATE } from "../lib/state";

interface ApplicationFormProps {
  cities: { id: string; name: string }[];
  defaults?: { display_name?: string; slug?: string; about?: string | null; city_id?: string };
  submitLabel?: string;
}

export function ApplicationForm({
  cities,
  defaults,
  submitLabel = "Отправить заявку",
}: ApplicationFormProps): React.ReactElement {
  const [state, formAction, pending] = useActionState(submitApplication, INITIAL_APPLICATION_STATE);

  return (
    <form action={formAction} className="mt-6 space-y-4">
      <label className="block">
        <span className="mb-2 block text-sm font-bold text-[#3A211B]">Название витрины</span>
        <input
          name="display_name"
          defaultValue={defaults?.display_name ?? ""}
          required
          minLength={2}
          maxLength={80}
          className="h-13 w-full rounded-2xl border border-[#3A211B]/15 bg-[#FFF9F0] px-4 text-lg text-[#3A211B] outline-none focus:border-[#B93A4B]"
        />
      </label>

      <label className="block">
        <span className="mb-2 block text-sm font-bold text-[#3A211B]">Ссылка на витрину</span>
        <input
          name="slug"
          defaultValue={defaults?.slug ?? ""}
          required
          minLength={3}
          maxLength={60}
          placeholder="torty-anny"
          className="h-13 w-full rounded-2xl border border-[#3A211B]/15 bg-[#FFF9F0] px-4 text-lg text-[#3A211B] outline-none focus:border-[#B93A4B]"
        />
      </label>

      <label className="block">
        <span className="mb-2 block text-sm font-bold text-[#3A211B]">Город</span>
        <select
          name="city_id"
          defaultValue={defaults?.city_id ?? ""}
          required
          className="h-13 w-full rounded-2xl border border-[#3A211B]/15 bg-[#FFF9F0] px-4 text-lg text-[#3A211B] outline-none focus:border-[#B93A4B]"
        >
          <option value="" disabled>
            {cities.length > 0 ? "Выберите город" : "Города ещё не заведены"}
          </option>
          {cities.map((city) => (
            <option key={city.id} value={city.id}>
              {city.name}
            </option>
          ))}
        </select>
      </label>

      <label className="block">
        <span className="mb-2 block text-sm font-bold text-[#3A211B]">О себе</span>
        <textarea
          name="about"
          defaultValue={defaults?.about ?? ""}
          maxLength={2000}
          rows={4}
          className="w-full rounded-2xl border border-[#3A211B]/15 bg-[#FFF9F0] px-4 py-3 text-[#3A211B] outline-none focus:border-[#B93A4B]"
        />
      </label>

      <button
        disabled={pending}
        className="bg-primary text-primary-foreground h-13 w-full rounded-2xl font-semibold disabled:opacity-60"
      >
        {pending ? "Отправляем…" : submitLabel}
      </button>

      {state.error ? (
        <p role="alert" className="bg-primary/10 rounded-xl p-3 text-sm text-[#8f2938]">
          {state.error}
        </p>
      ) : null}

      {state.submitted ? (
        <p className="rounded-xl bg-[#C8894B]/12 p-3 text-sm font-bold text-[#6A3F32]">
          Заявка отправлена. Мы проверим её и вернёмся с ответом.
        </p>
      ) : null}
    </form>
  );
}
