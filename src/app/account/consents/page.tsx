import type { Metadata } from "next";
import Link from "next/link";

import {
  formatDateTimeMoscow,
  getBuyerConsents,
  requireBuyerUser,
  type BuyerConsent,
} from "@/features/buyer";
import { CURRENT_LEGAL_VERSION, missingConsents } from "@/lib/consent";

export const metadata: Metadata = { title: "Согласия" };

const CONSENT_LABELS: Record<string, string> = {
  terms: "Пользовательское соглашение",
  seller_terms: "Условия для кондитера",
  personal_data: "Согласие на обработку персональных данных",
};

function latestFor(consents: BuyerConsent[], type: string): BuyerConsent | undefined {
  return consents.find((item) => item.consent_type === type);
}

export default async function AccountConsentsPage(): Promise<React.ReactElement> {
  const user = await requireBuyerUser("/account/consents");
  const consents = await getBuyerConsents(user.id);
  const missing = missingConsents(consents);

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <p className="text-primary text-sm font-bold tracking-wide uppercase">Кабинет покупателя</p>
        <h1 className="text-3xl font-extrabold tracking-tight">Согласия</h1>
        <p className="text-muted-foreground">
          Действующая редакция документов: {CURRENT_LEGAL_VERSION}.
        </p>
      </header>

      {missing.length > 0 ? (
        <section className="border-primary/30 bg-accent/20 rounded-3xl border p-5">
          <h2 className="font-extrabold">Нужно принять документы</h2>
          <p className="text-muted-foreground mt-1 text-sm">
            Не хватает согласий: {missing.map((type) => CONSENT_LABELS[type] ?? type).join(", ")}.
          </p>
          <Link
            href={`/consent?to=${encodeURIComponent("/account/consents")}`}
            className="bg-primary text-primary-foreground mt-4 inline-block rounded-full px-4 py-2 text-sm font-bold"
          >
            Принять согласия
          </Link>
        </section>
      ) : null}

      <section className="space-y-3">
        {(["terms", "personal_data"] as const).map((type) => {
          const latest = latestFor(consents, type);
          const current =
            latest?.document_version === CURRENT_LEGAL_VERSION && !missing.includes(type);
          return (
            <article key={type} className="border-border bg-card rounded-3xl border p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-extrabold">{CONSENT_LABELS[type]}</h2>
                <span
                  className={
                    current
                      ? "bg-success/15 text-success rounded-full px-3 py-1 text-xs font-bold"
                      : "bg-destructive/10 text-destructive rounded-full px-3 py-1 text-xs font-bold"
                  }
                >
                  {current ? "Принято" : "Не принято"}
                </span>
              </div>
              <p className="text-muted-foreground mt-2 text-sm">
                {latest
                  ? `Версия ${latest.document_version} от ${formatDateTimeMoscow(latest.accepted_at)}`
                  : "Согласие ещё не давалось."}
              </p>
              <Link
                href={type === "terms" ? "/legal/terms" : "/legal/personal-data"}
                className="text-primary mt-3 inline-block text-sm font-bold underline"
              >
                Открыть документ
              </Link>
            </article>
          );
        })}
      </section>

      {consents.length > 0 ? (
        <section className="border-border bg-card rounded-3xl border p-5">
          <h2 className="text-lg font-extrabold">История принятия</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {consents.map((item, index) => (
              <li
                key={`${item.consent_type}-${item.document_version}-${index}`}
                className="flex flex-wrap gap-x-2"
              >
                <span className="font-bold">
                  {item.consent_type === "seller_terms" ? (
                    <Link
                      href={{
                        pathname: `/legal/terms/${encodeURIComponent(item.document_version)}`,
                        hash: "seller-terms",
                      }}
                      className="text-primary underline"
                    >
                      {CONSENT_LABELS.seller_terms}
                    </Link>
                  ) : (
                    (CONSENT_LABELS[item.consent_type] ?? item.consent_type)
                  )}
                </span>
                <span className="text-muted-foreground">
                  версия {item.document_version} · {formatDateTimeMoscow(item.accepted_at)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
