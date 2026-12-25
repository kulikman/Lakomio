import { stageLabels } from "@/domain/orders/status";
import type { WorkStatus } from "@/types/database";

const TONES: Record<WorkStatus, string> = {
  request_submitted: "bg-accent/20 text-foreground",
  clarification: "bg-secondary text-secondary-foreground",
  quoted: "bg-accent/30 text-foreground",
  confirmed: "bg-primary/10 text-primary",
  in_production: "bg-primary/10 text-primary",
  ready: "bg-success/15 text-success",
  completed: "bg-foreground text-background",
  declined: "bg-destructive/10 text-destructive",
  cancelled: "bg-destructive/10 text-destructive",
};

export function StageBadge({ stage }: { stage: WorkStatus }): React.ReactElement {
  return (
    <span className={`rounded-full px-3 py-1 text-xs font-bold ${TONES[stage]}`}>
      {stageLabels[stage] ?? stage}
    </span>
  );
}
