import { listPendingApplications, rejectSeller, verifySeller } from "@/features/admin";
import { requireRole } from "@/lib/auth/roles";

export const metadata = { title: "Администрирование" };

const OK_TEXT: Record<string, string> = {
  verified: "Заявка подтверждена, роль продавца выдана.",
  rejected: "Заявка отклонена.",
};

interface AdminPageProps {
  searchParams: Promise<{ ok?: string; error?: string }>;
}

export default async function AdminPage({
  searchParams,
}: AdminPageProps): Promise<React.ReactElement> {
  await requireRole(["admin", "moderator"]);

  const [applications, params] = await Promise.all([listPendingApplications(), searchParams]);

  return (
    <section className="px-4 py-12 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl">
        <p className="font-extrabold text-[#B93A4B]">Lakomio Admin</p>
        <h1 className="mt-2 text-4xl font-extrabold tracking-[-0.04em] text-[#3A211B]">
          Заявки кондитеров
        </h1>
        <p className="mt-3 max-w-2xl leading-7 text-[#6A3F32]">
          Подтверждение открывает витрину в каталоге и выдаёт роль продавца. Отказ требует
          комментария — его увидит кондитер в кабинете.
        </p>

        {params.ok && OK_TEXT[params.ok] ? (
          <p
            role="status"
            className="mt-6 rounded-2xl bg-[#C8894B]/12 px-4 py-3 text-sm font-bold text-[#6A3F32]"
          >
            {OK_TEXT[params.ok]}
          </p>
        ) : null}

        {params.error ? (
          <p
            role="alert"
            className="mt-6 rounded-2xl bg-[#B93A4B]/10 px-4 py-3 text-sm text-[#8f2938]"
          >
            {params.error}
          </p>
        ) : null}

        {applications === null ? (
          <p role="alert" className="mt-8">
            Не удалось загрузить заявки. Обновите страницу.
          </p>
        ) : applications.length === 0 ? (
          <div className="mt-10 rounded-[2rem] border border-dashed border-[#C8894B]/50 bg-[#C8894B]/8 px-6 py-14 text-center">
            <h2 className="text-xl font-extrabold text-[#3A211B]">Заявок нет</h2>
            <p className="mx-auto mt-2 max-w-lg text-[#6A3F32]">
              Как только кондитер отправит заявку из кабинета, она появится здесь.
            </p>
          </div>
        ) : (
          <ul className="mt-10 space-y-4">
            {applications.map((application) => (
              <li
                key={application.id}
                className="rounded-[2rem] border border-[#3A211B]/10 bg-white/70 p-6"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="text-xl font-extrabold text-[#3A211B]">
                    {application.display_name}
                  </h2>
                  <span className="text-xs font-bold tracking-wider text-[#6A3F32] uppercase">
                    /catalog/{application.slug}
                  </span>
                </div>
                {application.about ? (
                  <p className="mt-2 max-w-2xl leading-7 text-[#6A3F32]">{application.about}</p>
                ) : null}
                <p className="mt-2 text-xs font-bold text-[#6A3F32]">
                  Отправлена {new Date(application.applied_at).toLocaleString("ru-RU")}
                </p>

                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <form action={verifySeller} className="space-y-2">
                    <input type="hidden" name="seller_id" value={application.id} />
                    <input
                      name="comment"
                      placeholder="Комментарий (необязательно)"
                      className="h-11 w-full rounded-2xl border border-[#3A211B]/15 bg-[#FFF9F0] px-4 text-sm text-[#3A211B] outline-none focus:border-[#B93A4B]"
                    />
                    <button className="h-11 w-full rounded-2xl bg-[#3A211B] text-sm font-extrabold text-[#FFF4E4]">
                      Подтвердить
                    </button>
                  </form>

                  <form action={rejectSeller} className="space-y-2">
                    <input type="hidden" name="seller_id" value={application.id} />
                    <input
                      name="comment"
                      required
                      placeholder="Причина отказа"
                      className="h-11 w-full rounded-2xl border border-[#3A211B]/15 bg-[#FFF9F0] px-4 text-sm text-[#3A211B] outline-none focus:border-[#B93A4B]"
                    />
                    <button className="h-11 w-full rounded-2xl border border-[#B93A4B] text-sm font-extrabold text-[#B93A4B]">
                      Отклонить
                    </button>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
