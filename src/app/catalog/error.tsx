"use client";
import { buttonVariants } from "@/components/ui/button";

import Link from "next/link";
import { useEffect } from "react";

import { logger } from "@/lib/logger";

export default function CatalogError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}): React.ReactElement {
  useEffect(() => {
    logger.error("catalog page failed", undefined, { digest: error.digest });
  }, [error]);

  return (
    <section className="flex flex-1 items-center justify-center px-4 py-20">
      <div className="border-border bg-card max-w-lg rounded-3xl border p-8 text-center">
        <p className="text-destructive text-sm font-bold tracking-widest uppercase">Ошибка</p>
        <h1 className="text-foreground mt-2 text-3xl font-bold">Не удалось загрузить каталог</h1>
        <p className="text-muted-foreground mt-3 leading-7">
          Проверьте соединение и попробуйте ещё раз. Мы не показываем пустой каталог вместо ошибки.
        </p>
        {error.digest ? (
          <p className="text-muted-foreground mt-2 font-mono text-xs">Код ошибки {error.digest}</p>
        ) : null}
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button
            onClick={reset}
            className={buttonVariants({ variant: "default", size: "lg", className: "" })}
          >
            Повторить
          </button>
          <Link
            href="/"
            className="border-border rounded-full border px-5 py-2.5 text-sm font-bold"
          >
            На главную
          </Link>
        </div>
      </div>
    </section>
  );
}
