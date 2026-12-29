"use client";
import { useEffect, useId, useRef, useState, useTransition, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, Minus, Plus, ShoppingBag, X } from "lucide-react";
import { z } from "zod";
import type { CatalogProduct } from "@/domain/catalog/product";
import { readShopCart, checkCartDay, submitShopCart } from "../shop-cart-actions";
import {
  cartSelectionsSchema,
  cartSubtotal,
  cartDateLabel,
  ingredientList,
  optionSize,
  type CartLine,
  type CartProduct,
  type CartQuote,
} from "../lib/shop-cart";
import {
  calculateShopTotal,
  earliestShopDay,
  type ShopFulfillment,
  type ShopOption,
} from "../lib/shop";
import { shopMoney } from "./shop-checkout";

const draftSchema = z.object({
  owner: z.string().nullable(),
  token: z.uuid(),
  selections: cartSelectionsSchema,
  date: z.union([z.iso.date(), z.literal("")]),
  method: z.enum(["pickup", "delivery"]),
  address: z.string().max(500),
});
type Draft = z.infer<typeof draftSchema>;
type Mode = "product" | "cart" | "date" | "receiving" | "review" | "sent" | null;
type Detail = {
  product: CartProduct;
  choices: ShopOption[];
  option: string;
  quantity: number;
  editing: string | null;
};
const stageNames = ["Корзина", "Дата", "Получение", "Проверка"];
const modes: Mode[] = ["cart", "date", "receiving", "review"];
function fresh(owner: string | null, settings: ShopFulfillment | null): Draft {
  return {
    owner,
    token: crypto.randomUUID(),
    selections: [],
    date: "",
    method: settings?.pickup ? "pickup" : "delivery",
    address: "",
  };
}
function Quantity({
  value,
  onChange,
  label = "Количество упаковок",
}: {
  value: number;
  onChange: (n: number) => void;
  label?: string;
}) {
  const id = useId();
  return (
    <div className="shop-quantity">
      <label htmlFor={id}>{label.startsWith("Количество:") ? "Количество" : label}</label>
      <div>
        <button
          type="button"
          aria-label={`Уменьшить: ${label}`}
          disabled={value <= 1}
          onClick={() => onChange(value - 1)}
        >
          <Minus size={16} aria-hidden="true" />
        </button>
        <input
          id={id}
          aria-label={label}
          type="number"
          min={1}
          max={99}
          step={1}
          required
          value={value}
          onChange={(e) => {
            const number = Number(e.target.value);
            if (Number.isInteger(number) && number >= 1 && number <= 99) onChange(number);
          }}
        />
        <button
          type="button"
          aria-label={`Увеличить: ${label}`}
          disabled={value >= 99}
          onClick={() => onChange(value + 1)}
        >
          <Plus size={16} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
function CompactChoice({
  label,
  value,
  choices,
  onChange,
}: {
  label: string;
  value: string;
  choices: { value: string; label: string }[];
  onChange: (value: string) => void;
}) {
  const name = useId();
  if (choices.length === 1)
    return (
      <p className="shop-static-choice">
        <span>{label}</span>
        {choices[0]!.label}
      </p>
    );
  if (choices.length > 6)
    return (
      <label className="shop-compact-field">
        {label}
        <select
          className="shop-field"
          aria-label={label}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        >
          {choices.map((choice) => (
            <option key={choice.value} value={choice.value}>
              {choice.label}
            </option>
          ))}
        </select>
      </label>
    );
  return (
    <div className="shop-inline-choice" role="radiogroup" aria-label={label}>
      <span className="shop-choice-label" aria-hidden="true">
        {label}
      </span>
      <div className="shop-pills">
        {choices.map((choice) => (
          <label className="shop-pill" key={choice.value}>
            <input
              type="radio"
              name={name}
              aria-label={choice.label}
              value={choice.value}
              checked={value === choice.value}
              onChange={() => onChange(choice.value)}
            />
            <span>{choice.label}</span>
          </label>
        ))}
      </div>
    </div>
  );
}
export function ShopCart({
  slug,
  today,
  buyer,
  next,
  settings: initialSettings,
  children,
}: {
  slug: string;
  today: string;
  buyer: string | null;
  next: "/login" | "/consent" | null;
  settings: ShopFulfillment | null;
  children: (open: (product: CatalogProduct, options: ShopOption[]) => void) => ReactNode;
}) {
  const key = "lakomio-cart:" + slug;
  const [storedDraft, setDraft] = useState<Draft | null>(null);
  const draft = storedDraft?.owner === buyer ? storedDraft : null;
  const [quote, setQuote] = useState<CartQuote>({
    lines: [],
    missing: [],
    settings: initialSettings ?? {
      pickup: false,
      pickupNote: "",
      delivery: false,
      deliveryArea: "",
      deliveryFee: 0,
      version: 0,
    },
  });
  const [checking, setChecking] = useState(false);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [mode, setMode] = useState<Mode>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [dayStatus, setDayStatus] = useState({
    available: false,
    message: "Выберите дату — проверим календарь кондитера.",
  });
  const [sent, setSent] = useState<{ id: string; message: string } | null>(null);
  const [pending, start] = useTransition();
  const dialog = useRef<HTMLDialogElement>(null),
    scroll = useRef<HTMLDivElement>(null),
    heading = useRef<HTMLHeadingElement>(null);
  const formId = useId();
  const selections = JSON.stringify(draft?.selections ?? []);
  const settings = quote.settings;
  const lines = quote.lines.flatMap((line) => {
    const row = draft?.selections.find((r) => r.option === line.option.id);
    return row ? [{ ...line, quantity: row.quantity }] : [];
  });
  let subtotal = 0,
    total = 0;
  let invalid = false;
  try {
    if (lines.length) {
      subtotal = cartSubtotal(lines);
      total = calculateShopTotal(subtotal, draft?.method ?? "pickup", settings.deliveryFee);
    }
  } catch {
    invalid = true;
  }
  const portions = lines.reduce((n, l) => n + l.option.portions * l.quantity, 0);
  const ready =
    !!draft?.selections.length &&
    !checking &&
    !invalid &&
    portions <= 1000 &&
    lines.length === draft.selections.length &&
    !quote.missing.length &&
    (settings.pickup || settings.delivery);
  const open = mode !== null;
  const chosen = detail?.choices.find((o) => o.id === detail.option);
  const detailTotal =
    chosen &&
    detail &&
    Number.isInteger(detail.quantity) &&
    detail.quantity >= 1 &&
    detail.quantity <= 99 &&
    chosen.price * detail.quantity <= 1000000000
      ? chosen.price * detail.quantity
      : null;
  const stage = modes.indexOf(mode);
  useEffect(() => {
    let value: Draft | undefined;
    try {
      const parsed = draftSchema.safeParse(JSON.parse(localStorage.getItem(key) ?? "null"));
      if (parsed.success && (parsed.data.owner === null || parsed.data.owner === buyer))
        value = { ...parsed.data, owner: buyer };
    } catch {
      /* Optional local draft. */
    }
    Promise.resolve().then(() => setDraft(value ?? fresh(buyer, initialSettings)));
  }, [key, buyer, initialSettings]);
  useEffect(() => {
    if (!draft || sent) return;
    try {
      localStorage.setItem(key, JSON.stringify(draft));
    } catch {
      /* Optional local draft. */
    }
  }, [draft, key, sent]);
  useEffect(() => {
    const parsed = cartSelectionsSchema.safeParse(JSON.parse(selections));
    if (!parsed.success) return;
    let active = true;
    const timer = setTimeout(() => {
      readShopCart(slug, parsed.data)
        .then((result) => {
          if (!active) return;
          if (result.ok) {
            setQuote(result.quote);
            if (
              result.quote.lines.some(
                (l) =>
                  parsed.data.find((r) => r.option === l.option.id)?.version !== l.option.version
              )
            )
              setNotice("Цены или варианты изменились. Проверьте обновлённую корзину.");
            setDraft((current) => {
              if (!current) return current;
              const updated = current.selections.map((row) => ({
                ...row,
                version:
                  result.quote.lines.find((l) => l.option.id === row.option)?.option.version ??
                  row.version,
              }));
              const method =
                current.method === "pickup"
                  ? result.quote.settings.pickup
                    ? "pickup"
                    : "delivery"
                  : result.quote.settings.delivery
                    ? "delivery"
                    : "pickup";
              return JSON.stringify(updated) === JSON.stringify(current.selections) &&
                method === current.method
                ? current
                : { ...current, selections: updated, method };
            });
            if (!result.quote.missing.length) setError("");
          } else setError(result.message);
          setChecking(false);
        })
        .catch(() => {
          if (active) {
            setChecking(false);
            setError("Не удалось обновить корзину. Повторите попытку.");
          }
        });
    }, 180);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [slug, selections, refreshVersion]);
  useEffect(() => {
    if (!draft?.date || selections === "[]") return;
    let active = true;
    const timer = setTimeout(() => {
      checkCartDay(slug, JSON.parse(selections), draft.date)
        .then((value) => {
          if (active) setDayStatus(value);
        })
        .catch(() => {
          if (active)
            setDayStatus({
              available: false,
              message: "Не удалось проверить дату. Выберите её ещё раз.",
            });
        });
    }, 180);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [slug, selections, draft?.date]);
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const current = dialog.current;
    current?.showModal();
    return () => {
      current?.close();
      document.body.style.overflow = previous;
    };
  }, [open]);
  useEffect(() => {
    scroll.current?.scrollTo({ top: 0 });
    heading.current?.focus({ preventScroll: true });
  }, [mode]);
  function updateRows(rows: Draft["selections"]) {
    setChecking(rows.length > 0);
    setError("");
    setDayStatus({ available: false, message: "Проверяем дату для нового состава…" });
    setDraft((d) => (d ? { ...d, selections: rows } : d));
  }
  function remove(option: string) {
    if (draft) updateRows(draft.selections.filter((r) => r.option !== option));
  }
  function refresh() {
    setChecking(true);
    setError("");
    setMode("cart");
    setRefreshVersion((n) => n + 1);
  }
  function openProduct(product: CatalogProduct, options: ShopOption[]) {
    if (!options.length) return;
    setDetail({
      product: {
        id: product.id,
        title: product.title,
        description: product.description,
        leadHours: product.leadTimeHours,
        photo: product.photos[0],
      },
      choices: options,
      option: options[0]!.id,
      quantity: 1,
      editing: null,
    });
    setError("");
    setSent(null);
    setMode("product");
  }
  function edit(line: CartLine) {
    setDetail({
      product: line.product,
      choices: line.choices,
      option: line.option.id,
      quantity: line.quantity,
      editing: line.option.id,
    });
    setError("");
    setMode("product");
  }
  function add() {
    if (!detail || !chosen || detailTotal === null || !draft) return;
    const rows = draft.selections.filter((r) => r.option !== detail.editing);
    const previous = rows.find((r) => r.option === chosen.id);
    const quantity = (previous?.quantity ?? 0) + detail.quantity;
    if (quantity > 99 || (!previous && rows.length >= 20)) {
      setError("Не больше 99 упаковок одного варианта и 20 вариантов в корзине.");
      return;
    }
    const changed = previous
      ? rows.map((r) =>
          r.option === chosen.id ? { option: r.option, version: chosen.version, quantity } : r
        )
      : [...rows, { option: chosen.id, version: chosen.version, quantity }];
    setQuote((q) => ({
      ...q,
      lines: [
        ...q.lines.filter((l) => l.option.id !== detail.editing && l.option.id !== chosen.id),
        { product: detail.product, choices: detail.choices, option: chosen, quantity },
      ],
    }));
    updateRows(changed);
    setNotice(`Добавлено: ${detail.product.title}`);
    setMode(null);
  }
  function back() {
    if (mode === "product") setMode(detail?.editing ? "cart" : null);
    else if (mode === "cart" || mode === "sent") setMode(null);
    else setMode(modes[Math.max(0, stage - 1)] ?? null);
    setError("");
  }
  function advance(form: HTMLFormElement) {
    if (pending) return;
    setError("");
    if (mode === "product") {
      add();
      return;
    }
    if (!ready || !draft) {
      setError("Обновите корзину и проверьте количество/недоступные изделия.");
      return;
    }
    if (mode === "cart") {
      setMode("date");
      return;
    }
    if (mode === "date") {
      if (dayStatus.available) setMode("receiving");
      return;
    }
    if (mode === "receiving") {
      setMode("review");
      return;
    }
    const share = new FormData(form).get("share");
    start(async () => {
      const response = await submitShopCart(slug, draft.token, {
        items: draft.selections,
        settingsVersion: settings.version,
        date: draft.date,
        method: draft.method,
        address: draft.method === "delivery" ? draft.address : "",
        share,
      }).catch(() => ({
        ok: false as const,
        message: "Ответ не получен. Повторите отправку с тем же составом.",
      }));
      if (response.ok && "id" in response) {
        setSent(response);
        setMode("sent");
        try {
          localStorage.removeItem(key);
        } catch {
          /* Optional storage. */
        }
        setDraft(fresh(buyer, settings));
        setQuote((q) => ({ ...q, lines: [], missing: [] }));
      } else setError(response.message);
    });
  }
  const title =
    mode === "product"
      ? detail?.product.title
      : mode === "sent"
        ? "Заказ отправлен"
        : stageNames[stage];
  return (
    <>
      {children(openProduct)}
      {notice && (
        <p className="shop-cart-notice" role="status">
          {notice}
        </p>
      )}
      {!!draft?.selections.length && (
        <div className="shop-cart-bar">
          <button
            className="shop-button"
            onClick={() => {
              setSent(null);
              setMode("cart");
            }}
          >
            <ShoppingBag size={18} aria-hidden="true" />
            Корзина ({draft.selections.length})
            <span>{checking ? "Обновляем…" : subtotal ? shopMoney(total) : "Проверить"}</span>
          </button>
        </div>
      )}
      <dialog
        ref={dialog}
        className="shop-dialog shop-checkout"
        aria-labelledby="cart-title"
        onCancel={(e) => {
          if (pending) e.preventDefault();
        }}
        onClose={() => setMode(null)}
      >
        <header className="shop-checkout-header">
          <button type="button" className="shop-back" onClick={back} disabled={pending}>
            <ArrowLeft size={18} aria-hidden="true" />
            {(mode === "product" && !detail?.editing) || mode === "cart" || mode === "sent"
              ? "К витрине"
              : "Назад"}
          </button>
          <h2 id="cart-title">{mode === "product" ? "Об изделии" : "Ваш заказ"}</h2>
          <button
            className="shop-close"
            aria-label="Закрыть"
            disabled={pending}
            onClick={() => setMode(null)}
          >
            <X size={20} aria-hidden="true" />
          </button>
        </header>
        <div ref={scroll} className="shop-checkout-scroll">
          {stage >= 0 && (
            <ol className="shop-steps" aria-label="Этапы покупки">
              {stageNames.map((name, i) => (
                <li key={name} aria-current={i === stage ? "step" : undefined}>
                  <span>{i + 1}</span>
                  {name}
                </li>
              ))}
            </ol>
          )}
          <form
            id={formId}
            className="shop-form"
            onSubmit={(e) => {
              e.preventDefault();
              advance(e.currentTarget);
            }}
          >
            <fieldset disabled={pending} className="shop-form shop-step" key={mode}>
              <h3 ref={heading} tabIndex={-1}>
                {title}
              </h3>
              {mode === "product" && detail && chosen && (
                <>
                  {detail.product.photo && (
                    <Image
                      className="shop-cart-product-photo"
                      src={detail.product.photo.url}
                      alt={detail.product.photo.alt}
                      width={600}
                      height={320}
                      unoptimized={detail.product.photo.url.startsWith("/api/photos/")}
                    />
                  )}
                  <p className="shop-description">{detail.product.description}</p>
                  <div className="shop-row shop-compact-options">
                    <CompactChoice
                      label="Вкус"
                      value={chosen.filling}
                      choices={[...new Set(detail.choices.map((o) => o.filling))].map((value) => ({
                        value,
                        label: value,
                      }))}
                      onChange={(filling) => {
                        const option = detail.choices.find((o) => o.filling === filling)!;
                        setDetail((d) => (d ? { ...d, option: option.id } : d));
                      }}
                    />
                    <CompactChoice
                      label={
                        detail.choices
                          .filter((o) => o.filling === chosen.filling)
                          .every((o) => o.unitCount)
                          ? "Набор"
                          : "Вес"
                      }
                      value={chosen.id}
                      choices={detail.choices
                        .filter((o) => o.filling === chosen.filling)
                        .map((o) => ({
                          value: o.id,
                          label:
                            o.unitCount &&
                            detail.choices.filter(
                              (other) =>
                                other.filling === chosen.filling && other.unitCount === o.unitCount
                            ).length === 1
                              ? `${o.unitCount} шт.`
                              : `${o.weight} г`,
                        }))}
                      onChange={(option) => setDetail((d) => (d ? { ...d, option } : d))}
                    />
                  </div>
                  <Quantity
                    value={detail.quantity}
                    label={chosen.unitCount === 1 ? "Количество, шт." : "Количество упаковок"}
                    onChange={(quantity) => setDetail((d) => (d ? { ...d, quantity } : d))}
                  />
                  <p className="shop-note">
                    Цена за {chosen.unitCount === 1 ? "1 шт." : `упаковку ${optionSize(chosen)}`}:{" "}
                    {shopMoney(chosen.price)}. Упаковка включена.
                  </p>
                  <p className="shop-macros">
                    {chosen.nutrition
                      ? `На 100 г: ${chosen.nutrition.kcal} ккал · Б ${chosen.nutrition.protein} · Ж ${chosen.nutrition.fat} · У ${chosen.nutrition.carbs}`
                      : "КБЖУ пока не указаны. Уточните у кондитера."}
                  </p>
                  <div className="shop-ingredients">
                    <section>
                      <h4>Состав</h4>
                      <ul>
                        {ingredientList(chosen.composition).map((text, i) => (
                          <li key={i}>{text}</li>
                        ))}
                      </ul>
                    </section>
                    <section>
                      <h4>Аллергены</h4>
                      <ul>
                        {ingredientList(
                          chosen.allergens || "Не указаны. Уточните у кондитера."
                        ).map((text, i) => (
                          <li key={i}>{text}</li>
                        ))}
                      </ul>
                    </section>
                  </div>
                  <p className="shop-allergy-warning">
                    Сведения мастера. Для серьёзной аллергии уточните условия приготовления до
                    заказа. Возможен перекрёстный контакт.
                  </p>
                </>
              )}
              {mode === "cart" && (
                <>
                  {!draft?.selections.length && (
                    <p className="shop-status">
                      Корзина пуста. Вернитесь к изделиям и добавьте то, что нравится.
                    </p>
                  )}
                  {lines.map((line) => (
                    <article className="shop-cart-line" key={line.option.id}>
                      <div>
                        <h4>{line.product.title}</h4>
                        <p className="shop-note">
                          {line.option.filling} · {optionSize(line.option)}
                        </p>
                        <p>
                          {shopMoney(line.option.price)} × {line.quantity} ={" "}
                          {shopMoney(line.option.price * line.quantity)}
                        </p>
                        <button className="shop-edit" type="button" onClick={() => edit(line)}>
                          Изменить вариант
                        </button>
                        <button
                          className="shop-edit"
                          type="button"
                          onClick={() => remove(line.option.id)}
                        >
                          Удалить {line.product.title}
                        </button>
                      </div>
                      <Quantity
                        value={line.quantity}
                        label={`Количество: ${line.product.title}`}
                        onChange={(quantity) => {
                          if (draft)
                            updateRows(
                              draft.selections.map((r) =>
                                r.option === line.option.id ? { ...r, quantity } : r
                              )
                            );
                        }}
                      />
                    </article>
                  ))}
                  {quote.missing
                    .filter((id) => draft?.selections.some((r) => r.option === id))
                    .map((id) => (
                      <div className="shop-error" key={id}>
                        Изделие больше недоступно.
                        <button type="button" className="shop-edit" onClick={() => remove(id)}>
                          Удалить недоступное изделие
                        </button>
                      </div>
                    ))}
                  {draft?.selections.length && !settings.pickup && !settings.delivery ? (
                    <p className="shop-error">
                      Кондитер ещё не настроил получение. Уточните заказ в индивидуальном запросе.
                    </p>
                  ) : null}
                  {portions > 1000 && (
                    <p className="shop-error">
                      Слишком большой заказ: уменьшите количество до 1000 порций.
                    </p>
                  )}
                  {!!draft?.selections.length && (
                    <p className="shop-note">
                      Изделия с упаковкой: {subtotal ? shopMoney(subtotal) : "проверяем"}. Доставка
                      добавляется один раз при выборе получения.
                    </p>
                  )}
                  <button className="shop-edit" type="button" onClick={() => setMode(null)}>
                    Добавить ещё изделия
                  </button>
                </>
              )}
              {mode === "date" && draft && (
                <>
                  <p className="shop-note">
                    Одна дата для всей корзины. Проверим срок подготовки каждого изделия и календарь
                    кондитера.
                  </p>
                  <label>
                    Дата получения
                    <input
                      className="shop-field"
                      type="date"
                      required
                      min={earliestShopDay(
                        today,
                        Math.max(0, ...lines.map((l) => l.product.leadHours))
                      )}
                      value={draft.date}
                      onChange={(e) => {
                        const date = e.target.value;
                        setDayStatus({ available: false, message: "Проверяем дату…" });
                        setDraft((d) => (d ? { ...d, date } : d));
                      }}
                    />
                  </label>
                  <p role="status" className={dayStatus.available ? "shop-status" : "shop-note"}>
                    {dayStatus.message}
                  </p>
                  {draft.date && (
                    <p className="shop-selected-date">Выбрано: {cartDateLabel(draft.date)}</p>
                  )}
                </>
              )}
              {mode === "receiving" && draft && (
                <>
                  <CompactChoice
                    label="Получение"
                    value={draft.method}
                    choices={[
                      ...(settings.pickup ? [{ value: "pickup", label: "Самовывоз" }] : []),
                      ...(settings.delivery
                        ? [
                            {
                              value: "delivery",
                              label: settings.carrier === "yandex_go" ? "Яндекс Go" : "Доставка",
                            },
                          ]
                        : []),
                    ]}
                    onChange={(value) =>
                      setDraft((d) => (d ? { ...d, method: value as Draft["method"] } : d))
                    }
                  />
                  {draft.method === "pickup" ? (
                    <p className="shop-note">{settings.pickupNote}</p>
                  ) : (
                    <>
                      <p className="shop-note">
                        {shopMoney(settings.deliveryFee)} · {settings.deliveryArea}.{" "}
                        {settings.carrier === "yandex_go"
                          ? "Курьера Яндекс Go оформит кондитер после подтверждения. Время доставки согласуете с ним."
                          : "Время и детали доставки подтвердит кондитер."}
                      </p>
                      <label>
                        Адрес доставки
                        <input
                          className="shop-field"
                          autoComplete="street-address"
                          required
                          minLength={10}
                          maxLength={500}
                          value={draft.address}
                          onChange={(e) => {
                            const address = e.target.value;
                            setDraft((d) => (d ? { ...d, address } : d));
                          }}
                        />
                      </label>
                    </>
                  )}
                </>
              )}
              {mode === "review" && draft && (
                <>
                  <div className="shop-summary">
                    <ul className="shop-cart-review">
                      {lines.map((line) => (
                        <li key={line.option.id}>
                          <strong>{line.product.title}</strong>
                          <span>
                            {line.option.filling} · {optionSize(line.option)} · {line.quantity}{" "}
                            {line.option.unitCount === 1 ? "шт." : "упак."}
                          </span>
                          <span>{shopMoney(line.option.price * line.quantity)}</span>
                        </li>
                      ))}
                    </ul>
                    <p>{cartDateLabel(draft.date)}</p>
                    <p>
                      {draft.method === "pickup"
                        ? `Самовывоз: ${settings.pickupNote}`
                        : `${settings.carrier === "yandex_go" ? "Яндекс Go" : "Доставка"}: ${draft.address}`}
                    </p>
                  </div>
                  <dl className="shop-bill">
                    <div>
                      <dt>Изделия с упаковкой</dt>
                      <dd>{shopMoney(subtotal)}</dd>
                    </div>
                    <div>
                      <dt>{draft.method === "pickup" ? "Самовывоз" : "Доставка"}</dt>
                      <dd>{shopMoney(draft.method === "pickup" ? 0 : settings.deliveryFee)}</dd>
                    </div>
                    <div className="shop-total" data-testid="shop-total">
                      <dt>Полная стоимость</dt>
                      <dd>{shopMoney(total)}</dd>
                    </div>
                  </dl>
                  <p className="shop-note">
                    До подтверждения кондитером дата не забронирована. Оплата здесь не проводится.
                  </p>
                  {next ? (
                    <p className="shop-note">
                      Корзина сохранена на этом устройстве. После входа откройте «Корзина» — изделия
                      и количество восстановятся.
                    </p>
                  ) : (
                    <label className="shop-check">
                      <input type="checkbox" name="share" required />
                      Разрешаю передать кондитеру мой подтверждённый телефон и адрес доставки для
                      этого заказа.
                    </label>
                  )}
                </>
              )}
              {mode === "sent" && sent && (
                <>
                  <p className="shop-status">{sent.message}</p>
                  <p>Кондитер получил весь состав заказа и проверит дату и получение.</p>
                  <Link className="shop-button" href={`/account/requests/${sent.id}`}>
                    Открыть мой заказ
                  </Link>
                </>
              )}
            </fieldset>
            {notice && mode !== "product" && (
              <p className="shop-note" role="status">
                {notice}
              </p>
            )}
            {error && (
              <p className="shop-error" role="alert">
                {error}
              </p>
            )}
            {mode !== "product" && !!draft?.selections.length && (
              <button className="shop-edit" type="button" disabled={pending} onClick={refresh}>
                Обновить корзину
              </button>
            )}
          </form>
        </div>
        {mode !== "sent" && (
          <footer className="shop-checkout-footer" aria-label="Итог и продолжение заказа">
            <div className="shop-checkout-price" aria-live="polite">
              <strong>
                {mode === "product"
                  ? detailTotal === null
                    ? "Проверьте количество"
                    : shopMoney(detailTotal)
                  : subtotal
                    ? shopMoney(total)
                    : "Корзина пуста"}
              </strong>
              <span>
                {mode === "product"
                  ? "За выбранное количество"
                  : draft?.method === "delivery"
                    ? "С доставкой"
                    : "Самовывоз включён"}
              </span>
            </div>
            {mode === "review" && next ? (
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
                disabled={
                  pending ||
                  (mode === "product"
                    ? detailTotal === null
                    : !ready || (mode === "date" && !dayStatus.available))
                }
                aria-busy={pending}
              >
                {pending
                  ? "Отправляем…"
                  : mode === "product"
                    ? detail?.editing
                      ? "Сохранить в корзине"
                      : "В корзину"
                    : mode === "cart"
                      ? "Выбрать дату"
                      : mode === "date"
                        ? "Далее — получение"
                        : mode === "receiving"
                          ? "Проверить заказ"
                          : "Отправить кондитеру"}
              </button>
            )}
          </footer>
        )}
      </dialog>
    </>
  );
}
