import { db } from "../client";
import { rowToDevice, rowToResource, newDeviceId, newResourceId } from "../mappers";
import type { Device, DeviceId, Resource, ResourceId } from "@smart-cooking/shared-types";
import type { DeviceRow, ResourceRow } from "@smart-cooking/sqlite-schema";

// ── Device ──

export async function getAllDevices(): Promise<Device[]> {
  const rows = await db.query<DeviceRow>("SELECT * FROM device ORDER BY created_at");
  return rows.map((r) => rowToDevice(r));
}

export async function upsertDevice(
  device: Omit<Device, "id" | "createdAt"> & { id?: DeviceId },
): Promise<Device> {
  const id = device.id ?? newDeviceId();
  const now = Date.now();
  await db.exec(
    `INSERT INTO device(id, name, exclusive, created_at)
     VALUES(?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET name=excluded.name, exclusive=excluded.exclusive`,
    [id, device.name, device.exclusive ? 1 : 0, now],
  );
  return { id, name: device.name, exclusive: device.exclusive, createdAt: now };
}

export async function deleteDevice(id: DeviceId): Promise<void> {
  await db.exec("DELETE FROM device WHERE id = ?", [id]);
}

// ── Resource ──

export async function getAllResources(): Promise<Resource[]> {
  const rows = await db.query<ResourceRow>("SELECT * FROM resource ORDER BY created_at");
  return rows.map((r) => rowToResource(r));
}

export async function getResourcesByType(type: string): Promise<Resource[]> {
  const rows = await db.query<ResourceRow>(
    "SELECT * FROM resource WHERE type = ? ORDER BY created_at",
    [type],
  );
  return rows.map((r) => rowToResource(r));
}

export async function upsertResource(
  res: Omit<Resource, "id" | "createdAt" | "updatedAt"> & { id?: ResourceId },
): Promise<Resource> {
  const id = res.id ?? newResourceId();
  const now = Date.now();
  await db.exec(
    `INSERT INTO resource(id, name, type, amount, device_id, created_at, updated_at)
     VALUES(?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET name=excluded.name, type=excluded.type, amount=excluded.amount, device_id=excluded.device_id, updated_at=excluded.updated_at`,
    [id, res.name, res.type, res.amount, res.deviceId ?? null, now, now],
  );
  return {
    id,
    name: res.name,
    type: res.type,
    amount: res.amount,
    deviceId: res.deviceId,
    createdAt: now,
    updatedAt: now,
  };
}

export async function deleteResource(id: ResourceId): Promise<void> {
  await db.exec("DELETE FROM resource WHERE id = ?", [id]);
}

// ── Initial default resources ──

export async function seedDefaultResources(): Promise<void> {
  const existing = await getAllResources();
  if (existing.length > 0) return;

  const now = Date.now();
  const defaults: Omit<Resource, "id">[] = [
    { name: "主厨", type: "cook", amount: 1, createdAt: now, updatedAt: now },
    { name: "燃气灶", type: "stove", amount: 2, createdAt: now, updatedAt: now },
    { name: "炒锅", type: "pan", amount: 1, createdAt: now, updatedAt: now },
    { name: "汤锅", type: "pot", amount: 1, createdAt: now, updatedAt: now },
    { name: "砧板", type: "cuttingBoard", amount: 1, createdAt: now, updatedAt: now },
    { name: "菜刀", type: "knife", amount: 1, createdAt: now, updatedAt: now },
    { name: "碗", type: "bowl", amount: 4, createdAt: now, updatedAt: now },
    { name: "碟", type: "plate", amount: 4, createdAt: now, updatedAt: now },
  ];

  for (const r of defaults) {
    await upsertResource(r);
  }
}
