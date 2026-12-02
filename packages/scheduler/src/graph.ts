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
  /** Composite key `${recipeId}::${stepId}` → node */
  nodes: Map<string, StepNode>;
  /** Composite key → dependent composite keys */
  successors: Map<string, string[]>;
  /** Composite key → dependency composite keys */
  predecessors: Map<string, string[]>;
}

function makeKey(recipeId: string, stepId: StepId): string {
  return `${recipeId}::${stepId}`;
}

/** Build the global dependency graph from all steps across all recipes. */
export function buildDepGraph(steps: StepWithRecipe[]): DepGraph {
  const nodes = new Map<string, StepNode>();
  const successors = new Map<string, string[]>();
  const predecessors = new Map<string, string[]>();

  for (const swr of steps) {
    const key = makeKey(swr.recipeId, swr.step.id);
    nodes.set(key, {
      stepId: swr.step.id,
      recipeId: swr.recipeId,
      durationSec: swr.step.durationSec,
      needsAttention: swr.step.needsAttention,
    });
    successors.set(key, []);
    predecessors.set(key, []);
  }

  for (const swr of steps) {
    const stepKey = makeKey(swr.recipeId, swr.step.id);
    for (const dep of swr.step.dependsOn) {
      const depKey = makeKey(swr.recipeId, dep.stepId);
      if (successors.has(depKey)) {
        successors.get(depKey)!.push(stepKey);
      }
      if (predecessors.has(stepKey)) {
        predecessors.get(stepKey)!.push(depKey);
      }
    }
  }

  return { nodes, successors, predecessors };
}

/** DFS three-color cycle detection. Returns the cycle path if found. */
export function detectCycle(graph: DepGraph): string[] | null {
  const WHITE = 0,
    GRAY = 1,
    BLACK = 2;
  const color = new Map<string, number>();
  const parent = new Map<string, string>();

  for (const stepId of graph.nodes.keys()) {
    color.set(stepId, WHITE);
  }

  function dfs(u: string): string[] | null {
    color.set(u, GRAY);
    for (const v of graph.successors.get(u) ?? []) {
      if (color.get(v) === GRAY) {
        const cycle: string[] = [v, u];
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

/** Topological sort (Kahn's algorithm). Returns sorted composite keys. */
export function topologicalSort(graph: DepGraph): string[] {
  const inDegree = new Map<string, number>();
  for (const stepId of graph.nodes.keys()) {
    inDegree.set(stepId, graph.predecessors.get(stepId)!.length);
  }

  const queue: string[] = [];
  for (const [stepId, deg] of inDegree) {
    if (deg === 0) queue.push(stepId);
  }

  const sorted: string[] = [];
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
 * Returns Map<compositeKey, priority> where priority = longest duration from this step to any sink.
 */
export function computeCriticalPath(graph: DepGraph): Map<string, number> {
  const sorted = topologicalSort(graph);

  if (sorted.length !== graph.nodes.size) {
    throw new SchedulerError(
      "CYCLE_DETECTED",
      "Cannot compute critical path: graph contains a cycle",
    );
  }

  const longestPath = new Map<string, number>();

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

/** Return set of composite keys "predKey→succKey" for tight edges */
export function getTightEdges(steps: StepWithRecipe[]): Set<string> {
  const edges = new Set<string>();
  for (const swr of steps) {
    const succKey = makeKey(swr.recipeId, swr.step.id);
    for (const dep of swr.step.dependsOn) {
      if (dep.tight) {
        const predKey = makeKey(swr.recipeId, dep.stepId);
        edges.add(`${predKey}→${succKey}`);
      }
    }
  }
  return edges;
}
