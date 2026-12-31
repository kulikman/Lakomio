import Link from "next/link";

import { formatKopecks } from "@/domain/catalog/money";

import { formatDateRu } from "../lib/presentation";
import type { BuyerInquiry } from "../lib/types";
import { StageBadge } from "./stage-badge";

export function RequestCard({ inquiry }: { inquiry: BuyerInquiry }): React.ReactElement {
  return (
    <article className="border-border bg-card min-w-0 rounded-3xl border p-5 wrap-anywhere">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href={`/catalog/${inquiry.seller_slug}`}
          className="text-foreground font-extrabold underline"
        >
          {inquiry.seller_display_name}
        </Link>
        <StageBadge stage={inquiry.stage} />
      </div>
      <p className="text-muted-foreground mt-2 text-sm">
        Выдача {formatDateRu(inquiry.event_date)} · Порций — {inquiry.portions}
        {inquiry.price_kopecks !== null
          ? ` · ${formatKopecks({ amountKopecks: inquiry.price_kopecks, currency: "RUB" })}`
          : ""}
      </p>
      <p className="text-muted-foreground mt-3 line-clamp-2 text-sm leading-6 whitespace-pre-line">
        {inquiry.brief}
      </p>
      <Link
        href={`/account/requests/${inquiry.id}`}
        className="bg-primary text-primary-foreground mt-4 inline-block rounded-full px-4 py-2 text-sm font-bold"
      >
        Открыть
      </Link>
    </article>
  );
}
