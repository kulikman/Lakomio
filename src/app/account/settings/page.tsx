import type { Metadata } from "next";
import Link from "next/link";

import {
  getAccountPhone,
  getBuyerProfile,
  listActiveCities,
  maskPhone,
  ProfileForm,
  requireBuyerUser,
  signOut,
} from "@/features/buyer";

export const metadata: Metadata = { title: "Профиль" };

export default async function AccountSettingsPage(): Promise<React.ReactElement> {
  const user = await requireBuyerUser("/account/settings");
  const [profile, cities, phone] = await Promise.all([
    getBuyerProfile(user.id),
    listActiveCities(),
    getAccountPhone(),
  ]);

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <p className="text-primary text-sm font-bold tracking-wide uppercase">Кабинет покупателя</p>
        <h1 className="text-3xl font-extrabold tracking-tight">Профиль</h1>
      </header>

      <section className="border-border bg-card rounded-3xl border p-5">
        <h2 className="text-lg font-extrabold">Личные данные</h2>
        <div className="mt-4">
          <ProfileForm
            displayName={profile?.display_name ?? null}
            cityId={profile?.city_id ?? null}
            cities={cities}
          />
        </div>
      </section>

      <section className="border-border bg-card rounded-3xl border p-5">
        <h2 className="text-lg font-extrabold">Телефон</h2>
        <p className="text-muted-foreground mt-2">
          {maskPhone(phone)} — номер подтверждён и используется для входа. Смена номера выполняется
          через повторный вход или поддержку.
        </p>
      </section>

      <section className="border-border bg-card rounded-3xl border p-5">
        <h2 className="text-lg font-extrabold">Согласия и документы</h2>
        <p className="text-muted-foreground mt-2 text-sm">
          Статус согласий, версии документов и ссылки на правовые тексты.
        </p>
        <Link
          href="/account/consents"
          className="border-border mt-4 inline-block rounded-full border px-4 py-2 text-sm font-bold"
        >
          Открыть согласия
        </Link>
      </section>

      <section className="border-border bg-card rounded-3xl border p-5">
        <h2 className="text-lg font-extrabold">Выход и поддержка</h2>
        <p className="text-muted-foreground mt-2 text-sm">
          Вопросы по аккаунту, удаление аккаунта и выгрузка данных — через поддержку Lakomio. Не
          передавайте код из SMS или пароль третьим лицам.
        </p>
        <form action={signOut} className="mt-4">
          <button className="border-destructive/40 text-destructive rounded-full border px-4 py-2 text-sm font-bold">
            Выйти из аккаунта
          </button>
        </form>
      </section>
    </div>
  );
}
