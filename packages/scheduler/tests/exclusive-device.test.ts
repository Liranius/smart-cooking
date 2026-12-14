import { describe, it, expect, beforeEach } from "vitest";
import { schedule } from "../src/list-scheduler";
import { makeRecipe, makeStep, makeResource, makeDevice, resetIdCounter } from "./helpers";
import type { RecipeId, StepId, ResourceId, DeviceId } from "@smart-cooking/shared-types";

describe("exclusive device", () => {
  beforeEach(() => resetIdCounter());

  it("rejects simultaneous exclusive functions within one step but allows a shared device", () => {
    const recipe = makeRecipe();
    const device = makeDevice({ exclusive: true });
    const resources = [
      makeResource({ deviceId: device.id, type: "oven" }),
      makeResource({ deviceId: device.id, type: "microwave" }),
    ];
    const step = makeStep({
      recipeId: recipe.id,
      resources: resources.map((r) => ({ resourceId: r.id, count: 1 })),
    });
    const input = { recipes: [{ recipe, steps: [step] }], resources, devices: [device] };
    expect(() => schedule(input)).toThrowError(
      expect.objectContaining({ code: "STEP_DEVICE_CONFLICT" }),
    );
    expect(
      schedule({ ...input, devices: [{ ...device, exclusive: false }] }).timeline,
    ).toHaveLength(1);
  });

  it("counts repeated requests for one function against its capacity", () => {
    const recipe = makeRecipe();
    const device = makeDevice({ exclusive: true });
    const resource = makeResource({ deviceId: device.id });
    const ref = { resourceId: resource.id, count: 1 };
    const step = makeStep({ recipeId: recipe.id, resources: [ref, ref] });
    const input = {
      recipes: [{ recipe, steps: [step] }],
      resources: [resource],
      devices: [device],
    };
    expect(() => schedule(input)).toThrowError(
      expect.objectContaining({ code: "STEP_RESOURCE_EXCEEDS_CAPACITY" }),
    );
    expect(schedule({ ...input, resources: [{ ...resource, amount: 2 }] }).timeline).toHaveLength(
      1,
    );
  });

  it("combo microwave-oven cannot use microwave and oven simultaneously", () => {
    const recipe = makeRecipe({ id: "r1" as RecipeId, name: "微烤测试" });
    const comboDevice = makeDevice({
      id: "dev-combo" as DeviceId,
      name: "微烤一体机",
      exclusive: true,
    });

    const microwaveRes = makeResource({
      id: "res-mw" as ResourceId,
      name: "微波加热",
      type: "microwave",
      amount: 1,
      deviceId: comboDevice.id,
    });
    const ovenRes = makeResource({
      id: "res-oven" as ResourceId,
      name: "烤箱烘烤",
      type: "oven",
      amount: 1,
      deviceId: comboDevice.id,
    });

    // Step A uses microwave for 120s
    const sA = makeStep({
      id: "sa" as StepId,
      recipeId: recipe.id,
      durationSec: 120,
      resources: [{ resourceId: microwaveRes.id, count: 1 }],
      dependsOn: [],
    });
    // Step B uses oven for 60s — cannot run while microwave is active
    const sB = makeStep({
      id: "sb" as StepId,
      recipeId: recipe.id,
      durationSec: 60,
      resources: [{ resourceId: ovenRes.id, count: 1 }],
      dependsOn: [],
    });

    const result = schedule({
      recipes: [{ recipe, steps: [sA, sB] }],
      resources: [microwaveRes, ovenRes],
      devices: [comboDevice],
    });

    // Steps must serialize: either A then B (120+60=180) or B then A (60+120=180)
    expect(result.totalDurationSec).toBe(180);
    expect(result.timeline).toHaveLength(2);

    // Verify no overlap
    const [first, second] = result.timeline.sort((a, b) => a.startSec - b.startSec);
    expect(second.startSec).toBeGreaterThanOrEqual(first.endSec);
  });

  it("same resource on exclusive device can be used up to amount limit", () => {
    const recipe = makeRecipe({ id: "r1" as RecipeId, name: "双微波测试" });
    const comboDevice = makeDevice({
      id: "dev-combo" as DeviceId,
      name: "微烤一体机",
      exclusive: true,
    });

    const microwaveRes = makeResource({
      id: "res-mw" as ResourceId,
      name: "微波加热",
      type: "microwave",
      amount: 2,
      deviceId: comboDevice.id,
    });

    const sA = makeStep({
      id: "sa" as StepId,
      recipeId: recipe.id,
      durationSec: 100,
      resources: [{ resourceId: microwaveRes.id, count: 1 }],
      dependsOn: [],
    });
    const sB = makeStep({
      id: "sb" as StepId,
      recipeId: recipe.id,
      durationSec: 80,
      resources: [{ resourceId: microwaveRes.id, count: 1 }],
      dependsOn: [],
    });

    const result = schedule({
      recipes: [{ recipe, steps: [sA, sB] }],
      resources: [microwaveRes],
      devices: [comboDevice],
    });

    // Both use microwave, amount=2, run in parallel → max(100, 80) = 100
    expect(result.totalDurationSec).toBe(100);
    expect(result.timeline).toHaveLength(2);
  });
});
