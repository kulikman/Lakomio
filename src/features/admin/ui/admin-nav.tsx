"use client";

import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { buttonVariants } from "@/components/ui/button";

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
            className={buttonVariants({ variant: active ? "secondary" : "outline" })}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
