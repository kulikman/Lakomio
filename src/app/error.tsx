"use client";

import Link from "next/link";
import { useEffect } from "react";

import { Button } from "@/components/ui/button";
import { logger } from "@/lib/logger";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}): React.ReactElement {
  useEffect(() => {
    logger.error("unhandled error in client tree", undefined, { digest: error.digest });
  }, [error]);

  return (
    <div className="flex flex-1 items-center justify-center px-6 py-24">
      <div className="text-center">
        <p className="text-destructive text-sm font-semibold tracking-wider uppercase">Ошибка</p>
        <h1 className="text-foreground mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
          Не удалось открыть страницу
        </h1>
        <p className="text-muted-foreground mt-4 max-w-md text-base leading-7">
          Обновите страницу или вернитесь на главную.
        </p>
        {error.digest && (
          <p className="text-muted-foreground/60 mt-2 font-mono text-xs">
            Код ошибки {error.digest}
          </p>
        )}
        <div className="mt-8 flex items-center justify-center gap-3">
          <Button onClick={reset} variant="default">
            Повторить
          </Button>
          <Button variant="outline" asChild>
            <Link href="/">На главную</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
