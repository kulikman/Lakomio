import { describe, expect, it } from "vitest";

import { returnPath, CURRENT_LEGAL_VERSION, missingConsents } from "./consent";

const accepted = (type: string, version: string) => ({
  consent_type: type,
  document_version: version,
});

describe("missingConsents", () => {
  it("требует оба документа, когда не принято ничего", () => {
    expect(missingConsents([])).toEqual(["terms", "personal_data"]);
  });

  it("ничего не требует, когда принято всё текущей версии", () => {
    const all = [
      accepted("terms", CURRENT_LEGAL_VERSION),
      accepted("personal_data", CURRENT_LEGAL_VERSION),
    ];

    expect(missingConsents(all)).toEqual([]);
  });

  it("требует заново, когда версия документа устарела", () => {
    const outdated = [accepted("terms", "2020-01-01"), accepted("personal_data", "2020-01-01")];

    expect(missingConsents(outdated)).toEqual(["terms", "personal_data"]);
  });

  it("возвращает только недостающий тип", () => {
    expect(missingConsents([accepted("terms", CURRENT_LEGAL_VERSION)])).toEqual(["personal_data"]);
  });

  it("не падает на лишних типах из базы", () => {
    const extra = [
      accepted("marketing", CURRENT_LEGAL_VERSION),
      accepted("terms", CURRENT_LEGAL_VERSION),
      accepted("personal_data", CURRENT_LEGAL_VERSION),
    ];

    expect(missingConsents(extra)).toEqual([]);
  });
});

it("разрешает возврат только в кабинет покупателя, кабинет кондитера и на витрину", () => {
  expect(returnPath("/seller/cabinet")).toBe("/seller/cabinet");
  expect(returnPath("/catalog/shop-1")).toBe("/catalog/shop-1");
  for (const path of [
    "/account",
    "/account/requests",
    "/account/notifications",
    "/account/settings",
    "/account/consents",
    "/account/requests/00000000-0000-4000-8000-000000000001",
    "/seller/cabinet?tab=orders&order=00000000-0000-4000-8000-000000000001",
    "/admin",
  ])
    expect(returnPath(path)).toBe(path);
  for (const bad of [
    null,
    ["/seller/cabinet"],
    "//other.site",
    "/admin/users",
    "/seller/cabinet?tab=orders&order=invalid",
    "/seller/cabinet?tab=orders&order=00000000-0000-4000-8000-000000000001&to=/admin",
    "/account/",
    "/account/unknown",
    "/account/requests/not-a-uuid",
    "/account/requests/00000000-0000-4000-8000-000000000001/extra",
    "/account/requests/00000000-0000-4000-8000-000000000001?to=/admin",
    "/catalog/../admin",
    "/catalog/xxx?to=/admin",
    "/catalog/---",
    "/catalog/" + "a".repeat(61),
  ])
    expect(returnPath(bad)).toBe("/catalog");
});
