# 菜谱重生成支持人工修改意见

**日期:** 2026-05-13
**状态:** 待实现

## 背景

当前菜谱重生成（`refine`）直接调用 LLM，用户无法提供修改意见。多次抽卡也无法达成想要的效果时，用户需要能输入修改意见来指导 LLM。

## 现有基础

后端 `RefineRecipeInput.preferences?: string` 字段已存在，prompt 模板 `refine.user.md` 已渲染 `{{#preferences}}` 段落。后端无需改动。

## 设计

### UI 变更

**RecipeCard 重生成按钮改为按钮组：**

- 左侧主按钮「重生成」——点击即提交（如有修改意见则一并传入 API）
- 右侧小按钮（编辑图标）——打开修改意见对话框

**修改意见对话框：**

- 一个 textarea，placeholder 如"少放油、多放辣椒、不要太咸…"
- 确认 / 取消按钮

**意见展示：**

- 当意见已设置时，卡片描述下方展示浅色提示条「修改意见：xxx」，右侧有清除按钮（×）

### 数据流

```
[用户点右侧编辑按钮] → 弹窗填写意见 → 保存到 preferencesMap[idx] → 卡片展示提示条
[用户点左侧重生成按钮] → handleRegenerate 读取 preferencesMap[idx] → 传入 recipeApi.refine()
```

### 状态管理

`Today.tsx` 新增 `Map<number, string>` — 按 recipe 索引存储修改意见。移除菜谱时同步清理对应 key。

### 涉及文件

| 文件                                     | 变更                                                                        |
| ---------------------------------------- | --------------------------------------------------------------------------- |
| `apps/web/src/components/RecipeCard.tsx` | 新增 `preferences`、`onSetPreferences` props；按钮组；意见展示条；对话框    |
| `apps/web/src/pages/Today.tsx`           | 新增 `preferencesMap` 状态；`handleSetPreferences` 回调；移除菜谱时同步清理 |
