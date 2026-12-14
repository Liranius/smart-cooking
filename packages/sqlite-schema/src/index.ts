import v1Init from "./migrations/v1__init.sql?raw";
import v2TightDep from "./migrations/v2__tight_dependency.sql?raw";
import v3Snapshots from "./migrations/v3__session_snapshots.sql?raw";

export * from "./types.js";

export interface Migration {
  version: number;
  name: string;
  sql: string;
}

export const migrations: Migration[] = [
  { version: 1, name: "init", sql: v1Init },
  { version: 2, name: "tight_dependency", sql: v2TightDep },
  { version: 3, name: "session_snapshots", sql: v3Snapshots },
];

/**
 * Migration runner 约定（应用层实现）：
 *   1. 确保 _meta 表存在
 *   2. 读取当前 schema_version (不存在视为 0)
 *   3. 顺序执行所有 version > current 的 migration（每个事务）
 *   4. 完成后写入 _meta.schema_version
 */
