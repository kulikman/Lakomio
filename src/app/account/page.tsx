import type { Metadata } from "next";
import Link from "next/link";

import {
  countUnreadNotifications,
  filterStages,
  getAccountPhone,
  getBuyerConsents,
  getBuyerProfile,
  getAllBuyerInquiries,
  listActiveCities,
  maskPhone,
  RequestCard,
  requireBuyerUser,
} from "@/features/buyer";
import { missingConsents } from "@/lib/consent";

export const metadata: Metadata = { title: "Личный кабинет" };

export default async function AccountOverviewPage(): Promise<React.ReactElement> {
  const user = await requireBuyerUser("/account");
  const [inquiries, profile, consents, cities, phone, unread] = await Promise.all([
    getAllBuyerInquiries(),
    getBuyerProfile(user.id),
    getBuyerConsents(user.id),
    listActiveCities(),
    getAccountPhone(),
    countUnreadNotifications(user.id),
  ]);
  const missing = missingConsents(consents);
  const activeStages = filterStages("active") ?? [];
  const activeCount = inquiries.filter((item) => activeStages.includes(item.stage)).length;
  const completedCount = inquiries.filter((item) => item.stage === "completed").length;
  const cityName = profile?.city_id
    ? (cities.find((city) => city.id === profile.city_id)?.name ?? null)
    : null;
  const latest = inquiries.slice(0, 3);
  const adminEntry =
    user.roles.includes("admin") || user.roles.includes("moderator")
      ? "/admin"
      : user.roles.includes("support") || user.roles.includes("finance")
        ? "/admin/inquiries"
        : null;

  return (
    <div className="space-y-8">
      <header className="space-y-3">
        <p className="text-primary text-sm font-bold tracking-wide uppercase">Личный кабинет</p>
        <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
          {profile?.display_name ? `Здравствуйте, ${profile.display_name}` : "Здравствуйте"}
        </h1>
        <p className="text-muted-foreground">
          Здесь хранятся ваши запросы кондитерам, статусы и уведомления.
        </p>
      </header>

      {missing.length > 0 ? (
        <section
          role="status"
          className="border-primary/30 bg-accent/20 rounded-3xl border p-5"
          aria-label="Нужно принять согласия"
        >
          <h2 className="font-extrabold">Нужно принять документы</h2>
          <p className="text-muted-foreground mt-1 text-sm">
            Без согласий нельзя отправлять новые запросы. Уже отправленные запросы остаются
            доступны.
          </p>
          <Link
            href={`/consent?to=${encodeURIComponent("/account/consents")}`}
            className="bg-primary text-primary-foreground mt-4 inline-block rounded-full px-4 py-2 text-sm font-bold"
          >
            Принять согласия
          </Link>
        </section>
      ) : null}

      <section className="border-border bg-card grid gap-4 rounded-3xl border p-5 sm:grid-cols-2">
        <div>
          <h2 className="text-muted-foreground text-sm font-bold">Профиль</h2>
          <p className="mt-2 font-extrabold">{profile?.display_name ?? "Имя не указано"}</p>
          <p className="text-muted-foreground text-sm">Город: {cityName ?? "не выбран"}</p>
          <p className="text-muted-foreground text-sm">Телефон: {maskPhone(phone)}</p>
        </div>
        <div className="flex flex-wrap items-start gap-3 sm:justify-end">
          <Link
            href="/account/settings"
            className="border-border rounded-full border px-4 py-2 text-sm font-bold"
          >
            Настроить профиль
          </Link>
          <Link
            href={`/consent?to=${encodeURIComponent("/account/consents")}`}
            className="border-border rounded-full border px-4 py-2 text-sm font-bold"
          >
            Согласия
          </Link>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-3" aria-label="Сводка">
        <Link
          href="/account/requests"
          className="border-border bg-card hover:border-primary/40 rounded-3xl border p-5 transition-colors"
        >
          <p className="text-muted-foreground text-sm">Активные запросы</p>
          <p className="mt-1 text-3xl font-extrabold">{activeCount}</p>
        </Link>
        <Link
          href="/account/requests?status=completed"
          className="border-border bg-card hover:border-primary/40 rounded-3xl border p-5 transition-colors"
        >
          <p className="text-muted-foreground text-sm">Завершённые</p>
          <p className="mt-1 text-3xl font-extrabold">{completedCount}</p>
        </Link>
        <Link
          href="/account/notifications"
          className="border-border bg-card hover:border-primary/40 rounded-3xl border p-5 transition-colors"
        >
          <p className="text-muted-foreground text-sm">Непрочитанные уведомления</p>
          <p className="mt-1 text-3xl font-extrabold">{unread}</p>
          <p className="text-muted-foreground mt-1 text-xs">Открыть ленту</p>
        </Link>
      </section>

      {user.roles.includes("seller") ? (
        <Link
          href="/seller/cabinet"
          className="border-border inline-block rounded-full border px-4 py-2 text-sm font-bold"
        >
          Кабинет кондитера
        </Link>
      ) : null}
      {adminEntry ? (
        <Link
          href={adminEntry}
          className="border-border inline-block rounded-full border px-4 py-2 text-sm font-bold"
        >
          Админка
        </Link>
      ) : null}

      <section className="space-y-4" aria-labelledby="latest-requests">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="latest-requests" className="text-xl font-extrabold">
            Последние запросы
          </h2>
          <Link href="/account/requests" className="text-primary text-sm font-bold underline">
            Все запросы
          </Link>
        </div>
        {latest.length > 0 ? (
          <div className="space-y-4">
            {latest.map((inquiry) => (
              <RequestCard key={inquiry.id} inquiry={inquiry} />
            ))}
          </div>
        ) : (
          <div className="border-border bg-card rounded-3xl border border-dashed p-8 text-center">
            <p className="font-extrabold">Запросов пока нет</p>
            <p className="text-muted-foreground mt-1 text-sm">
              Выберите кондитера в каталоге и отправьте запрос на индивидуальный заказ.
            </p>
            <Link
              href="/catalog"
              className="bg-primary text-primary-foreground mt-4 inline-block rounded-full px-5 py-2.5 text-sm font-bold"
            >
              Открыть каталог
            </Link>
          </div>
        )}
      </section>
    </div>
  );
}
