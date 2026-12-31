"use client";

import { useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { publicDraft, readPracticeDraft, replacePracticeDrafts } from "../lib/practice-draft";
import {
  decodePracticeArchive,
  practiceArchiveData,
  practiceSections,
  recipeArchiveData,
  recipeSections,
  transferLimit,
  type PracticeArchive,
} from "../lib/practice-transfer";

function subscribeReady() {
  return () => {};
}

export function PracticeTransfer({ scope = publicDraft }: { scope?: string }) {
  const ready = useSyncExternalStore(
    subscribeReady,
    () => true,
    () => false
  );
  const [pending, setPending] = useState<PracticeArchive | null>(null);
  const [message, setMessage] = useState("");
  const own = scope !== publicDraft;
  function download() {
    try {
      const data: Record<string, unknown> = {};
      for (const [suffix, schema] of Object.entries(own ? recipeSections : practiceSections)) {
        const value = readPracticeDraft(scope + suffix);
        if (value !== undefined) data[suffix] = schema.parse(value);
      }
      if (!Object.keys(data).length)
        throw new Error("Сначала заполните рецепт или выполните упражнение.");
      const text = JSON.stringify(
        { format: "lakomio-first-order", version: 1, kind: own ? "recipe" : "practice", data },
        null,
        2
      );
      decodePracticeArchive(text);
      const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = "lakomio-first-order.json";
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setMessage(
        "Файл черновика подготовлен. Откройте его на другом устройстве через «Загрузить черновик»."
      );
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Не удалось сохранить файл.");
    }
  }
  return (
    <section
      aria-label="Перенос черновика"
      className="border-border space-y-3 rounded-xl border p-4 text-sm"
    >
      <h3 className="font-bold">Продолжить на другом устройстве</h3>
      <p>
        Скачайте файл и передайте его себе. В файле рецепт, цены и учебные результаты. На другом
        устройстве откройте Lakomio и загрузите файл.
      </p>
      <Button type="button" variant="outline" onClick={download} disabled={!ready}>
        Скачать черновик
      </Button>
      <label className="block font-semibold">
        Загрузить черновик
        <input
          type="file"
          disabled={!ready}
          accept=".json,application/json"
          className="mt-2 block w-full min-w-0 text-sm"
          onChange={async (event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            setPending(null);
            setMessage("");
            if (!file) return;
            try {
              if (file.size > transferLimit)
                throw new Error("Файл слишком большой. Выберите черновик Lakomio.");
              const parsed = decodePracticeArchive(await file.text());
              if (own) recipeArchiveData(parsed);
              setPending(parsed);
            } catch (error) {
              setMessage(error instanceof Error ? error.message : "Не удалось загрузить файл.");
            }
          }}
        />
      </label>
      {pending && (
        <div className="bg-muted space-y-2 rounded-xl p-3">
          <p>
            {pending.kind === "recipe"
              ? "В файле рецепт и расчёт цены."
              : "В файле рецепт, расчёты и прогресс практикума."}{" "}
            При загрузке текущий учебный черновик будет заменён.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              onClick={() => {
                try {
                  const values = own ? recipeArchiveData(pending) : practiceArchiveData(pending);
                  replacePracticeDrafts(
                    scope,
                    Object.fromEntries(
                      Object.entries(values).filter(([, value]) => value !== undefined)
                    )
                  );
                  if (!own) window.history.replaceState(null, "", window.location.pathname);
                  setPending(null);
                  setMessage("Черновик загружен. Можно продолжать.");
                } catch {
                  setMessage(
                    "Не удалось сохранить загруженный черновик. Освободите место в браузере или сохраните текущие данные в файл."
                  );
                }
              }}
            >
              Заменить текущий черновик
            </Button>
            <Button type="button" variant="outline" onClick={() => setPending(null)}>
              Отмена
            </Button>
          </div>
        </div>
      )}
      {message && <p role="status">{message}</p>}
    </section>
  );
}
