import Link from "next/link";
import { redirect } from "next/navigation";
import { getInbox, ApplicationForm, getOwnApplication, listActiveCities } from "@/features/seller";
import { requireConsents } from "@/lib/consent-store";
import { getCurrentRoles } from "@/lib/auth/roles";
import type { SellerStatus } from "@/types/database";

export const metadata = { title: "Кабинет кондитера" };

const STATUS_TEXT: Record<SellerStatus, string> = {
  pending: "Заявка на проверке.",
  rejected: "Заявку отклонили. Причину смотрите ниже — можно исправить и отправить снова.",
  verified: "Витрина подтверждена. Поделитесь ссылкой с клиентами.",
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
  searchParams: Promise<{ page?: string }>;
}): Promise<React.ReactElement> {
  const user = await getCurrentRoles();
  if (!user.id) redirect("/login?to=/seller/cabinet");
  await requireConsents(user.id, "/seller/cabinet");
  const [application, cities] = await Promise.all([getOwnApplication(), listActiveCities()]);

  const page = Math.min(10000, Math.max(1, parseInt((await searchParams).page ?? "1", 10) || 1));
  const inbox =
    application?.status === "verified" && user.roles.includes("seller")
      ? await getInbox(application.id, page)
      : null;
  return (
    <section className="px-4 py-12 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-2xl">
        <p className="text-sm font-extrabold tracking-widest text-[#B93A4B] uppercase">
          Кабинет кондитера
        </p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-[-0.04em] text-[#3A211B]">
          {application ? application.display_name : "Заявка на витрину"}
        </h1>

        {application ? (
          <p
            className={`mt-4 rounded-2xl px-4 py-3 text-sm font-bold ${STATUS_TONE[application.status]}`}
          >
            {STATUS_TEXT[application.status]}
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

        {application && application.status !== "rejected" ? (
          <dl className="mt-8 grid gap-4 rounded-2xl border border-[#3A211B]/10 bg-white/60 p-5 text-sm">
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
            <div>
              <dt className="font-bold text-[#3A211B]">Отправлена</dt>
              <dd className="text-[#6A3F32]">
                {new Date(application.applied_at).toLocaleDateString("ru-RU")}
              </dd>
            </div>
            {application.verified_at ? (
              <div>
                <dt className="font-bold text-[#3A211B]">Подтверждена</dt>
                <dd className="text-[#6A3F32]">
                  {new Date(application.verified_at).toLocaleDateString("ru-RU")}
                </dd>
              </div>
            ) : null}
          </dl>
        ) : null}
        {inbox && (
          <section className="mt-10">
            <h2 className="text-2xl font-extrabold">Входящие запросы</h2>
            {!inbox.length && <p className="mt-3">На этой странице пока нет запросов.</p>}
            <ul className="mt-4 space-y-4">
              {inbox.slice(0, 20).map((item) => (
                <li
                  key={item.id}
                  className="rounded-2xl border border-[#C8894B]/30 bg-white/70 p-5"
                >
                  <h3 className="font-bold">
                    К {item.event_date.split("-").reverse().join(".")} · Порций — {item.portions}
                  </h3>
                  <p className="my-3 wrap-anywhere whitespace-pre-line">{item.brief}</p>
                  {item.budget_rub && <p>Бюджет до {item.budget_rub.toLocaleString("ru-RU")} ₽</p>}
                  <a
                    className="mt-3 inline-block font-bold text-[#B93A4B] underline"
                    href={"tel:" + item.phone}
                  >
                    Позвонить {item.phone}
                  </a>
                </li>
              ))}
            </ul>
            <nav className="mt-4 flex gap-5">
              {page > 1 && <Link href={{ query: { page: page - 1 } }}>Назад</Link>}
              {inbox.length > 20 && <Link href={{ query: { page: page + 1 } }}>Далее</Link>}
            </nav>
          </section>
        )}
      </div>
    </section>
  );
}
