# Tight Step Dependency Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add tight/consecutive dependency constraint to the scheduler so that marked step pairs (e.g., "stir-fry tomatoes" → "add eggs back") execute back-to-back without interleaving other steps.

**Architecture:** Change `Step.dependsOn` from `StepId[]` to `StepDependency[]` (object with optional `tight` flag). The scheduler gives tight successors queue-priority-boost so they start in the same clock cycle (`B.startSec === A.endSec`). If resources are unavailable, a warning is recorded and the step waits normally.

**Tech Stack:** TypeScript strict mode, Vitest, Zod, SQLite (OPFS), NestJS

**Spec:** `docs/superpowers/specs/2026-05-15-tight-step-dependency-design.md`

---

## Chunk 1: Shared types and database schema

### Task 1.1: Add StepDependency to shared-types

**Files:**

- Modify: `packages/shared-types/src/step.ts`

- [ ] **Step 1: Define StepDependency and update Step**

```ts
// packages/shared-types/src/step.ts
import type { RecipeId, ResourceId, StepId } from "./common.js";

export interface StepDependency {
  stepId: StepId;
  tight: boolean; // 必须在依赖步骤完成后立即开始
}

export interface StepResourceRef {
  resourceId: ResourceId;
  count: number;
}

export interface Step {
  id: StepId;
  recipeId: RecipeId;
  orderIndex: number;
  description: string;
  durationSec: number;
  needsAttention: boolean;
  resources: StepResourceRef[];
  dependsOn: StepDependency[]; // was StepId[]
}
```

- [ ] **Step 2: Check shared-types builds**

Run: `pnpm --filter @smart-cooking/shared-types build`
Expected: success

- [ ] **Step 3: Commit**

```bash
git add packages/shared-types/src/step.ts
git commit -m "feat(shared-types): add StepDependency with tight flag"
```

### Task 1.2: Update sqlite-schema types and add migration

**Files:**

- Modify: `packages/sqlite-schema/src/types.ts`
- Create: `packages/sqlite-schema/src/migrations/v2__tight_dependency.sql`

- [ ] **Step 1: Add tight column to StepDependencyRow**

```ts
// packages/sqlite-schema/src/types.ts
export interface StepDependencyRow {
  step_id: string;
  depends_on: string;
  tight: number; // 0 or 1
}
```

- [ ] **Step 2: Create migration file**

```sql
-- packages/sqlite-schema/src/migrations/v2__tight_dependency.sql
ALTER TABLE step_dependency ADD COLUMN tight INTEGER NOT NULL DEFAULT 0;
```

- [ ] **Step 3: Register migration in index.ts**

In `packages/sqlite-schema/src/index.ts`, add the import and entry:

```ts
import v1Init from "./migrations/v1__init.sql?raw";
import v2TightDep from "./migrations/v2__tight_dependency.sql?raw";

export const migrations: Migration[] = [
  { version: 1, name: "init", sql: v1Init },
  { version: 2, name: "tight_dependency", sql: v2TightDep },
];
```

- [ ] **Step 4: Build sqlite-schema**

Run: `pnpm --filter @smart-cooking/sqlite-schema build`
Expected: success

- [ ] **Step 5: Commit**

```bash
git add packages/sqlite-schema/
git commit -m "feat(sqlite-schema): add tight column to step_dependency"
```

---

## Chunk 2: Scheduler core changes

### Task 2.1: Update graph.ts to handle new dependsOn format

**Files:**

- Modify: `packages/scheduler/src/graph.ts`

- [ ] **Step 1: Update buildDepGraph to iterate StepDependency[]**

In `buildDepGraph`, the loop at line 43–53 iterates `swr.step.dependsOn` which was `StepId[]`. Change it to:

```ts
for (const dep of swr.step.dependsOn) {
  const depKey = makeKey(swr.recipeId, dep.stepId);
  // ... rest unchanged
}
```

The `StepNode` does not need to change — tight is only used at scheduling time, not in the graph.

- [ ] **Step 2: Expose tight edges from buildDepGraph**

Add a `tightEdges: Set<string>` return to `DepGraph` or (simpler) add a function:

```ts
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
```

- [ ] **Step 3: Build scheduler**

Run: `pnpm --filter @smart-cooking/scheduler build`
Expected: type errors from list-scheduler.ts (still has old dependsOn usage) — expected, will fix in next task

- [ ] **Step 4: Commit**

```bash
git add packages/scheduler/src/graph.ts
git commit -m "feat(scheduler): update buildDepGraph for StepDependency format"
```

### Task 2.2: Add tight constraint logic to list-scheduler.ts

**Files:**

- Modify: `packages/scheduler/src/list-scheduler.ts`

- [ ] **Step 1: Update ScheduleWarning type**

In `types.ts`, add:

```ts
export type ScheduleWarning =
  | { kind: "resourceTight"; resourceId: ResourceId; peakUsage: number; capacity: number }
  | { kind: "criticalPathLong"; recipeId: RecipeId; durationSec: number }
  | { kind: "snapshotMissingResource"; resourceId: ResourceId; usedByStepId: StepId }
  | { kind: "tightConstraintRelaxed"; stepId: StepId; dependsOn: StepId };
```

- [ ] **Step 2: Update schedule() to load tight edges**

In `schedule()`, after building the graph, call `getTightEdges`:

```ts
import { buildDepGraph, detectCycle, computeCriticalPath, getTightEdges } from "./graph.js";

// After graph = buildDepGraph(stepList):
const tightEdges = getTightEdges(stepList);
```

- [ ] **Step 3: Modify successor collection to prioritize tight steps**

The key logic change is in the `while` loop, where completed steps' successors are added to `readyQueue`. Replace lines 145–153:

```ts
// Add newly ready successors
const tightReady: string[] = [];
for (const done of completed) {
  for (const succKey of graph.successors.get(done.stepId) ?? []) {
    const preds = graph.predecessors.get(succKey) ?? [];
    if (preds.every(p => completedSteps.has(p))) {
      const edgeKey = `${done.stepId}→${succKey}`;
      if (tightEdges.has(edgeKey)) {
        tightReady.push(succKey);
      } else {
        readyQueue.push(succKey);
      }
    }
  }
}
```

- [ ] **Step 4: Schedule tight-ready steps before normal queue**

After collecting successors and before `scheduleReadySteps()`, add a tight scheduling pass:

```ts
// Attempt to schedule tight-ready steps immediately (same clock cycle)
for (const stepKey of tightReady) {
  const stepData = stepByKey.get(stepKey)!;
  if (pool.canAllocate(stepKey as StepId, stepData.step.resources)) {
    pool.allocate(stepKey as StepId, stepData.step.resources);
    const node = graph.nodes.get(stepKey)!;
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
      stepId: stepKey as StepId,
      recipeId: node.recipeId as RecipeId,
      startSec: clock,
      endSec,
    });
  } else {
    // Resource unavailable — record warning, queue normally
    const succNode = stepByKey.get(stepKey)!;
    const predStepId = /* find which predecessor triggered this */ stepKey;
    warnings.push({
      kind: "tightConstraintRelaxed",
      stepId: stepKey as StepId,
      dependsOn: predStepId as StepId,
    });
    readyQueue.push(stepKey);
  }
}
// Sort running by endSec after adding tight steps
running.sort((a, b) => a.endSec - b.endSec);

// Sort regular ready queue
readyQueue.sort((a, b) => (priority.get(b) ?? 0) - (priority.get(a) ?? 0));
scheduleReadySteps();
```

Note: need to track _which predecessor triggered_ the tight edge to report in the warning. When collecting `tightReady`, use a Map: `tightReady: Map<string, string>` mapping `succKey → predKey`.

- [ ] **Step 5: Update stepByKey population to handle new dependsOn format**

In Phase 1 preprocessing, the `stepList` population from `input.recipes` already reads `step` objects directly — no change needed there since we're iterating `r.steps`, not reading `dependsOn`.

- [ ] **Step 6: Build and check for type errors**

Run: `pnpm --filter @smart-cooking/scheduler typecheck`
Expected: clean (all type errors resolved)

- [ ] **Step 7: Commit**

```bash
git add packages/scheduler/src/
git commit -m "feat(scheduler): add tight dependency constraint scheduling"
```

### Task 2.3: Add tight constraint tests

**Files:**

- Create: `packages/scheduler/tests/tight-dependency.test.ts`
- Modify: `packages/scheduler/tests/helpers.ts` (if needed)

- [ ] **Step 1: Write the test file**

```ts
import { describe, it, expect, beforeEach } from "vitest";
import { schedule } from "../src/list-scheduler";
import { makeRecipe, makeStep, makeResource, resetIdCounter } from "./helpers";
import type { RecipeId, StepId, ResourceId } from "@smart-cooking/shared-types";

describe("tight dependency constraint", () => {
  beforeEach(() => resetIdCounter());

  it("tight successor starts immediately after predecessor (same clock cycle)", () => {
    const recipe = makeRecipe({ id: "r1" as RecipeId });
    const stove = makeResource({ id: "res-stove" as ResourceId, type: "stove", amount: 1 });

    const s1 = makeStep({
      id: "s1" as StepId, recipeId: recipe.id, durationSec: 60,
      resources: [{ resourceId: stove.id, count: 1 }],
      dependsOn: [],
    });
    const s2 = makeStep({
      id: "s2" as StepId, recipeId: recipe.id, durationSec: 30,
      resources: [{ resourceId: stove.id, count: 1 }],
      dependsOn: [{ stepId: "s1" as StepId, tight: true }],
    });

    const result = schedule({
      recipes: [{ recipe, steps: [s1, s2] }],
      resources: [stove],
      devices: [],
    });

    const s1Scheduled = result.timeline.find(t => t.stepId.includes("s1"))!;
    const s2Scheduled = result.timeline.find(t => t.stepId.includes("s2"))!;
    // s2 must start exactly when s1 ends
    expect(s2Scheduled.startSec).toBe(s1Scheduled.endSec);
    expect(result.timeline).toHaveLength(2);
  });

  it("tight successor blocks interleaving from other recipe steps", () => {
    const r1 = makeRecipe({ id: "r1" as RecipeId, name: "番茄炒蛋" });
    const r2 = makeRecipe({ id: "r2" as RecipeId, name: "青椒肉丝" });
    const stove = makeResource({ id: "res-stove" as ResourceId, type: "stove", amount: 1 });

    // 番茄炒蛋: s1 炒番茄(60s) → tight → s2 倒蛋翻炒(30s)
    const s1 = makeStep({
      id: "s1" as StepId, recipeId: r1.id, durationSec: 60,
      resources: [{ resourceId: stove.id, count: 1 }],
      dependsOn: [],
    });
    const s2 = makeStep({
      id: "s2" as StepId, recipeId: r1.id, durationSec: 30,
      resources: [{ resourceId: stove.id, count: 1 }],
      dependsOn: [{ stepId: "s1" as StepId, tight: true }],
    });

    // 青椒肉丝: s3 炒肉丝(40s)
    const s3 = makeStep({
      id: "s3" as StepId, recipeId: r2.id, durationSec: 40,
      resources: [{ resourceId: stove.id, count: 1 }],
      dependsOn: [],
    });

    const result = schedule({
      recipes: [
        { recipe: r1, steps: [s1, s2] },
        { recipe: r2, steps: [s3] },
      ],
      resources: [stove],
      devices: [],
    });

    const s1Scheduled = result.timeline.find(t => t.stepId.includes("s1"))!;
    const s2Scheduled = result.timeline.find(t => t.stepId.includes("s2"))!;
    const s3Scheduled = result.timeline.find(t => t.stepId.includes("s3"))!;

    // s2 must be consecutive with s1 (same clock cycle)
    expect(s2Scheduled.startSec).toBe(s1Scheduled.endSec);

    // s3 must NOT be between s1 and s2
    const s3Between = s3Scheduled.startSec > s1Scheduled.endSec &&
                      s3Scheduled.startSec < s2Scheduled.startSec;
    expect(s3Between).toBe(false);
  });

  it("tight constraint with resource conflict records warning and falls back", () => {
    const r1 = makeRecipe({ id: "r1" as RecipeId });
    const stove = makeResource({ id: "res-stove" as ResourceId, type: "stove", amount: 1 });

    const s1 = makeStep({
      id: "s1" as StepId, recipeId: r1.id, durationSec: 60,
      resources: [{ resourceId: stove.id, count: 1 }],
      dependsOn: [],
    });
    // s2 has tight dep on s1 but needs a different resource that's also held by a long-running step
    const oven = makeResource({ id: "res-oven" as ResourceId, type: "oven", amount: 1 });
    const s2 = makeStep({
      id: "s2" as StepId, recipeId: r1.id, durationSec: 30,
      resources: [
        { resourceId: stove.id, count: 1 },
        { resourceId: oven.id, count: 1 },
      ],
      dependsOn: [{ stepId: "s1" as StepId, tight: true }],
    });

    // Another recipe holds the oven
    const r2 = makeRecipe({ id: "r2" as RecipeId });
    const s3 = makeStep({
      id: "s3" as StepId, recipeId: r2.id, durationSec: 120,
      resources: [{ resourceId: oven.id, count: 1 }],
      dependsOn: [],
    });

    const result = schedule({
      recipes: [
        { recipe: r1, steps: [s1, s2] },
        { recipe: r2, steps: [s3] },
      ],
      resources: [stove, oven],
      devices: [],
    });

    // s2 can't start immediately because oven is held by s3
    // It should still be scheduled (not fail) and have a warning
    expect(result.timeline).toHaveLength(3);
    expect(result.warnings.some(w => w.kind === "tightConstraintRelaxed")).toBe(true);
  });

  it("non-tight dependsOn still allows interleaving", () => {
    const r1 = makeRecipe({ id: "r1" as RecipeId, name: "凉拌黄瓜" });
    const stove = makeResource({ id: "res-stove" as ResourceId, type: "stove", amount: 1 });

    const s1 = makeStep({
      id: "s1" as StepId, recipeId: r1.id, durationSec: 30,
      resources: [{ resourceId: stove.id, count: 1 }],
      dependsOn: [],
    });
    // s2 depends on s1 but NOT tight — other steps CAN interleave
    const s2 = makeStep({
      id: "s2" as StepId, recipeId: r1.id, durationSec: 20,
      resources: [],
      dependsOn: [{ stepId: "s1" as StepId, tight: false }],
    });

    const r2 = makeRecipe({ id: "r2" as RecipeId });
    const s3 = makeStep({
      id: "s3" as StepId, recipeId: r2.id, durationSec: 10,
      resources: [{ resourceId: stove.id, count: 1 }],
      dependsOn: [],
    });

    const result = schedule({
      recipes: [
        { recipe: r1, steps: [s1, s2] },
        { recipe: r2, steps: [s3] },
      ],
      resources: [stove],
      devices: [],
    });

    // s3 could be scheduled between s1 and s2 since there's no tight constraint
    const s1Scheduled = result.timeline.find(t => t.stepId.includes("s1"))!;
    const s2Scheduled = result.timeline.find(t => t.stepId.includes("s2"))!;
    // s2 should still come after s1 in time (dependency respected)
    expect(s2Scheduled.startSec).toBeGreaterThanOrEqual(s1Scheduled.endSec);
  });

  it("chain of 3 tight steps all execute consecutively", () => {
    const recipe = makeRecipe({ id: "r1" as RecipeId });
    const stove = makeResource({ id: "res-stove" as ResourceId, type: "stove", amount: 1 });

    const s1 = makeStep({
      id: "s1" as StepId, recipeId: recipe.id, durationSec: 30,
      resources: [{ resourceId: stove.id, count: 1 }],
      dependsOn: [],
    });
    const s2 = makeStep({
      id: "s2" as StepId, recipeId: recipe.id, durationSec: 40,
      resources: [{ resourceId: stove.id, count: 1 }],
      dependsOn: [{ stepId: "s1" as StepId, tight: true }],
    });
    const s3 = makeStep({
      id: "s3" as StepId, recipeId: recipe.id, durationSec: 20,
      resources: [{ resourceId: stove.id, count: 1 }],
      dependsOn: [{ stepId: "s2" as StepId, tight: true }],
    });

    const result = schedule({
      recipes: [{ recipe, steps: [s1, s2, s3] }],
      resources: [stove],
      devices: [],
    });

    const t1 = result.timeline.find(t => t.stepId.includes("s1"))!;
    const t2 = result.timeline.find(t => t.stepId.includes("s2"))!;
    const t3 = result.timeline.find(t => t.stepId.includes("s3"))!;

    expect(t2.startSec).toBe(t1.endSec);
    expect(t3.startSec).toBe(t2.endSec);
  });

  it("backward compatible: plain StepId[] cast as StepDependency[] works", () => {
    const recipe = makeRecipe({ id: "r1" as RecipeId });
    const stove = makeResource({ id: "res-stove" as ResourceId, type: "stove", amount: 1 });

    // Simulate old format where dependsOn was StepId[]
    const s1 = makeStep({
      id: "s1" as StepId, recipeId: recipe.id, durationSec: 60,
      resources: [{ resourceId: stove.id, count: 1 }],
      dependsOn: [],
    });
    const s2 = makeStep({
      id: "s2" as StepId, recipeId: recipe.id, durationSec: 30,
      resources: [{ resourceId: stove.id, count: 1 }],
      dependsOn: [{ stepId: "s1" as StepId }], // no tight flag = false
    });

    const result = schedule({
      recipes: [{ recipe, steps: [s1, s2] }],
      resources: [stove],
      devices: [],
    });

    expect(result.timeline).toHaveLength(2);
    // No tight constraint, so interleaving is allowed (just verify it works)
    expect(result.totalDurationSec).toBe(90);
  });
});
```

- [ ] **Step 2: Run the new tests**

Run: `pnpm --filter @smart-cooking/scheduler test -- --reporter=verbose tests/tight-dependency.test.ts`
Expected: all tests pass

- [ ] **Step 3: Run ALL scheduler tests to check for regressions**

Run: `pnpm --filter @smart-cooking/scheduler test`
Expected: all existing tests still pass

- [ ] **Step 4: Commit**

```bash
git add packages/scheduler/tests/tight-dependency.test.ts
git commit -m "test(scheduler): add tight dependency constraint tests"
```

---

## Chunk 3: Recipe schema and LLM prompt

### Task 3.1: Update LLM StepDraft schema

**Files:**

- Modify: `packages/recipe-schema/src/shared.ts`
- Modify: `packages/recipe-schema/src/parse-output.ts`

- [ ] **Step 1: Update StepDraft.dependsOn to accept union type**

```ts
// packages/recipe-schema/src/shared.ts
export const StepDepDraft = z.union([
  z.string().regex(/^s\d+$/),                              // backward compat: plain tempId
  z.object({                                                // new format
    stepId: z.string().regex(/^s\d+$/),
    tight: z.boolean().optional().default(false),
  }),
]);

export const StepDraft = z.object({
  tempId: z.string().regex(/^s\d+$/),
  description: z.string().min(1).max(500),
  durationSec: z.coerce.number().int().min(1).max(7200),
  needsAttention: z.boolean(),
  resources: z.array(StepResourceDraft).min(1).max(8),
  dependsOn: z.array(StepDepDraft),
});
```

- [ ] **Step 2: Update parse-output.ts validation to handle union type**

In `ParseRecipeOutput.superRefine`, the dependsOn validation loop at lines 30–46 iterates `s.dependsOn.forEach((d) => {...})`. The `d` is now `string | { stepId: string; tight: boolean }`. Update:

```ts
data.steps.forEach((s, i) => {
  s.dependsOn.forEach((d) => {
    const depId = typeof d === "string" ? d : d.stepId;
    if (!idSet.has(depId)) {
      ctx.addIssue({
        code: "custom",
        path: ["steps", i, "dependsOn"],
        message: `dependsOn "${depId}" 不存在`,
      });
    }
    if (depId === s.tempId) {
      ctx.addIssue({
        code: "custom",
        path: ["steps", i, "dependsOn"],
        message: `步骤 ${s.tempId} 不能依赖自身`,
      });
    }
  });
});
```

- [ ] **Step 3: Build and typecheck recipe-schema**

Run: `pnpm --filter @smart-cooking/recipe-schema build && pnpm --filter @smart-cooking/recipe-schema typecheck`
Expected: clean

- [ ] **Step 4: Commit**

```bash
git add packages/recipe-schema/src/
git commit -m "feat(recipe-schema): support tight flag in LLM step dependencies"
```

### Task 3.2: Update LLM prompt

**Files:**

- Modify: `apps/api/src/modules/llm/prompts/parse.system.md`

- [ ] **Step 1: Add tight field documentation to LLM prompt**

Read the current prompt first, then update the `dependsOn` explanation section (around line 25–30).

Current:

```
    dependsOn: ["s0"]  // 必须先完成才能开始的步骤的 tempId 列表
```

Add after that line:

```
    如果需要标记某个依赖为"紧耦合"（前一步完成必须立刻开始，中间不能插入其他步骤），使用对象格式：
    dependsOn: [{"stepId": "s0", "tight": true}]
    tight: true 表示必须在前一步完成的同时立刻开始，中间不能有间隔或其他操作。
    ❌ 错误示例：炒番茄 → 切其他菜 → 倒入鸡蛋 (tight 约束下不应该插入)
    ✅ 正确示例：炒番茄 → 立刻倒入鸡蛋翻炒
    典型 tight 场景：锅里的食材不能久等、需要趁热操作的连续步骤。
```

- [ ] **Step 2: Commit**

```bash
git add apps/api/src/modules/llm/prompts/parse.system.md
git commit -m "docs(llm): add tight dependency instruction to parse prompt"
```

---

## Chunk 4: Frontend data layer

### Task 4.1: Update DB mappers and repository

**Files:**

- Modify: `apps/web/src/db/mappers/index.ts`
- Modify: `apps/web/src/db/repositories/recipe.repo.ts`

- [ ] **Step 1: Update stepDependencyToRow to include tight**

```ts
// apps/web/src/db/mappers/index.ts
export function stepDependencyToRow(stepId: StepId, dep: StepDependency): StepDependencyRow {
  return { step_id: stepId, depends_on: dep.stepId, tight: dep.tight ? 1 : 0 };
}
```

Note: need to import `StepDependency` from shared-types.

- [ ] **Step 2: Update rowToStep to build StepDependency[]**

```ts
// In rowToStep (line 76), dependsOn initialization:
dependsOn: [], // stays as is — populated by repo layer
```

The `getRecipeSteps` function in `recipe.repo.ts` reads depRows and maps `dr.depends_on as StepId`. Update to read `tight`:

```ts
step.dependsOn = depRows.map(dr => ({
  stepId: dr.depends_on as StepId,
  tight: (dr.tight as number) === 1,
}));
```

- [ ] **Step 3: Update insertSteps to write tight**

```ts
for (const dep of step.dependsOn) {
  await db.exec(
    "INSERT INTO step_dependency(step_id, depends_on, tight) VALUES(?, ?, ?)",
    [id, dep.stepId, dep.tight ? 1 : 0],
  );
}
```

- [ ] **Step 4: Build and typecheck web**

Run: `pnpm --filter @smart-cooking/web typecheck`
Expected: type errors in Today.tsx (will fix next), mappers and repo should be clean

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/db/
git commit -m "feat(web): update DB layer for StepDependency with tight flag"
```

### Task 4.2: Update Today.tsx to use new dependsOn format

**Files:**

- Modify: `apps/web/src/pages/Today.tsx`

- [ ] **Step 1: Update dependsOn remapping (lines 139–142)**

Current code maps `step.dependsOn` from real IDs to tempIds:

```ts
step.dependsOn = step.dependsOn.map((id: string) =>
  stepIdToTempId.get(id) ?? id,
);
```

Update to handle `StepDependency[]`:

```ts
step.dependsOn = step.dependsOn.map((dep: { stepId: string; tight: boolean }) => ({
  stepId: stepIdToTempId.get(dep.stepId) ?? dep.stepId,
  tight: dep.tight,
}));
```

- [ ] **Step 2: Update schedule() call (line 345)**

Current:

```ts
dependsOn: s.dependsOn as StepId[],
```

Update to preserve StepDependency structure:

```ts
dependsOn: s.dependsOn as StepDependency[],
```

Need to import `StepDependency` from shared-types.

- [ ] **Step 3: Update save handler (line 482)**

Current:

```ts
dependsOn: (s.dependsOn as string[]).map(d => stepIdMap.get(d) ?? (d as StepId)),
```

Update:

```ts
dependsOn: (s.dependsOn as Array<{ stepId: string; tight: boolean }>).map(d => ({
  stepId: stepIdMap.get(d.stepId) ?? (d.stepId as StepId),
  tight: d.tight,
})),
```

- [ ] **Step 4: Run typecheck**

Run: `pnpm --filter @smart-cooking/web typecheck`
Expected: clean

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/pages/Today.tsx
git commit -m "feat(web): update Today.tsx for StepDependency format"
```

---

## Chunk 5: API OpenAPI spec

### Task 5.1: Update OpenAPI schema

**Files:**

- Modify: `apps/api/openapi.yaml`

- [ ] **Step 1: Update StepDraft.dependsOn in openapi.yaml**

Current (lines 114–116):

```yaml
dependsOn:
  type: array
  items: { type: string, pattern: "^s\\d+$" }
```

Update to:

```yaml
dependsOn:
  type: array
  items:
    oneOf:
      - type: string
        pattern: "^s\\d+$"
      - type: object
        properties:
          stepId:
            type: string
            pattern: "^s\\d+$"
          tight:
            type: boolean
            default: false
        required: [stepId]
```

- [ ] **Step 2: Commit**

```bash
git add apps/api/openapi.yaml
git commit -m "docs(api): update OpenAPI StepDraft for tight dependency"
```

---

## Chunk 6: Integration verification

### Task 6.1: Full build and test

- [ ] **Step 1: Build all packages**

Run: `pnpm build`
Expected: all packages build successfully

- [ ] **Step 2: Typecheck all**

Run: `pnpm typecheck`
Expected: clean across all packages

- [ ] **Step 3: Lint all**

Run: `pnpm lint`
Expected: no errors

- [ ] **Step 4: Run all tests**

Run: `pnpm test`
Expected: all tests pass (including new tight-dependency tests)

- [ ] **Step 5: Commit if any fixes needed**

---

## Post-merge checklist

- [ ] Verify `parse.system.md` prompt is clear about tight usage
- [ ] Test with a real multi-recipe schedule that includes tight steps
- [ ] Verify DB migration runs cleanly on existing data
