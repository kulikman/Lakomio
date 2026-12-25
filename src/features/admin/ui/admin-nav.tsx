"use client";

import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";

export function AdminNav({
  items,
}: {
  items: { href: Route; label: string }[];
}): React.ReactElement {
  const pathname = usePathname();
  return (
    <nav className="mt-4 flex flex-wrap gap-2" aria-label="Разделы админки">
      {items.map((item) => {
        const active =
          item.href === "/admin" ? pathname === "/admin" : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "rounded-full px-4 py-2 text-sm font-bold transition-colors",
              active
                ? "bg-foreground text-background"
                : "border-border text-muted-foreground hover:text-foreground border"
            )}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
