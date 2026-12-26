import Link from "next/link";
import { redirect } from "next/navigation";
import { Workshop, ApplicationForm, getOwnApplication, listActiveCities } from "@/features/seller";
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
  pending: "bg-[#C8894B]/12 text-[#6A3F32]",
  rejected: "bg-[#B93A4B]/10 text-[#8f2938]",
  verified: "bg-[#3A211B] text-[#FFF4E4]",
  suspended: "bg-[#B93A4B]/10 text-[#8f2938]",
};

export default async function SellerCabinetPage({
  searchParams,
}: {
  searchParams: Promise<{
    page?: string;
    day?: string;
    month?: string;
    tab?: string;
    client?: string;
    recipe?: string;
  }>;
}): Promise<React.ReactElement> {
  const user = await getCurrentRoles();
  if (!user.id) redirect("/login?to=/seller/cabinet");
  await requireConsents(user.id, "/seller/cabinet");
  const [application, cities] = await Promise.all([getOwnApplication(), listActiveCities()]);

  const zone = cities.find((c) => c.id === application?.city_id)?.timezone;
  const hasSellerRole = user.roles.includes("seller");
  const verified = application?.status === "verified" && hasSellerRole && zone;
  return (
    <section className="px-4 py-12 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-2xl">
        <p className="text-sm font-extrabold tracking-widest text-[#B93A4B] uppercase">
          Кабинет кондитера
        </p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-[-0.04em] text-[#3A211B]">
          {application ? application.display_name : "Заявка на витрину"}
        </h1>

        {application && verified ? (
          <Workshop
            seller={application.id}
            slug={application.slug}
            zone={verified}
            params={await searchParams}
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
          <p className="mt-3 leading-7 text-[#6A3F32]">
            Заполните заявку: мы проверим, что витрину ведёт реальный кондитер, и откроем её в
            каталоге.
          </p>
        )}

        {application?.moderator_comment ? (
          <p className="mt-3 rounded-2xl bg-[#FFF9F0] px-4 py-3 text-sm text-[#6A3F32]">
            Комментарий модератора: {application.moderator_comment}
          </p>
        ) : null}

        {!application || application.status === "rejected" ? (
          <ApplicationForm
            cities={cities}
            submitLabel={application ? "Отправить снова" : "Отправить заявку"}
            defaults={{
              display_name: application?.display_name,
              slug: application?.slug,
              about: application?.about,
              city_id: application?.city_id,
            }}
          />
        ) : null}

        {!verified && application && application.status !== "rejected" ? (
          <dl className="mt-8 grid gap-4 rounded-2xl border border-[#3A211B]/10 bg-white/60 p-5 text-sm">
            {(application.status !== "verified" || zone) && (
              <div>
                <dt className="font-bold text-[#3A211B]">Ссылка</dt>
                <dd className="text-[#6A3F32]">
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
              <dt className="font-bold text-[#3A211B]">Отправлена</dt>
              <dd className="text-[#6A3F32]">
                {new Date(application.applied_at).toLocaleDateString("ru-RU", {
                  timeZone: "Europe/Moscow",
                })}
              </dd>
            </div>
            {application.verified_at ? (
              <div>
                <dt className="font-bold text-[#3A211B]">Подтверждена</dt>
                <dd className="text-[#6A3F32]">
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
