"use client";

import { useEffect } from "react";
import { progressDraft } from "../lib/practice-schema";
import { PracticeTransfer } from "./practice-transfer";
import { clearPracticeDrafts, publicDraft, usePracticeDraft } from "../lib/practice-draft";

const steps = {
  tax: "Самозанятость",
  receipt: "Аванс и чеки",
  pricing: "Цена и расходы",
  finish: "Итог",
};
const progress = progressDraft;

export function PracticeProgress() {
  const { value, setValue, problem } = usePracticeDraft(publicDraft + "step", progress, "tax");
  useEffect(() => {
    const update = () => {
      const step = progress.safeParse(window.location.hash.slice(1));
      if (step.success) setValue(step.data);
    };
    window.addEventListener("hashchange", update);
    const focus = (event: FocusEvent) => {
      if (!(event.target instanceof Element)) return;
      if (!event.target.matches("input, select, textarea, button")) return;
      const step = progress.safeParse(
        event.target.closest("[data-practice-step]")?.getAttribute("data-practice-step")
      );
      if (step.success) {
        window.history.replaceState(null, "", "#" + step.data);
        setValue(step.data);
      }
    };
    document.addEventListener("focusin", focus);
    update();
    return () => {
      window.removeEventListener("hashchange", update);
      document.removeEventListener("focusin", focus);
    };
  }, [setValue]);
  return (
    <aside className="bg-muted space-y-2 rounded-xl p-4 text-sm">
      <p>Рецепт и прогресс сохраняются в этом браузере на этом устройстве.</p>
      <a
        className="text-primary inline-flex min-h-11 items-center font-bold underline"
        href={"#" + value}
      >
        Продолжить · {steps[value]}
      </a>
      {problem && <p role="status">{problem}</p>}
      <PracticeTransfer />
      <div>
        <button
          type="button"
          className="text-primary min-h-11 underline"
          onClick={() => {
            if (window.confirm("Очистить учебный рецепт, расчёты и прогресс на этом устройстве?")) {
              window.history.replaceState(null, "", window.location.pathname);
              clearPracticeDrafts(publicDraft);
            }
          }}
        >
          Очистить учебные данные
        </button>
      </div>
    </aside>
  );
}
