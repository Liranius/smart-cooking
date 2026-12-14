import type { ResourceId, DeviceId, Resource, Device, StepId } from "@smart-cooking/shared-types";
import type { StepResourceRef } from "@smart-cooking/shared-types";

interface AllocationRecord {
  stepId: StepId;
  refs: StepResourceRef[];
}

export class ResourcePool {
  private remaining = new Map<ResourceId, number>();
  private capacity = new Map<ResourceId, number>();
  private deviceState = new Map<DeviceId, ResourceId | null>(); // device → active resource type
  private deviceMap = new Map<ResourceId, Device>(); // resource → its device (if any)
  private allocations = new Map<StepId, AllocationRecord>();

  constructor(resources: Resource[], devices: Device[]) {
    for (const r of resources) {
      this.remaining.set(r.id, r.amount);
      this.capacity.set(r.id, r.amount);
      if (r.deviceId) {
        const device = devices.find((d) => d.id === r.deviceId);
        if (device?.exclusive) {
          this.deviceMap.set(r.id, device);
          if (!this.deviceState.has(device.id)) {
            this.deviceState.set(device.id, null);
          }
        }
      }
    }
  }

  /** 检查给定资源占用是否能立即分配 */
  canAllocate(_stepId: StepId, refs: StepResourceRef[]): boolean {
    for (const ref of refs) {
      const rem = this.remaining.get(ref.resourceId);
      if (rem === undefined) continue; // unknown resource: treat as inexhaustible (warning in validators)
      if (rem < ref.count) return false;

      const device = this.deviceMap.get(ref.resourceId);
      if (device) {
        const activeResource = this.deviceState.get(device.id);
        if (activeResource !== null && activeResource !== ref.resourceId) {
          return false; // device busy with a different resource type
        }
      }
    }
    return true;
  }

  /** 分配，必须先 canAllocate */
  allocate(stepId: StepId, refs: StepResourceRef[]): void {
    const knownRefs = refs.filter((r) => this.remaining.has(r.resourceId));
    for (const ref of knownRefs) {
      const current = this.remaining.get(ref.resourceId)!;
      this.remaining.set(ref.resourceId, current - ref.count);

      const device = this.deviceMap.get(ref.resourceId);
      if (device && this.deviceState.get(device.id) === null) {
        this.deviceState.set(device.id, ref.resourceId);
      }
    }
    this.allocations.set(stepId, { stepId, refs: knownRefs });
  }

  /** 释放 */
  release(stepId: StepId): void {
    const record = this.allocations.get(stepId);
    if (!record) return;

    for (const ref of record.refs) {
      const current = this.remaining.get(ref.resourceId)!;
      this.remaining.set(ref.resourceId, current + ref.count);

      // If this resource is back to full capacity, free its device
      const device = this.deviceMap.get(ref.resourceId);
      if (device && this.remaining.get(ref.resourceId) === this.capacity.get(ref.resourceId)) {
        // Check if any other step still holds this resource (lower than capacity)
        const stillInUse = this.isResourceStillInUse(ref.resourceId, stepId);
        if (!stillInUse) {
          this.deviceState.set(device.id, null);
        }
      }
    }
    this.allocations.delete(stepId);
  }

  getExclusiveDevice(resourceId: ResourceId) {
    return this.deviceMap.get(resourceId);
  }

  getRemaining(resourceId: ResourceId): number {
    return this.remaining.get(resourceId) ?? 0;
  }

  getCapacity(resourceId: ResourceId): number {
    return this.capacity.get(resourceId) ?? 0;
  }

  private isResourceStillInUse(resourceId: ResourceId, excludingStepId: StepId): boolean {
    for (const [sid, record] of this.allocations) {
      if (sid === excludingStepId) continue;
      if (record.refs.some((r) => r.resourceId === resourceId)) return true;
    }
    return false;
  }
}
