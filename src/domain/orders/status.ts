import type { WorkStatus } from "@/types/database";

/** Shared order-status dictionary and transition map for every surface. */
export type Stage = WorkStatus;
export const reschedulableStages: readonly WorkStatus[] = ["confirmed", "in_production", "ready"];

export const stageLabels: Record<Stage, string> = {
  request_submitted: "Новый запрос",
  clarification: "Уточнение",
  quoted: "Цена предложена",
  confirmed: "Подтверждён",
  in_production: "В работе",
  ready: "К выдаче",
  completed: "Выдан",
  declined: "Отклонён",
  cancelled: "Отменён",
};

export const nextSteps: Record<Stage, Stage[]> = {
  request_submitted: ["clarification", "quoted", "declined"],
  clarification: ["quoted", "declined"],
  quoted: ["confirmed", "clarification", "declined"],
  confirmed: ["in_production", "cancelled"],
  in_production: ["ready", "cancelled"],
  ready: ["completed", "cancelled"],
  completed: [],
  declined: [],
  cancelled: [],
};
