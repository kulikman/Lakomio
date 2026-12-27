import { z } from "zod";

export const taxStatus = z.enum(["none", "npd", "ip_npd", "ip_other", "ip_unknown", "other"], {
  error: "Выберите, как вы сейчас работаете.",
});
export const guideSchema = z.object({
  tax_status: taxStatus,
  step: z.enum([
    "intro",
    "later",
    "check",
    "clarify",
    "choose",
    "fns",
    "bank",
    "wait_fns",
    "wait_bank",
  ]),
});
export type TaxGuide = z.infer<typeof guideSchema>;
export const taxLinks = {
  terms: "https://npd.nalog.ru/",
  fns: "https://npd.nalog.ru/app/",
  account: "https://lknpd.nalog.ru/",
  status: "https://npd.nalog.ru/check-status/",
  bank: "https://www.tbank.ru/cards/debit-cards/tinkoff-black/selfemployed/",
  card: "https://www.tbank.ru/cards/debit-cards/",
  tariff: "https://www.tbank.ru/cards/debit-cards/tinkoff-black/tariffs/",
  receipt: "https://www.nalog.gov.ru/rn40/news/tax_doc_news/16645245/",
  marking:
    "https://markirovka.ru/knowledge/tovarnye-gruppy/sladosti-i-konditerskie-izdeliya/nuzhno-li-markirovat-tort-kotoryy-sdelan-na-zakaz-sladosti-i-konditerskie-izdeliya",
} as const;
