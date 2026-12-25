import { describe, expect, it } from "vitest";

import { Constants } from "@/types/database";

import { DIET_TAG_LABELS, dietTagLabel } from "./diet-tags";

describe("dietTagLabel", () => {
  it("имеет подпись для каждого значения enum", () => {
    for (const tag of Constants.public.Enums.diet_tag) {
      expect(DIET_TAG_LABELS[tag]?.length, `нет подписи для ${tag}`).toBeGreaterThan(0);
    }
  });

  it("не падает на неизвестном значении", () => {
    expect(dietTagLabel("keto")).toBe("keto");
  });

  it("подписывает метку на карточке одного изделия в среднем роде", () => {
    expect(dietTagLabel("vegan")).toBe("Веганское");
    expect(dietTagLabel("lenten")).toBe("Постное");
  });
});
