"use client";

import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
import { z } from "zod";

export const publicDraft = "lakomio.first-order.v1.public.";
const changed = "lakomio-practice-draft";
const memory = new Map<string, string>();

function snapshot(key: string) {
  if (memory.has(key)) return "memory:" + memory.get(key);
  try {
    return "saved:" + (window.localStorage.getItem(key) ?? "");
  } catch {
    return "memory:";
  }
}

function subscribe(key: string, notify: () => void) {
  const listener = (event: Event) => {
    if (event instanceof StorageEvent && event.key !== null && event.key !== key) return;
    if (event instanceof CustomEvent && event.detail !== key) return;
    memory.delete(key);
    notify();
  };
  // Same-tab updates retain the fallback when the browser denies persistence.
  const local = (event: Event) => {
    if ((event as CustomEvent<string>).detail === key) notify();
  };
  window.addEventListener("storage", listener);
  window.addEventListener(changed, local);
  return () => {
    window.removeEventListener("storage", listener);
    window.removeEventListener(changed, local);
  };
}

function parseDraft<T>(raw: string, schema: z.ZodType<T>, initial: T) {
  const data = raw.slice(raw.indexOf(":") + 1);
  try {
    return schema.safeParse(data ? JSON.parse(data) : initial);
  } catch {
    return schema.safeParse(null);
  }
}

export function usePracticeDraft<T>(key: string, schema: z.ZodType<T>, initial: T) {
  const [defaults] = useState(() => initial);
  const raw = useSyncExternalStore(
    (notify) => subscribe(key, notify),
    () => snapshot(key),
    () => "saved:"
  );
  const parsed = useMemo(() => parseDraft(raw, schema, defaults), [raw, schema, defaults]);
  const value = parsed.success ? parsed.data : defaults;
  const problem = raw.startsWith("memory:")
    ? "Браузер запретил сохранение. Данные доступны до закрытия страницы."
    : !parsed.success
      ? "Не удалось восстановить черновик. Показаны начальные данные."
      : "";
  const setValue = useCallback(
    (next: T | ((current: T) => T)) => {
      const stored = parseDraft(snapshot(key), schema, defaults);
      const current = stored.success ? stored.data : defaults;
      const data = typeof next === "function" ? (next as (current: T) => T)(current) : next;
      const text = JSON.stringify(schema.parse(data));
      try {
        window.localStorage.setItem(key, text);
        memory.delete(key);
      } catch {
        memory.set(key, text);
      }
      window.dispatchEvent(new CustomEvent(changed, { detail: key }));
    },
    [key, schema, defaults]
  );
  return { value, setValue, problem, stored: raw.slice(raw.indexOf(":") + 1) !== "" };
}

export function readPracticeDraft(key: string) {
  const raw = snapshot(key);
  const data = raw.slice(raw.indexOf(":") + 1);
  return data ? (JSON.parse(data) as unknown) : undefined;
}

export function replacePracticeDrafts(prefix: string, values: Record<string, unknown>) {
  const next = Object.fromEntries(
    Object.entries(values).map(([key, value]) => [prefix + key, JSON.stringify(value)])
  );
  const keys = new Set(
    [...Object.keys(next), ...memory.keys()].filter((key) => key.startsWith(prefix))
  );
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key?.startsWith(prefix)) keys.add(key);
  }
  const backup = new Map([...keys].map((key) => [key, localStorage.getItem(key)]));
  const staging = prefix + "__transfer";
  localStorage.setItem(staging, JSON.stringify(next));
  try {
    for (const key of keys) localStorage.removeItem(key);
    for (const [key, value] of Object.entries(next)) localStorage.setItem(key, value);
  } catch (error) {
    for (const key of keys) localStorage.removeItem(key);
    for (const [key, value] of backup) {
      try {
        if (value !== null) localStorage.setItem(key, value);
      } catch {
        memory.set(key, value ?? "");
      }
    }
    throw error;
  } finally {
    localStorage.removeItem(staging);
    for (const key of keys) window.dispatchEvent(new CustomEvent(changed, { detail: key }));
  }
  for (const key of keys) memory.delete(key);
  for (const key of keys) window.dispatchEvent(new CustomEvent(changed, { detail: key }));
}

export function clearPracticeDrafts(prefix: string) {
  const keys = new Set([...memory.keys()].filter((key) => key.startsWith(prefix)));
  try {
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (key?.startsWith(prefix)) keys.add(key);
    }
    for (const key of keys) window.localStorage.removeItem(key);
  } catch {
    // The in-memory copy can still be cleared when persistent storage is blocked.
  }
  for (const key of keys) {
    memory.delete(key);
    window.dispatchEvent(new CustomEvent(changed, { detail: key }));
  }
}
