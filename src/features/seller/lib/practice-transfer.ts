import { z } from "zod";
import {
  modeDraft,
  priceDraft,
  progressDraft,
  receiptDraft,
  recipeDraft,
  taxDraft,
} from "./practice-schema";
import { orderDraft } from "./practice-order";

export const practiceSections = {
  tax: taxDraft,
  receipt: receiptDraft,
  changes: orderDraft,
  step: progressDraft,
  "own-mode": modeDraft,
  "own.recipe": recipeDraft,
  "own.price": priceDraft,
  "sample-price": priceDraft,
  "lesson-price": priceDraft,
};
export const recipeSections = { recipe: recipeDraft, price: priceDraft };
const practiceData = z
  .object({
    tax: taxDraft.optional(),
    receipt: receiptDraft.optional(),
    changes: orderDraft.optional(),
    step: progressDraft.optional(),
    "own-mode": modeDraft.optional(),
    "own.recipe": recipeDraft.optional(),
    "own.price": priceDraft.optional(),
    "sample-price": priceDraft.optional(),
    "lesson-price": priceDraft.optional(),
  })
  .strict();
const recipeData = z.object({ recipe: recipeDraft, price: priceDraft.optional() }).strict();
const archive = z.discriminatedUnion("kind", [
  z
    .object({
      format: z.literal("lakomio-first-order"),
      version: z.literal(1),
      kind: z.literal("practice"),
      data: practiceData,
    })
    .strict(),
  z
    .object({
      format: z.literal("lakomio-first-order"),
      version: z.literal(1),
      kind: z.literal("recipe"),
      data: recipeData,
    })
    .strict(),
]);
export type PracticeArchive = z.output<typeof archive>;
export const transferLimit = 200000;

export function decodePracticeArchive(text: string) {
  if (text.length > transferLimit) throw new Error("Слишком большой файл черновика.");
  try {
    return archive.parse(JSON.parse(text));
  } catch {
    throw new Error("Не удалось прочитать черновик Lakomio. Проверьте файл и его версию.");
  }
}

export function recipeArchiveData(data: PracticeArchive) {
  if (data.kind !== "recipe")
    throw new Error(
      "Этот файл содержит весь практикум. Загрузите его на странице «Мой первый заказ»."
    );
  return data.data;
}

export function practiceArchiveData(data: PracticeArchive) {
  return data.kind === "practice"
    ? data.data
    : {
        "own.recipe": data.data.recipe,
        "own.price": data.data.price,
        "own-mode": true,
        step: "pricing",
      };
}
