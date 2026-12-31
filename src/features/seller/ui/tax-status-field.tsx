"use client";
import { useState } from "react";
import type { TaxGuide } from "../lib/tax-guide";
import { field } from "./work-styles";

export function TaxStatusField({ initial }: { initial?: TaxGuide["tax_status"] }) {
  const [kind, setKind] = useState(initial?.startsWith("ip_") ? "ip" : (initial ?? ""));
  return (
    <fieldset className="space-y-2">
      <legend className="font-bold">Статус кондитера</legend>
      <label className="block">
        Как вы сейчас работаете?
        <select
          className={field}
          required
          name={kind === "ip" ? undefined : "tax_status"}
          value={kind}
          onChange={(e) => setKind(e.target.value)}
        >
          <option value="" disabled>
            Выберите вариант
          </option>
          <option value="none">Пока без ИП и самозанятости</option>
          <option value="npd">Самозанятый без ИП</option>
          <option value="ip">У меня ИП</option>
          <option value="other">Другой вариант, например ООО</option>
        </select>
      </label>
      {kind === "ip" && (
        <label className="block">
          Вы платите налог на профессиональный доход?
          <select
            name="tax_status"
            required
            defaultValue={initial?.startsWith("ip_") ? initial : ""}
            className={field}
          >
            <option value="" disabled>
              Выберите ответ
            </option>
            <option value="ip_npd">Да</option>
            <option value="ip_other">Нет</option>
            <option value="ip_unknown">Не знаю</option>
          </select>
        </label>
      )}
      <p className="text-muted-foreground text-sm">
        Ответ увидите только вы. Он поможет подобрать подсказки, и его можно изменить в кабинете.
      </p>
    </fieldset>
  );
}
