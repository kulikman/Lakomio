import Link from "next/link";
import { manualSources } from "../lib/manual-order";
import { WorkForm } from "./work-form";
import { field, panel, primary } from "./work-styles";

type Contact = {
  id: string;
  name: string;
  phone: string | null;
  contact: string | null;
  preferences: string;
  version: number | null;
};

export function ExternalCustomerFields({ customer }: { customer?: Contact }) {
  return (
    <div className="space-y-3">
      <label className="block">
        Имя клиента
        <input
          className={field}
          name="name"
          maxLength={100}
          required
          defaultValue={customer?.name}
        />
      </label>
      <label className="block">
        Телефон (необязательно)
        <input
          className={field}
          name="phone"
          type="tel"
          maxLength={30}
          defaultValue={customer?.phone ?? ""}
          placeholder="+7 999 000-00-00"
        />
      </label>
      <details className="space-y-3">
        <summary className="cursor-pointer text-sm font-bold">Другой контакт и заметка</summary>
        <label className="block">
          Другой контакт
          <input
            className={field}
            name="contact"
            maxLength={200}
            defaultValue={customer?.contact ?? ""}
            placeholder="Например, имя в Telegram"
          />
        </label>
        <label className="block">
          Заметка о клиенте
          <textarea
            className={field}
            name="preferences"
            rows={2}
            maxLength={1000}
            defaultValue={customer?.preferences ?? ""}
            placeholder="Любимые вкусы и пожелания к оформлению"
          />
        </label>
        <p className="text-xs">
          Видно только вам. Не записывайте сведения о здоровье. Ограничения уточняйте для каждого
          заказа.
        </p>
      </details>
    </div>
  );
}

export function ExternalCustomerForm({ customer }: { customer?: Contact }) {
  return (
    <WorkForm reset={!customer} className="space-y-3">
      <input type="hidden" name="op" value="external_customer" />
      {customer && <input type="hidden" name="id" value={customer.id} />}
      {customer && <input type="hidden" name="version" value={customer.version ?? ""} />}
      <ExternalCustomerFields customer={customer} />
      <button className={primary}>{customer ? "Сохранить клиента" : "Добавить клиента"}</button>
    </WorkForm>
  );
}

export function ManualOrderForm({
  today,
  day,
  customer,
}: {
  today: string;
  day?: string;
  customer?: Pick<Contact, "id" | "name">;
}) {
  return (
    <details className={panel} open={Boolean(customer)}>
      <summary className="cursor-pointer text-lg font-extrabold">Добавить ручной заказ</summary>
      <p className="my-3 text-sm">
        Запишите заказ из разговора или переписки. До отдельного подтверждения место в календаре
        свободно.
      </p>
      <WorkForm reset className="space-y-4">
        <input type="hidden" name="op" value="manual_order" />
        <input type="hidden" name="customer" value={customer?.id ?? ""} />
        {customer ? (
          <div>
            <p className="font-bold wrap-anywhere">Клиент: {customer.name}</p>
            {["name", "phone", "contact", "preferences"].map((name) => (
              <input key={name} type="hidden" name={name} value="" />
            ))}
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-sm">
              Новый клиент. Для сохранённого внешнего клиента начните из его карточки в разделе{" "}
              <Link className="font-bold underline" href={{ query: { tab: "clients" } }}>
                «Клиенты»
              </Link>
              .
            </p>
            <ExternalCustomerFields />
          </div>
        )}
        <label className="block">
          Откуда заказ
          <select className={field} name="source" required defaultValue="">
            <option value="" disabled>
              Выберите источник
            </option>
            {Object.entries(manualSources).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          Что приготовить и условия
          <textarea
            className={field}
            name="brief"
            rows={3}
            minLength={3}
            maxLength={500}
            required
            placeholder="Например, медовик 2 кг, надпись «С днём рождения», самовывоз"
          />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label>
            Дата выдачи
            <input
              className={field}
              name="eventDate"
              type="date"
              min={today}
              defaultValue={day && day >= today ? day : today}
              required
            />
          </label>
          <label>
            Время выдачи (необязательно)
            <input className={field} name="eventTime" type="time" />
          </label>
          <label>
            Порций (если известно)
            <input className={field} name="portions" type="number" min={1} max={1000} />
          </label>
          <label>
            Цена, ₽ (или уточнить)
            <input
              className={field}
              name="price"
              inputMode="decimal"
              placeholder="Пусто — цену нужно уточнить"
            />
          </label>
        </div>
        <p className="text-xs">
          Время — по городу мастерской. С ценой сохраняется предложение, без цены — запрос для
          уточнения. Клиенту не нужен аккаунт Lakomio.
        </p>
        <button className={primary}>Записать заказ</button>
      </WorkForm>
    </details>
  );
}
