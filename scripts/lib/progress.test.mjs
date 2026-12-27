import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { loadPlan, template, inspect, evaluate, auditInputs } from "./progress.mjs";

const sha = "a".repeat(40);
const base = "b".repeat(40);
const read = (name) => readFileSync(new URL("../../docs/" + name, import.meta.url), "utf8");
const context = { sha, base, clean: true, contains: () => true };
const plan = () => loadPlan(read);
function ready() {
  const epics = plan();
  for (const epic of epics) for (const task of epic.tasks) task.stage = "проверка";
  return epics;
}
function passed(epic) {
  const report = template(epic, context);
  report.open = 0;
  for (const row of report.checks) {
    row.exit = 0;
    row.proof = "run-123";
  }
  report.reaudit = { exit: 0, proof: "review-456", inputs: auditInputs(report) };
  return report;
}

describe("Реестр ТЗ 3.0", () => {
  it("охватывает каждый сценарий и каждую задачу", () => {
    const epics = plan();
    expect(epics).toHaveLength(13);
    expect(epics.flatMap((e) => e.tasks)).toHaveLength(80);
    expect(epics.flatMap((e) => e.cases).filter((id) => id.startsWith("M"))).toHaveLength(125);
  });
  it.each([
    ["tz/DELIVERY.md", "E01.1", "E01.2"],
    ["tz/DELIVERY.md", "## E03.", "## E14."],
    ["tz/CONTROL.md", "| E01.2 |", "| E01.1 |"],
    ["tz/CONTROL.md", "| E13.5 |", "| E13.6 |"],
    ["tz/CONTROL.md", "T-14", "T-99"],
    ["tz/CONTROL.md", "M24", "M25"],
    ["tz/MOBILE_RELEASE.md", "| M25.5 |", "| M25.6 |"],
    ["tz/PRODUCT_SPEC.md", "| F01 |", "| F02 |"],
    ["tz/03-business-crm.md", "| CRM-10 |", "| CRM-11 |"],
    ["tz/03-plans-loyalty.md", "| L-03 |", "| L-01 |"],
    ["PILOT_SPEC.md", "| T-05 |", "| T-06 |"],
  ])("ловит потерю или подмену %s %s", (file, from, to) => {
    expect(() =>
      loadPlan((name) => (name === file ? read(name).replace(from, to) : read(name)))
    ).toThrow();
  });
});

describe("Приёмка эпика", () => {
  it("пустая форма не даёт допуска, полная проходит", () => {
    const epic = plan()[0];
    const draft = template(epic, context);
    expect(inspect(epic, draft, context).length).toBeGreaterThan(0);
    expect(inspect(epic, passed(epic), context)).toEqual([]);
  });
  it.each([
    (r) => {
      r.sha = base;
    },
    (r) => {
      r.base = sha;
    },
    (r) => {
      r.location = "other-ru";
    },
    (r) => {
      r.scope = "old";
    },
    (r) => {
      r.open = 1;
    },
    (r) => {
      r.checks.pop();
    },
    (r) => {
      r.checks.push(r.checks[0]);
    },
    (r) => {
      r.checks[0].exit = 1;
    },
    (r) => {
      r.checks[0].proof = "";
    },
    (r) => {
      r.checks.find((c) => c.id === "E01.1:negative").exit = null;
    },
  ])("блокирует неполный или устаревший результат %#", (mutate) => {
    const epic = plan()[0];
    const report = passed(epic);
    mutate(report);
    expect(inspect(epic, report, context)).not.toEqual([]);
  });
  it("нужны чистая версия и актуальная база", () => {
    const epic = plan()[0];
    for (const change of [{ clean: false }, { contains: () => false }])
      expect(inspect(epic, passed(epic), { ...context, ...change })).not.toEqual([]);
  });
});

describe("Порядок эпиков", () => {
  it("отсутствие протокола предыдущего эпика блокирует следующий", () => {
    const [one, two] = ready();
    const result = evaluate([one, two], { E02: passed(two) }, context);
    expect(result[0].accepted).toBe(false);
    expect(result[1].issues).toContain("предыдущий эпик");
  });
  it("учитывает принятый коммит из main, но не как свежую приёмку", () => {
    const [one, two] = ready();
    const old = passed(one);
    old.sha = "d".repeat(40);
    old.base = "e".repeat(40);
    old.reaudit.inputs = auditInputs(old);
    const reports = { E01: old, E02: passed(two) };
    const result = evaluate([one, two], reports, context);
    expect(result.map((r) => r.accepted)).toEqual([true, true]);
    expect(result[0].current).toBe(false);
    const other = evaluate([one, two], reports, {
      ...context,
      contains: (a, b) => a === base && b === sha,
    });
    expect(other[1].accepted).toBe(false);
  });
  it("повторное открытие или изменение требования снимает допуск", () => {
    const [one] = ready();
    const reports = { E01: passed(one) };
    expect(evaluate([one], reports, context)[0].accepted).toBe(true);
    one.tasks[0].stage = "блок";
    expect(evaluate([one], reports, context)[0].accepted).toBe(false);
    const [changed] = loadPlan((name) =>
      read(name).replace("единый разбор page", "другой разбор page")
    );
    expect(evaluate([changed], reports, context)[0].accepted).toBe(false);
  });
});

it("после fast-forward хранит историю и не выдаёт новый допуск на main", () => {
  const [one] = ready();
  const result = evaluate([one], { E01: passed(one) }, { ...context, base: sha });
  expect(result[0].accepted).toBe(true);
  expect(result[0].current).toBe(false);
  expect(inspect(one, passed(one), { ...context, sha, base: sha })).toContain(
    "нет изменений относительно main"
  );
});

it("запрещает ручную отметку о приёмке", () => {
  expect(() =>
    loadPlan((name) =>
      name === "tz/CONTROL.md"
        ? read(name).replace(/\| E01\.1 \| [^|]+ \|/, "| E01.1 | принято |")
        : read(name)
    )
  ).toThrow();
});

describe("Повторный аудит", () => {
  it("оставляет пустое место для отдельного заключения во всех эпиках", () => {
    for (const epic of plan()) {
      expect(template(epic, context).reaudit).toEqual({ exit: null, proof: "", inputs: "" });
      const report = passed(epic);
      expect(inspect(epic, report, context)).toEqual([]);
      delete report.reaudit;
      expect(inspect(epic, report, context)).toContain("повторный аудит");
    }
  });
  it.each([
    "отказ",
    "повторное доказательство",
    "изменение результата",
    "другая версия",
    "старые требования",
  ])("отклоняет результат — %s", (reason) => {
    const epic = plan()[0];
    const report = passed(epic);
    if (reason === "отказ") report.reaudit.exit = 1;
    if (reason === "повторное доказательство") report.reaudit.proof = report.checks[0].proof;
    if (reason === "изменение результата") report.checks[0].proof = "run-789";
    if (reason === "другая версия") report.sha = "f".repeat(40);
    if (reason === "старые требования") report.scope = "old";
    expect(inspect(epic, report, context)).toContain("повторный аудит");
  });
});
