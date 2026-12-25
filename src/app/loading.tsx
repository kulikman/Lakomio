export default function Loading(): React.ReactElement {
  return (
    <div
      className="flex flex-1 items-center justify-center px-6 py-24"
      role="status"
      aria-live="polite"
    >
      <div className="flex w-full max-w-md flex-col items-center gap-4">
        <div className="bg-muted h-4 w-32 animate-pulse rounded-full" />
        <div className="bg-muted h-8 w-64 animate-pulse rounded-full" />
        <div className="bg-muted h-24 w-full animate-pulse rounded-3xl" />
        <p className="text-muted-foreground text-sm">Загрузка…</p>
      </div>
    </div>
  );
}
