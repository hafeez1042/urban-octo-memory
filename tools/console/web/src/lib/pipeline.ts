import type { IRunStatus, IStage, IStageRun } from "../../../shared/types.ts";

export const STAGE_LABEL: Record<IStage, string> = {
  build: "Build",
  fix: "Fix",
  review: "Review",
  test: "Test",
};

/** The direction work moves in. A failed review or test goes back to Fix, and then forward again. */
const ORDER: IStage[] = ["build", "fix", "review", "test"];

export interface IStep {
  stage: IStage;
  status: IRunStatus | "waiting";
  count: number;
}

/** Where each stage stands now. A result no longer counts once an earlier stage has run again. */
export const pipelineOf = (runs: IStageRun[]): IStep[] =>
  ORDER.map((stage, rank): IStep => {
    const last = runs.findLastIndex((run) => run.stage === stage);
    const isOutdated = runs.slice(last + 1).some((run) => ORDER.indexOf(run.stage) < rank);
    const status = isOutdated ? "waiting" : (runs[last]?.status ?? "waiting");
    return { stage, status, count: runs.filter((run) => run.stage === stage).length };
  }).filter((step) => step.stage !== "fix" || step.count > 0);
