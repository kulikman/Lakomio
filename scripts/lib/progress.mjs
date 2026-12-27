import { createHash } from "node:crypto";

// Approved v3 baseline. Changes require an explicit revision alongside the spec.
const counts = [4, 6, 4, 7, 4, 7, 4, 12, 7, 6, 7, 7, 5];
const range = (n) => Array.from({ length: n }, (_, i) => i + 1);
const number = (i) => String(i).padStart(2, "0");
const series = (prefix, n) => range(n).map((i) => prefix + number(i));
const mobile = (id) => range(5).map((n) => id + "." + n);
const gates = [
  "quality",
  "dependency-audit",
  "build",
  "database",
  "secrets-scan",
  "codeql",
  "smoke-site",
  "smoke-buyer",
  "smoke-workshop",
  "smoke-admin",
  "staging",
  "rollback",
  "review",
];

function ensure(ok, message) {
  if (!ok) throw new Error(message);
}

function exact(expected, actual, label) {
  const offset = expected.findIndex((id, i) => id !== actual[i]);
  if (offset >= 0 || expected.length !== actual.length) {
    const i = offset < 0 ? expected.length : offset;
    throw new Error(
      label +
        " — ожидалось " +
        (expected[i] ?? "окончание") +
        ", получено " +
        (actual[i] ?? "пропуск")
    );
  }
}

export function loadPlan(read) {
  const cases = new Map();
  function index(file, ids, pattern) {
    const rows = [...read(file).matchAll(pattern)];
    exact(
      ids,
      rows.map((row) => row[1]),
      file
    );
    for (const [line, id] of rows) cases.set(id, line);
  }
  index("PILOT_SPEC.md", series("T-", 26), /^\| (T-\d+) \| .+$/gm);
  index("tz/PRODUCT_SPEC.md", series("F", 12), /^\| (F\d+) \| .+$/gm);
  index("tz/03-business-crm.md", series("CRM-", 12), /^\| (CRM-\d+) \| .+$/gm);
  index("tz/03-plans-loyalty.md", series("L-", 12), /^\| (L-\d+) \| .+$/gm);
  index("tz/MOBILE_RELEASE.md", series("M", 25).flatMap(mobile), /^\| (M\d+\.\d+) \| .+$/gm);
  const program = read("tz/PRODUCT_SPEC.md").split("## 2.")[1]?.split("## 3.")[0];
  ensure(program?.includes("P01–P06"), "Пропущены условия P01–P06");
  for (const id of series("P", 6)) cases.set(id, program);

  const delivery = read("tz/DELIVERY.md");
  const epics = [...delivery.matchAll(/^## (E\d+)\. (.+)$/gm)].map(([, id, title]) => ({
    id,
    title,
    tasks: [],
    cases: [],
  }));
  exact(
    series("E", counts.length),
    epics.map((e) => e.id),
    "Эпики"
  );
  let current;
  for (const line of delivery.split("\n")) {
    if (line.startsWith("## ")) current = epics.find((e) => line.startsWith("## " + e.id + ". "));
    if (!line.startsWith("- **E")) continue;
    const match = /^- \*\*(E\d+\.\d+)\*\* (.+)$/.exec(line);
    ensure(
      current && match?.[1].startsWith(current.id + "."),
      "Неверное расположение задачи " + line.slice(0, 14)
    );
    current.tasks.push({ id: match[1], requirement: match[2] });
  }
  const rows = read("tz/CONTROL.md")
    .split("\n")
    .filter((line) => line.startsWith("| E"))
    .map((line) =>
      line
        .split("|")
        .slice(1, -1)
        .map((s) => s.trim())
    );
  const expected = counts.flatMap((n, i) => range(n).map((j) => "E" + number(i + 1) + "." + j));
  exact(
    expected,
    epics.flatMap((e) => e.tasks.map((t) => t.id)),
    "Реестр"
  );
  exact(
    expected,
    rows.map((r) => r[0]),
    "Контроль"
  );
  let cursor = 0;
  for (const epic of epics) {
    for (const task of epic.tasks) {
      const row = rows[cursor++];
      const [id, stage, positive, negative, links] = row;
      ensure(
        row.length === 5 && ["очередь", "работа", "проверка", "блок"].includes(stage),
        id + " — неверный этап"
      );
      ensure(
        positive.length > 5 && negative.length > 5 && positive !== negative,
        id + " — нужны два сценария"
      );
      task.stage = stage;
      task.cases =
        links === "—"
          ? []
          : links.split(/\s+/).flatMap((key) => (/^M\d\d$/.test(key) ? mobile(key) : [key]));
      epic.cases.push(...task.cases);
      task.scenarios = [positive, negative];
    }
    const requirements = epic.tasks.map(({ stage, ...rest }) => rest);
    epic.scope = createHash("sha256")
      .update(JSON.stringify([epic.title, requirements, epic.cases.map((id) => cases.get(id))]))
      .digest("hex");
  }
  exact(
    [...cases.keys()].sort(),
    epics.flatMap((e) => e.cases).sort(),
    "Сверка дополнительных проверок"
  );
  return epics;
}

export function template(epic, { sha, base }) {
  const ids = [
    ...gates,
    ...epic.tasks.flatMap((t) => [t.id + ":positive", t.id + ":negative", ...t.cases]),
  ];
  return {
    epic: epic.id,
    sha,
    base,
    scope: epic.scope,
    location: "beget-ru",
    open: null,
    checks: ids.map((id) => ({ id, exit: null, proof: "" })),
    reaudit: { exit: null, proof: "", inputs: "" },
  };
}

const validProof = (proof) =>
  typeof proof === "string" && /^[a-zA-Z0-9][a-zA-Z0-9._-]{2,99}$/.test(proof);

// Identifies the exact evidence reviewed. Only the trusted controller can attest its origin.
export function auditInputs({ epic, sha, base, scope, location, open, checks }) {
  const evidence = checks.map((row) => [row?.id, row?.exit, row?.proof]);
  return createHash("sha256")
    .update(JSON.stringify([epic, sha, base, scope, location, open, evidence]))
    .digest("hex");
}

export function inspect(epic, report, context) {
  const expected = template(epic, context);
  const issues = [];
  for (const key of ["epic", "location", "scope", "sha", "base"])
    if (report?.[key] !== expected[key]) issues.push(key);
  if (context.sha === context.base) issues.push("нет изменений относительно main");
  if (!context.clean) issues.push("грязное рабочее дерево");
  if (!context.contains(context.base, context.sha)) issues.push("устаревшая база");
  if (report?.open !== 0) issues.push("открытые дефекты или замечания");
  const checks = Array.isArray(report?.checks) ? report.checks : [];
  const required = new Set(expected.checks.map((c) => c.id));
  for (const row of checks) {
    if (!required.delete(row?.id)) issues.push("повтор или неизвестная проверка");
    else if (row.exit !== 0 || !validProof(row.proof)) issues.push(row.id);
  }
  const audit = report?.reaudit;
  if (
    audit?.exit !== 0 ||
    !validProof(audit.proof) ||
    checks.some((row) => row?.proof === audit.proof) ||
    !Array.isArray(report.checks) ||
    audit.inputs !== auditInputs(report)
  )
    issues.push("повторный аудит");
  return [...issues, ...required];
}

// A previously merged candidate proves history only. It cannot authorize a new merge.
export function evaluate(epics, reports, context) {
  let previousMerged = true;
  let previousSha;
  return epics.map((epic) => {
    const report = reports[epic.id];
    const validCommit = (value) => typeof value === "string" && /^[0-9a-f]{40}$/.test(value);
    const merged =
      validCommit(report?.sha) &&
      validCommit(report.base) &&
      context.contains(report.sha, context.base) &&
      report.sha !== report.base;
    const historical = merged && (report.sha !== context.sha || report.base !== context.base);
    const issues = report
      ? inspect(
          epic,
          report,
          historical ? { ...context, sha: report.sha, base: report.base, clean: true } : context
        )
      : ["нет протокола"];
    if (
      !previousMerged ||
      (previousSha && (!validCommit(report?.base) || !context.contains(previousSha, report.base)))
    )
      issues.push("предыдущий эпик");
    for (const task of epic.tasks)
      if (task.stage !== "проверка") issues.push(task.id + " " + task.stage);
    const accepted = issues.length === 0;
    previousMerged = accepted && merged;
    previousSha = report?.sha;
    return { epic, accepted, historical, current: accepted && !historical, issues };
  });
}
