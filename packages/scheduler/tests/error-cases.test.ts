import { describe, it, expect, beforeEach } from "vitest";
import { schedule } from "../src/list-scheduler";
import { SchedulerError } from "../src/errors";
import { makeRecipe, makeStep, makeResource, resetIdCounter } from "./helpers";
import type { RecipeId, StepId, ResourceId } from "@smart-cooking/shared-types";

describe("error cases", () => {
  beforeEach(() => resetIdCounter());

  it("cycle detection: direct 2-step cycle", () => {
    const recipe = makeRecipe({ id: "r1" as RecipeId, name: "循环菜谱" });
    const res = makeResource({
      id: "res-r" as ResourceId,
      type: "other",
      amount: 1,
      name: "任意资源",
    });

    const s1 = makeStep({
      id: "s1" as StepId,
      recipeId: recipe.id,
      durationSec: 60,
      resources: [{ resourceId: res.id, count: 1 }],
      dependsOn: [{ stepId: "s2" as StepId, tight: false }],
    });
    const s2 = makeStep({
      id: "s2" as StepId,
      recipeId: recipe.id,
      durationSec: 60,
      resources: [{ resourceId: res.id, count: 1 }],
      dependsOn: [{ stepId: "s1" as StepId, tight: false }],
    });

    expect(() =>
      schedule({
        recipes: [{ recipe, steps: [s1, s2] }],
        resources: [res],
        devices: [],
      }),
    ).toThrow(SchedulerError);

    try {
      schedule({
        recipes: [{ recipe, steps: [s1, s2] }],
        resources: [res],
        devices: [],
      });
    } catch (e) {
      expect(e).toBeInstanceOf(SchedulerError);
      expect((e as SchedulerError).code).toBe("CYCLE_DETECTED");
    }
  });

  it("deadlock: step needs more than available capacity with nothing running", () => {
    const recipe = makeRecipe({ id: "r1" as RecipeId, name: "死锁菜谱" });
    const stove = makeResource({
      id: "res-stove" as ResourceId,
      type: "stove",
      amount: 1,
      name: "灶头",
    });

    // s1 needs 2 stoves but capacity=1 → caught by phase 3 STEP_RESOURCE_EXCEEDS_CAPACITY
    // (more informative than generic DEADLOCK; DEADLOCK in phase 5 is a safety net)
    const s1 = makeStep({
      id: "s1" as StepId,
      recipeId: recipe.id,
      durationSec: 60,
      resources: [{ resourceId: stove.id, count: 2 }],
      dependsOn: [],
    });

    expect(() =>
      schedule({
        recipes: [{ recipe, steps: [s1] }],
        resources: [stove],
        devices: [],
      }),
    ).toThrow(SchedulerError);

    try {
      schedule({
        recipes: [{ recipe, steps: [s1] }],
        resources: [stove],
        devices: [],
      });
    } catch (e) {
      expect(e).toBeInstanceOf(SchedulerError);
      expect((e as SchedulerError).code).toBe("STEP_RESOURCE_EXCEEDS_CAPACITY");
    }
  });

  it("missing resource in snapshot produces warning and step still schedules", () => {
    const recipe = makeRecipe({ id: "r1" as RecipeId, name: "缺资源菜谱" });
    const existingRes = makeResource({
      id: "res-exist" as ResourceId,
      type: "other",
      amount: 1,
      name: "存在",
    });

    const s1 = makeStep({
      id: "s1" as StepId,
      recipeId: recipe.id,
      durationSec: 60,
      resources: [
        { resourceId: "res-missing" as ResourceId, count: 1 },
        { resourceId: existingRes.id, count: 1 },
      ],
      dependsOn: [],
    });

    const result = schedule({
      recipes: [{ recipe, steps: [s1] }],
      resources: [existingRes],
      devices: [],
    });

    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0].kind).toBe("snapshotMissingResource");
    if (result.warnings[0].kind === "snapshotMissingResource") {
      expect(result.warnings[0].resourceId).toBe("res-missing");
      expect(result.warnings[0].usedByStepId).toBe("s1");
    }
    // Step should still be scheduled (missing resource treated as inexhaustible)
    expect(result.timeline).toHaveLength(1);
    expect(result.totalDurationSec).toBe(60);
  });
});
