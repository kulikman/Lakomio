#!/usr/bin/env node
/**
 * Builds Lakomio transactional email prototypes into docs/emails/.
 *
 * - HTML uses table layout + inline CSS + <style> only for responsive/dark-mode media queries.
 * - No external fonts, images, trackers or CDNs (docs/RU_DEPLOYMENT.md).
 * - Placeholders stay as {{name}} so the future server renderer can fill them.
 *
 * Usage: node scripts/build-emails.mjs
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(root, "docs", "emails");

const t = {
  pageBg: "#F7EBDA",
  card: "#FFFFFF",
  border: "#EADBC8",
  divider: "#F1E3D3",
  espresso: "#3A211B",
  cocoa: "#6A3F32",
  caramel: "#C8894B",
  cherry: "#B93A4B",
  deepCherry: "#852E42",
  vanilla: "#FFF4E4",
  panel: "#FFF9F1",
  successBg: "#EAF4EE",
  successText: "#1F6B45",
  successBorder: "#247A4D",
  warningBg: "#FFF1E0",
  warningText: "#8A4A12",
  warningBorder: "#C8894B",
  dangerBg: "#FBEAEA",
  dangerText: "#8C2A2A",
  dangerBorder: "#B93A4B",
  infoBg: "#FFF9F1",
  infoText: "#6A3F32",
  infoBorder: "#C8894B",
};

const sans = "'Helvetica Neue', Helvetica, Arial, sans-serif";
const serif = "Georgia, 'Times New Roman', serif";

const groups = {
  A: "A. Доступ и аккаунт",
  B: "B. Покупатель: запрос и заказ",
  C: "C. Кондитер",
  D: "D. Поддержка и данные",
};

/** @type {Array<Record<string, any>>} */
const emails = [
  {
    id: "A1",
    slug: "a1-welcome",
    group: "A",
    recipient: "покупатель",
    name: "Приветствие после первого входа",
    subject: "Добро пожаловать в Lakomio",
    preheader: "Выберите кондитера в своём городе и отправьте первый запрос.",
    eyebrow: "Добро пожаловать",
    heading: "Добро пожаловать в Lakomio",
    greeting: "Здравствуйте{{name_phrase}}!",
    paragraphs: [
      "Вы вошли в Lakomio. Здесь можно выбрать кондитера в городе {{city}} и отправить запрос на десерт. Цену и дату вы согласуете с кондитером напрямую, предоплата сейчас не требуется.",
    ],
    cta: { label: "Открыть каталог", href: "{{catalog_url}}" },
    secondary: {
      label: "Если вы кондитер, заявка на витрину подаётся здесь",
      href: "{{seller_url}}",
    },
  },
  {
    id: "A2",
    slug: "a2-login-code",
    group: "A",
    recipient: "пользователь",
    name: "Код входа",
    subject: "Код для входа в Lakomio",
    preheader: "Одноразовый код для входа. Никому его не передавайте.",
    eyebrow: "Вход",
    heading: "Код для входа в Lakomio",
    greeting: "Здравствуйте!",
    code: "{{code}}",
    paragraphs: [
      "Код действует {{ttl_minutes}} минут. Если вы не запрашивали код, удалите это письмо.",
    ],
  },
  {
    id: "A3",
    slug: "a3-new-device",
    group: "A",
    recipient: "пользователь",
    name: "Вход с нового устройства",
    subject: "Вход в Lakomio с нового устройства",
    preheader: "Проверьте, что вход был ваш.",
    eyebrow: "Безопасность",
    heading: "Вход в Lakomio с нового устройства",
    greeting: "Здравствуйте{{name_phrase}}!",
    paragraphs: ["{{date}} вы вошли в Lakomio с нового устройства: {{platform}}."],
    notice: {
      tone: "info",
      title: "Если это были не вы",
      text: "Напишите в поддержку: {{support_contact}}",
    },
    footnote: "Если это были вы, ничего делать не нужно.",
  },
  {
    id: "A4",
    slug: "a4-legal-update",
    group: "A",
    recipient: "пользователь",
    name: "Новая редакция документов",
    subject: "Обновились условия Lakomio",
    preheader: "Проверьте изменения и примите новую редакцию, чтобы продолжить.",
    eyebrow: "Документы",
    heading: "Обновились условия Lakomio",
    greeting: "Здравствуйте{{name_phrase}}!",
    paragraphs: [
      "{{date}} обновлены Условия использования и Политика обработки персональных данных.",
      "Чтобы продолжить отправлять запросы и пользоваться кабинетом, примите новую редакцию.",
    ],
    notice: {
      tone: "info",
      title: "Что изменилось",
      text: "{{changes_summary}}",
    },
    cta: { label: "Принять новую редакцию", href: "{{consents_url}}" },
    footnote: "Новая редакция не начнёт действовать для вас, пока вы её не примете.",
  },
  {
    id: "B1",
    slug: "b1-inquiry-sent",
    group: "B",
    recipient: "покупатель",
    name: "Запрос отправлен кондитеру",
    subject: "Запрос отправлен кондитеру «{{seller_name}}»",
    preheader: "Кондитер свяжется с вами по телефону, чтобы обсудить детали.",
    eyebrow: "Запрос отправлен",
    heading: "Запрос отправлен кондитеру «{{seller_name}}»",
    greeting: "Здравствуйте{{name_phrase}}!",
    paragraphs: [
      "Ваш запрос к кондитеру «{{seller_name}}» отправлен. Кондитер свяжется с вами по телефону {{phone_masked}}, чтобы обсудить детали.",
    ],
    details: [
      { label: "Дата", value: "{{event_date}}" },
      { label: "Порций", value: "{{portions}}" },
      { label: "Бюджет", value: "{{budget}}", omitIfEmpty: true },
      { label: "Описание", value: "{{brief}}", wide: true },
    ],
    cta: { label: "Смотреть запрос", href: "{{request_url}}" },
  },
  {
    id: "B2",
    slug: "b2-clarification",
    group: "B",
    recipient: "покупатель",
    name: "Кондитер уточняет детали",
    subject: "Уточнение по запросу на {{event_date}}",
    preheader: "Кондитер задаст уточняющие вопросы по телефону.",
    eyebrow: "Уточнение",
    heading: "Уточнение по запросу на {{event_date}}",
    greeting: "Здравствуйте{{name_phrase}}!",
    paragraphs: [
      "Кондитер «{{seller_name}}» уточняет детали запроса на {{event_date}}. Он свяжется с вами по телефону {{phone_masked}}.",
    ],
    details: [
      { label: "Кондитер", value: "{{seller_name}}" },
      { label: "Дата", value: "{{event_date}}" },
    ],
    cta: { label: "Открыть запрос", href: "{{request_url}}" },
  },
  {
    id: "B3",
    slug: "b3-quoted",
    group: "B",
    recipient: "покупатель",
    name: "Цена и условия предложены",
    subject: "Кондитер предложил цену за запрос на {{event_date}}",
    preheader: "Кондитер «{{seller_name}}» предложил цену и условия.",
    eyebrow: "Цена предложена",
    heading: "Кондитер предложил цену за запрос на {{event_date}}",
    greeting: "Здравствуйте{{name_phrase}}!",
    paragraphs: ["Кондитер «{{seller_name}}» предложил цену и условия:"],
    offer: { price: "{{price}}", terms: "{{terms}}" },
    cta: { label: "Смотреть детали запроса", href: "{{request_url}}" },
  },
  {
    id: "B4",
    slug: "b4-confirmed",
    group: "B",
    recipient: "покупатель",
    name: "Заказ подтверждён",
    subject: "Заказ на {{event_date}} подтверждён",
    preheader: "Кондитер «{{seller_name}}» подтвердил заказ.",
    eyebrow: "Заказ подтверждён",
    heading: "Заказ на {{event_date}} подтверждён",
    greeting: "Здравствуйте{{name_phrase}}!",
    paragraphs: ["Кондитер «{{seller_name}}» подтвердил заказ на {{event_date}}."],
    offer: { price: "{{price}}", terms: "{{terms}}" },
    cta: { label: "Открыть заказ", href: "{{request_url}}" },
  },
  {
    id: "B5",
    slug: "b5-in-production",
    group: "B",
    recipient: "покупатель",
    name: "Заказ в работе",
    subject: "Кондитер готовит ваш заказ на {{event_date}}",
    preheader: "Кондитер «{{seller_name}}» приступил к заказу.",
    eyebrow: "Заказ в работе",
    heading: "Кондитер готовит ваш заказ на {{event_date}}",
    greeting: "Здравствуйте{{name_phrase}}!",
    paragraphs: ["Кондитер «{{seller_name}}» приступил к заказу на {{event_date}}."],
    cta: { label: "Открыть заказ", href: "{{request_url}}" },
  },
  {
    id: "B6",
    slug: "b6-ready",
    group: "B",
    recipient: "покупатель",
    name: "Заказ готов к выдаче",
    subject: "Заказ на {{event_date}} готов к выдаче",
    preheader: "Согласуйте время и место выдачи с кондитером.",
    eyebrow: "Заказ готов",
    heading: "Заказ на {{event_date}} готов к выдаче",
    greeting: "Здравствуйте{{name_phrase}}!",
    paragraphs: [
      "Заказ у кондитера «{{seller_name}}» готов к выдаче. Согласуйте время и место выдачи с кондитером.",
    ],
    cta: { label: "Открыть заказ", href: "{{request_url}}" },
  },
  {
    id: "B7",
    slug: "b7-completed",
    group: "B",
    recipient: "покупатель",
    name: "Заказ выдан",
    subject: "Заказ на {{event_date}} выдан",
    preheader: "Кондитер отметил заказ как выданный.",
    eyebrow: "Заказ выдан",
    heading: "Заказ на {{event_date}} выдан",
    greeting: "Здравствуйте{{name_phrase}}!",
    paragraphs: ["Кондитер «{{seller_name}}» отметил заказ на {{event_date}} как выданный."],
    cta: { label: "Открыть заказ", href: "{{request_url}}" },
  },
  {
    id: "B8",
    slug: "b8-declined",
    group: "B",
    recipient: "покупатель",
    name: "Запрос отклонён",
    subject: "Кондитер отклонил запрос на {{event_date}}",
    preheader: "Можно выбрать другого кондитера в каталоге.",
    eyebrow: "Запрос отклонён",
    heading: "Кондитер отклонил запрос на {{event_date}}",
    greeting: "Здравствуйте{{name_phrase}}!",
    paragraphs: ["Кондитер «{{seller_name}}» не сможет взять запрос на {{event_date}}."],
    notice: { tone: "warning", title: "Причина", text: "{{reason}}" },
    cta: { label: "Выбрать другого кондитера", href: "{{catalog_url}}" },
    footnote: "В каталоге собраны кондитеры вашего города.",
  },
  {
    id: "B9",
    slug: "b9-cancelled",
    group: "B",
    recipient: "покупатель",
    name: "Заказ отменён",
    subject: "Заказ на {{event_date}} отменён",
    preheader: "Причина отмены указана в письме.",
    eyebrow: "Заказ отменён",
    heading: "Заказ на {{event_date}} отменён",
    greeting: "Здравствуйте{{name_phrase}}!",
    paragraphs: ["Заказ у кондитера «{{seller_name}}» на {{event_date}} отменён."],
    notice: { tone: "warning", title: "Причина", text: "{{reason}}" },
    cta: { label: "Открыть заказ", href: "{{request_url}}" },
  },
  {
    id: "C1",
    slug: "c1-application-received",
    group: "C",
    recipient: "кондитер",
    name: "Заявка на витрину получена",
    subject: "Заявка на витрину отправлена на проверку",
    preheader: "Мы напишем, когда модератор примет решение.",
    eyebrow: "Заявка на проверке",
    heading: "Заявка на витрину отправлена на проверку",
    greeting: "Здравствуйте{{name_phrase}}!",
    paragraphs: [
      "Заявка на витрину «{{seller_name}}» в городе {{city}} отправлена на проверку. Мы напишем, когда модератор примет решение.",
    ],
    details: [
      { label: "Витрина", value: "{{seller_name}}" },
      { label: "Город", value: "{{city}}" },
      { label: "Статус", value: "На проверке" },
    ],
    cta: { label: "Статус заявки", href: "{{cabinet_url}}" },
  },
  {
    id: "C2",
    slug: "c2-application-approved",
    group: "C",
    recipient: "кондитер",
    name: "Заявка одобрена",
    subject: "Витрина «{{seller_name}}» открыта",
    preheader: "Витрина доступна покупателям. Добавьте первое изделие.",
    eyebrow: "Витрина открыта",
    heading: "Витрина «{{seller_name}}» открыта",
    greeting: "Здравствуйте{{name_phrase}}!",
    paragraphs: [
      "Заявка одобрена, витрина «{{seller_name}}» открыта.",
      "В кабинете можно добавить изделия и фото, настроить лимиты на даты и принимать запросы.",
    ],
    cta: { label: "Открыть витрину", href: "{{seller_url}}" },
    secondary: { label: "Перейти в кабинет", href: "{{cabinet_url}}" },
    notice: {
      tone: "info",
      title: "Первый шаг",
      text: "Пока в витрине нет опубликованных изделий, покупателям нечего выбрать — начните с первого изделия.",
    },
  },
  {
    id: "C3",
    slug: "c3-application-rejected",
    group: "C",
    recipient: "кондитер",
    name: "Заявка отклонена",
    subject: "Заявка на витрину отклонена",
    preheader: "Проверьте комментарий модератора и отправьте заявку снова.",
    eyebrow: "Заявка отклонена",
    heading: "Заявка на витрину отклонена",
    greeting: "Здравствуйте{{name_phrase}}!",
    paragraphs: ["Модератор отклонил заявку на витрину «{{seller_name}}»."],
    notice: {
      tone: "warning",
      title: "Комментарий модератора",
      text: "{{moderator_comment}}",
    },
    cta: { label: "Исправить заявку", href: "{{cabinet_url}}" },
    footnote: "Исправьте данные и отправьте заявку снова в кабинете.",
  },
  {
    id: "C4",
    slug: "c4-suspended",
    group: "C",
    recipient: "кондитер",
    name: "Витрина приостановлена",
    subject: "Доступ к витрине Lakomio приостановлен",
    preheader: "Витрина и кабинет временно закрыты.",
    eyebrow: "Доступ приостановлен",
    heading: "Доступ к витрине Lakomio приостановлен",
    greeting: "Здравствуйте{{name_phrase}}!",
    paragraphs: [
      "Витрина «{{seller_name}}» и кабинет кондитера приостановлены. Покупатели пока не видят витрину и не могут отправить запрос.",
      "Чтобы разобраться, напишите в поддержку.",
    ],
    cta: { label: "Написать в поддержку", href: "{{support_url}}" },
    footnote: "Контакт поддержки: {{support_contact}}",
  },
  {
    id: "C5",
    slug: "c5-restored",
    group: "C",
    recipient: "кондитер",
    name: "Витрина восстановлена",
    subject: "Витрина «{{seller_name}}» снова работает",
    preheader: "Доступ к витрине и кабинету восстановлен.",
    eyebrow: "Витрина восстановлена",
    heading: "Витрина «{{seller_name}}» снова работает",
    greeting: "Здравствуйте{{name_phrase}}!",
    paragraphs: ["Доступ к витрине и кабинету восстановлен. Витрина снова доступна покупателям."],
    cta: { label: "Открыть витрину", href: "{{seller_url}}" },
    secondary: { label: "Перейти в кабинет", href: "{{cabinet_url}}" },
  },
  {
    id: "C6",
    slug: "c6-new-inquiry",
    group: "C",
    recipient: "кондитер",
    name: "Новый запрос покупателя",
    subject: "Новый запрос на {{event_date}}",
    preheader: "Покупатель ждёт ответа в кабинете кондитера.",
    eyebrow: "Новый запрос",
    heading: "Новый запрос на {{event_date}}",
    greeting: "Здравствуйте{{name_phrase}}!",
    paragraphs: ["На витрину «{{seller_name}}» пришёл запрос:"],
    details: [
      { label: "Дата", value: "{{event_date}}" },
      { label: "Порций", value: "{{portions}}" },
      { label: "Бюджет", value: "{{budget}}", omitIfEmpty: true },
      { label: "Описание", value: "{{brief}}", wide: true },
    ],
    notice: {
      tone: "info",
      title: "Важно",
      text: "Дата не занята, пока вы не подтвердите заказ.",
    },
    cta: { label: "Открыть запрос в кабинете", href: "{{cabinet_url}}" },
    footnote: "Телефон покупателя виден в кабинете.",
  },
  {
    id: "D1",
    slug: "d1-support-received",
    group: "D",
    recipient: "пользователь",
    name: "Обращение в поддержку получено",
    subject: "Обращение в поддержку получено",
    preheader: "Мы получили ваше обращение и ответим в порядке очереди.",
    eyebrow: "Обращение получено",
    heading: "Обращение в поддержку получено",
    greeting: "Здравствуйте{{name_phrase}}!",
    paragraphs: [
      "Ваше обращение от {{date}} получено. Ответим на адрес, с которого вы написали, или перезвоним, если в обращении указан телефон.",
    ],
    details: [{ label: "Номер обращения", value: "{{ticket_id}}" }],
  },
  {
    id: "D2",
    slug: "d2-support-reply",
    group: "D",
    recipient: "пользователь",
    name: "Ответ поддержки",
    subject: "Ответ на обращение {{ticket_id}}",
    preheader: "Ответ по вашему обращению в поддержку.",
    eyebrow: "Ответ поддержки",
    heading: "Ответ на обращение {{ticket_id}}",
    greeting: "Здравствуйте{{name_phrase}}!",
    notice: { tone: "info", title: "Ответ поддержки", text: "{{support_reply}}" },
    paragraphs: ["Если остались вопросы, ответьте на это письмо."],
  },
  {
    id: "D3",
    slug: "d3-account-deletion",
    group: "D",
    recipient: "пользователь",
    name: "Запрос на удаление аккаунта",
    subject: "Запрос на удаление аккаунта получен",
    preheader: "Мы обработаем запрос и напишем, когда закончим.",
    eyebrow: "Удаление аккаунта",
    heading: "Запрос на удаление аккаунта получен",
    greeting: "Здравствуйте{{name_phrase}}!",
    paragraphs: [
      "Мы получили запрос на удаление аккаунта и связанных данных. Обработаем его в срок {{processing_days}} рабочих дней и напишем, когда закончим.",
    ],
    notice: {
      tone: "info",
      title: "Если запрос отправили не вы",
      text: "Напишите в поддержку: {{support_contact}}",
    },
  },
];

function noticeBlock(notice) {
  const tones = {
    info: { bg: t.infoBg, border: t.infoBorder, title: t.infoText, text: t.infoText },
    warning: {
      bg: t.warningBg,
      border: t.warningBorder,
      title: t.warningText,
      text: t.warningText,
    },
    danger: { bg: t.dangerBg, border: t.dangerBorder, title: t.dangerText, text: t.dangerText },
    success: {
      bg: t.successBg,
      border: t.successBorder,
      title: t.successText,
      text: t.successText,
    },
  };
  const tone = tones[notice.tone] ?? tones.info;
  return `
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="panel notice notice-${notice.tone}" style="margin:8px 0 22px;background-color:${tone.bg};border-left:4px solid ${tone.border};border-radius:14px;">
            <tr>
              <td style="padding:16px 20px;">
                <p class="notice-title" style="margin:0 0 4px;font-family:${sans};font-size:12px;line-height:18px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:${tone.title};">${notice.title}</p>
                <p class="notice-text" style="margin:0;font-family:${sans};font-size:15px;line-height:23px;font-weight:400;color:${tone.text};">${notice.text}</p>
              </td>
            </tr>
          </table>`;
}

function detailsBlock(details) {
  const rows = details
    .map((row, index) => {
      const last = index === details.length - 1;
      const border = last ? "" : "border-bottom:1px solid " + t.divider + ";";
      let html;
      if (row.wide) {
        html = `
                    <tr>
                      <td colspan="2" class="detail-label detail-wide divider" style="padding:12px 0 4px;${border}font-family:${sans};font-size:12px;line-height:18px;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;color:${t.cocoa};">${row.label}</td>
                    </tr>
                    <tr>
                      <td colspan="2" class="detail-value detail-wide-value" style="padding:0 0 12px;${last ? "" : "border-bottom:1px solid " + t.divider + ";"}font-family:${sans};font-size:15px;line-height:23px;font-weight:400;color:${t.espresso};overflow-wrap:anywhere;">${row.value}</td>
                    </tr>`;
      } else {
        html = `
                    <tr>
                      <td class="detail-label divider" style="padding:12px 12px 12px 0;${border}font-family:${sans};font-size:12px;line-height:18px;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;color:${t.cocoa};vertical-align:top;width:38%;">${row.label}</td>
                      <td class="detail-value divider" align="right" style="padding:12px 0;${border}font-family:${sans};font-size:15px;line-height:22px;font-weight:600;color:${t.espresso};text-align:right;vertical-align:top;overflow-wrap:anywhere;">${row.value}</td>
                    </tr>`;
      }
      if (!row.omitIfEmpty) return html;
      const key = /\{\{([a-z_]+)\}\}/.exec(row.value)?.[1];
      if (!key) throw new Error(`omitIfEmpty row has no placeholder: ${row.label}`);
      return `\n<!-- if:${key} -->${html}\n<!-- /if:${key} -->`;
    })
    .join("");
  return `
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="panel" style="margin:8px 0 22px;background-color:${t.panel};border:1px solid ${t.border};border-radius:16px;">
            <tr>
              <td style="padding:8px 22px;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows}
                </table>
              </td>
            </tr>
          </table>`;
}

function offerBlock(offer) {
  return `
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="panel" style="margin:8px 0 22px;background-color:${t.panel};border:1px solid ${t.border};border-left:4px solid ${t.caramel};border-radius:16px;">
            <tr>
              <td style="padding:20px 24px;">
                <p style="margin:0 0 4px;font-family:${sans};font-size:12px;line-height:18px;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;color:${t.cocoa};">Цена</p>
                <p class="heading" style="margin:0 0 16px;font-family:${serif};font-size:30px;line-height:36px;color:${t.espresso};">${offer.price}</p>
                <p style="margin:0 0 4px;font-family:${sans};font-size:12px;line-height:18px;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;color:${t.cocoa};">Условия</p>
                <p class="text" style="margin:0;font-family:${sans};font-size:15px;line-height:23px;color:${t.espresso};overflow-wrap:anywhere;">${offer.terms}</p>
              </td>
            </tr>
          </table>`;
}

function codeBlock(code) {
  return `
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="panel" style="margin:10px 0 22px;background-color:${t.panel};border:1px solid ${t.border};border-radius:16px;">
            <tr>
              <td align="center" style="padding:24px 20px;">
                <p style="margin:0 0 8px;font-family:${sans};font-size:12px;line-height:18px;font-weight:600;letter-spacing:0.1em;text-transform:uppercase;color:${t.cocoa};">Код для входа</p>
                <p class="heading" style="margin:0;font-family:${sans};font-size:36px;line-height:44px;font-weight:700;letter-spacing:0.2em;color:${t.espresso};">${code}</p>
              </td>
            </tr>
          </table>`;
}

function ctaBlock(cta) {
  return `
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:26px 0 0;">
            <tr>
              <td align="center" class="btn">
                <a href="${cta.href}" target="_blank" rel="noopener" style="display:inline-block;min-width:200px;padding:15px 30px;background-color:${t.deepCherry};border-radius:14px;color:#FFFFFF;font-family:${sans};font-size:15px;line-height:20px;font-weight:600;text-align:center;text-decoration:none;">${cta.label}</a>
              </td>
            </tr>
          </table>
          <p class="muted fallback" style="margin:14px 0 0;text-align:center;font-family:${sans};font-size:12.5px;line-height:19px;color:${t.cocoa};">Если кнопка не открывается, перейдите по ссылке:<br><a href="${cta.href}" class="link" style="color:${t.deepCherry};text-decoration:underline;overflow-wrap:anywhere;">${cta.href}</a></p>`;
}

function secondaryBlock(secondary) {
  return `
          <p class="text secondary" style="margin:18px 0 0;text-align:center;font-family:${sans};font-size:15px;line-height:24px;color:${t.cocoa};"><a href="${secondary.href}" class="link" style="color:${t.deepCherry};font-weight:600;text-decoration:underline;">${secondary.label}</a></p>`;
}

/** Sample values are only for docs/emails/preview.html; template files keep {{placeholders}}. */
const samples = {
  name_phrase: ", Анна",
  city: "Волгоград",
  seller_name: "Мастерская десертов",
  seller_slug: "sample",
  site_url: "https://lakomio.example",
  catalog_url: "https://lakomio.example/catalog",
  seller_url: "https://lakomio.example/catalog/sample",
  cabinet_url: "https://lakomio.example/seller/cabinet",
  request_url: "https://lakomio.example/account/requests/00000000-0000-4000-8000-000000000001",
  account_settings_url: "https://lakomio.example/account/settings",
  personal_data_url: "https://lakomio.example/legal/personal-data",
  consents_url: "https://lakomio.example/account/consents",
  support_url: "https://lakomio.example/support",
  support_contact: "support@lakomio.example",
  event_date: "24.12.2026",
  portions: "12",
  budget: "6 000 ₽",
  brief: "Торт на день рождения на 12 человек, без орехов.",
  phone_masked: "+7 900 •••-••-12",
  price: "5 500 ₽",
  terms: "Выдача 24 декабря с 12:00 до 15:00, самовывоз.",
  reason: "Дата уже занята другим заказом.",
  moderator_comment: "Добавьте описание витрины и ссылку на примеры работ.",
  code: "482913",
  ttl_minutes: "10",
  date: "29.12.2026",
  platform: "Chrome, macOS",
  changes_summary: "Уточнили срок хранения обращений и порядок отзыва согласий.",
  ticket_id: "SUP-1042",
  support_reply:
    "Мы вернули доступ к кабинету. Если витрина всё ещё не открывается, пришлите скриншот ошибки.",
  processing_days: "10",
  reason_subscription: "зарегистрировались в Lakomio и получаете сервисные уведомления",
};

function fillSamples(html) {
  const filled = html.replace(/\{\{([a-z_]+)\}\}/g, (match, key) => {
    if (!(key in samples)) throw new Error(`No sample value for ${match}`);
    return samples[key];
  });
  if (/\{\{[a-z_]+\}\}/.test(filled)) {
    throw new Error(
      `Unreplaced placeholder in sample preview: ${filled.match(/\{\{[a-z_]+\}\}/)[0]}`
    );
  }
  return filled;
}

function escapeAttr(value) {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
}

function renderHtml(email) {
  const paragraphs = (email.paragraphs ?? [])
    .map(
      (p) =>
        `\n          <p class="text" style="margin:0 0 16px;font-family:${sans};font-size:16px;line-height:25px;color:${t.cocoa};">${p}</p>`
    )
    .join("");
  const greeting = email.greeting
    ? `\n          <p class="text" style="margin:0 0 14px;font-family:${sans};font-size:16px;line-height:25px;color:${t.cocoa};">${email.greeting}</p>`
    : "";
  const extras = [
    email.code ? codeBlock(email.code) : "",
    email.details ? detailsBlock(email.details) : "",
    email.offer ? offerBlock(email.offer) : "",
    email.notice ? noticeBlock(email.notice) : "",
    email.cta ? ctaBlock(email.cta) : "",
    email.secondary ? secondaryBlock(email.secondary) : "",
    email.footnote
      ? `\n          <p class="muted" style="margin:18px 0 0;font-family:${sans};font-size:13px;line-height:20px;color:${t.cocoa};">${email.footnote}</p>`
      : "",
  ].join("");

  return `<!doctype html>
<html lang="ru" dir="ltr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="x-apple-disable-message-reformatting">
  <meta name="color-scheme" content="light dark">
  <meta name="supported-color-schemes" content="light dark">
  <meta name="format-detection" content="telephone=no, address=no, email=no">
  <title>${email.subject}</title>
  <!-- Lakomio transactional email ${email.id}: ${email.name}. Double-brace placeholders are filled by the renderer. -->
  <style>
    body { margin: 0 !important; padding: 0 !important; width: 100% !important; -webkit-text-size-adjust: 100%; -ms-text-size-adjust: 100%; }
    table { border-collapse: collapse; }
    img { border: 0; outline: none; text-decoration: none; }
    a { text-decoration: none; }
    @media only screen and (max-width: 620px) {
      .outer { padding: 20px 10px !important; }
      .email-shell { width: 100% !important; }
      .header-pad { padding: 24px 24px !important; }
      .content-pad { padding: 30px 24px 28px !important; }
      .h1 { font-size: 25px !important; line-height: 32px !important; }
      .detail-label, .detail-value { display: block !important; width: 100% !important; text-align: left !important; }
      .detail-label { padding: 12px 0 2px !important; border-bottom: 0 !important; }
      .detail-value { padding: 0 0 12px !important; }
      .detail-wide-value { padding-top: 0 !important; }
      .btn a { display: block !important; width: auto !important; }
    }
    @media (prefers-color-scheme: dark) {
      .body-bg { background-color: #1A110E !important; }
      .page { background-color: #1A110E !important; }
      .card { background-color: #231813 !important; border-color: #3A2820 !important; }
      .header { background-color: #120C0A !important; }
      .accent { background-color: #C8894B !important; }
      .heading { color: #FFF4E4 !important; }
      .text { color: #F3E3D3 !important; }
      .muted, .footer, .footer p { color: #D4B8A6 !important; }
      .eyebrow { color: #E8A87C !important; }
      .panel { background-color: #2B1D17 !important; border-color: #4A3328 !important; }
      .detail-label { color: #D4B8A6 !important; }
      .divider { border-bottom-color: #3A2820 !important; }
      .link, .secondary a { color: #FFD9A8 !important; }
      .btn a { background-color: #B93A4B !important; color: #FFFFFF !important; }
      .footer-link { color: #FFD9A8 !important; }
      .notice-info { background-color: #2B1D17 !important; }
      .notice-warning { background-color: #3A2415 !important; }
      .notice-warning .notice-title, .notice-warning .notice-text { color: #FFD8B0 !important; }
      .notice-danger { background-color: #3A1C1C !important; }
      .notice-danger .notice-title, .notice-danger .notice-text { color: #FFC9C9 !important; }
      .notice-success { background-color: #1E3A2B !important; }
      .notice-success .notice-title, .notice-success .notice-text { color: #B7E4C7 !important; }
      .header-tagline { color: #C8894B !important; }
    }
  </style>
</head>
<body class="body-bg" style="margin:0;padding:0;background-color:${t.pageBg};font-family:${sans};">
  <div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;">${email.preheader}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="page" style="background-color:${t.pageBg};">
    <tr>
      <td align="center" class="outer" style="padding:36px 16px 28px;">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" class="email-shell" style="width:600px;max-width:600px;">
          <tr>
            <td class="header" style="padding:28px 40px;background-color:${t.espresso};border-radius:24px 24px 0 0;">
              <a href="{{site_url}}" style="display:inline-block;font-family:${serif};font-size:30px;line-height:32px;letter-spacing:0.01em;color:${t.vanilla};text-decoration:none;">Lakomio<span aria-hidden="true" style="display:inline-block;width:9px;height:9px;margin-left:5px;border-radius:50%;background-color:${t.cherry};vertical-align:middle;">&nbsp;</span></a>
              <div class="header-tagline" style="margin-top:6px;font-family:${sans};font-size:11px;line-height:16px;font-weight:600;letter-spacing:0.2em;text-transform:uppercase;color:${t.caramel};">лучшие десерты рядом</div>
            </td>
          </tr>
          <tr>
            <td class="accent" style="height:4px;background-color:${t.caramel};font-size:1px;line-height:1px;">&nbsp;</td>
          </tr>
          <tr>
            <td class="card content-pad" style="padding:40px 40px 36px;background-color:${t.card};border:1px solid ${t.border};border-top:0;border-radius:0 0 24px 24px;">
          <p class="eyebrow" style="margin:0 0 10px;font-family:${sans};font-size:12px;line-height:16px;font-weight:700;letter-spacing:0.16em;text-transform:uppercase;color:${t.deepCherry};">${email.eyebrow}</p>
          <h1 class="heading h1" style="margin:0 0 18px;font-family:${serif};font-size:30px;line-height:38px;font-weight:400;color:${t.espresso};">${email.heading}</h1>${greeting}${paragraphs}${extras}
            </td>
          </tr>
          <tr>
            <td class="footer" style="padding:24px 16px 0;text-align:center;font-family:${sans};font-size:12.5px;line-height:20px;color:${t.cocoa};">
              <p class="heading" style="margin:0 0 8px;font-family:${serif};font-size:16px;line-height:22px;color:${t.espresso};">Lakomio — лучшие десерты рядом</p>
              <p style="margin:0 0 8px;font-family:${sans};font-size:12.5px;line-height:19px;color:${t.cocoa};">Вы получили это письмо, потому что {{reason_subscription}}.</p>
              <p style="margin:0;font-family:${sans};font-size:12.5px;line-height:19px;color:${t.cocoa};">
                <a href="{{account_settings_url}}" class="footer-link" style="color:${t.deepCherry};text-decoration:underline;">Настройки уведомлений</a>
                <span aria-hidden="true"> · </span>
                <a href="{{personal_data_url}}" class="footer-link" style="color:${t.deepCherry};text-decoration:underline;">Политика обработки персональных данных</a>
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
`;
}

function renderText(email) {
  const lines = [];
  if (email.greeting) lines.push(email.greeting);
  for (const paragraph of email.paragraphs ?? []) lines.push(paragraph);
  if (email.code) lines.push(`Код для входа: ${email.code}`);
  if (email.details) {
    lines.push("");
    for (const row of email.details) lines.push(`${row.label}: ${row.value}`);
  }
  if (email.offer) {
    lines.push("");
    lines.push(`Цена: ${email.offer.price}`);
    lines.push(`Условия: ${email.offer.terms}`);
  }
  if (email.notice) {
    lines.push("");
    lines.push(`${email.notice.title}: ${email.notice.text}`);
  }
  if (email.cta) {
    lines.push("");
    lines.push(`${email.cta.label}: ${email.cta.href}`);
  }
  if (email.secondary) {
    lines.push(`${email.secondary.label}: ${email.secondary.href}`);
  }
  if (email.footnote) {
    lines.push("");
    lines.push(email.footnote);
  }
  lines.push("");
  lines.push("—");
  lines.push("Lakomio — лучшие десерты рядом");
  lines.push("{{site_url}}");
  lines.push("");
  lines.push("Вы получили это письмо, потому что {{reason_subscription}}.");
  lines.push(`Настройки уведомлений: {{account_settings_url}}`);
  lines.push(`Политика обработки персональных данных: {{personal_data_url}}`);
  return `${lines.join("\n")}\n`;
}

function renderPreview() {
  const cards = emails
    .map(
      (email) => `
      <section class="item" id="${email.id}">
        <header class="item-head">
          <div>
            <span class="tag">${email.id} · ${groups[email.group]}</span>
            <h2>${email.name}</h2>
            <p>${email.recipient} · файл: <code>${email.slug}.html</code></p>
          </div>
          <a class="open" href="./${email.slug}.html" target="_blank" rel="noopener">Открыть письмо</a>
        </header>
        <iframe srcdoc="${escapeAttr(fillSamples(renderHtml(email)))}" title="Письмо ${email.id}: ${email.name}" loading="lazy"></iframe>
      </section>`
    )
    .join("");

  return `<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Lakomio — превью писем</title>
  <style>
    :root { color-scheme: light dark; --bg:#F7EBDA; --card:#FFFFFF; --ink:#3A211B; --muted:#6A3F32; --border:#EADBC8; --accent:#852E42; }
    @media (prefers-color-scheme: dark) {
      :root { --bg:#1A110E; --card:#231813; --ink:#FFF4E4; --muted:#D4B8A6; --border:#3A2820; --accent:#FFD9A8; }
    }
    * { box-sizing: border-box; }
    body { margin:0; padding:32px 20px 64px; background:var(--bg); color:var(--ink); font:15px/1.5 -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif; }
    .wrap { max-width: 1360px; margin: 0 auto; }
    h1 { margin:0 0 8px; font:400 34px/1.2 Georgia, "Times New Roman", serif; }
    .lead { margin:0 0 28px; color:var(--muted); max-width: 70ch; }
    .grid { display:grid; grid-template-columns: repeat(auto-fill, minmax(620px, 1fr)); gap:24px; }
    .item { background:var(--card); border:1px solid var(--border); border-radius:20px; overflow:hidden; }
    .item-head { display:flex; align-items:flex-start; justify-content:space-between; gap:16px; padding:18px 22px; border-bottom:1px solid var(--border); }
    .tag { display:inline-block; margin-bottom:6px; color:var(--muted); font-size:12px; font-weight:700; letter-spacing:.1em; text-transform:uppercase; }
    h2 { margin:0 0 4px; font:600 18px/1.3 -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif; }
    .item-head p { margin:0; color:var(--muted); font-size:13px; }
    code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size:12px; }
    .open { flex:0 0 auto; color:var(--accent); font-weight:600; text-decoration:underline; }
    iframe { display:block; width:100%; height:920px; border:0; background:#F7EBDA; }
    @media (max-width: 700px) {
      .grid { grid-template-columns: 1fr; }
      .item-head { flex-direction:column; }
      iframe { height:1100px; }
    }
  </style>
</head>
<body>
  <div class="wrap">
    <h1>Lakomio — письма</h1>
    <p class="lead">Прототипы транзакционных писем в фирменной палитре Chocolate Atelier. В превью подставлены тестовые данные, а в файлах шаблонов остались переменные <code>{{...}}</code> — их подставляет серверный рендерер. Исходные тексты и матрица сценариев — в <code>docs/EMAIL_TEMPLATES.md</code>, задачи внедрения — в <code>docs/EMAIL_TASKS.md</code>.</p>
    <div class="grid">${cards}
    </div>
  </div>
</body>
</html>
`;
}

mkdirSync(outDir, { recursive: true });
for (const email of emails) {
  writeFileSync(join(outDir, `${email.slug}.html`), renderHtml(email));
  writeFileSync(join(outDir, `${email.slug}.txt`), renderText(email));
}
writeFileSync(join(outDir, "preview.html"), renderPreview());

const generatedDir = join(root, "src", "lib", "email");
mkdirSync(generatedDir, { recursive: true });
const generatedEntries = emails
  .map((email) => {
    const subject = JSON.stringify(email.subject);
    const html = JSON.stringify(renderHtml(email));
    return `  ${JSON.stringify(email.id)}: {\n    subject: ${subject},\n    html: ${html},\n  },`;
  })
  .join("\n");
const generatedPath = join(generatedDir, "templates.generated.ts");
writeFileSync(
  generatedPath,
  `// Generated by scripts/build-emails.mjs. Do not edit manually.\nexport const emailTemplates = {\n${generatedEntries}\n} as const;\nexport type EmailTemplateId = keyof typeof emailTemplates;\n`
);
try {
  execFileSync(join(root, "node_modules", ".bin", "prettier"), ["--write", generatedPath], {
    cwd: root,
    stdio: "ignore",
  });
} catch {
  console.warn("prettier not found; run formatting for templates.generated.ts");
}
writeFileSync(
  join(outDir, "templates.json"),
  JSON.stringify(
    emails.map(({ id, slug, group, recipient, name, subject }) => ({
      id,
      slug,
      group,
      recipient,
      name,
      subject,
    })),
    null,
    2
  ) + "\n"
);

console.log(`Built ${emails.length} emails into docs/emails/`);
console.log(`Groups: ${Object.values(groups).join("; ")}`);
