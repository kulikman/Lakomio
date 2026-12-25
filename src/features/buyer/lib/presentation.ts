import { returnPath } from "@/lib/consent";
import type { WorkStatus } from "@/types/database";

export type InquiryFilter = "active" | "completed" | "closed" | "all";

export const INQUIRY_FILTERS: { value: InquiryFilter; label: string }[] = [
  { value: "active", label: "Активные" },
  { value: "completed", label: "Завершённые" },
  { value: "closed", label: "Закрытые" },
  { value: "all", label: "Все" },
];

export const BUYER_PAGE_SIZE = 20;
export const BUYER_MAX_PAGE = 10_000;

const FILTER_STAGES: Record<InquiryFilter, WorkStatus[] | null> = {
  active: ["request_submitted", "clarification", "quoted", "confirmed", "in_production", "ready"],
  completed: ["completed"],
  closed: ["declined", "cancelled"],
  all: null,
};

export function parseInquiryFilter(value: string | string[] | undefined): InquiryFilter {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw === "completed" || raw === "closed" || raw === "all" || raw === "active"
    ? raw
    : "active";
}

export function filterStages(filter: InquiryFilter): WorkStatus[] | null {
  return FILTER_STAGES[filter];
}

export function parseBuyerPage(value: string | string[] | undefined): number {
  const raw = Array.isArray(value) ? value[0] : value;
  if (typeof raw !== "string") return 1;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isInteger(parsed) || parsed < 1) return 1;
  return Math.min(parsed, BUYER_MAX_PAGE);
}

/** Masks a phone while keeping the country code and the last two digit pairs. */
export function maskPhone(phone: string | null | undefined): string {
  if (!phone || !/^\+\d{10,15}$/.test(phone)) return "—";
  const tail = phone.slice(-4);
  return `${phone.slice(0, 2)} ••• ••• ${tail.slice(0, 2)} ${tail.slice(2)}`;
}

/** Allows only internal notification destinations; broken href stays inside the cabinet. */
export function notificationTarget(value: unknown): string {
  if (value === "/seller/cabinet?tab=orders") return value;
  const path = returnPath(value);
  if (path === "/catalog" && value !== "/catalog") return "/account/notifications";
  return path;
}

export function formatDateRu(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  return match ? `${match[3]}.${match[2]}.${match[1]}` : isoDate;
}

export function formatDateTimeMoscow(iso: string): string {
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
