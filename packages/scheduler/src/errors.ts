export type SchedulerErrorCode =
  | "CYCLE_DETECTED"
  | "DEADLOCK"
  | "INVALID_INPUT"
  | "STEP_DEVICE_CONFLICT"
  | "STEP_RESOURCE_EXCEEDS_CAPACITY";

export class SchedulerError extends Error {
  constructor(
    public readonly code: SchedulerErrorCode,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = "SchedulerError";
  }
}
