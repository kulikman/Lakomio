"use client";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowLeft, X } from "lucide-react";
import type { ProductPhoto } from "@/domain/catalog/product";
import { Composition } from "@/components/composition";
import {
  calculateShopTotal,
  earliestShopDay,
  portionCount,
  type ShopFulfillment,
  type ShopOption,
} from "../lib/shop";
import { checkShopDay, submitShopOrder } from "../shop-actions";

export const shopMoney = (value: number) =>
  new Intl.NumberFormat("ru-RU", {
    style: "currency",
    currency: "RUB",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(value / 100);
type Draft = {
  owner: string | null;
  token: string;
  option: string;
  date: string;
  method: "pickup" | "delivery";
  address: string;
};
function readDraft(
  key: string,
  options: ShopOption[],
  settings: ShopFulfillment,
  buyer: string | null
): Draft {
  const fallback: Draft = {
    owner: buyer,
    token: crypto.randomUUID(),
    option: options[0]!.id,
    date: "",
    method: settings.pickup ? "pickup" : "delivery",
    address: "",
  };
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? "null");
    if (!saved || !Object.hasOwn(saved, "owner") || (saved.owner !== null && saved.owner !== buyer))
      return fallback;
    return {
      owner: buyer,
      token:
        typeof saved.token === "string" &&
        /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(saved.token)
          ? saved.token
          : fallback.token,
      option: options.some((o) => o.id === saved.option) ? saved.option : fallback.option,
      date: /^\d{4}-\d{2}-\d{2}$/.test(saved.date) ? saved.date : "",
      method: saved.method === "delivery" && settings.delivery ? "delivery" : fallback.method,
      address: typeof saved.address === "string" ? saved.address.slice(0, 500) : "",
    };
  } catch {
    return fallback;
  }
}
export function ShopCheckout({
  slug,
  product,
  title,
  description,
  photo,
  leadHours,
  today,
  options,
  settings,
  next,
  buyer,
  onClose,
}: {
  slug: string;
  product: string;
  title: string;
  description?: string;
  photo?: ProductPhoto;
  leadHours: number;
  today: string;
  options: ShopOption[];
  settings: ShopFulfillment;
  next: "/login" | "/consent" | null;
  buyer: string | null;
  onClose: () => void;
}) {
  const key = "lakomio-shop:" + slug + ":" + product;
  const formId = useId();
  const [draft, setDraft] = useState(() => readDraft(key, options, settings, buyer));
  const [step, setStep] = useState(1);
  const [dateStatus, setDateStatus] = useState({
    available: false,
    message: "Выберите дату — проверим календарь кондитера.",
  });
  const [error, setError] = useState("");
  const [sent, setSent] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [sentMessage, setSentMessage] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const option = options.find((o) => o.id === draft.option) ?? options[0]!;
  const fillings = [...new Set(options.map((o) => o.filling))];
  const weights = options
    .filter((o) => o.filling === option.filling)
    .sort((a, b) => a.weight - b.weight);
  const total = (() => {
    try {
      return calculateShopTotal(option.price, draft.method, settings.deliveryFee);
    } catch {
      return null;
    }
  })();
  const change = (value: Partial<Draft>) => {
    setDraft((d) => ({ ...d, ...value }));
    setError("");
  };
  const go = (value: number) => {
    setError("");
    setStep(value);
  };
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.current?.showModal();
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);
  useEffect(() => {
    scroll.current?.scrollTo({ top: 0 });
    heading.current?.focus({ preventScroll: true });
  }, [step, sent]);
  useEffect(() => {
    try {
      if (!sent) localStorage.setItem(key, JSON.stringify(draft));
    } catch {
      /* Optional storage. */
    }
  }, [key, draft, sent]);
  useEffect(() => {
    if (!draft.date) return;
    let active = true;
    checkShopDay(slug, product, draft.date)
      .catch(() => ({ available: false, message: "Не удалось проверить дату. Повторите выбор." }))
      .then((value) => {
        if (active) setDateStatus(value);
      });
    return () => {
      active = false;
    };
  }, [slug, product, draft.date]);
  const stepTitle = ["Ваш вариант изделия", "Когда получить?", "Как получить?", "Проверьте заказ"][
    step - 1
  ];
  return (
    <dialog
      ref={dialog}
      className="shop-dialog shop-checkout"
      aria-labelledby="checkout-title"
      onCancel={(event) => {
        if (pending) event.preventDefault();
      }}
      onClose={onClose}
    >
      <header className="shop-checkout-header">
        <button
          type="button"
          className="shop-back"
          disabled={pending}
          onClick={() => (step === 1 || sent ? dialog.current?.close() : go(step - 1))}
        >
          <ArrowLeft size={18} aria-hidden="true" />
          {step === 1 || sent ? "К витрине" : "Назад"}
        </button>
        <h2 id="checkout-title">{title}</h2>
        <button
          type="button"
          className="shop-close"
          aria-label="Закрыть выбор"
          disabled={pending}
          onClick={() => dialog.current?.close()}
        >
          <X size={20} aria-hidden="true" />
        </button>
      </header>
      <div className="shop-checkout-scroll" ref={scroll}>
        {sent ? (
          <div className="shop-confirmation shop-step">
            <h3 ref={heading} tabIndex={-1}>
              Заказ отправлен
            </h3>
            <p>
              Кондитер проверит заказ и свяжется с вами. Дата будет занята после его подтверждения.
            </p>
            <p>{sentMessage}</p>
            <p className="shop-note">Оплата здесь не проводилась.</p>
            <Link className="shop-button" href={`/account/requests/${sent}`}>
              Открыть мой заказ
            </Link>
          </div>
        ) : (
          <>
            <ol className="shop-steps" aria-label="Этапы покупки">
              {["Вариант", "Дата", "Получение", "Проверка"].map((label, index) => (
                <li key={label} aria-current={step === index + 1 ? "step" : undefined}>
                  <span>{index + 1}</span> {label}
                </li>
              ))}
            </ol>
            <div className="shop-checkout-layout" data-step={step}>
              {photo && step === 1 && (
                <div className="shop-checkout-photo">
                  <Image
                    src={photo.url}
                    alt={photo.alt}
                    width={600}
                    height={600}
                    sizes="(max-width: 600px) 100vw, 45vw"
                    unoptimized={photo.url.startsWith("/api/photos/")}
                  />
                </div>
              )}
              <form
                id={formId}
                className="shop-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (pending) return;
                  if (step < 4) {
                    if (step === 2 && !dateStatus.available) {
                      setError("Выберите доступную дату.");
                      return;
                    }
                    go(step + 1);
                    return;
                  }
                  if (total === null) {
                    setError(
                      "Не удалось рассчитать стоимость. Уточните её в индивидуальном запросе."
                    );
                    return;
                  }
                  const data = new FormData(event.currentTarget);
                  setError("");
                  start(async () => {
                    const response = await submitShopOrder(slug, draft.token, data).catch(() => ({
                      ok: false as const,
                      message: "Ответ не получен. Повторите отправку с теми же данными.",
                    }));
                    if (response.ok && "id" in response) {
                      setSent(response.id);
                      setSentMessage(response.message);
                      try {
                        localStorage.removeItem(key);
                      } catch {
                        /* Optional storage. */
                      }
                    } else setError(response.message);
                  });
                }}
              >
                <input type="hidden" name="option" value={option.id} />
                <input type="hidden" name="optionVersion" value={option.version} />
                <input type="hidden" name="settingsVersion" value={settings.version} />
                <input type="hidden" name="date" value={draft.date} />
                <input type="hidden" name="method" value={draft.method} />
                <input
                  type="hidden"
                  name="address"
                  value={draft.method === "delivery" ? draft.address : ""}
                />
                <fieldset disabled={pending} className="shop-form shop-step" key={step}>
                  <h3 ref={heading} tabIndex={-1}>
                    {stepTitle}
                  </h3>
                  {step === 1 && (
                    <>
                      {description && <p className="shop-description">{description}</p>}
                      {fillings.length > 1 ? (
                        <label>
                          Вкус или начинка
                          <select
                            aria-label="Вкус или начинка"
                            className="shop-field"
                            value={option.filling}
                            onChange={(event) => {
                              const filling = event.target.value;
                              const matched =
                                options.find(
                                  (o) => o.filling === filling && o.weight === option.weight
                                ) ?? options.find((o) => o.filling === filling)!;
                              change({ option: matched.id });
                            }}
                          >
                            {fillings.map((f) => (
                              <option key={f}>{f}</option>
                            ))}
                          </select>
                        </label>
                      ) : (
                        <p className="shop-selected-variant">{option.filling}</p>
                      )}
                      {weights.length > 1 ? (
                        <label>
                          Размер варианта
                          <select
                            aria-label="Размер варианта"
                            className="shop-field"
                            value={option.id}
                            onChange={(event) => change({ option: event.target.value })}
                          >
                            {weights.map((o) => (
                              <option value={o.id} key={o.id}>
                                {portionCount(o.portions)} · {o.weight} г · {shopMoney(o.price)}
                              </option>
                            ))}
                          </select>
                        </label>
                      ) : (
                        <p className="shop-note">
                          {portionCount(option.portions)} · {option.weight} г
                        </p>
                      )}
                      <p className="shop-macros">
                        {option.nutrition
                          ? `На 100 г: ${option.nutrition.kcal} ккал · Б ${option.nutrition.protein} · Ж ${option.nutrition.fat} · У ${option.nutrition.carbs}`
                          : "КБЖУ пока не указаны. Уточните у кондитера."}
                      </p>
                      <details>
                        <summary>Состав, аллергены и КБЖУ</summary>
                        <Composition label={option} />
                      </details>
                      <p className="shop-note">Цена за выбранный вариант. Упаковка включена.</p>
                    </>
                  )}
                  {step === 2 && (
                    <>
                      <p className="shop-note">
                        Проверим срок подготовки и календарь кондитера. Время получения согласуете
                        после отправки.
                      </p>
                      <label>
                        Дата получения
                        <input
                          className="shop-field"
                          type="date"
                          min={earliestShopDay(today, leadHours)}
                          required
                          value={draft.date}
                          aria-describedby="shop-date-status"
                          onChange={(event) => {
                            setDateStatus({
                              available: false,
                              message: event.target.value
                                ? "Проверяем дату…"
                                : "Выберите дату — проверим календарь кондитера.",
                            });
                            change({ date: event.target.value });
                          }}
                        />
                      </label>
                      <p
                        id="shop-date-status"
                        className={dateStatus.available ? "shop-note" : "shop-status"}
                        role="status"
                      >
                        {dateStatus.message}
                      </p>
                    </>
                  )}
                  {step === 3 && (
                    <>
                      <label>
                        Как получить
                        <select
                          aria-label="Как получить"
                          className="shop-field"
                          value={draft.method}
                          onChange={(event) =>
                            change({ method: event.target.value as Draft["method"] })
                          }
                        >
                          {settings.pickup && <option value="pickup">Самовывоз · бесплатно</option>}
                          {settings.delivery && (
                            <option value="delivery">
                              Доставка · {shopMoney(settings.deliveryFee)}
                            </option>
                          )}
                        </select>
                      </label>
                      {draft.method === "delivery" ? (
                        <>
                          <p className="shop-note">
                            Зона: {settings.deliveryArea}. Если адрес за её пределами, выберите
                            самовывоз или индивидуальный запрос.
                          </p>
                          <label>
                            Адрес доставки
                            <textarea
                              aria-label="Адрес доставки"
                              className="shop-field"
                              autoComplete="street-address"
                              required
                              minLength={10}
                              maxLength={500}
                              rows={3}
                              value={draft.address}
                              onChange={(event) => change({ address: event.target.value })}
                            />
                          </label>
                        </>
                      ) : (
                        <p className="shop-status">{settings.pickupNote}</p>
                      )}
                    </>
                  )}
                  {step === 4 && (
                    <>
                      <div className="shop-summary">
                        <p className="shop-selected-variant">
                          {title} · {option.filling}
                        </p>
                        <p className="shop-note">
                          {portionCount(option.portions)} · {option.weight} г
                        </p>
                        <button type="button" className="shop-edit" onClick={() => go(1)}>
                          Изменить вариант
                        </button>
                        <p>Получение {draft.date.split("-").reverse().join(".")}</p>
                        <button type="button" className="shop-edit" onClick={() => go(2)}>
                          Изменить дату
                        </button>
                        <p>
                          {draft.method === "delivery"
                            ? `Доставка: ${draft.address}`
                            : `Самовывоз: ${settings.pickupNote}`}
                        </p>
                        <button type="button" className="shop-edit" onClick={() => go(3)}>
                          Изменить получение
                        </button>
                      </div>
                      <dl className="shop-bill">
                        <div>
                          <dt>Изделие с упаковкой</dt>
                          <dd>{shopMoney(option.price)}</dd>
                        </div>
                        <div>
                          <dt>Доставка</dt>
                          <dd>
                            {draft.method === "delivery" ? shopMoney(settings.deliveryFee) : "0 ₽"}
                          </dd>
                        </div>
                        <div className="shop-total">
                          <dt>Полная стоимость</dt>
                          <dd data-testid="shop-total">
                            {total === null ? "Нужно уточнить" : shopMoney(total)}
                          </dd>
                        </div>
                      </dl>
                      <p className="shop-note">
                        До подтверждения кондитером дата не забронирована. Оплата здесь не
                        проводится.
                      </p>
                      {next ? (
                        <p className="shop-note">
                          Ваш выбор сохранён на этом устройстве. После входа нажмите «Купить» на
                          этом изделии — параметры восстановятся.
                        </p>
                      ) : (
                        <label className="shop-check">
                          <input type="checkbox" name="share" required />
                          Разрешаю передать кондитеру мой подтверждённый телефон и адрес доставки
                          для этого заказа.
                        </label>
                      )}
                    </>
                  )}
                </fieldset>
                {error && (
                  <p role="alert" className="shop-error">
                    {error}
                  </p>
                )}
              </form>
            </div>
          </>
        )}
      </div>
      {!sent && (
        <footer className="shop-checkout-footer" aria-label="Итог и продолжение заказа">
          <div className="shop-checkout-price" aria-live="polite">
            <strong>{total === null ? "Уточним цену" : shopMoney(total)}</strong>
            <span>{draft.method === "delivery" ? "С доставкой" : "Самовывоз включён"}</span>
          </div>
          {step === 4 && next ? (
            <Link
              className="shop-button"
              href={{ pathname: next, query: { to: "/catalog/" + slug } }}
            >
              {next === "/login" ? "Войти и отправить заказ" : "Принять документы"}
            </Link>
          ) : (
            <button
              className="shop-button"
              form={formId}
              disabled={pending || total === null || (step === 2 && !dateStatus.available)}
              aria-busy={pending}
            >
              {pending
                ? "Отправляем…"
                : ["Выбрать дату", "Далее — получение", "Проверить заказ", "Отправить кондитеру"][
                    step - 1
                  ]}
            </button>
          )}
        </footer>
      )}
    </dialog>
  );
}
