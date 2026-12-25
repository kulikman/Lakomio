"use client";

import Link from "next/link";

export default function GlobalError({ reset }: { reset: () => void }): React.ReactElement {
  return (
    <html lang="ru">
      <body>
        <div style={{ padding: 24, fontFamily: "system-ui, sans-serif" }}>
          <h1>Не удалось загрузить Lakomio</h1>
          <p>Попробуйте обновить страницу или вернитесь на главную.</p>
          <button type="button" onClick={reset}>
            Попробовать снова
          </button>{" "}
          <Link href="/">На главную</Link>
        </div>
      </body>
    </html>
  );
}
