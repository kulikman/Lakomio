"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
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
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const panel = panelRef.current;
    const focusable = panel?.querySelector<HTMLElement>("a[href], button:not([disabled])");
    focusable?.focus();
    const desktopQuery = window.matchMedia("(min-width: 768px)");
    function onBreakpoint(event: MediaQueryListEvent): void {
      if (event.matches) setOpen(false);
    }
    desktopQuery.addEventListener("change", onBreakpoint);
    function onKeyDown(event: KeyboardEvent): void {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        buttonRef.current?.focus();
        return;
      }
      if (event.key !== "Tab" || !panel) return;
      const items = Array.from(
        panel.querySelectorAll<HTMLElement>("a[href], button:not([disabled])")
      );
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      desktopQuery.removeEventListener("change", onBreakpoint);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  if (pathname === "/admin" || pathname.startsWith("/admin/")) return <></>;

  function closeMenu(focusButton = false): void {
    setOpen(false);
    if (focusButton) buttonRef.current?.focus();
  }

  return (
    <>
      <header className="border-border bg-background/90 sticky top-0 z-50 border-b backdrop-blur-xl">
        <div className="mx-auto flex h-18 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <LakomioLogo />
          <nav className="hidden items-center gap-2 md:flex" aria-label="Основная навигация">
            {siteConfig.nav.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive(pathname, item.href) ? "page" : undefined}
                className={cn(
                  "rounded-full px-4 py-2 text-sm font-semibold transition-colors",
                  isActive(pathname, item.href)
                    ? "bg-foreground text-background"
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
              className="bg-primary text-primary-foreground hover:bg-primary/90 rounded-full px-5 py-2.5 text-sm font-bold transition"
            >
              {signedIn ? "Кабинет" : "Войти"}
            </Link>
            <button
              ref={buttonRef}
              type="button"
              aria-expanded={open}
              aria-controls="mobile-navigation"
              aria-label={open ? "Закрыть меню" : "Открыть меню"}
              onClick={() => setOpen((value) => !value)}
              className="border-border text-foreground inline-flex size-11 items-center justify-center rounded-full border md:hidden"
            >
              {open ? (
                <X className="size-5" aria-hidden />
              ) : (
                <Menu className="size-5" aria-hidden />
              )}
            </button>
          </div>
        </div>
      </header>
      {open ? (
        <div
          className="fixed inset-0 z-40 md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Меню сайта"
        >
          <button
            type="button"
            aria-label="Закрыть меню"
            className="bg-foreground/40 absolute inset-0"
            onClick={() => closeMenu(true)}
          />
          <div
            ref={panelRef}
            id="mobile-navigation"
            className="border-border bg-background absolute top-0 right-0 flex h-full w-80 max-w-[85vw] flex-col gap-3 border-l p-6 pt-24 shadow-xl"
          >
            {siteConfig.nav.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive(pathname, item.href) ? "page" : undefined}
                onClick={() => closeMenu()}
                className={cn(
                  "flex min-h-11 items-center rounded-2xl px-4 text-base font-bold",
                  isActive(pathname, item.href)
                    ? "bg-foreground text-background"
                    : "text-foreground hover:bg-muted"
                )}
              >
                {item.title}
              </Link>
            ))}
            <Link
              href={signedIn ? "/account" : routes.login.href}
              onClick={() => closeMenu()}
              className="bg-primary text-primary-foreground mt-2 flex min-h-11 items-center justify-center rounded-2xl px-4 text-base font-bold"
            >
              {signedIn ? "Кабинет" : "Войти"}
            </Link>
          </div>
        </div>
      ) : null}
    </>
  );
}
