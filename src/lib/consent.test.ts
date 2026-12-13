import { describe, expect, it } from "vitest";

import { CURRENT_LEGAL_VERSION, missingConsents } from "./consent";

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
