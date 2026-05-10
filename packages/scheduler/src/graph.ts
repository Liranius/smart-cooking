import type { StepId } from "@smart-cooking/shared-types";
import type { StepWithRecipe } from "./types.js";
import { SchedulerError } from "./errors.js";

export interface StepNode {
  stepId: StepId;
  recipeId: string;
  durationSec: number;
  needsAttention: boolean;
}

export interface DepGraph {
  nodes: Map<StepId, StepNode>;
  successors: Map<StepId, StepId[]>;   // stepId → dependent steps
  predecessors: Map<StepId, StepId[]>; // stepId → dependency steps
}

/** Build the global dependency graph from all steps across all recipes. */
export function buildDepGraph(steps: StepWithRecipe[]): DepGraph {
  const nodes = new Map<StepId, StepNode>();
  const successors = new Map<StepId, StepId[]>();
  const predecessors = new Map<StepId, StepId[]>();

  for (const swr of steps) {
    const s = swr.step;
    nodes.set(s.id, {
      stepId: s.id,
      recipeId: swr.recipeId,
      durationSec: s.durationSec,
      needsAttention: s.needsAttention,
    });
    successors.set(s.id, []);
    predecessors.set(s.id, []);
  }

  for (const swr of steps) {
    for (const depId of swr.step.dependsOn) {
      successors.get(depId)!.push(swr.step.id);
      predecessors.get(swr.step.id)!.push(depId);
    }
  }

  return { nodes, successors, predecessors };
}

/** DFS three-color cycle detection. Returns the cycle path if found. */
export function detectCycle(graph: DepGraph): StepId[] | null {
  const WHITE = 0, GRAY = 1, BLACK = 2;
  const color = new Map<StepId, number>();
  const parent = new Map<StepId, StepId>();

  for (const stepId of graph.nodes.keys()) {
    color.set(stepId, WHITE);
  }

  function dfs(u: StepId): StepId[] | null {
    color.set(u, GRAY);
    for (const v of graph.successors.get(u) ?? []) {
      if (color.get(v) === GRAY) {
        // Found a back edge u→v, reconstruct the cycle
        const cycle: StepId[] = [v, u];
        let cur = u;
        while (cur !== v) {
          cur = parent.get(cur)!;
          cycle.push(cur);
        }
        cycle.reverse();
        return cycle;
      }
      if (color.get(v) === WHITE) {
        parent.set(v, u);
        const result = dfs(v);
        if (result) return result;
      }
    }
    color.set(u, BLACK);
    return null;
  }

  for (const stepId of graph.nodes.keys()) {
    if (color.get(stepId) === WHITE) {
      const cycle = dfs(stepId);
      if (cycle) return cycle;
    }
  }

  return null;
}

/** Topological sort (Kahn's algorithm). Returns sorted step IDs. */
export function topologicalSort(graph: DepGraph): StepId[] {
  const inDegree = new Map<StepId, number>();
  for (const stepId of graph.nodes.keys()) {
    inDegree.set(stepId, graph.predecessors.get(stepId)!.length);
  }

  const queue: StepId[] = [];
  for (const [stepId, deg] of inDegree) {
    if (deg === 0) queue.push(stepId);
  }

  const sorted: StepId[] = [];
  while (queue.length > 0) {
    const u = queue.shift()!;
    sorted.push(u);
    for (const v of graph.successors.get(u) ?? []) {
      const newDeg = inDegree.get(v)! - 1;
      inDegree.set(v, newDeg);
      if (newDeg === 0) queue.push(v);
    }
  }

  return sorted;
}

/**
 * Compute critical path priority (longest path to sink).
 * Higher priority = should schedule earlier.
 * Returns Map<StepId, priority> where priority = longest path from this step to any sink.
 */
export function computeCriticalPath(graph: DepGraph): Map<StepId, number> {
  const sorted = topologicalSort(graph);

  if (sorted.length !== graph.nodes.size) {
    throw new SchedulerError("CYCLE_DETECTED", "Cannot compute critical path: graph contains a cycle");
  }

  const longestPath = new Map<StepId, number>();

  // Process in reverse topological order
  for (let i = sorted.length - 1; i >= 0; i--) {
    const stepId = sorted[i];
    const node = graph.nodes.get(stepId)!;
    let maxSuccessorPath = 0;
    for (const succ of graph.successors.get(stepId) ?? []) {
      maxSuccessorPath = Math.max(maxSuccessorPath, longestPath.get(succ) ?? 0);
    }
    longestPath.set(stepId, node.durationSec + maxSuccessorPath);
  }

  return longestPath;
}
