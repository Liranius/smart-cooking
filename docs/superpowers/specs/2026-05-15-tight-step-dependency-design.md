# Tight Step Dependency — 紧密步骤连续约束

**日期**: 2026-05-15
**状态**: design-approved

## 问题

RCPSP List Scheduling 算法在调度多菜谱时，可能在其他菜谱的步骤之间插入当前菜谱的连续步骤。例如番茄炒蛋：

- 步骤 A：番茄块炒至出汁并调味
- 步骤 B：炒好的鸡蛋倒回锅中翻炒均匀出锅

A 和 B 必须在同一个锅连续执行，中间不能插入其他菜的炒制步骤。当前调度器会在 A 完成后，把 B 放入就绪队列按优先级排序，导致其他菜谱的步骤可能被插入 A→B 之间。

## 方案

**方案 1（当前采用）：就绪队列优先级提升**

- 同菜谱内标记为 `tight` 的依赖对，后继步骤获得就绪队列最高优先级
- 在同一个时钟周期内立即调度，保证 `B.startSec === A.endSec`
- 如果 tight 后继的资源被其他步骤临时占用，记录 warning 并正常排队等待

**方案 3（备选，如方案 1 不够可靠时启用）：超级步骤融合**

- 在构建依赖图前将 tight 链合并为单个超级步骤
- 持续时间累加，资源取并集
- 调度完成后展开还原为原始步骤 timeline

## 数据模型变更

### StepDependency（shared-types）

```ts
export interface StepDependency {
  stepId: StepId;
  tight: boolean; // true = 必须在依赖完成后立即开始
}

// Step.dependsOn: StepDependency[]  （从 StepId[] 变更）
```

### step_dependency 表（sqlite-schema）

新增 migration 加 `tight INTEGER NOT NULL DEFAULT 0` 列。

### LLM StepDraft（recipe-schema）

`dependsOn` 从 `z.array(z.string())` 扩展为联合类型，同时接受纯字符串（向后兼容）和对象格式。

## 调度器算法

在 `list-scheduler.ts` 的步骤完成后继收集阶段：

1. 遍历刚完成的步骤的所有后继
2. 如果依赖边标记为 `tight`：后继追加到 `tightReady` 队列
3. 调度时先处理 `tightReady`（跳过优先级排序），再处理普通 `readyQueue`

如果 tight 后继的资源不可用：记录 `tightConstraintRelaxed` warning，降级为普通优先级排队。

## ScheduleWarning 新增类型

```ts
{ kind: "tightConstraintRelaxed"; stepId: StepId; dependsOn: StepId }
```

## 影响范围

| 包 / 应用     | 文件                                 | 变更                                       |
| ------------- | ------------------------------------ | ------------------------------------------ |
| shared-types  | `src/step.ts`                        | 新增 `StepDependency`，改 `dependsOn` 类型 |
| scheduler     | `src/types.ts`                       | 新增 warning 类型                          |
| scheduler     | `src/list-scheduler.ts`              | tight 优先级提升逻辑                       |
| scheduler     | `src/graph.ts`                       | `buildDepGraph` 适配新格式                 |
| scheduler     | `tests/*`                            | 新增 tight 约束测试                        |
| recipe-schema | `src/shared.ts`                      | `StepDraft.dependsOn` 联合类型             |
| recipe-schema | `src/parse-output.ts`                | 校验适配                                   |
| sqlite-schema | `src/types.ts`                       | `StepDependencyRow.tight`                  |
| sqlite-schema | `src/migrations/`                    | 新 migration                               |
| api           | `prompts/parse.system.md`            | LLM prompt 加 tight 说明                   |
| api           | `openapi.yaml`                       | （如有 schema 定义）                       |
| web           | `src/db/mappers/index.ts`            | 读写 tight                                 |
| web           | `src/db/repositories/recipe.repo.ts` | 读写 tight                                 |
| web           | `src/pages/Today.tsx`                | 适配新 dependsOn 格式                      |
