import Link from "next/link";

export default function NotFound(): React.ReactElement {
  return (
    <div className="flex flex-1 items-center justify-center px-6 py-24">
      <div className="max-w-md text-center">
        <p className="text-muted-foreground text-sm font-semibold tracking-wider uppercase">404</p>
        <h1 className="text-foreground mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
          Страница не найдена
        </h1>
        <p className="text-muted-foreground mt-4 text-base leading-7">
          Такой страницы нет или она больше не доступна. Проверьте адрес или вернитесь на главную.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link
            href="/"
            className="bg-primary text-primary-foreground hover:bg-primary/90 inline-flex h-11 items-center justify-center rounded-full px-6 text-sm font-bold transition-colors"
          >
            На главную
          </Link>
          <Link
            href="/catalog"
            className="border-border text-foreground hover:bg-muted inline-flex h-11 items-center justify-center rounded-full border px-6 text-sm font-bold transition-colors"
          >
            Каталог
          </Link>
        </div>
      </div>
    </div>
  );
}
