"use client";

import { useFormStatus } from "react-dom";
import { Dialog } from "radix-ui";
import { useRef, useState } from "react";

import { Button } from "@/components/ui/button";

export function ActionPanel({
  title,
  description,
  children,
  danger = false,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
  danger?: boolean;
}): React.ReactElement {
  const [open, setOpen] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!next && panel.current?.querySelector("fieldset[disabled], button[aria-busy=true]"))
          return;
        setOpen(next);
      }}
    >
      <Dialog.Trigger asChild>
        <Button type="button" variant={danger ? "outline" : "default"}>
          {title}
        </Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="workspace-overlay" />
        <Dialog.Content
          ref={panel}
          className="workspace-panel"
          data-workspace="panel"
          aria-describedby={description ? undefined : ""}
        >
          <div className="mb-5 flex items-start justify-between gap-3">
            <Dialog.Title className="text-xl font-bold">{title}</Dialog.Title>
            <Dialog.Close asChild>
              <Button type="button" variant="ghost">
                Закрыть
              </Button>
            </Dialog.Close>
          </div>
          {description ? (
            <Dialog.Description className="text-muted-foreground mb-4">
              {description}
            </Dialog.Description>
          ) : null}
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function ActionSubmit({
  children,
  danger = false,
}: {
  children: React.ReactNode;
  danger?: boolean;
}): React.ReactElement {
  const { pending } = useFormStatus();
  return (
    <Button
      type="submit"
      variant={danger ? "destructive" : "default"}
      disabled={pending}
      aria-busy={pending}
    >
      {pending ? "Сохраняем…" : children}
    </Button>
  );
}
