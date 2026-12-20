import { ApplicationForm, getOwnApplication, listActiveCities } from "@/features/seller";
import { requireConsents } from "@/lib/consent-store";
import { requireUser } from "@/lib/auth/roles";
import type { SellerStatus } from "@/types/database";

export const metadata = { title: "Кабинет кондитера" };

const STATUS_TEXT: Record<SellerStatus, string> = {
  pending: "Заявка на проверке. Обычно это занимает до одного рабочего дня.",
  rejected: "Заявку отклонили. Причину смотрите ниже — можно исправить и отправить снова.",
  verified: "Витрина подтверждена. Управление изделиями появится в следующем шаге.",
  suspended: "Доступ приостановлен. Напишите в поддержку, чтобы разобраться.",
};

const STATUS_TONE: Record<SellerStatus, string> = {
  pending: "bg-[#C8894B]/12 text-[#6A3F32]",
  rejected: "bg-[#B93A4B]/10 text-[#8f2938]",
  verified: "bg-[#3A211B] text-[#FFF4E4]",
  suspended: "bg-[#B93A4B]/10 text-[#8f2938]",
};

export default async function SellerCabinetPage(): Promise<React.ReactElement> {
  const user = await requireUser();
  await requireConsents(user.id);
  const [application, cities] = await Promise.all([getOwnApplication(), listActiveCities()]);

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
              <dd className="text-[#6A3F32]">/catalog/{application.slug}</dd>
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
      </div>
    </section>
  );
}
