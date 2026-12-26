"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Dialog } from "radix-ui";
import { Button, buttonVariants } from "@/components/ui/button";
import { Menu, X } from "lucide-react";

import { LakomioLogo } from "@/components/brand/lakomio-logo";
import { routes } from "@/config/routes";
import { siteConfig } from "@/config/site";
import { cn } from "@/lib/utils";

function hasAuthCookie(): boolean {
  if (typeof document === "undefined") return false;
  return document.cookie.split("; ").some((part) => {
    const name = part.split("=")[0] ?? "";
    return name.startsWith("sb-") && name.includes("-auth-token");
  });
}

function subscribeToFocus(onStoreChange: () => void): () => void {
  window.addEventListener("focus", onStoreChange);
  return () => window.removeEventListener("focus", onStoreChange);
}

function isActive(pathname: string, href: string): boolean {
  if (href === "/catalog") return pathname === "/catalog" || pathname.startsWith("/catalog/");
  return pathname === href || pathname.startsWith(href + "/");
}

export function Header(): React.ReactElement {
  const pathname = usePathname();
  const signedIn = useSyncExternalStore(subscribeToFocus, hasAuthCookie, () => false);
  const [openPathname, setOpenPathname] = useState<string | null>(null);
  const open = openPathname === pathname;

  if (openPathname !== null && !open) {
    setOpenPathname(null);
  }

  useEffect(() => {
    if (!open) return;
    const desktopQuery = window.matchMedia("(min-width: 768px)");
    function onBreakpoint(event: MediaQueryListEvent): void {
      if (event.matches) setOpenPathname(null);
    }
    desktopQuery.addEventListener("change", onBreakpoint);
    return () => desktopQuery.removeEventListener("change", onBreakpoint);
  }, [open]);

  if (pathname === "/admin" || pathname.startsWith("/admin/")) return <></>;

  const sellerCabinet = isActive(pathname, "/seller/cabinet");

  function closeMenu(): void {
    setOpenPathname(null);
  }

  return (
    <Dialog.Root open={open} onOpenChange={(next) => setOpenPathname(next ? pathname : null)}>
      <header
        className={cn(
          "border-border bg-background sticky top-0 z-50 border-b",
          sellerCabinet && "bg-card"
        )}
      >
        <div className="mx-auto flex h-18 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <LakomioLogo />
            {sellerCabinet && (
              <span className="text-muted-foreground text-sm leading-tight">Кабинет кондитера</span>
            )}
          </div>
          <nav className="hidden items-center gap-2 md:flex" aria-label="Основная навигация">
            {siteConfig.nav.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive(pathname, item.href) ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-11 items-center rounded-full px-4 py-2 text-sm font-semibold transition-colors motion-reduce:transition-none",
                  isActive(pathname, item.href)
                    ? "bg-secondary text-secondary-foreground"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
              >
                {item.title}
              </Link>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <Link
              href={signedIn ? "/account" : routes.login.href}
              className={buttonVariants({
                variant: "outline",
                className: sellerCabinet ? "hidden md:inline-flex" : undefined,
              })}
            >
              {signedIn ? "Кабинет" : "Войти"}
            </Link>
            <Dialog.Trigger asChild>
              <Button
                type="button"
                aria-expanded={open}
                aria-controls="mobile-navigation"
                aria-label={open ? "Закрыть меню" : "Открыть меню"}
                variant="outline"
                size="icon"
                className="md:hidden"
              >
                {open ? (
                  <X className="size-5" aria-hidden />
                ) : (
                  <Menu className="size-5" aria-hidden />
                )}
              </Button>
            </Dialog.Trigger>
          </div>
        </div>
      </header>
      <Dialog.Portal>
        <Dialog.Overlay className="workspace-overlay md:hidden" />
        <Dialog.Content
          id="mobile-navigation"
          aria-describedby={undefined}
          className="workspace-panel site-menu md:hidden"
        >
          <div className="mb-5 flex items-center justify-between gap-4">
            <Dialog.Title className="text-xl font-bold">Меню сайта</Dialog.Title>
            <Dialog.Close asChild>
              <Button type="button" variant="ghost" size="icon" aria-label="Закрыть меню">
                <X aria-hidden className="size-5" />
              </Button>
            </Dialog.Close>
          </div>
          {siteConfig.nav.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive(pathname, item.href) ? "page" : undefined}
              onClick={() => closeMenu()}
              className={cn(
                "flex min-h-11 items-center rounded-2xl px-4 text-base font-bold",
                isActive(pathname, item.href)
                  ? "bg-secondary text-secondary-foreground"
                  : "text-foreground hover:bg-muted"
              )}
            >
              {item.title}
            </Link>
          ))}
          <Link
            href={signedIn ? "/account" : routes.login.href}
            onClick={() => closeMenu()}
            className={buttonVariants({ className: "mt-4 w-full" })}
          >
            {signedIn ? "Кабинет" : "Войти"}
          </Link>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
