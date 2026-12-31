import { MaxSettings } from "./max-settings";
import { ShopFulfillmentSettings } from "./shop-settings";
import Link from "next/link";

import { getOwnApplication, listActiveCities } from "../lib/repository";
import { CopyLinkButton } from "./copy-link";
import { WorkForm } from "./work-form";
import { field, primary, quiet, panel } from "./work-styles";

export async function Settings(): Promise<React.ReactElement> {
  const [application, cities] = await Promise.all([getOwnApplication(), listActiveCities()]);
  if (!application) throw new Error("Не удалось загрузить настройки витрины");
  const publicPath = `/catalog/${application.slug}`;

  return (
    <section className="mt-6 space-y-4">
      <MaxSettings />
      <ShopFulfillmentSettings seller={application.id} />
      <div className={panel}>
        <h2 className="text-xl font-extrabold">Ссылка на витрину</h2>
        <p className="mt-2 font-bold wrap-anywhere">{publicPath}</p>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Link className={quiet} href={`/catalog/${application.slug}`}>
            Открыть витрину ↗
          </Link>
          <CopyLinkButton path={publicPath} />
        </div>
      </div>

      <div id="profile" className={panel + " scroll-mt-24"}>
        <h2 className="text-xl font-extrabold">Публичные данные</h2>
        <p className="text-muted-foreground mt-1 text-sm">
          Эти данные видят покупатели в каталоге и на вашей витрине.
        </p>
        <WorkForm className="mt-4 space-y-4">
          <input type="hidden" name="op" value="settings" />
          <label className="block text-sm font-bold">
            Название витрины
            <input
              className={field}
              name="display_name"
              required
              minLength={2}
              maxLength={80}
              defaultValue={application.display_name}
            />
          </label>
          <label className="block text-sm font-bold">
            Ссылка на витрину
            <input
              className={field}
              name="slug"
              required
              minLength={3}
              maxLength={60}
              pattern="[a-z0-9]+(-[a-z0-9]+)*"
              defaultValue={application.slug}
            />
          </label>
          <p className="text-muted-foreground text-sm">
            Смена ссылки сломает старые адреса. После сохранения покажите клиентам новый адрес.
          </p>
          <label className="block text-sm font-bold">
            Город
            <select name="city_id" required defaultValue={application.city_id} className={field}>
              {cities.map((city) => (
                <option key={city.id} value={city.id}>
                  {city.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-bold">
            О себе
            <textarea
              className={field}
              name="about"
              maxLength={2000}
              rows={5}
              defaultValue={application.about ?? ""}
            />
          </label>
          <button className={primary}>Сохранить</button>
        </WorkForm>
      </div>
    </section>
  );
}
