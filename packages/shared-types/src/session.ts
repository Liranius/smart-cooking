import type { DateString, Id, RecipeId, SessionId, StepId, Timestamp } from "./common.js";
import type { Resource, Device } from "./resource.js";

export type SessionStatus = "planning" | "cooking" | "done";

export interface ResourceSnapshot {
  resources: Resource[];
  devices: Device[];
}

export interface ScheduledStep {
  id: Id;
  sessionId: SessionId;
  stepId: StepId;
  recipeId: RecipeId;
  startSec: number;
  endSec: number;
}

export interface CookingSession {
  id: SessionId;
  date: DateString;
  status: SessionStatus;
  notes?: string;
  immutable: boolean;
  resourcesSnapshot: ResourceSnapshot;  // 创建时深拷贝
  recipeIds: RecipeId[];
  schedule: ScheduledStep[];
  totalDurationSec: number;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}
