import type { AppRole } from "@/types/database";

export const ROLE_LABELS: Record<AppRole, string> = {
  buyer: "Покупатель",
  seller: "Кондитер",
  support: "Поддержка",
  moderator: "Модератор",
  finance: "Финансы",
  admin: "Администратор",
};

export const ROLE_VALUES = [
  "buyer",
  "seller",
  "support",
  "moderator",
  "finance",
  "admin",
] as const satisfies readonly AppRole[];

export const ADMIN_PAGE_SIZE = 20;
export const AUDIT_PAGE_SIZE = 50;
export const AUDIT_ACTION_PREFIXES = [
  "auth.*",
  "seller.*",
  "role.*",
  "product.*",
  "calendar.*",
  "order.*",
  "customer.*",
  "recipe.*",
  "customers.exported",
  "admin.*",
] as const;

export function parseAdminPage(value: string | string[] | undefined): number {
  const raw = Array.isArray(value) ? value[0] : value;
  if (typeof raw !== "string") return 1;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isInteger(parsed) || parsed < 1) return 1;
  return Math.min(parsed, 10_000);
}

export function cleanSearch(value: unknown): string {
  if (typeof value !== "string") return "";
  return value
    .trim()
    .replace(/[%,()]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 100);
}

export function maskPhone(phone: string | null | undefined): string {
  if (!phone || !/^\+\d{10,15}$/.test(phone)) return "—";
  const tail = phone.slice(-4);
  return `${phone.slice(0, 2)} ••• ••• ${tail.slice(0, 2)} ${tail.slice(2)}`;
}

export function moscowDayRange(date: string): { start: string; end: string } | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const start = new Date(`${date}T00:00:00+03:00`);
  if (Number.isNaN(start.getTime())) return null;
  return {
    start: start.toISOString(),
    end: new Date(start.getTime() + 24 * 60 * 60 * 1000).toISOString(),
  };
}

export function formatMoscow(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("ru-RU", {
    timeZone: "Europe/Moscow",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatDateRu(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return match ? `${match[3]}.${match[2]}.${match[1]}` : value;
}

export function shortId(id: string): string {
  return id.slice(0, 8);
}

export function safeExternalUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? value : null;
  } catch {
    return null;
  }
}
