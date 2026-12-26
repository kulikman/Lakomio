"use client";

import { useActionState } from "react";

import type { AdminActionState } from "../lib/state";

export function ActionForm({
  action,
  children,
  submitLabel,
  danger = false,
  className = "",
}: {
  action: (prev: AdminActionState | null, formData: FormData) => Promise<AdminActionState>;
  children: React.ReactNode;
  submitLabel: string;
  danger?: boolean;
  className?: string;
}): React.ReactElement {
  const [state, formAction, pending] = useActionState(action, null);
  return (
    <form action={formAction} className={className}>
      <fieldset disabled={pending} className="min-w-0 space-y-2 disabled:opacity-60">
        {children}
        <button
          className={
            danger
              ? "border-destructive/50 text-destructive rounded-full border px-4 py-2 text-sm font-bold"
              : "workspace-primary bg-primary text-primary-foreground rounded-full px-5 py-2.5 text-sm font-bold"
          }
        >
          {pending ? "Выполняем…" : submitLabel}
        </button>
      </fieldset>
      {state ? (
        <p
          role={state.ok ? "status" : "alert"}
          className={
            state.ok
              ? "bg-success/10 text-success mt-2 rounded-xl p-3 text-sm"
              : "bg-destructive/10 text-destructive mt-2 rounded-xl p-3 text-sm"
          }
        >
          {state.message}
          {state.value ? <strong className="mt-1 block wrap-anywhere">{state.value}</strong> : null}
        </p>
      ) : null}
    </form>
  );
}
