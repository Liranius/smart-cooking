import type {
  ResourceId,
  StepId,
  RecipeId,
  ScheduledStep,
  SessionId,
} from "@smart-cooking/shared-types";
import type { ScheduleInput, ScheduleOutput, ScheduleWarning } from "./types.js";
import { SchedulerError } from "./errors.js";
import { buildDepGraph, detectCycle, computeCriticalPath, getTightEdges } from "./graph.js";
import { ResourcePool } from "./resource-pool.js";
import { validateResources } from "./validators.js";

// Web Crypto is available in both supported runtimes.
declare const crypto: { randomUUID(): string };

interface RunningStep {
  stepId: StepId;
  recipeId: RecipeId;
  startSec: number;
  endSec: number;
}

function makeKey(recipeId: string, stepId: StepId): string {
  return `${recipeId}::${stepId}`;
}

/**
 * Main scheduling function implementing List Scheduling + Critical Path Priority.
 *
 * 5 phases:
 * 1. Preprocessing: build DAG from all steps across all recipes
 * 2. Cycle detection: DFS three-color
 * 3. Resource validation: check single-step resource feasibility
 * 4. Critical path: compute priority for each step
 * 5. List Scheduling: greedy event-driven loop
 */
export function schedule(input: ScheduleInput): ScheduleOutput {
  const startSec = input.startSec ?? 0;

  // ── Phase 1: Preprocessing ──
  const stepList: { recipeId: RecipeId; step: (typeof input.recipes)[0]["steps"][0] }[] = [];
  const stepByKey = new Map<
    string,
    { recipeId: RecipeId; step: (typeof input.recipes)[0]["steps"][0] }
  >();
  for (const r of input.recipes) {
    for (const s of r.steps) {
      // A repeated resource in a single step consumes its combined count.
      const counts = new Map<ResourceId, number>();
      for (const { resourceId, count } of s.resources)
        counts.set(resourceId, (counts.get(resourceId) ?? 0) + count);
      const step = {
        ...s,
        resources: Array.from(counts, ([resourceId, count]) => ({ resourceId, count })),
      };
      const entry = { recipeId: r.recipe.id, step };
      stepList.push(entry);
      stepByKey.set(makeKey(r.recipe.id, s.id), entry);
    }
  }

  const graph = buildDepGraph(stepList);
  const tightEdges = getTightEdges(stepList);

  // ── Phase 2: Cycle detection ──
  const cycle = detectCycle(graph);
  if (cycle) {
    throw new SchedulerError(
      "CYCLE_DETECTED",
      `Dependency cycle detected involving steps: ${cycle.join(" → ")}`,
      { cycle },
    );
  }

  // ── Phase 3: Resource validation ──
  const pool = new ResourcePool(input.resources, input.devices);
  const validation = validateResources(stepList, pool);
  const warnings: ScheduleWarning[] = [...validation.warnings];

  // ── Phase 4: Critical path ──
  const priority = computeCriticalPath(graph);

  // ── Phase 5: List Scheduling ──
  const timeline: ScheduledStep[] = [];
  const completedSteps = new Set<string>();
  const inDegree = new Map<string, number>();
  const PLACEHOLDER_SESSION = "placeholder" as SessionId;

  for (const [id, preds] of graph.predecessors) {
    inDegree.set(id, preds.length);
  }

  // Initialize ready queue
  const readyQueue: string[] = [];
  for (const [id, deg] of inDegree) {
    if (deg === 0) readyQueue.push(id);
  }
  // Sort by priority descending
  readyQueue.sort((a, b) => (priority.get(b) ?? 0) - (priority.get(a) ?? 0));

  const running: RunningStep[] = [];
  let clock = startSec;

  function scheduleReadySteps(): void {
    const stillReady: string[] = [];

    for (const stepKey of readyQueue) {
      const node = graph.nodes.get(stepKey)!;
      const stepData = stepByKey.get(stepKey)!;

      if (pool.canAllocate(stepKey as StepId, stepData.step.resources)) {
        pool.allocate(stepKey as StepId, stepData.step.resources);
        const endSec = clock + node.durationSec;
        running.push({
          stepId: stepKey as StepId,
          recipeId: node.recipeId as RecipeId,
          startSec: clock,
          endSec,
        });

        timeline.push({
          id: crypto.randomUUID(),
          sessionId: PLACEHOLDER_SESSION,
          stepId: node.stepId,
          recipeId: node.recipeId as RecipeId,
          startSec: clock,
          endSec,
        });

        // Sort running by endSec ascending
        running.sort((a, b) => a.endSec - b.endSec);
      } else {
        stillReady.push(stepKey);
      }
    }

    readyQueue.length = 0;
    readyQueue.push(...stillReady);
  }

  scheduleReadySteps();

  while (readyQueue.length > 0 || running.length > 0) {
    // Deadlock check
    if (readyQueue.length > 0 && running.length === 0) {
      throw new SchedulerError(
        "DEADLOCK",
        `Cannot schedule remaining steps due to resource constraints: ${readyQueue.join(", ")}`,
        { stuckSteps: [...readyQueue] },
      );
    }

    if (running.length === 0) break;

    // Advance clock to the earliest completion time
    clock = running[0].endSec;

    // Release completed steps
    const completed: RunningStep[] = [];
    while (running.length > 0 && running[0].endSec <= clock) {
      const done = running.shift()!;
      pool.release(done.stepId);
      completedSteps.add(done.stepId);
      completed.push(done);
    }

    // Collect newly ready successors, separating tight from normal
    const tightReady = new Map<string, string>(); // succKey → predStepId (for warning)
    for (const done of completed) {
      for (const succKey of graph.successors.get(done.stepId) ?? []) {
        const preds = graph.predecessors.get(succKey) ?? [];
        if (preds.every((p) => completedSteps.has(p))) {
          const edgeKey = `${done.stepId}→${succKey}`;
          if (tightEdges.has(edgeKey)) {
            tightReady.set(succKey, done.stepId);
          } else {
            readyQueue.push(succKey);
          }
        }
      }
    }

    // Schedule tight steps immediately (same clock cycle, before any other ready steps)
    for (const [stepKey, predStepId] of tightReady) {
      const node = graph.nodes.get(stepKey)!;
      const stepData = stepByKey.get(stepKey)!;

      if (pool.canAllocate(stepKey as StepId, stepData.step.resources)) {
        pool.allocate(stepKey as StepId, stepData.step.resources);
        const endSec = clock + node.durationSec;
        running.push({
          stepId: stepKey as StepId,
          recipeId: node.recipeId as RecipeId,
          startSec: clock,
          endSec,
        });

        timeline.push({
          id: crypto.randomUUID(),
          sessionId: PLACEHOLDER_SESSION,
          stepId: node.stepId,
          recipeId: node.recipeId as RecipeId,
          startSec: clock,
          endSec,
        });
      } else {
        // Resource unavailable — record warning, queue normally
        warnings.push({
          kind: "tightConstraintRelaxed",
          stepId: node.stepId,
          dependsOn: graph.nodes.get(predStepId)!.stepId,
        });
        readyQueue.push(stepKey);
      }
    }
    // Sort running by endSec after adding tight steps
    running.sort((a, b) => a.endSec - b.endSec);

    // Sort ready queue by priority descending
    readyQueue.sort((a, b) => (priority.get(b) ?? 0) - (priority.get(a) ?? 0));

    // Schedule as many ready steps as possible
    scheduleReadySteps();
  }

  const totalDurationSec =
    timeline.length > 0 ? Math.max(...timeline.map((s) => s.endSec)) - startSec : 0;

  return {
    totalDurationSec,
    timeline,
    warnings,
  };
}
