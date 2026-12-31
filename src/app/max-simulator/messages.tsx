import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

type Message = { order_id: string; event_date: string };
const dateFormat = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

export function Messages({ messages }: { messages: Message[] }) {
  if (!messages.length) return <p className="text-muted-foreground">Сообщений пока нет.</p>;
  return (
    <ul aria-label="Новые заказы" className="space-y-3">
      {messages.map(({ order_id, event_date }) => (
        <li key={order_id} className="border-border bg-card space-y-3 rounded-2xl border p-4">
          <p>
            Поступил запрос на{" "}
            <time dateTime={event_date}>
              {dateFormat.format(new Date(event_date + "T12:00:00Z"))}
            </time>
          </p>
          <Link
            className={buttonVariants()}
            prefetch={false}
            href={{ pathname: "/seller/cabinet", query: { tab: "orders", order: order_id } }}
          >
            Открыть заказ
          </Link>
        </li>
      ))}
    </ul>
  );
}
