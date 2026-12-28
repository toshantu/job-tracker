import type { InterviewStage } from "@/lib/api";
import type { StageKind } from "../stage-mark";

// Which mark a stage gets. "Pending" covers two cases that are worth telling apart: booked, and no date yet.
export function stageKind(stage: InterviewStage): StageKind {
  return stage.outcome === "Pending" && stage.scheduledAt !== null ? "Booked" : stage.outcome;
}
