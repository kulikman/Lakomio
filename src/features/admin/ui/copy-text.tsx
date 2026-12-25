"use client";

import { useState } from "react";

import { quiet } from "./styles";

export function CopyTextButton({
  text,
  label = "Скопировать",
}: {
  text: string;
  label?: string;
}): React.ReactElement {
  const [copied, setCopied] = useState(false);
  async function copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }
  return (
    <button type="button" className={quiet} onClick={copy}>
      {copied ? "Скопировано" : label}
    </button>
  );
}
