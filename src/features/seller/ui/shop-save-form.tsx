"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { primary } from "./work-styles";
export function ShopSaveForm({
  action,
  children,
  submitLabel = "Сохранить вариант",
}: {
  action: (data: FormData) => Promise<{ ok: boolean; message: string }>;
  children: React.ReactNode;
  submitLabel?: string;
}) {
  const [status, setStatus] = useState<{ ok: boolean; message: string } | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <form
      className="mt-4 space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (pending) return;
        const data = new FormData(event.currentTarget);
        setStatus(null);
        start(async () => {
          const result = await action(data).catch(() => ({
            ok: false,
            message: "Ответ не получен. Повторите сохранение.",
          }));
          setStatus(result);
          if (result.ok) router.refresh();
        });
      }}
    >
      <fieldset className="min-w-0 space-y-3" disabled={pending}>
        {children}
        <button className={primary}>{pending ? "Сохраняем…" : submitLabel}</button>
      </fieldset>
      {status && (
        <p
          role={status.ok ? "status" : "alert"}
          className={status.ok ? "text-success" : "text-destructive"}
        >
          {status.message}
        </p>
      )}
    </form>
  );
}
