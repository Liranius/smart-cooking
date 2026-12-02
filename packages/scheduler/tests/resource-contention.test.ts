import { describe, it, expect, beforeEach } from "vitest";
import { schedule } from "../src/list-scheduler";
import { SchedulerError } from "../src/errors";
import { makeRecipe, makeStep, makeResource, resetIdCounter } from "./helpers";
import type { RecipeId, StepId, ResourceId } from "@smart-cooking/shared-types";

describe("resource contention", () => {
  beforeEach(() => resetIdCounter());

  it("throws STEP_RESOURCE_EXCEEDS_CAPACITY when step requires more than capacity", () => {
    const recipe = makeRecipe({ id: "r1" as RecipeId });
    const stove = makeResource({
      id: "res-stove" as ResourceId,
      type: "stove",
      amount: 1,
      name: "灶头",
    });

    const step = makeStep({
      id: "s1" as StepId,
      recipeId: recipe.id,
      durationSec: 60,
      resources: [{ resourceId: stove.id, count: 3 }], // need 3, only 1 available
      dependsOn: [],
    });

    expect(() =>
      schedule({
        recipes: [{ recipe, steps: [step] }],
        resources: [stove],
        devices: [],
      }),
    ).toThrow(SchedulerError);

    try {
      schedule({
        recipes: [{ recipe, steps: [step] }],
        resources: [stove],
        devices: [],
      });
    } catch (e) {
      expect(e).toBeInstanceOf(SchedulerError);
      expect((e as SchedulerError).code).toBe("STEP_RESOURCE_EXCEEDS_CAPACITY");
    }
  });
});
