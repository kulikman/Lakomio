"use client";

import { useActionState } from "react";

import { saveProfile } from "../actions";
import { INITIAL_PROFILE_STATE } from "../lib/state";
import type { CityOption } from "../lib/types";

const field =
  "mt-1 block w-full rounded-2xl border border-input bg-card px-4 py-3 text-base text-foreground outline-none focus:border-primary";

export function ProfileForm({
  displayName,
  cityId,
  cities,
}: {
  displayName: string | null;
  cityId: string | null;
  cities: CityOption[];
}): React.ReactElement {
  const [state, formAction, pending] = useActionState(saveProfile, INITIAL_PROFILE_STATE);
  return (
    <form action={formAction} className="space-y-4">
      <label className="block text-sm font-bold">
        Имя
        <input
          name="display_name"
          defaultValue={displayName ?? ""}
          minLength={2}
          maxLength={80}
          className={field}
          placeholder="Как к вам обращаться"
        />
      </label>
      <label className="block text-sm font-bold">
        Город
        <select name="city_id" defaultValue={cityId ?? ""} className={field}>
          <option value="">Не выбран</option>
          {cities.map((city) => (
            <option key={city.id} value={city.id}>
              {city.name}
            </option>
          ))}
        </select>
      </label>
      <button
        disabled={pending}
        className="bg-primary text-primary-foreground rounded-full px-5 py-3 text-sm font-bold disabled:opacity-60"
      >
        {pending ? "Сохраняем…" : "Сохранить"}
      </button>
      {state.error ? (
        <p role="alert" className="bg-destructive/10 text-destructive rounded-xl p-3 text-sm">
          {state.error}
        </p>
      ) : state.saved ? (
        <p role="status" className="bg-success/10 text-success rounded-xl p-3 text-sm">
          Сохранено
        </p>
      ) : null}
    </form>
  );
}
