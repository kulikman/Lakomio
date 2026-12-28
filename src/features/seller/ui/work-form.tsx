"use client";
import { useRef, useState, useTransition } from "react";
import { workshopAction } from "../workshop-actions";
import { useRouter } from "next/navigation";

export function WorkForm({
  children,
  reset = false,
  clearErrorOnEdit = false,
  className = "",
}: {
  children: React.ReactNode;
  reset?: boolean;
  clearErrorOnEdit?: boolean;
  className?: string;
}) {
  const router = useRouter();
  const draft = useRef<{ key: string; token: string } | null>(null);
  const [pending, start] = useTransition();
  const [status, set] = useState<{ ok: boolean; message: string } | null>(null);
  return (
    <form
      method="post"
      onChange={clearErrorOnEdit && status && !status.ok ? () => set(null) : undefined}
      className={className}
      onSubmit={(event) => {
        event.preventDefault();
        if (pending) return;
        const form = event.currentTarget;
        const data = new FormData(form);
        const button = (event.nativeEvent as SubmitEvent).submitter;
        if (button instanceof HTMLButtonElement && button.name) data.set(button.name, button.value);
        if (
          ([
            "save",
            "manual_order",
            "external_customer",
            "task_create",
            "repeat_order",
            "vacation_create",
          ].includes(String(data.get("op"))) &&
            !data.has("id")) ||
          ["reschedule", "order_calculation", "purchase", "stocktake", "material_use"].includes(
            String(data.get("op"))
          )
        ) {
          const key = JSON.stringify(Array.from(data.entries()));
          if (draft.current?.key !== key) draft.current = { key, token: crypto.randomUUID() };
          data.set("submission", draft.current.token);
        }
        const photo = data.get("photo");
        if (photo instanceof File && photo.size > 5242880) {
          set({ ok: false, message: "Выберите фото до 5 МБ." });
          return;
        }
        set(null);
        start(async () => {
          const state = await workshopAction(data).catch((error: unknown) => {
            if (
              !draft.current &&
              !["task_change", "calendar_rules", "vacation_cancel"].includes(String(data.get("op")))
            )
              throw error;
            return { ok: false, message: "Ответ не получен. Повторите сохранение." };
          });
          if (state.ok) draft.current = null;
          if (state.ok && reset) form.reset();
          set(state);
          if (state.ok && "href" in state && typeof state.href === "string")
            router.push(state.href);
        });
      }}
    >
      <fieldset disabled={pending} className="min-w-0 disabled:opacity-60">
        {children}
      </fieldset>
      {pending ? (
        <span role="status" className="text-sm">
          Сохраняем…
        </span>
      ) : status ? (
        <p
          role={status.ok ? "status" : "alert"}
          className={status.ok ? "text-success mt-2 text-sm" : "text-destructive mt-2 text-sm"}
        >
          {status.message}
        </p>
      ) : null}
    </form>
  );
}
