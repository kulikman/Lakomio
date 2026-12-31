import { randomUUID } from "node:crypto";
import { createClient } from "@/lib/supabase/server";
import { mapShopOption } from "../lib/shop-repository";
import type { ShopOption } from "../lib/shop";
import { saveShopFulfillment, saveShopOption } from "../shop-actions";
import { ShopSaveForm } from "./shop-save-form";
import { field, panel } from "./work-styles";

function OptionEditor({ product, option }: { product: string; option?: ShopOption }) {
  const id = option?.id ?? randomUUID();
  return (
    <ShopSaveForm action={saveShopOption} key={id + ":" + option?.version}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="product" value={product} />
      <input type="hidden" name="version" value={option?.version ?? 0} />
      <div className="grid gap-3 sm:grid-cols-2">
        <label>
          Вкус или начинка
          <input
            className={field}
            name="filling"
            required
            maxLength={80}
            defaultValue={option?.filling}
          />
        </label>
        <label>
          Вес, г
          <input
            className={field}
            type="number"
            name="weight"
            required
            min={1}
            max={100000}
            step={1}
            defaultValue={option?.weight}
          />
        </label>
        <label>
          Порций
          <input
            className={field}
            type="number"
            name="portions"
            required
            min={1}
            max={1000}
            step={1}
            defaultValue={option?.portions ?? 1}
          />
        </label>
        <label>
          Штук в варианте (если известно)
          <input
            className={field}
            type="number"
            name="unitCount"
            min={1}
            max={1000}
            step={1}
            defaultValue={option?.unitCount ?? ""}
          />
          <span className="text-xs">
            1 — поштучно, 3 — набор из трёх. Для весовой упаковки оставьте пустым.
          </span>
        </label>
        <label>
          Полная цена с упаковкой, ₽
          <input
            className={field}
            name="price"
            required
            inputMode="decimal"
            defaultValue={option ? option.price / 100 : ""}
          />
        </label>
      </div>
      <label className="block">
        Состав именно этого варианта
        <textarea
          className={field}
          name="composition"
          required
          maxLength={3000}
          rows={3}
          defaultValue={option?.composition}
        />
      </label>
      <label className="block">
        Аллергены
        <input
          className={field}
          name="allergens"
          maxLength={1000}
          defaultValue={option?.allergens ?? ""}
        />
      </label>
      <label className="flex gap-3">
        <input
          type="checkbox"
          name="known"
          className="size-5 shrink-0"
          defaultChecked={!!option?.nutrition}
        />
        КБЖУ известны — заполню все четыре значения на 100 г
      </label>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {(
          [
            ["kcal", "Ккал", 1000],
            ["protein", "Белки, г", 100],
            ["fat", "Жиры, г", 100],
            ["carbs", "Углеводы, г", 100],
          ] as const
        ).map(([name, label, max]) => (
          <label key={name}>
            {label}
            <input
              className={field}
              name={name}
              type="number"
              min={0}
              max={max}
              step="0.01"
              defaultValue={option?.nutrition?.[name] ?? ""}
            />
          </label>
        ))}
      </div>
      <p className="text-muted-foreground text-sm">
        Не знаете значения — снимите отметку «КБЖУ известны». Покупатель увидит, что они не указаны.
        Не переносите КБЖУ от другой начинки.
      </p>
      <label className="flex gap-3">
        <input
          type="checkbox"
          name="active"
          className="size-5 shrink-0"
          defaultChecked={option?.active ?? true}
        />
        Можно купить этот вариант
      </label>
    </ShopSaveForm>
  );
}
export async function ShopOptions({ product }: { product: string }) {
  const db = await createClient();
  const { data, error } = await db.rpc("my_shop_options", { p_product: product });
  if (error) throw new Error("Не удалось загрузить варианты продажи");
  const options = (data ?? []).map(mapShopOption);
  return (
    <details className="mt-4 rounded-2xl border p-4">
      <summary className="min-h-11 cursor-pointer py-2 font-bold">
        Варианты изделия, цены и КБЖУ для «Купить» · {options.length}
      </summary>
      <p className="mt-3 text-sm">
        Каждый вариант — конкретное изделие или набор с полной ценой и упаковкой: например,
        классический круассан или набор эклеров. Укажите его вес и число порций. Другой вкус или
        размер добавьте отдельным вариантом. Получение задайте в настройках витрины.
      </p>
      {options.map((option) => (
        <details className="mt-4 rounded-xl border p-3" key={option.id}>
          <summary className="min-h-11 cursor-pointer py-2 font-bold">
            {option.filling} · {option.weight} г · {option.price / 100} ₽
            {!option.active && " · выключен"}
          </summary>
          <OptionEditor product={product} option={option} />
        </details>
      ))}
      {options.length < 50 && (
        <details className="mt-4 rounded-xl border p-3">
          <summary className="min-h-11 cursor-pointer py-2 font-bold">＋ Добавить вариант</summary>
          <OptionEditor product={product} />
        </details>
      )}
    </details>
  );
}
export async function ShopFulfillmentSettings({ seller }: { seller: string }) {
  const db = await createClient();
  const { data, error } = await db
    .from("shop_fulfillment")
    .select("*")
    .eq("seller_id", seller)
    .maybeSingle();
  if (error) throw new Error("Не удалось загрузить условия получения");
  return (
    <section className={panel} id="shop-fulfillment">
      <h2 className="text-xl font-bold">Получение заказов с витрины</h2>
      <p className="text-muted-foreground mt-2 text-sm">
        Эти условия и места видят все покупатели. Для домашней кухни укажите район и безопасное
        место встречи; точный домашний адрес сообщайте лично. Доставка доступна только в указанной
        зоне по фиксированной цене.
      </p>
      <ShopSaveForm
        action={saveShopFulfillment}
        submitLabel="Сохранить получение"
        key={data?.version ?? 0}
      >
        <input type="hidden" name="version" value={data?.version ?? 0} />
        <label className="flex gap-3">
          <input
            type="checkbox"
            name="pickup"
            className="size-5 shrink-0"
            defaultChecked={data?.pickup}
          />
          Есть бесплатный самовывоз
        </label>
        <label className="block">
          Публичное место самовывоза
          <textarea
            className={field}
            name="pickupNote"
            maxLength={500}
            defaultValue={data?.pickup_note ?? ""}
          />
        </label>
        <label className="flex gap-3">
          <input
            type="checkbox"
            name="delivery"
            className="size-5 shrink-0"
            defaultChecked={data?.delivery}
          />
          Есть доставка
        </label>
        <label className="block">
          Зона доставки в вашем городе
          <input
            className={field}
            name="deliveryArea"
            maxLength={300}
            defaultValue={data?.delivery_area ?? ""}
          />
        </label>
        <label className="block">
          Кто доставляет
          <select
            className={field}
            name="carrier"
            defaultValue={data?.delivery_carrier ?? "seller"}
          >
            <option value="seller">Доставка кондитера</option>
            <option value="yandex_go">Яндекс Go</option>
          </select>
          <span className="text-xs">
            Яндекс Go оформляете вручную после подтверждения. Ниже — ваша точная цена для
            покупателя, а не автоматический тариф Яндекса.
          </span>
        </label>
        <label className="block">
          Полная стоимость доставки, ₽ (0 — бесплатно)
          <input
            className={field}
            name="deliveryFee"
            inputMode="decimal"
            required
            defaultValue={(data?.delivery_fee ?? 0) / 100}
          />
        </label>
        <p className="text-sm">
          Не можете заранее назвать цену доставки — оставьте её выключенной. Для других адресов
          покупатель сможет отправить индивидуальный запрос.
        </p>
      </ShopSaveForm>
    </section>
  );
}
