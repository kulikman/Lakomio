"use client";
import { useState, useTransition } from "react";
import { workshopAction } from "../workshop-actions";

export function WorkForm({
  children,
  reset = false,
  className = "",
}: {
  children: React.ReactNode;
  reset?: boolean;
  className?: string;
}) {
  const [pending, start] = useTransition();
  const [status, set] = useState<{ ok: boolean; message: string } | null>(null);
  return (
    <form
      method="post"
      className={className}
      onSubmit={(event) => {
        event.preventDefault();
        if (pending) return;
        const form = event.currentTarget;
        const data = new FormData(form);
        const button = (event.nativeEvent as SubmitEvent).submitter;
        if (button instanceof HTMLButtonElement && button.name) data.set(button.name, button.value);
        const photo = data.get("photo");
        if (photo instanceof File && photo.size > 5242880) {
          set({ ok: false, message: "Выберите фото до 5 МБ." });
          return;
        }
        set(null);
        start(async () => {
          const state = await workshopAction(data);
          if (state.ok && reset) form.reset();
          set(state);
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
          className={status.ok ? "mt-2 text-sm text-green-900" : "mt-2 text-sm text-[#8f2938]"}
        >
          {status.message}
        </p>
      ) : null}
    </form>
  );
}
