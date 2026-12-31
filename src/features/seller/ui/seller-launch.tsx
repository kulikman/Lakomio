import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { stageLabels } from "../lib/workshop";
import { CopyLinkButton } from "./copy-link";
import { ManualOrderForm } from "./manual-order-form";
import { panel, primary, quiet } from "./work-styles";

export async function SellerLaunch({
  seller,
  slug,
  name,
  about,
  today,
}: {
  seller: string;
  slug: string;
  name: string;
  about: string | null;
  today: string;
}) {
  const db = await createClient();
  const [products, calendar, active, completed] = await Promise.all([
    db.rpc("my_items", {}).eq("status", "published").limit(1),
    db.from("workshop_calendar").select("seller_id").eq("seller_id", seller).limit(1),
    db
      .from("inquiries")
      .select("id,stage,brief")
      .eq("seller_id", seller)
      .in("stage", [
        "request_submitted",
        "clarification",
        "quoted",
        "confirmed",
        "in_production",
        "ready",
      ])
      .order("created_at")
      .order("id")
      .limit(1),
    db.from("inquiries").select("id").eq("seller_id", seller).eq("stage", "completed").limit(1),
  ]);
  if (products.error || calendar.error || active.error || completed.error)
    throw new Error("Не удалось проверить первые шаги. Обновите страницу.");
  const order = active.data[0];
  const issued = completed.data.length > 0;
  const published = products.data.length > 0;
  const next =
    order?.stage === "request_submitted" || order?.stage === "clarification"
      ? "Свяжитесь с клиентом, уточните десерт, дату и пожелания."
      : order?.stage === "quoted"
        ? "Согласуйте с клиентом цену и условия, затем подтвердите заказ."
        : order?.stage === "confirmed"
          ? "В согласованный день отметьте начало приготовления."
          : order?.stage === "in_production"
            ? "Когда десерт будет готов, отметьте готовность к выдаче."
            : "Передайте десерт клиенту и отметьте выдачу в карточке.";
  return (
    <section className="space-y-5" aria-label="Запуск витрины">
      <h2 className="text-2xl font-extrabold">Витрина и первый заказ</h2>
      <p>
        Покажите клиентам свои десерты и соберите договорённости в одном месте. Заказ из звонка или
        переписки можно записать сразу.
      </p>
      <div className="flex flex-wrap gap-2">
        <a className={primary} href="#invite">
          Пригласить клиента
        </a>
        <a className={quiet} href="#first-manual">
          Записать заказ
        </a>
      </div>
      <ul className="space-y-3">
        <li className={panel + " space-y-2"}>
          <h3 className="text-lg font-bold">Расскажите о себе</h3>
          <p>
            {about?.trim()
              ? "Описание добавлено. Покупатель увидит его на витрине."
              : "Расскажите, какие десерты готовите и в каком городе принимаете заказы."}
          </p>
          <Link className={quiet} href="/seller/cabinet?tab=settings#profile">
            {about?.trim() ? "Изменить описание" : "Заполнить описание"}
          </Link>
        </li>
        <li className={panel + " space-y-2"}>
          <h3 className="text-lg font-bold">Покажите десерт</h3>
          <p>
            {published
              ? "Есть опубликованный десерт. Его видят покупатели."
              : "Добавьте фото, описание и цену, затем опубликуйте десерт. Черновики видны только вам."}
          </p>
          <Link className={quiet} href="/seller/cabinet?tab=items">
            {published ? "Открыть изделия" : "Добавить или опубликовать десерт"}
          </Link>
        </li>
        <li className={panel + " space-y-2"}>
          <h3 className="text-lg font-bold">Выберите дни приёма заказов</h3>
          <p>
            {calendar.data.length
              ? "Расписание сохранено. Проверяйте доступную дату перед подтверждением."
              : "Укажите рабочие дни, выходные и сколько заказов успеваете сделать. Это можно настроить позже."}
          </p>
          <Link className={quiet} href="/seller/cabinet?tab=calendar#schedule">
            Настроить календарь
          </Link>
        </li>
      </ul>
      <section
        id="invite"
        className={panel + " scroll-mt-24 space-y-3"}
        aria-label="Ссылка для клиентов"
      >
        <h3 className="text-xl font-bold">Пригласите клиента на витрину</h3>
        <p>По ссылке клиент сможет посмотреть десерты, выбрать дату и отправить запрос.</p>
        {!published && (
          <p className="text-sm">
            Пока десертов нет, на витрине доступны описание и форма индивидуального запроса.
          </p>
        )}
        <Link className={quiet} href={`/catalog/${slug}`}>
          Посмотреть глазами покупателя
        </Link>
        <CopyLinkButton path={"/catalog/" + slug} title={name} />
      </section>
      <section className={panel + " space-y-3"} aria-label="Первый заказ">
        <h3 className="text-xl font-bold">
          {issued ? "Первый заказ выдан" : order ? "Продолжите заказ" : "Получите первый запрос"}
        </h3>
        {issued ? (
          <>
            <p>История сохранена. Дальше ведите выдачи и дела на экране «Сегодня».</p>
            <Link className={primary} href="/seller/cabinet?tab=today">
              Перейти к работе на сегодня
            </Link>
          </>
        ) : order ? (
          <>
            <p className="font-bold wrap-anywhere">{order.brief}</p>
            <p>
              {stageLabels[order.stage]} · {next}
            </p>
            <Link className={primary} href={{ query: { tab: "orders", order: order.id } }}>
              Продолжить заказ
            </Link>
          </>
        ) : (
          <p>
            Когда клиент отправит запрос, здесь появится следующий шаг. Если уже договорились лично,
            запишите заказ ниже.
          </p>
        )}
      </section>
      <div id="first-manual" className="scroll-mt-24">
        <ManualOrderForm today={today} />
      </div>
      <Link
        className="inline-flex min-h-11 items-center underline"
        href="/seller/school#practice-title"
      >
        Потренироваться в школе кондитера
      </Link>
    </section>
  );
}
