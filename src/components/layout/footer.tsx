import Link from "next/link";

import { LakomioLogo } from "@/components/brand/lakomio-logo";
import { routes } from "@/config/routes";

export function Footer(): React.ReactElement {
  return (
    <footer className="border-border bg-card/60 mt-auto border-t">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:px-6 md:grid-cols-3 lg:px-8">
        <div>
          <LakomioLogo />
          <p className="text-foreground mt-4 font-extrabold">Лакомио — лучшие десерты рядом.</p>
          <p className="text-muted-foreground mt-2 text-sm leading-6">
            Витрины кондитеров и индивидуальные запросы на десерты.
          </p>
        </div>
        <div>
          <h2 className="text-sm font-extrabold tracking-wide uppercase">Разделы</h2>
          <ul className="mt-3 space-y-2 text-sm">
            <li>
              <Link
                href={routes.catalog.href}
                className="text-muted-foreground hover:text-foreground underline-offset-2 hover:underline"
              >
                Каталог
              </Link>
            </li>
            <li>
              <Link
                href={routes.seller.href}
                className="text-muted-foreground hover:text-foreground underline-offset-2 hover:underline"
              >
                Кондитерам
              </Link>
            </li>
          </ul>
        </div>
        <div>
          <h2 className="text-sm font-extrabold tracking-wide uppercase">Документы</h2>
          <ul className="mt-3 space-y-2 text-sm">
            <li>
              <Link
                href="/legal/terms"
                className="text-muted-foreground hover:text-foreground underline-offset-2 hover:underline"
              >
                Пользовательское соглашение
              </Link>
            </li>
            <li>
              <Link
                href="/legal/personal-data"
                className="text-muted-foreground hover:text-foreground underline-offset-2 hover:underline"
              >
                Согласие на обработку персональных данных
              </Link>
            </li>
          </ul>
        </div>
      </div>
      <div className="border-border text-muted-foreground border-t px-4 py-5 text-center text-xs">
        © 2026 Lakomio · Первый город — Волгоград
      </div>
    </footer>
  );
}
