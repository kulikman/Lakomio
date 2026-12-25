"use client";

import { useState } from "react";

import { quiet } from "./work-styles";

export function CopyLinkButton({ path }: { path: string }): React.ReactElement {
  const [status, setStatus] = useState<"idle" | "copied" | "error">("idle");

  async function copy(): Promise<void> {
    try {
      const url = window.location.origin + path;
      await navigator.clipboard.writeText(url);
      setStatus("copied");
      window.setTimeout(() => setStatus("idle"), 2500);
    } catch {
      setStatus("error");
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <button type="button" className={quiet} onClick={copy}>
        {status === "copied" ? "Скопировано" : "Скопировать ссылку"}
      </button>
      {status === "error" ? (
        <span role="alert" className="text-destructive text-sm">
          Не удалось скопировать. Скопируйте адрес вручную.
        </span>
      ) : null}
    </div>
  );
}
