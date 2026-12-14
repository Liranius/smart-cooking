import type { DeviceId, ResourceId } from "@smart-cooking/shared-types";
import type { StepWithRecipe, ScheduleWarning } from "./types.js";
import { SchedulerError } from "./errors.js";
import { ResourcePool } from "./resource-pool.js";

export interface ResourceValidationResult {
  warnings: ScheduleWarning[];
}

/**
 * Validate that every step's resource requirements can be satisfied.
 * - Single step resource count > capacity → throws STEP_RESOURCE_EXCEEDS_CAPACITY
 * - Resource not found in snapshot → snapshotMissingResource warning
 */
export function validateResources(
  steps: StepWithRecipe[],
  pool: ResourcePool,
): ResourceValidationResult {
  const warnings: ScheduleWarning[] = [];

  for (const swr of steps) {
    const modes = new Map<DeviceId, ResourceId>();
    for (const ref of swr.step.resources) {
      const device = pool.getExclusiveDevice(ref.resourceId);
      if (device) {
        const mode = modes.get(device.id);
        if (mode !== undefined && mode !== ref.resourceId) {
          throw new SchedulerError(
            "STEP_DEVICE_CONFLICT",
            `步骤“${swr.step.description}”同时使用了“${device.name}”的互斥功能，请拆分步骤或重新生成菜谱`,
            {
              recipeId: swr.recipeId,
              stepId: swr.step.id,
              deviceId: device.id,
              resourceIds: [mode, ref.resourceId],
            },
          );
        }
        modes.set(device.id, ref.resourceId);
      }
      const capacity = pool.getCapacity(ref.resourceId);
      if (capacity === 0) {
        warnings.push({
          kind: "snapshotMissingResource",
          resourceId: ref.resourceId,
          usedByStepId: swr.step.id,
        });
      } else if (ref.count > capacity) {
        throw new SchedulerError(
          "STEP_RESOURCE_EXCEEDS_CAPACITY",
          `Step ${swr.step.id} requires ${ref.count} of resource ${ref.resourceId} but capacity is ${capacity}`,
          { stepId: swr.step.id, resourceId: ref.resourceId, required: ref.count, capacity },
        );
      }
    }
  }

  return { warnings };
}
