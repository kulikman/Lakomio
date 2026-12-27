import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { isAbsolute, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { auditInputs, evaluate, loadPlan, template } from "./lib/progress.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const git = (...args) =>
  execFileSync("git", args, {
    cwd: root,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
function contains(ancestor, commit) {
  try {
    git("merge-base", "--is-ancestor", ancestor, commit);
    return true;
  } catch {
    return false;
  }
}

function readReports(epics) {
  const dir = process.env.LAKOMIO_PROGRESS_DIR;
  const reports = {};
  if (!dir) return reports;
  if (!isAbsolute(dir) || !existsSync(dir))
    throw Error("Нужен существующий абсолютный каталог протоколов");
  const outside = (path) => relative(realpathSync(root), realpathSync(path)).startsWith(".." + sep);
  if (!outside(dir)) throw Error("Протоколы должны храниться вне репозитория");
  for (const { id } of epics) {
    const file = join(dir, id + ".json");
    if (!existsSync(file)) continue;
    if (!outside(file)) throw Error(id + " — протокол внутри репозитория");
    try {
      reports[id] = JSON.parse(readFileSync(file, "utf8"));
    } catch {
      throw Error(id + " — не удалось прочитать протокол");
    }
  }
  return reports;
}

function run(args) {
  const epics = loadPlan((name) => readFileSync(join(root, "docs", name), "utf8"));
  const [mode, id] = args;
  const target = epics.find((e) => e.id === id);
  if (
    args.length &&
    (args.length !== 2 || !target || !["--template", "--audit", "--accept"].includes(mode))
  )
    throw Error("pnpm progress [--template E01 | --audit E01 | --accept E01]");
  const context = {
    sha: git("rev-parse", "HEAD"),
    base: git("rev-parse", "--verify", "refs/remotes/origin/main"),
    clean: git("status", "--porcelain") === "",
    contains,
  };
  if (mode === "--template") {
    console.log(JSON.stringify(template(target, context), null, 2));
    return;
  }
  const reports = readReports(epics);
  const rows = evaluate(epics, reports, context);
  if (mode === "--audit") {
    const row = rows.find((r) => r.epic === target);
    const blockers = row.issues.filter((issue) => issue !== "повторный аудит");
    if (row.historical || blockers.length)
      throw Error(id + " — аудит заблокирован. " + (blockers.join(", ") || "историческая версия"));
    console.log("Повторный аудит " + id + " · " + context.sha);
    for (const task of target.tasks) {
      console.log(task.id + " · " + task.requirement);
      console.log([...task.scenarios, ...task.cases].join(" / "));
    }
    console.log(
      "Сверить изменения с ТЗ, заново пройти оба исхода, проверить регрессии, доступы и план отката."
    );
    console.log("reaudit.inputs = " + auditInputs(reports[id]));
    return;
  }
  if (mode === "--accept") {
    const row = rows.find((r) => r.epic === target);
    if (!row.current)
      throw Error(
        id + " — приёмка заблокирована. " + (row.issues.join(", ") || "историческая версия")
      );
    console.log(
      id +
        " — протокол полон для " +
        context.sha +
        ". Доверие к статусам и правила слияния проверяет контроллер."
    );
    return;
  }
  const done = rows.filter((r) => r.accepted);
  console.log(
    "Принято эпиков " +
      done.length +
      "/" +
      rows.length +
      ", задач " +
      done.flatMap((r) => r.epic.tasks).length +
      "/" +
      epics.flatMap((e) => e.tasks).length
  );
  if (!process.env.LAKOMIO_PROGRESS_DIR)
    console.log("Закрытые протоколы не подключены. Показаны только этапы из Git.");
  const next = rows.find((r) => !r.accepted);
  for (const row of rows) {
    const { epic, accepted } = row;
    const counts = new Map();
    for (const t of epic.tasks) counts.set(t.stage, (counts.get(t.stage) ?? 0) + 1);
    const status = accepted
      ? "принято"
      : Array.from(counts, ([name, n]) => name + " " + n).join(", ");
    console.log((row === next ? "→ " : "  ") + epic.id + " · " + status + " · " + epic.title);
  }
  if (next) {
    console.log("Открыто — " + next.issues.join(", "));
    for (const t of next.epic.tasks)
      console.log(t.id + " · " + t.stage + " · " + t.scenarios.join(" / "));
  }
}
try {
  run(process.argv.slice(2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
