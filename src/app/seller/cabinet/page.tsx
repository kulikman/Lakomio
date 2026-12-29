import Link from "next/link";
import { redirect } from "next/navigation";
import {
  Workshop,
  ApplicationForm,
  TaxGuideCard,
  getTaxGuide,
  getOwnApplication,
  listActiveCities,
} from "@/features/seller";
import { sellerOrderPath } from "@/lib/consent";
import { requireConsents } from "@/lib/consent-store";
import { getCurrentRoles } from "@/lib/auth/roles";
import type { SellerStatus } from "@/types/database";

export const metadata = { title: "Кабинет кондитера", robots: { index: false, follow: false } };

const STATUS_TEXT: Record<Exclude<SellerStatus, "verified">, string> = {
  pending: "Заявка на проверке.",
  rejected: "Заявку отклонили. Причину смотрите ниже — можно исправить и отправить снова.",
  suspended: "Доступ приостановлен. Напишите в поддержку, чтобы разобраться.",
};

const STATUS_TONE: Record<SellerStatus, string> = {
  pending: "bg-accent/15 text-muted-foreground",
  rejected: "bg-destructive/10 text-destructive",
  verified: "bg-foreground text-background",
  suspended: "bg-destructive/10 text-destructive",
};

export default async function SellerCabinetPage({
  searchParams,
}: {
  searchParams: Promise<{
    page?: string | string[];
    day?: string;
    month?: string;
    tab?: string;
    purchases?: string;
    from?: string;
    to?: string;
    received?: string;
    receipt?: string;
    client?: string;
    q?: string;
    segment?: string;
    days?: string;
    clientPage?: string;
    kind?: string;
    contact?: string;
    recipe?: string;
    practice?: string;
    order?: string;
    cost?: string;
    item?: string;
    snapshot?: string;
    taskOrder?: string;
    taskClient?: string;
    tasks?: string;
    repeat?: string;
    repeatClient?: string;
    vacationPage?: string | string[];
  }>;
}): Promise<React.ReactElement> {
  const [user, params] = await Promise.all([getCurrentRoles(), searchParams]);
  const orderPath = params.tab === "orders" ? sellerOrderPath(params.order) : null;
  if (!user.id)
    redirect(
      orderPath ? `/login?to=${encodeURIComponent(orderPath)}` : "/login?to=/seller/cabinet"
    );
  await requireConsents(user.id, orderPath ?? "/seller/cabinet");
  const [application, cities] = await Promise.all([getOwnApplication(), listActiveCities()]);

  const guide = application ? await getTaxGuide(user.id) : null;
  const zone = cities.find((c) => c.id === application?.city_id)?.timezone;
  const hasSellerRole = user.roles.includes("seller");
  const verified = application?.status === "verified" && hasSellerRole && zone;
  return (
    <section className="px-4 py-12 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-2xl">
        <h1 className="text-foreground text-3xl font-extrabold tracking-[-0.04em]">
          {application ? application.display_name : "Заявка на витрину"}
        </h1>
        <Link
          href="/seller/school"
          className="text-primary inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4"
        >
          Школа кондитера
        </Link>

        {application && verified ? (
          <Workshop
            guide={guide}
            seller={application.id}
            slug={application.slug}
            name={application.display_name}
            about={application.about}
            zone={verified}
            params={params}
          />
        ) : application ? (
          <p
            className={`mt-4 rounded-2xl px-4 py-3 text-sm font-bold ${STATUS_TONE[application.status]}`}
          >
            {application.status === "verified" ? (
              <>
                Витрина подтверждена. Рабочий кабинет недоступен.
                {!hasSellerRole && " Вашей учётной записи не назначена роль кондитера."}
                {!zone && " Город витрины неактивен или недоступен."}
              </>
            ) : (
              STATUS_TEXT[application.status]
            )}
          </p>
        ) : (
          <p className="text-muted-foreground mt-3 leading-7">
            Заполните заявку: мы проверим, что витрину ведёт реальный кондитер, и откроем её в
            каталоге.
          </p>
        )}

        {application?.status === "pending" && <TaxGuideCard guide={guide} pendingReview />}

        {application?.moderator_comment ? (
          <p className="bg-card text-muted-foreground mt-3 rounded-2xl px-4 py-3 text-sm">
            Комментарий модератора: {application.moderator_comment}
          </p>
        ) : null}

        {!application || application.status === "rejected" ? (
          <ApplicationForm
            cities={cities}
            defaults={{
              tax_status: guide?.tax_status,
              display_name: application?.display_name,
              slug: application?.slug,
              about: application?.about,
              city_id: application?.city_id,
            }}
          />
        ) : null}

        {!verified && application && application.status !== "rejected" ? (
          <dl className="border-border bg-card/60 mt-8 grid gap-4 rounded-2xl border p-5 text-sm">
            {(application.status !== "verified" || zone) && (
              <div>
                <dt className="text-foreground font-bold">Ссылка</dt>
                <dd className="text-muted-foreground">
                  {application.status === "verified" ? (
                    <Link className="underline" href={`/catalog/${application.slug}`}>
                      /catalog/{application.slug}
                    </Link>
                  ) : (
                    "После подтверждения"
                  )}
                </dd>
              </div>
            )}
            <div>
              <dt className="text-foreground font-bold">Отправлена</dt>
              <dd className="text-muted-foreground">
                {new Date(application.applied_at).toLocaleDateString("ru-RU", {
                  timeZone: "Europe/Moscow",
                })}
              </dd>
            </div>
            {application.verified_at ? (
              <div>
                <dt className="text-foreground font-bold">Подтверждена</dt>
                <dd className="text-muted-foreground">
                  {new Date(application.verified_at).toLocaleDateString("ru-RU", {
                    timeZone: "Europe/Moscow",
                  })}
                </dd>
              </div>
            ) : null}
          </dl>
        ) : null}
      </div>
    </section>
  );
}
