"use client";

import Link from "next/link";
import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { CURRENT_LEGAL_VERSION } from "@/lib/consent";
import { submitApplication } from "../actions";
import { INITIAL_APPLICATION_STATE } from "../lib/state";
import { TaxStatusField } from "./tax-status-field";
import type { TaxGuide } from "../lib/tax-guide";
import { panel } from "./work-styles";

interface ApplicationFormProps {
  cities: { id: string; name: string }[];
  defaults?: {
    tax_status?: TaxGuide["tax_status"];
    display_name?: string;
    slug?: string;
    about?: string | null;
    city_id?: string;
  };
}

export function ApplicationForm({ cities, defaults }: ApplicationFormProps): React.ReactElement {
  const [state, formAction, pending] = useActionState(submitApplication, INITIAL_APPLICATION_STATE);

  return (
    <form action={formAction} className={`mt-6 space-y-4 ${panel}`}>
      <h2 className="text-xl font-bold">Данные витрины</h2>
      <label className="block">
        <span className="text-foreground mb-2 block text-sm font-bold">Название витрины</span>
        <input
          name="display_name"
          defaultValue={defaults?.display_name ?? ""}
          required
          minLength={2}
          maxLength={80}
          className="border-input bg-card text-foreground focus:border-primary h-13 w-full rounded-2xl border px-4 text-lg outline-none"
        />
      </label>

      <label className="block">
        <span className="text-foreground mb-2 block text-sm font-bold">Ссылка на витрину</span>
        <input
          name="slug"
          defaultValue={defaults?.slug ?? ""}
          required
          minLength={3}
          maxLength={60}
          placeholder="torty-anny"
          className="border-input bg-card text-foreground focus:border-primary h-13 w-full rounded-2xl border px-4 text-lg outline-none"
        />
      </label>

      <label className="block">
        <span className="text-foreground mb-2 block text-sm font-bold">Город</span>
        <select
          name="city_id"
          defaultValue={defaults?.city_id ?? ""}
          required
          className="border-input bg-card text-foreground focus:border-primary h-13 w-full rounded-2xl border px-4 text-lg outline-none"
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
        <span className="text-foreground mb-2 block text-sm font-bold">О себе</span>
        <textarea
          name="about"
          defaultValue={defaults?.about ?? ""}
          maxLength={2000}
          rows={4}
          className="border-input bg-card text-foreground focus:border-primary w-full rounded-2xl border px-4 py-3 outline-none"
        />
      </label>

      <TaxStatusField initial={defaults?.tax_status} />
      <p className="text-muted-foreground text-sm">
        <Link
          href={`/legal/terms/${CURRENT_LEGAL_VERSION}#seller-terms`}
          target="_blank"
          rel="noopener"
          className="text-primary font-bold underline"
        >
          Условия для кондитера · редакция {CURRENT_LEGAL_VERSION}
        </Link>
        {" · тестовый режим"}
      </p>
      <input type="hidden" name="terms_version" value={CURRENT_LEGAL_VERSION} />
      <Button type="submit" disabled={pending} aria-busy={pending}>
        {pending ? "Отправляем…" : "Принять условия и отправить заявку"}
      </Button>

      {state.error ? (
        <p role="alert" className="bg-primary/10 text-destructive rounded-xl p-3 text-sm">
          {state.error}
        </p>
      ) : null}

      {state.submitted ? (
        <p className="bg-accent/15 text-muted-foreground rounded-xl p-3 text-sm font-bold">
          Заявка отправлена. Мы проверим её и вернёмся с ответом.
        </p>
      ) : null}
    </form>
  );
}
