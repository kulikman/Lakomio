"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";

const ITEMS = [
  { href: "/account", label: "Обзор" },
  { href: "/account/requests", label: "Мои запросы" },
  { href: "/account/notifications", label: "Уведомления" },
  { href: "/account/settings", label: "Профиль" },
] as const;

export function AccountNav({ unreadCount }: { unreadCount: number }): React.ReactElement {
  const pathname = usePathname();
  return (
    <nav
      className="border-border bg-card mb-8 flex flex-wrap gap-2 rounded-3xl border p-2"
      aria-label="Кабинет покупателя"
    >
      {ITEMS.map((item) => {
        const active =
          pathname === item.href ||
          (item.href !== "/account" && pathname.startsWith(item.href + "/"));
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "rounded-full px-4 py-2 text-sm font-bold transition-colors",
              active
                ? "bg-foreground text-background"
                : "text-muted-foreground hover:bg-muted hover:text-foreground"
            )}
          >
            {item.label}
            {item.href === "/account/notifications" && unreadCount > 0 ? (
              <span className="bg-primary text-primary-foreground ml-1.5 rounded-full px-1.5 py-0.5 text-xs">
                {unreadCount}
              </span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}
