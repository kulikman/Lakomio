"use client";

import { useEffect, useState } from "react";
import { field, quiet } from "./work-styles";

export function CopyLinkButton({
  path,
  title,
}: {
  path: string;
  title?: string;
}): React.ReactElement {
  const [status, setStatus] = useState<"idle" | "copied" | "error">("idle");
  const [manual, setManual] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (status !== "copied") return;
    const timeout = window.setTimeout(() => setStatus("idle"), 2500);
    return () => window.clearTimeout(timeout);
  }, [status]);
  async function copy(): Promise<void> {
    const url = window.location.origin + path;
    try {
      await navigator.clipboard.writeText(url);
      setStatus("copied");
      setManual("");
    } catch {
      setStatus("error");
      setManual(url);
    }
  }
  async function share(): Promise<void> {
    setStatus("idle");
    if (!navigator.share) return copy();
    setBusy(true);
    try {
      await navigator.share({
        title: title ?? "Витрина кондитера Lakomio",
        url: window.location.origin + path,
      });
    } catch (error) {
      if (!(error instanceof Error && error.name === "AbortError")) await copy();
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-3">
        {title && (
          <button type="button" className={quiet} disabled={busy} onClick={share}>
            Поделиться витриной
          </button>
        )}
        <button type="button" className={quiet} disabled={busy} onClick={copy}>
          {status === "copied" ? "Скопировано" : "Скопировать ссылку"}
        </button>
      </div>
      {status === "copied" && (
        <p role="status" className="text-sm">
          Ссылка скопирована. Отправьте её клиенту.
        </p>
      )}
      {status === "error" && (
        <label className="block text-sm">
          Ссылка для ручного копирования
          <input
            className={field}
            readOnly
            value={manual}
            onFocus={(e) => e.currentTarget.select()}
          />
        </label>
      )}
    </div>
  );
}
