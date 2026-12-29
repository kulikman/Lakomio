import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { LakomioLogo } from "@/components/brand/lakomio-logo";
import { buttonVariants } from "@/components/ui/button";
import { AdminNav, ROLE_LABELS } from "@/features/admin";
import { getCurrentRoles } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/server";
import type { AppRole } from "@/types/database";

export const metadata: Metadata = {
  title: { default: "Админка", template: "%s — Lakomio Admin" },
  robots: { index: false, follow: false },
};

const ADMIN_ROLES: AppRole[] = ["support", "moderator", "finance", "admin"];

const NAV: { href: Route; label: string; roles: AppRole[] }[] = [
  { href: "/admin", label: "Очередь заявок", roles: ["moderator", "admin"] },
  { href: "/admin/sellers", label: "Кондитеры", roles: ["support", "moderator", "admin"] },
  { href: "/admin/users", label: "Пользователи", roles: ["admin"] },
  {
    href: "/admin/inquiries",
    label: "Запросы",
    roles: ["support", "moderator", "finance", "admin"],
  },
  { href: "/admin/reviews", label: "Отзывы", roles: ["moderator", "admin"] },
  { href: "/admin/content", label: "Контент", roles: ["moderator", "admin"] },
  { href: "/admin/audit", label: "Аудит", roles: ["moderator", "admin"] },
  { href: "/admin/finance", label: "Финансы", roles: ["finance", "admin"] },
];

export default async function AdminLayout({
  children,
}: Readonly<{ children: React.ReactNode }>): Promise<React.ReactElement> {
  const user = await getCurrentRoles();
  if (!user.id) redirect("/login?to=/admin");
  if (!user.roles.some((role) => ADMIN_ROLES.includes(role))) notFound();

  let displayName: string | null = null;
  try {
    const supabase = await createClient();
    const { data } = await supabase
      .from("profiles")
      .select("display_name")
      .eq("id", user.id)
      .maybeSingle();
    displayName = data?.display_name ?? null;
  } catch {
    displayName = null;
  }

  const items = NAV.filter((item) => item.roles.some((role) => user.roles.includes(role))).map(
    ({ href, label }) => ({ href, label })
  );
  const readOnly =
    (user.roles.includes("support") || user.roles.includes("finance")) &&
    !user.roles.includes("admin") &&
    !user.roles.includes("moderator");

  return (
    <div
      data-workspace="admin"
      className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:px-8"
    >
      <header className="border-border bg-card rounded-3xl border p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-x-3">
              <LakomioLogo />
              <span className="text-muted-foreground text-sm">Администрирование</span>
            </div>
            <p className="text-muted-foreground mt-1 text-sm">
              {displayName ?? "Пользователь"} ·{" "}
              {user.roles.map((role) => ROLE_LABELS[role] ?? role).join(", ")}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {readOnly ? (
              <span className="bg-accent/30 rounded-full px-3 py-1 text-xs font-bold">
                Режим просмотра
              </span>
            ) : null}
            <Link href="/" className={buttonVariants({ variant: "outline" })}>
              На сайт
            </Link>
            <Link href="/account" className={buttonVariants({ variant: "outline" })}>
              Личный кабинет
            </Link>
          </div>
        </div>
        <AdminNav items={items} />
      </header>
      <div className="mt-6">{children}</div>
    </div>
  );
}
