# @smart-cooking/shared-types

领域类型定义包。包含菜谱、食材、步骤、资源、烹饪会话、LLM 配置等所有跨包共享的 TypeScript 接口和类型别名。

## 结构

- `common.ts` — 基础类型（Id、Timestamp、Brand Types）
- `resource.ts` — 厨房资源与设备
- `ingredient.ts` — 食材与菜谱-食材关联
- `step.ts` — 烹饪步骤与资源引用
- `recipe.ts` — 菜谱与完整详情
- `session.ts` — 烹饪会话、调度结果
- `llm.ts` — LLM Provider 配置
