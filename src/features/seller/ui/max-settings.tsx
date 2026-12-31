import Link from "next/link";
import { isMaxSimulationEnabled } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { changeMaxConnection } from "../max-actions";
import { ShopSaveForm } from "./shop-save-form";
import { panel, quiet } from "./work-styles";

export async function MaxSettings() {
  if (!isMaxSimulationEnabled()) return null;
  const db = await createClient();
  const { data, error } = await db.rpc("seller_max_simulation", {});
  const state = data?.state;
  return (
    <section id="max" className={panel} aria-labelledby="max-heading">
      <h2 id="max-heading" className="text-xl font-extrabold">
        Новые заказы в MAX
      </h2>
      <p className="text-muted-foreground mt-1 text-sm">
        Тестовый диалог Lakomio. Здесь можно проверить оповещения о заказах.
      </p>
      {error || !data ? (
        <p role="alert">Не удалось загрузить подключение. Обновите страницу.</p>
      ) : (
        <>
          {state === "active" && (
            <p className="mt-3">Оповещения подключены · диалог {data.dialog_label}</p>
          )}
          {state === "claimed" && (
            <p className="mt-3">
              Номер диалога — {data.dialog_label}. Сверьте его с номером в имитации MAX и
              подтвердите подключение.
            </p>
          )}
          {state === "expired" && (
            <p className="mt-3">Срок ссылки истёк. Начните подключение заново.</p>
          )}
          {state === "pending" && (
            <p className="mt-3">
              Откройте диалог в течение 10 минут, затем вернитесь сюда для подтверждения.
            </p>
          )}
          {state === "pending" || state === "active" ? (
            <Link
              prefetch={false}
              className={quiet + " mt-3"}
              href={{
                pathname: "/max-simulator",
                query: state === "pending" ? { start: data.attempt } : {},
              }}
            >
              Открыть тестовый диалог
            </Link>
          ) : (
            <ShopSaveForm
              key={state}
              action={changeMaxConnection}
              submitLabel={state === "claimed" ? "Подтвердить диалог" : "Подключить MAX"}
            >
              <input type="hidden" name="op" value={state === "claimed" ? "confirm" : "start"} />
              <input type="hidden" name="attempt" value={data.attempt ?? ""} />
            </ShopSaveForm>
          )}
          {data.attempt && state !== "expired" && (
            <ShopSaveForm
              key={data.attempt}
              action={changeMaxConnection}
              submitLabel={state === "active" ? "Отключить оповещения" : "Отменить подключение"}
            >
              <input type="hidden" name="op" value="disconnect" />
              <input type="hidden" name="attempt" value={data.attempt} />
            </ShopSaveForm>
          )}
        </>
      )}
    </section>
  );
}
