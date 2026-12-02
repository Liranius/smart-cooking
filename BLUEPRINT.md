# Smart Cooking — 项目蓝图与编码工作计划

> 本文保留从零建仓时的架构与实施计划。当前命令见 [README](README.md)，运行时、Lint、格式及历史选型变更见[工程维护记录](docs/engineering-maintenance.md)。
>
> 阅读顺序：先读完 §1-§12 理解架构与契约，再按 §13 的阶段顺序执行编码。
> 在不违反本文件设计原则的前提下，agent 可以自由组织代码细节。

---

## 1. 项目概述

### 1.1 产品定位

Smart Cooking 是一个**仅供单一用户**使用的烹饪规划 PWA。
核心价值：输入今天打算做的几道菜，自动给出**总耗时最短**的烹饪工序。

### 1.2 核心功能（需求清单）

1. 输入若干道菜名 → 调用 LLM 生成结构化菜谱（含食材 + 步骤 + 资源占用 + 依赖）
2. 食材以 Tag 形式展示，支持勾选 / 反选 / 添加 → 重新生成菜谱
3. 多菜谱合并 → 调度算法计算最短总耗时的工序时间轴
4. 烹饪结果保存到本地（前端 SQLite Wasm + OPFS 持久化）
5. 已保存的菜谱、食材、烹饪历史均可在独立页面管理（多选删除等）
6. 支持从已保存菜谱多选生成今日计划
7. 支持厨房资源（灶头、锅、烤箱等）配置
8. 支持以标准 SQLite 格式导出 / 导入

### 1.3 关键非功能需求

| 维度     | 要求                                                              |
| -------- | ----------------------------------------------------------------- |
| 响应式   | 桌面 + 移动端                                                     |
| 暗色模式 | 必须支持，跟随系统 + 手动切换                                     |
| 离线     | PWA, 已保存数据离线可查看 + 调度可离线运行                        |
| 国际化   | 仅中文                                                            |
| 部署     | 阿里云轻量服务器 (Debian 12, 2C 1G 30G), 子路径 `/smart-cooking/` |

### 1.4 不在 MVP 范围

- 多用户 / 注册流
- 后端业务数据持久化
- 跨设备同步
- 多语言
- 数据合并导入（仅支持覆盖导入）
- LLM 流式响应（SSE）
- 营养信息、温度参数等结构化扩展
- 学习反馈机制

---

## 2. 架构总览

### 2.1 拓扑

```
┌──────────────────────────────────────────────────────────────────┐
│                       浏览器 (PWA)                                 │
│  React + Vite + TS                                                │
│  ┌────────────────────────────────────────────────────────┐      │
│  │  UI 层 (今日烹饪 / 菜谱库 / 食材库 / 历史 / 资源 / 设置) │      │
│  └────────────────────────────────────────────────────────┘      │
│  ┌────────────────────────────────────────────────────────┐      │
│  │  Domain 层 (调度算法 / 菜谱-食材-工序状态机)             │      │
│  └────────────────────────────────────────────────────────┘      │
│  ┌────────────────────────────────────────────────────────┐      │
│  │  Data 层  →  SQLite Wasm (OPFS SAHPool VFS, 持久化)      │      │
│  └────────────────────────────────────────────────────────┘      │
│  ┌────────────────────────────────────────────────────────┐      │
│  │  Service Worker (Workbox)                                │      │
│  └────────────────────────────────────────────────────────┘      │
└────────────┬─────────────────────────────────────────────────────┘
             │ HTTPS + JWT (httpOnly cookie)
             ▼
┌──────────────────────────────────────────────────────────────────┐
│   Nginx (sites-available/default + snippets/apps/*.conf include)  │
│     /smart-cooking/      → 静态前端                                │
│     /smart-cooking/api/  → 反代 NestJS:3001                        │
│                                                                   │
│   NestJS (PM2, fork mode, max_memory 200M)                        │
│     ├─ AuthModule    (JWT, 单用户, argon2)                         │
│     ├─ HealthModule                                                │
│     ├─ LlmModule     (Provider 抽象: DeepSeek/OpenAI/Claude)        │
│     └─ RecipeModule  (POST /recipes/parse, /recipes/refine)        │
│                                                                   │
│   ❗ 后端无业务数据库, 无 ORM; 仅环境变量持有用户凭证               │
└──────────────────────────────────────────────────────────────────┘
```

### 2.2 核心设计原则

| 原则                     | 说明                                              |
| ------------------------ | ------------------------------------------------- |
| **数据全在前端**         | 业务数据仅落 SQLite Wasm，后端无状态              |
| **后端仅作 LLM Gateway** | 鉴权 + 转发 + 校验 + 代填 DeepSeek key            |
| **类型驱动**             | 所有跨层契约用 TS interface / Zod schema 显式约束 |
| **算法纯函数化**         | 调度算法 = 纯函数，无副作用，单测易写             |
| **不可变历史**           | 已生成菜谱、跨日 session 不可修改                 |

### 2.3 技术栈定锚（不得替换）

| 层         | 选型                                                                            |
| ---------- | ------------------------------------------------------------------------------- |
| 包管理     | **pnpm 9 workspace + Turborepo**                                                |
| 前端构建   | **Vite 5+** （`base: '/smart-cooking/'`）                                       |
| UI         | **React 18 + TypeScript**                                                       |
| 样式       | **Tailwind CSS + shadcn/ui** （`darkMode: 'class'`）                            |
| 路由       | **React Router v6** （`basename="/smart-cooking"`）                             |
| 状态       | **Zustand** + **TanStack Query**                                                |
| 表单       | **React Hook Form + Zod**                                                       |
| PWA        | **vite-plugin-pwa (Workbox)**                                                   |
| 本地数据库 | **@sqlite.org/sqlite-wasm**, **SAHPool VFS**                                    |
| ID 生成    | **uuid v4**                                                                     |
| 后端框架   | **NestJS 10 + Node 20**                                                         |
| 后端校验   | **Zod**                                                                         |
| 鉴权       | **@nestjs/jwt + @nestjs/passport + passport-jwt**                               |
| 密码哈希   | **argon2**                                                                      |
| OpenAPI UI | **@nestjs/swagger** （仅 dev 挂载）                                             |
| LLM SDK    | **`openai` SDK 兼容模式**（DeepSeek/OpenAI），**`@anthropic-ai/sdk`**（Claude） |
| 模板引擎   | **mustache**                                                                    |
| 测试       | **Vitest**                                                                      |
| Lint       | **ESLint 9 (flat config) + Prettier**                                           |
| CI/CD      | **GitHub Actions** + scp/ssh，`workflow_run` 链式触发                           |

---

## 3. 仓库结构（agent 需创建的最终目标）

```
smart-cooking/
├── apps/
│   ├── web/                     # React PWA
│   │   ├── public/
│   │   ├── src/
│   │   │   ├── pages/           # today, recipes, ingredients, history, resources, settings, login
│   │   │   ├── components/
│   │   │   │   ├── ui/          # shadcn/ui 生成的基础组件
│   │   │   │   └── ...          # 业务组件
│   │   │   ├── db/              # SQLite Worker、Repository、Migration runner
│   │   │   ├── domain/          # 业务 use case (生成菜谱、调度、保存 session)
│   │   │   ├── api/             # 后端 fetch 封装
│   │   │   ├── stores/          # Zustand
│   │   │   ├── hooks/
│   │   │   ├── lib/             # utils, dayjs 配置等
│   │   │   ├── App.tsx
│   │   │   ├── main.tsx
│   │   │   ├── index.css
│   │   │   └── vite-env.d.ts
│   │   ├── index.html
│   │   ├── vite.config.ts
│   │   ├── tailwind.config.js
│   │   ├── postcss.config.js
│   │   ├── tsconfig.json
│   │   ├── tsconfig.node.json
│   │   └── package.json
│   └── api/                     # NestJS LLM Gateway
│       ├── src/
│       │   ├── main.ts
│       │   ├── app.module.ts
│       │   ├── common/
│       │   │   ├── filters/     # GlobalExceptionFilter
│       │   │   ├── guards/      # JwtAuthGuard
│       │   │   ├── interceptors/
│       │   │   └── pipes/       # ZodValidationPipe
│       │   ├── config/          # env.schema.ts (Joi)
│       │   └── modules/
│       │       ├── auth/        # AuthModule, controller, service, JwtStrategy
│       │       ├── health/      # HealthController
│       │       ├── llm/
│       │       │   ├── interfaces/
│       │       │   ├── providers/
│       │       │   ├── prompts/
│       │       │   ├── prompt.service.ts
│       │       │   └── llm.service.ts
│       │       └── recipe/      # RecipeController
│       ├── nest-cli.json
│       ├── openapi.yaml         # 静态契约
│       ├── pm2.config.cjs
│       ├── tsconfig.json
│       ├── tsconfig.build.json
│       └── package.json
├── packages/
│   ├── shared-types/            # 领域类型
│   ├── recipe-schema/           # LLM I/O Zod
│   ├── scheduler/               # 调度算法（纯函数）
│   ├── sqlite-schema/           # SQLite DDL + 行类型 + Migration
│   └── eslint-config/           # 共享 ESLint 配置
├── infra/
│   ├── nginx/
│   │   └── smart-cooking.conf
│   └── deploy/
│       ├── server-bootstrap.sh
│       ├── deploy.sh            # 在 GitHub runner 执行
│       └── remote-apply.sh      # 在服务器执行
├── .github/workflows/
│   ├── ci.yml
│   └── deploy.yml
├── docs/
│   └── SECRETS.md               # secrets 生成指引
├── .npmrc
├── .gitignore
├── .editorconfig
├── .prettierrc
├── .prettierignore
├── pnpm-workspace.yaml
├── turbo.json
├── package.json
├── README.md
└── BLUEPRINT.md           # 本文件
```

---

## 4. 共享基础工程文件（agent 必须按此创建）

> 以下所有文件 agent 需逐一创建。版本号可在合理范围内升级，但**不得**替换为其他工具。

### 4.1 根目录 `package.json`

```json
{
  "name": "smart-cooking",
  "private": true,
  "version": "0.0.0",
  "type": "module",
  "packageManager": "pnpm@9.15.0",
  "engines": { "node": ">=20" },
  "scripts": {
    "dev": "turbo run dev",
    "build": "turbo run build",
    "test": "turbo run test",
    "typecheck": "turbo run typecheck",
    "lint": "turbo run lint",
    "clean": "turbo run clean && rm -rf node_modules"
  },
  "devDependencies": {
    "turbo": "^2.3.0",
    "typescript": "^5.7.2",
    "prettier": "^3.4.0",
    "eslint": "^9.17.0"
  }
}
```

### 4.2 `pnpm-workspace.yaml`

```yaml
packages:
  - "apps/*"
  - "packages/*"
```

### 4.3 `.npmrc`

```
node-linker=hoisted
auto-install-peers=true
strict-peer-dependencies=false
```

### 4.4 `turbo.json`

```json
{
  "$schema": "https://turbo.build/schema.json",
  "globalDependencies": ["**/.env.*local"],
  "tasks": {
    "build": {
      "dependsOn": ["^build"],
      "outputs": ["dist/**"]
    },
    "dev": {
      "cache": false,
      "persistent": true
    },
    "lint": {
      "dependsOn": ["^build"]
    },
    "typecheck": {
      "dependsOn": ["^build"]
    },
    "test": {
      "dependsOn": ["^build"],
      "outputs": ["coverage/**"]
    },
    "clean": {
      "cache": false
    }
  }
}
```

### 4.5 `.gitignore`

```
node_modules
dist
build
coverage
.turbo
.DS_Store
*.log
.env
.env.local
.env.*.local
.idea
.vscode/*
!.vscode/extensions.json
*.tsbuildinfo
```

### 4.6 `.editorconfig`

```
root = true

[*]
charset = utf-8
end_of_line = lf
indent_style = space
indent_size = 2
insert_final_newline = true
trim_trailing_whitespace = true

[*.md]
trim_trailing_whitespace = false
```

### 4.7 `.prettierrc`

```json
{
  "semi": true,
  "singleQuote": false,
  "trailingComma": "all",
  "printWidth": 100,
  "tabWidth": 2,
  "endOfLine": "lf"
}
```

### 4.8 `.prettierignore`

```
node_modules
dist
build
coverage
.turbo
pnpm-lock.yaml
*.md
```

### 4.9 `packages/eslint-config/package.json`

```json
{
  "name": "@smart-cooking/eslint-config",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "main": "./index.js",
  "dependencies": {
    "@eslint/js": "^9.17.0",
    "typescript-eslint": "^8.18.0",
    "eslint-plugin-react": "^7.37.0",
    "eslint-plugin-react-hooks": "^5.1.0"
  }
}
```

### 4.10 `packages/eslint-config/index.js`

提供两个预设：`base` 和 `react`。

```js
import js from "@eslint/js";
import tseslint from "typescript-eslint";
import react from "eslint-plugin-react";
import reactHooks from "eslint-plugin-react-hooks";

export const base = [
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    rules: {
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_" }],
      "@typescript-eslint/no-explicit-any": "warn",
    },
  },
  { ignores: ["dist", "node_modules", "coverage", "**/*.cjs"] },
];

export const reactPreset = [
  ...base,
  {
    files: ["**/*.{ts,tsx}"],
    plugins: { react, "react-hooks": reactHooks },
    languageOptions: { globals: { window: "readonly", document: "readonly" } },
    settings: { react: { version: "detect" } },
    rules: {
      ...react.configs.recommended.rules,
      ...reactHooks.configs.recommended.rules,
      "react/react-in-jsx-scope": "off",
    },
  },
];
```

每个 app/package 的 `eslint.config.js` 都从此包导入预设。

---

## 5. 领域模型（`packages/shared-types`）

> agent 必须按以下逐字创建，文件名、字段、注释保持一致。

### 5.1 包元信息

`packages/shared-types/package.json`：

```json
{
  "name": "@smart-cooking/shared-types",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "main": "./src/index.ts",
  "types": "./src/index.ts",
  "scripts": {
    "typecheck": "tsc --noEmit",
    "clean": "rm -rf dist"
  },
  "devDependencies": { "typescript": "^5.7.2" }
}
```

`packages/shared-types/tsconfig.json`（其他 package 同款，仅 `rootDir` 不同）：

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "declaration": true,
    "declarationMap": true,
    "outDir": "dist",
    "rootDir": "src"
  },
  "include": ["src"]
}
```

### 5.2 `src/common.ts`

```typescript
export type Id = string;                   // UUID v4
export type Timestamp = number;            // Unix epoch ms
export type DateString = string;           // YYYY-MM-DD

// 防止 ID 误用的 brand types
export type RecipeId      = Id & { __brand: "Recipe" };
export type StepId        = Id & { __brand: "Step" };
export type ResourceId    = Id & { __brand: "Resource" };
export type DeviceId      = Id & { __brand: "Device" };
export type IngredientId  = Id & { __brand: "Ingredient" };
export type SessionId     = Id & { __brand: "CookingSession" };
```

### 5.3 `src/resource.ts`

```typescript
import type { DeviceId, ResourceId, Timestamp } from "./common";

export type ResourceType =
  | "stove" | "oven" | "steamer" | "microwave" | "airFryer" | "riceCooker"
  | "pot" | "pan" | "bowl" | "plate" | "cuttingBoard" | "knife"
  | "cook"        // 人 (虚拟资源, 用于 needsAttention 互斥)
  | "other";

export interface Device {
  id: DeviceId;
  name: string;
  exclusive: boolean;
  createdAt: Timestamp;
}

export interface Resource {
  id: ResourceId;
  name: string;
  type: ResourceType;
  amount: number;            // ≥1
  deviceId?: DeviceId;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}
```

### 5.4 `src/ingredient.ts`

```typescript
import type { IngredientId, RecipeId, Timestamp } from "./common";

export type IngredientCategory =
  | "vegetable" | "meat" | "seafood" | "grain"
  | "seasoning" | "dairy" | "fruit" | "other";

export interface Ingredient {
  id: IngredientId;
  name: string;              // unique
  defaultUnit?: string;
  category: IngredientCategory;
  usageCount: number;
  archived: boolean;
  createdAt: Timestamp;
}

export interface RecipeIngredient {
  recipeId: RecipeId;
  ingredientId: IngredientId;
  amount: number;
  unit: string;
  optional: boolean;
}
```

### 5.5 `src/step.ts`

```typescript
import type { RecipeId, ResourceId, StepId } from "./common";

export interface StepResourceRef {
  resourceId: ResourceId;
  count: number;             // ≥1
}

export interface Step {
  id: StepId;
  recipeId: RecipeId;
  orderIndex: number;
  description: string;
  durationSec: number;
  needsAttention: boolean;
  resources: StepResourceRef[];
  dependsOn: StepId[];
}
```

### 5.6 `src/recipe.ts`

```typescript
import type { RecipeId, Timestamp } from "./common";
import type { RecipeIngredient, Ingredient } from "./ingredient";
import type { Step } from "./step";

export interface Recipe {
  id: RecipeId;
  name: string;              // unique，含变体后缀，如 "花菜炒肉（经典）"
  dishName: string;          // 可重复
  description?: string;
  servings: number;
  immutable: boolean;        // 创建即 true
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface RecipeWithDetails extends Recipe {
  ingredients: (RecipeIngredient & { ingredient: Ingredient })[];
  steps: Step[];
}
```

### 5.7 `src/session.ts`

```typescript
import type { DateString, Id, RecipeId, SessionId, StepId, Timestamp } from "./common";
import type { Resource, Device } from "./resource";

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
  resourcesSnapshot: ResourceSnapshot;
  recipeIds: RecipeId[];
  schedule: ScheduledStep[];
  totalDurationSec: number;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}
```

### 5.8 `src/llm.ts`

```typescript
export type LlmProviderName = "deepseek" | "openai" | "claude";

export interface LlmConfig {
  provider: LlmProviderName;
  model?: string;
  apiKey?: string;           // 非 deepseek 必填
  baseUrl?: string;
}
```

### 5.9 `src/index.ts`

```typescript
export * from "./common";
export * from "./resource";
export * from "./ingredient";
export * from "./recipe";
export * from "./step";
export * from "./session";
export * from "./llm";
```

---

## 6. SQLite Schema（`packages/sqlite-schema`）

### 6.1 包元信息

`packages/sqlite-schema/package.json`：

```json
{
  "name": "@smart-cooking/sqlite-schema",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "main": "./src/index.ts",
  "types": "./src/index.ts",
  "scripts": {
    "typecheck": "tsc --noEmit",
    "clean": "rm -rf dist"
  },
  "devDependencies": { "typescript": "^5.7.2" }
}
```

`packages/sqlite-schema/tsconfig.json`：同 §5.1，外加 `"resolveJsonModule": true`。

### 6.2 `src/migrations/v1__init.sql`（完整 DDL）

```sql
-- 元数据表
CREATE TABLE IF NOT EXISTS _meta (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

-- ============== 资源 ==============
CREATE TABLE device (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  exclusive   INTEGER NOT NULL CHECK (exclusive IN (0,1)),
  created_at  INTEGER NOT NULL
);

CREATE TABLE resource (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  type        TEXT NOT NULL,
  amount      INTEGER NOT NULL CHECK (amount >= 1),
  device_id   TEXT REFERENCES device(id) ON DELETE SET NULL,
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL
);
CREATE INDEX idx_resource_device ON resource(device_id);
CREATE INDEX idx_resource_type   ON resource(type);

-- ============== 食材 ==============
CREATE TABLE ingredient (
  id            TEXT PRIMARY KEY,
  name          TEXT NOT NULL UNIQUE,
  default_unit  TEXT,
  category      TEXT NOT NULL,
  usage_count   INTEGER NOT NULL DEFAULT 0,
  archived      INTEGER NOT NULL DEFAULT 0 CHECK (archived IN (0,1)),
  created_at    INTEGER NOT NULL
);
CREATE INDEX idx_ingredient_archived ON ingredient(archived);
CREATE INDEX idx_ingredient_category ON ingredient(category);

-- ============== 菜谱 ==============
CREATE TABLE recipe (
  id           TEXT PRIMARY KEY,
  name         TEXT NOT NULL UNIQUE,
  dish_name    TEXT NOT NULL,
  description  TEXT,
  servings     INTEGER NOT NULL CHECK (servings >= 1),
  immutable    INTEGER NOT NULL DEFAULT 1 CHECK (immutable IN (0,1)),
  created_at   INTEGER NOT NULL,
  updated_at   INTEGER NOT NULL
);
CREATE INDEX idx_recipe_dish_name ON recipe(dish_name);

CREATE TABLE recipe_ingredient (
  recipe_id      TEXT NOT NULL REFERENCES recipe(id)     ON DELETE CASCADE,
  ingredient_id  TEXT NOT NULL REFERENCES ingredient(id) ON DELETE RESTRICT,
  amount         REAL NOT NULL,
  unit           TEXT NOT NULL,
  optional       INTEGER NOT NULL DEFAULT 0 CHECK (optional IN (0,1)),
  PRIMARY KEY (recipe_id, ingredient_id)
);
CREATE INDEX idx_recipe_ing_recipe ON recipe_ingredient(recipe_id);
CREATE INDEX idx_recipe_ing_ing    ON recipe_ingredient(ingredient_id);

-- ============== 步骤 ==============
CREATE TABLE step (
  id              TEXT PRIMARY KEY,
  recipe_id       TEXT NOT NULL REFERENCES recipe(id) ON DELETE CASCADE,
  order_index     INTEGER NOT NULL,
  description     TEXT NOT NULL,
  duration_sec    INTEGER NOT NULL CHECK (duration_sec >= 0),
  needs_attention INTEGER NOT NULL CHECK (needs_attention IN (0,1))
);
CREATE INDEX idx_step_recipe ON step(recipe_id);

CREATE TABLE step_resource (
  step_id      TEXT NOT NULL REFERENCES step(id)     ON DELETE CASCADE,
  resource_id  TEXT NOT NULL REFERENCES resource(id) ON DELETE RESTRICT,
  count        INTEGER NOT NULL DEFAULT 1 CHECK (count >= 1),
  PRIMARY KEY (step_id, resource_id)
);

CREATE TABLE step_dependency (
  step_id      TEXT NOT NULL REFERENCES step(id) ON DELETE CASCADE,
  depends_on   TEXT NOT NULL REFERENCES step(id) ON DELETE CASCADE,
  PRIMARY KEY (step_id, depends_on),
  CHECK (step_id <> depends_on)
);

-- ============== 烹饪历史 ==============
CREATE TABLE cooking_session (
  id                   TEXT PRIMARY KEY,
  date                 TEXT NOT NULL,
  status               TEXT NOT NULL CHECK (status IN ('planning','cooking','done')),
  notes                TEXT,
  immutable            INTEGER NOT NULL DEFAULT 0 CHECK (immutable IN (0,1)),
  resources_snapshot   TEXT NOT NULL,
  total_duration_sec   INTEGER NOT NULL DEFAULT 0,
  created_at           INTEGER NOT NULL,
  updated_at           INTEGER NOT NULL
);
CREATE INDEX idx_session_date   ON cooking_session(date);
CREATE INDEX idx_session_status ON cooking_session(status);

CREATE TABLE cooking_session_recipe (
  session_id   TEXT NOT NULL REFERENCES cooking_session(id) ON DELETE CASCADE,
  recipe_id    TEXT NOT NULL REFERENCES recipe(id)          ON DELETE RESTRICT,
  PRIMARY KEY (session_id, recipe_id)
);

CREATE TABLE scheduled_step (
  id           TEXT PRIMARY KEY,
  session_id   TEXT NOT NULL REFERENCES cooking_session(id) ON DELETE CASCADE,
  step_id      TEXT NOT NULL REFERENCES step(id)            ON DELETE RESTRICT,
  recipe_id    TEXT NOT NULL REFERENCES recipe(id)          ON DELETE RESTRICT,
  start_sec    INTEGER NOT NULL CHECK (start_sec >= 0),
  end_sec      INTEGER NOT NULL CHECK (end_sec >= start_sec)
);
CREATE INDEX idx_sched_session ON scheduled_step(session_id);

-- ============== 应用偏好 ==============
CREATE TABLE app_setting (
  key    TEXT PRIMARY KEY,
  value  TEXT NOT NULL
);

INSERT INTO _meta(key, value) VALUES ('schema_version', '1');
```

### 6.3 `src/types.ts`（行类型）

```typescript
export interface DeviceRow {
  id: string; name: string; exclusive: number; created_at: number;
}
export interface ResourceRow {
  id: string; name: string; type: string; amount: number;
  device_id: string | null; created_at: number; updated_at: number;
}
export interface IngredientRow {
  id: string; name: string; default_unit: string | null; category: string;
  usage_count: number; archived: number; created_at: number;
}
export interface RecipeRow {
  id: string; name: string; dish_name: string; description: string | null;
  servings: number; immutable: number; created_at: number; updated_at: number;
}
export interface RecipeIngredientRow {
  recipe_id: string; ingredient_id: string; amount: number; unit: string; optional: number;
}
export interface StepRow {
  id: string; recipe_id: string; order_index: number; description: string;
  duration_sec: number; needs_attention: number;
}
export interface StepResourceRow {
  step_id: string; resource_id: string; count: number;
}
export interface StepDependencyRow {
  step_id: string; depends_on: string;
}
export interface CookingSessionRow {
  id: string; date: string;
  status: "planning" | "cooking" | "done";
  notes: string | null; immutable: number;
  resources_snapshot: string;
  total_duration_sec: number; created_at: number; updated_at: number;
}
export interface CookingSessionRecipeRow {
  session_id: string; recipe_id: string;
}
export interface ScheduledStepRow {
  id: string; session_id: string; step_id: string; recipe_id: string;
  start_sec: number; end_sec: number;
}
export interface AppSettingRow {
  key: string; value: string;
}
```

### 6.4 `src/sql.d.ts`

```typescript
declare module "*.sql?raw" {
  const content: string;
  export default content;
}
```

### 6.5 `src/index.ts`

```typescript
import v1Init from "./migrations/v1__init.sql?raw";

export * from "./types";

export interface Migration {
  version: number;
  name: string;
  sql: string;
}

export const migrations: Migration[] = [
  { version: 1, name: "init", sql: v1Init },
];

/**
 * Migration runner 约定（应用层实现）：
 *   1. 确保 _meta 表存在
 *   2. 读取当前 schema_version (不存在视为 0)
 *   3. 顺序执行所有 version > current 的 migration（每个事务）
 *   4. 完成后写入 _meta.schema_version
 */
```

> **注意**：`?raw` 后缀仅 Vite 原生支持。若 NestJS 端也要引用本包（例如生成 schema 文档），可改为运行时 `fs.readFileSync`。**当前架构下后端不引用此包**，因此只需保证 Vite 端可用。

---

## 7. LLM Schema（`packages/recipe-schema`）

### 7.1 包元信息

`packages/recipe-schema/package.json`：

```json
{
  "name": "@smart-cooking/recipe-schema",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "main": "./src/index.ts",
  "types": "./src/index.ts",
  "scripts": {
    "typecheck": "tsc --noEmit",
    "clean": "rm -rf dist"
  },
  "dependencies": {
    "@smart-cooking/shared-types": "workspace:*",
    "zod": "^3.24.1",
    "zod-to-json-schema": "^3.24.1"
  },
  "devDependencies": { "typescript": "^5.7.2" }
}
```

### 7.2 `src/shared.ts`

```typescript
import { z } from "zod";

export const ResourceForLlm = z.object({
  resourceId: z.string().min(1),
  name: z.string(),
  type: z.string(),
});
export type ResourceForLlm = z.infer<typeof ResourceForLlm>;

export const StepResourceDraft = z.object({
  resourceId: z.string().min(1),
  count: z.number().int().min(1).max(10),
});
export type StepResourceDraft = z.infer<typeof StepResourceDraft>;

export const StepDraft = z.object({
  tempId: z.string().regex(/^s\d+$/),
  description: z.string().min(1).max(500),
  durationSec: z.number().int().min(1).max(7200),
  needsAttention: z.boolean(),
  resources: z.array(StepResourceDraft).min(1).max(8),
  dependsOn: z.array(z.string().regex(/^s\d+$/)),
});
export type StepDraft = z.infer<typeof StepDraft>;

export const IngredientDraft = z.object({
  name: z.string().min(1).max(50),
  amount: z.number().min(0),
  unit: z.string().max(20),
  optional: z.boolean(),
  category: z.enum([
    "vegetable","meat","seafood","grain",
    "seasoning","dairy","fruit","other",
  ]),
});
export type IngredientDraft = z.infer<typeof IngredientDraft>;
```

### 7.3 `src/parse-input.ts`

```typescript
import { z } from "zod";
import { ResourceForLlm } from "./shared";

export const ParseRecipeInput = z.object({
  dishName: z.string().min(1).max(50),
  preferences: z.string().max(200).optional(),
  servings: z.number().int().min(1).max(20).default(2),
  availableResources: z.array(ResourceForLlm).min(1),
  availableIngredients: z.array(z.string()).optional(),
});
export type ParseRecipeInput = z.infer<typeof ParseRecipeInput>;
```

### 7.4 `src/parse-output.ts`

```typescript
import { z } from "zod";
import { IngredientDraft, StepDraft } from "./shared";

export const ParseRecipeOutput = z.object({
  recipeName: z.string().min(1).max(60),
  dishName: z.string().min(1).max(50),
  description: z.string().max(500).optional(),
  servings: z.number().int().min(1).max(20),
  ingredients: z.array(IngredientDraft).min(1).max(30),
  steps: z.array(StepDraft).min(1).max(20),
}).superRefine((data, ctx) => {
  const ids = data.steps.map(s => s.tempId);
  const seen = new Set<string>();
  for (let i = 0; i < ids.length; i++) {
    if (seen.has(ids[i])) {
      ctx.addIssue({ code: "custom", path: ["steps", i, "tempId"],
        message: `tempId "${ids[i]}" 重复` });
    }
    seen.add(ids[i]);
  }
  const idSet = new Set(ids);
  data.steps.forEach((s, i) => {
    s.dependsOn.forEach(d => {
      if (!idSet.has(d)) {
        ctx.addIssue({ code: "custom", path: ["steps", i, "dependsOn"],
          message: `dependsOn "${d}" 不存在` });
      }
      if (d === s.tempId) {
        ctx.addIssue({ code: "custom", path: ["steps", i, "dependsOn"],
          message: `步骤 ${s.tempId} 不能依赖自身` });
      }
    });
  });
});
export type ParseRecipeOutput = z.infer<typeof ParseRecipeOutput>;
```

### 7.5 `src/refine-input.ts`

```typescript
import { z } from "zod";
import { ResourceForLlm, IngredientDraft } from "./shared";
import { ParseRecipeOutput } from "./parse-output";

export const RefineRecipeInput = z.object({
  originalRecipe: ParseRecipeOutput,
  adjustedIngredients: z.array(IngredientDraft),
  preferences: z.string().max(200).optional(),
  availableResources: z.array(ResourceForLlm).min(1),
});
export type RefineRecipeInput = z.infer<typeof RefineRecipeInput>;
```

### 7.6 `src/refine-output.ts`

```typescript
export { ParseRecipeOutput as RefineRecipeOutput } from "./parse-output";
```

### 7.7 `src/index.ts`

```typescript
import { z } from "zod";
import type { LlmConfig } from "@smart-cooking/shared-types";

export {
  ResourceForLlm, StepResourceDraft, StepDraft, IngredientDraft,
} from "./shared";
export { ParseRecipeInput } from "./parse-input";
export { ParseRecipeOutput } from "./parse-output";
export { RefineRecipeInput } from "./refine-input";
export { RefineRecipeOutput } from "./refine-output";

export type { ResourceForLlm as ResourceForLlmType,
  StepResourceDraft as StepResourceDraftType,
  StepDraft as StepDraftType,
  IngredientDraft as IngredientDraftType } from "./shared";
export type { ParseRecipeInput as ParseRecipeInputType } from "./parse-input";
export type { ParseRecipeOutput as ParseRecipeOutputType } from "./parse-output";
export type { RefineRecipeInput as RefineRecipeInputType } from "./refine-input";
export type { RefineRecipeOutput as RefineRecipeOutputType } from "./refine-output";

export class LlmValidationError extends Error {
  constructor(
    message: string,
    public readonly zodErrors: z.ZodIssue[],
  ) {
    super(message);
    this.name = "LlmValidationError";
  }
}

export interface LlmCallOptions {
  maxRetries?: number;       // 默认 1
}

import type { ParseRecipeInput as PIType } from "./parse-input";
import type { ParseRecipeOutput as POType } from "./parse-output";
import type { RefineRecipeInput as RIType } from "./refine-input";
import type { RefineRecipeOutput as ROType } from "./refine-output";

export interface LlmService {
  parseRecipe(input: PIType, cfg: LlmConfig, opts?: LlmCallOptions): Promise<POType>;
  refineRecipe(input: RIType, cfg: LlmConfig, opts?: LlmCallOptions): Promise<ROType>;
}
```

---

## 8. 调度算法（`packages/scheduler`）

### 8.1 包元信息

`packages/scheduler/package.json`：

```json
{
  "name": "@smart-cooking/scheduler",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "main": "./src/index.ts",
  "types": "./src/index.ts",
  "scripts": {
    "typecheck": "tsc --noEmit",
    "test": "vitest run",
    "lint": "eslint .",
    "clean": "rm -rf dist coverage"
  },
  "dependencies": {
    "@smart-cooking/shared-types": "workspace:*"
  },
  "devDependencies": {
    "typescript": "^5.7.2",
    "vitest": "^2.1.0",
    "eslint": "^9.17.0",
    "@smart-cooking/eslint-config": "workspace:*"
  }
}
```

### 8.2 算法选型

**Resource-Constrained Project Scheduling Problem (RCPSP)** 的启发式：
**List Scheduling + Critical Path Priority**。

### 8.3 输入 / 输出

```typescript
// src/types.ts
import type {
  Recipe, Step, Resource, Device, RecipeId, StepId, ResourceId, ScheduledStep,
} from "@smart-cooking/shared-types";

export interface ScheduleInput {
  recipes: Array<{ recipe: Recipe; steps: Step[] }>;
  resources: Resource[];
  devices: Device[];
  startSec?: number;
}

export interface ScheduleOutput {
  totalDurationSec: number;
  timeline: ScheduledStep[];
  warnings: ScheduleWarning[];
}

export type ScheduleWarning =
  | { kind: "resourceTight"; resourceId: ResourceId; peakUsage: number; capacity: number }
  | { kind: "criticalPathLong"; recipeId: RecipeId; durationSec: number }
  | { kind: "snapshotMissingResource"; resourceId: ResourceId; usedByStepId: StepId };

export interface StepWithRecipe {
  recipeId: RecipeId;
  step: Step;
}
```

### 8.4 文件结构

```
packages/scheduler/
├── src/
│   ├── index.ts            # 仅导出 schedule() + 类型 + 错误类
│   ├── types.ts
│   ├── errors.ts
│   ├── graph.ts            # 拓扑序、环检测、关键路径
│   ├── resource-pool.ts    # 资源占用追踪 + exclusive device
│   ├── list-scheduler.ts   # 主算法
│   └── validators.ts
├── tests/
│   ├── single-recipe.test.ts
│   ├── multi-recipe-parallel.test.ts
│   ├── resource-contention.test.ts
│   ├── exclusive-device.test.ts
│   ├── attention-conflict.test.ts
│   └── error-cases.test.ts
├── eslint.config.js
└── vitest.config.ts
```

### 8.5 错误类

```typescript
// src/errors.ts
export type SchedulerErrorCode =
  | "CYCLE_DETECTED"
  | "DEADLOCK"
  | "INVALID_INPUT"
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
```

### 8.6 主流程（5 阶段）

1. **预处理**：合并所有 step 到全局数组（带 `recipeId`），构建 DAG。
2. **环检测**：DFS 三色法（white/gray/black），发现 gray→gray 边即环 → `CYCLE_DETECTED`。
3. **资源校验**（`validators.ts`）：
   - 单步资源 `count > capacity` → `STEP_RESOURCE_EXCEEDS_CAPACITY`
   - 资源在快照中不存在 → 加 `snapshotMissingResource` warning（不报错）
4. **关键路径**：反向拓扑序，`longestPathToSink(s) = s.duration + max(后继.longestPath)`，作为 priority。
5. **List Scheduling 主循环**：
   - `readyQueue`：依赖已完成的 step，按 priority 降序
   - `running`：正在执行的 step，按 endSec 升序
   - 每轮：
     1. 遍历 readyQueue 按 priority 高到低，检查 `resourcePool.canAllocate()`，能分配的全部启动
     2. 若 readyQueue 仍非空但 running 也空 → `DEADLOCK`
     3. 推进 clock 到 `min(running.endSec)`
     4. 释放完成的 step；其后继若依赖全部完成则进入 readyQueue

### 8.7 资源占用规则

`resource-pool.ts` 实现：

- 普通资源：维护 `Map<ResourceId, remaining>`，`canAllocate(refs)` 要求每个 ref 的 `remaining[id] >= count`
- `device.exclusive=true`：维护 `Map<DeviceId, activeResourceId | null>`：
  - 占用同 device 的不同 resource → 冲突
  - 占用同 device 的同一 resource → 仅受 amount 限制

### 8.8 `src/index.ts` 导出契约

```typescript
export { schedule } from "./list-scheduler";
export type {
  ScheduleInput, ScheduleOutput, ScheduleWarning, StepWithRecipe,
} from "./types";
export { SchedulerError } from "./errors";
export type { SchedulerErrorCode } from "./errors";
```

### 8.9 必须通过的测试用例

| 文件                            | 用例                                                                |
| ------------------------------- | ------------------------------------------------------------------- |
| `single-recipe.test.ts`         | 线性 step 总时长=Σduration；含并行 step 总时长=critical path        |
| `multi-recipe-parallel.test.ts` | 两菜谱无依赖完全并行；共享灶头 amount=2 时第三步等待                |
| `resource-contention.test.ts`   | 单步资源超总量抛 `STEP_RESOURCE_EXCEEDS_CAPACITY`                   |
| `exclusive-device.test.ts`      | 微烤一体机不能同时用微波+烤箱                                       |
| `attention-conflict.test.ts`    | 两个 needsAttention=true 的 step 占用唯一 cook 资源 → 串行          |
| `error-cases.test.ts`           | 环 → `CYCLE_DETECTED`；死锁 → `DEADLOCK`；快照缺资源 → warning 不抛 |

`vitest.config.ts`：

```typescript
import { defineConfig } from "vitest/config";
export default defineConfig({
  test: { environment: "node", coverage: { provider: "v8" } },
});
```

---

## 9. LLM 集成（API 端）

### 9.1 Provider 抽象

```
apps/api/src/modules/llm/
├── interfaces/llm-provider.interface.ts
├── providers/
│   ├── deepseek.provider.ts
│   ├── openai.provider.ts
│   └── claude.provider.ts
├── prompts/
│   ├── parse.system.md
│   ├── parse.user.md
│   ├── refine.system.md
│   └── refine.user.md
├── prompt.service.ts
├── llm.service.ts
└── llm.module.ts
```

`llm-provider.interface.ts`:

```typescript
import type { LlmProviderName } from "@smart-cooking/shared-types";

export interface LlmGenerateOptions {
  apiKey: string;
  model?: string;
  baseUrl?: string;
  signal: AbortSignal;
  temperature?: number;       // 默认 0.3
  maxTokens?: number;         // 默认 4000
}

export interface LlmProvider {
  readonly name: LlmProviderName;
  /** 返回原始 JSON 字符串 */
  generate(systemPrompt: string, userPrompt: string, opts: LlmGenerateOptions): Promise<string>;
}
```

### 9.2 默认 Provider 配置

| Provider | 默认 model                | response_format         | SDK                 | baseUrl                    |
| -------- | ------------------------- | ----------------------- | ------------------- | -------------------------- |
| DeepSeek | `deepseek-chat`           | `{type: "json_object"}` | `openai`            | `https://api.deepseek.com` |
| OpenAI   | `gpt-4o-mini`             | `{type: "json_object"}` | `openai`            | 默认                       |
| Claude   | `claude-3-5-haiku-latest` | tool use（强制 JSON）   | `@anthropic-ai/sdk` | 默认                       |

> 全部 Provider 用 `temperature=0.3`、`maxTokens=4000`，超时 90s。

### 9.3 LLM Service 调用流程

```
LlmService.parseRecipe(input, cfg, opts):
  1. ParseRecipeInput.parse(input)  -> 失败抛 ZodError -> 全局过滤 → 400 VALIDATION_ERROR
  2. 渲染 prompt:
        sys = renderTemplate('parse.system.md', input)
        usr = renderTemplate('parse.user.md',   input)
  3. 选 Provider:
        - cfg.provider==='deepseek' → 用环境变量 DEEPSEEK_API_KEY
        - 其他 → 必须 cfg.apiKey, 否则 throw → 400 LLM_KEY_MISSING
  4. AbortController(90s) + provider.generate(sys, usr, ...)
     - AbortError → 504 LLM_TIMEOUT
     - HTTP 429 → 429 LLM_RATE_LIMITED
     - HTTP 4xx/5xx → 502 LLM_PROVIDER_ERROR
  5. JSON.parse → ParseRecipeOutput.parse
  6. ZodError 且 retries-- > 0:
        把错误信息按 §9.5 模板拼到 user prompt 末尾, 回到 4
  7. 仍失败 → throw LlmValidationError → 422 LLM_VALIDATION_FAILED
  8. 成功 → 返回结果
```

`refineRecipe` 流程同。默认 `maxRetries=1`。

### 9.4 Prompt 模板（必须按字逐字创建）

#### `prompts/parse.system.md`

```markdown
你是一名专业的中餐烹饪规划助手。任务是为家用厨房（以燃气灶为主）生成结构化菜谱。

# 输入
- 菜名 (dishName)
- 用户偏好 (preferences, 可选)
- 份数 (servings)
- 厨房可用资源列表 (availableResources)，每条含 { resourceId, name, type }
- 用户已有食材列表 (availableIngredients, 可选)，仅作参考，不强制使用

# 输出（严格 JSON，不要任何解释或代码块包裹）
- recipeName: string，必须包含变体后缀以示区分。规则：
    - 如果有 preferences，附加在括号内，如 "花菜炒肉（减辣）"
    - 如果无 preferences，附加 "（经典）"，如 "花菜炒肉（经典）"
- dishName: 复述输入的菜名，去除变体修饰
- description: 一句话简介（≤60 字），可省略
- servings: 复述输入份数
- ingredients: 数组，每项 { name, amount, unit, optional, category }
  category 取值: vegetable | meat | seafood | grain | seasoning | dairy | fruit | other
- steps: 数组，每项 {
    tempId,            // "s1", "s2", ... 顺序递增
    description,       // 一句话描述本步动作（≤80 字）
    durationSec,       // 估算时长，秒
    needsAttention,    // 是否需要人盯着（炒、煎、需持续操作 → true；炖、烤、等水开 → false）
    resources: [{ resourceId, count }],
    dependsOn: ["s0"]  // 必须先完成才能开始的步骤的 tempId 列表
  }

# 关键约束
1. resources 中的 resourceId 必须从 availableResources 给出的 id 中选择，不得编造。
2. dependsOn 必须使用同次响应内已出现的 tempId（拓扑序：被依赖的 tempId 必须在前）。
3. 同一菜内允许并行步骤（无依赖关系），尽量挖掘并行空间：
   - "切菜" 与 "烧水" 可并行 (无依赖)
   - "炖煮" 等待期间可并行其他步骤 (needsAttention=false 释放人手)
4. 步骤粒度：每步建议 30 秒~10 分钟，过长的步骤拆开（除非整体不可分，如长时炖煮）。
5. 资源占用要真实：
   - 切菜需要 cuttingBoard + knife + cook
   - 炒菜需要 stove + pan + cook
   - 炖煮（无需盯着）需要 stove + pot, 不需要 cook
6. 输出必须是合法 JSON，字段顺序无要求。
7. 不要输出额外字段。
8. 不要使用 markdown 代码块包裹。
```

#### `prompts/parse.user.md`

```markdown
请为以下输入生成菜谱：

菜名: {{dishName}}
{{#preferences}}用户偏好: {{preferences}}{{/preferences}}
份数: {{servings}}

可用资源（仅可从此列表选择 resourceId）:
{{#availableResources}}
- {{resourceId}}: {{name}} (type={{type}})
{{/availableResources}}

{{#availableIngredients}}
用户已有食材（参考）:
{{availableIngredients}}
{{/availableIngredients}}
```

#### `prompts/refine.system.md`

```markdown
你是一名专业的中餐烹饪规划助手。任务是根据用户调整后的食材列表，重新生成结构化菜谱。

# 输入
- 原菜谱 (originalRecipe)，作为参考
- 调整后的食材列表 (adjustedIngredients) — 可能新增、删除或修改原食材
- 用户偏好 (preferences, 可选)
- 厨房可用资源 (availableResources)

# 输出
与原菜谱完全相同的 JSON 结构（参见 parse system prompt 的输出格式）。

# 关键约束
1. recipeName 应反映本次调整。规则：
   - 若食材变化显著（新增/删除主食材）→ 在原 recipeName 基础上新增后缀，如 "（去花菜版）"
   - 若仅调整调味料 → 保留原 recipeName
2. ingredients 必须严格匹配 adjustedIngredients 列表（份量与单位可由你重新估算）。
3. steps 应根据新食材重新规划，删除不再需要的步骤、增补新步骤。
4. 资源、依赖、tempId 等约束与 parse 阶段相同。
5. 输出必须是合法 JSON，不要包裹代码块。
```

#### `prompts/refine.user.md`

```markdown
请根据以下调整重新生成菜谱：

# 原菜谱
{{originalRecipeJson}}

# 调整后的食材列表
{{adjustedIngredientsJson}}

{{#preferences}}# 用户偏好
{{preferences}}{{/preferences}}

# 可用资源
{{#availableResources}}
- {{resourceId}}: {{name}} (type={{type}})
{{/availableResources}}
```

### 9.5 校验失败重试 Prompt 拼接

当 Zod 校验失败需要重试时，将以下文本**附加到原 user prompt 末尾**重新调用：

```markdown

# 上一次响应校验失败
你的上一次输出未能通过 Schema 校验，错误如下：

{{zodErrorList}}

请修正后重新输出完整菜谱（严格 JSON，无代码块）。
```

`zodErrorList` 格式：每个 issue 一行 `- path[a.b.c]: message`。

### 9.6 错误码到 HTTP 映射

| 内部异常                | HTTP | code                                                                     |
| ----------------------- | ---- | ------------------------------------------------------------------------ |
| `ZodError`（pipe 抛）   | 400  | `VALIDATION_ERROR`                                                       |
| `LlmValidationError`    | 422  | `LLM_VALIDATION_FAILED`                                                  |
| `AbortError`（超时）    | 504  | `LLM_TIMEOUT`                                                            |
| Provider 4xx 非 429     | 502  | `LLM_PROVIDER_ERROR`                                                     |
| Provider 429            | 429  | `LLM_RATE_LIMITED`                                                       |
| 缺 apiKey               | 400  | `LLM_KEY_MISSING`                                                        |
| `UnauthorizedException` | 401  | `AUTH_TOKEN_INVALID` / `AUTH_TOKEN_EXPIRED` / `AUTH_INVALID_CREDENTIALS` |
| 兜底                    | 500  | `INTERNAL_ERROR`                                                         |

---

## 10. API 契约（`apps/api/openapi.yaml`）

完整契约（agent 按字创建，可在不改变端点和 schema 形状的前提下补全 `ParseRecipeOutput` / `RefineRecipeInput` / `RefineRecipeOutput` 的详细字段）：

```yaml
openapi: 3.1.0
info:
  title: Smart Cooking API
  version: 0.1.0
  description: |
    LLM Gateway + Auth for Smart Cooking PWA.
    All business data lives in client-side SQLite Wasm.
servers:
  - url: https://www.liranius.com/smart-cooking/api
    description: Production
  - url: http://localhost:3001
    description: Local dev

security:
  - cookieAuth: []

components:
  securitySchemes:
    cookieAuth:
      type: apiKey
      in: cookie
      name: sc_token

  schemas:
    ErrorResponse:
      type: object
      required: [code, message]
      properties:
        code:
          type: string
          enum:
            - VALIDATION_ERROR
            - AUTH_INVALID_CREDENTIALS
            - AUTH_TOKEN_INVALID
            - AUTH_TOKEN_EXPIRED
            - LLM_VALIDATION_FAILED
            - LLM_PROVIDER_ERROR
            - LLM_TIMEOUT
            - LLM_RATE_LIMITED
            - LLM_KEY_MISSING
            - INTERNAL_ERROR
        message: { type: string }
        details:
          oneOf:
            - { type: array }
            - { type: object }

    LoginRequest:
      type: object
      required: [username, password]
      properties:
        username: { type: string, minLength: 1, maxLength: 50 }
        password: { type: string, minLength: 1, maxLength: 200 }

    UserInfo:
      type: object
      required: [username]
      properties:
        username: { type: string }

    LlmProviderName:
      type: string
      enum: [deepseek, openai, claude]

    LlmConfig:
      type: object
      required: [provider]
      properties:
        provider: { $ref: "#/components/schemas/LlmProviderName" }
        model: { type: string }
        apiKey: { type: string }
        baseUrl: { type: string }

    ResourceForLlm:
      type: object
      required: [resourceId, name, type]
      properties:
        resourceId: { type: string }
        name: { type: string }
        type: { type: string }

    IngredientDraft:
      type: object
      required: [name, amount, unit, optional, category]
      properties:
        name: { type: string, minLength: 1, maxLength: 50 }
        amount: { type: number, minimum: 0 }
        unit: { type: string, maxLength: 20 }
        optional: { type: boolean }
        category:
          type: string
          enum: [vegetable, meat, seafood, grain, seasoning, dairy, fruit, other]

    StepResourceDraft:
      type: object
      required: [resourceId, count]
      properties:
        resourceId: { type: string }
        count: { type: integer, minimum: 1, maximum: 10 }

    StepDraft:
      type: object
      required: [tempId, description, durationSec, needsAttention, resources, dependsOn]
      properties:
        tempId: { type: string, pattern: "^s\\d+$" }
        description: { type: string, minLength: 1, maxLength: 500 }
        durationSec: { type: integer, minimum: 1, maximum: 7200 }
        needsAttention: { type: boolean }
        resources:
          type: array
          minItems: 1
          maxItems: 8
          items: { $ref: "#/components/schemas/StepResourceDraft" }
        dependsOn:
          type: array
          items: { type: string, pattern: "^s\\d+$" }

    ParseRecipeInput:
      type: object
      required: [dishName, availableResources]
      properties:
        dishName: { type: string, minLength: 1, maxLength: 50 }
        preferences: { type: string, maxLength: 200 }
        servings: { type: integer, minimum: 1, maximum: 20, default: 2 }
        availableResources:
          type: array
          minItems: 1
          items: { $ref: "#/components/schemas/ResourceForLlm" }
        availableIngredients:
          type: array
          items: { type: string }

    ParseRecipeOutput:
      type: object
      required: [recipeName, dishName, servings, ingredients, steps]
      properties:
        recipeName: { type: string, minLength: 1, maxLength: 60 }
        dishName: { type: string, minLength: 1, maxLength: 50 }
        description: { type: string, maxLength: 500 }
        servings: { type: integer, minimum: 1, maximum: 20 }
        ingredients:
          type: array
          minItems: 1
          maxItems: 30
          items: { $ref: "#/components/schemas/IngredientDraft" }
        steps:
          type: array
          minItems: 1
          maxItems: 20
          items: { $ref: "#/components/schemas/StepDraft" }

    RefineRecipeInput:
      type: object
      required: [originalRecipe, adjustedIngredients, availableResources]
      properties:
        originalRecipe: { $ref: "#/components/schemas/ParseRecipeOutput" }
        adjustedIngredients:
          type: array
          items: { $ref: "#/components/schemas/IngredientDraft" }
        preferences: { type: string, maxLength: 200 }
        availableResources:
          type: array
          minItems: 1
          items: { $ref: "#/components/schemas/ResourceForLlm" }

    RefineRecipeOutput:
      $ref: "#/components/schemas/ParseRecipeOutput"

paths:
  /health:
    get:
      summary: 健康检查
      security: []
      responses:
        "200":
          description: OK
          content:
            application/json:
              schema:
                type: object
                required: [status, version, uptimeSec]
                properties:
                  status: { type: string, enum: [ok] }
                  version: { type: string }
                  uptimeSec: { type: number }

  /auth/login:
    post:
      summary: 登录
      security: []
      requestBody:
        required: true
        content:
          application/json:
            schema: { $ref: "#/components/schemas/LoginRequest" }
      responses:
        "200":
          description: 登录成功，Set-Cookie sc_token
          headers:
            Set-Cookie: { schema: { type: string } }
          content:
            application/json:
              schema: { $ref: "#/components/schemas/UserInfo" }
        "401":
          description: 用户名或密码错误
          content:
            application/json:
              schema: { $ref: "#/components/schemas/ErrorResponse" }

  /auth/logout:
    post:
      summary: 登出
      responses:
        "204":
          description: 已清除 cookie
          headers:
            Set-Cookie: { schema: { type: string } }

  /auth/me:
    get:
      summary: 获取当前用户
      responses:
        "200":
          description: OK
          content:
            application/json:
              schema: { $ref: "#/components/schemas/UserInfo" }
        "401":
          description: 未登录
          content:
            application/json:
              schema: { $ref: "#/components/schemas/ErrorResponse" }

  /recipes/parse:
    post:
      summary: 从菜名生成菜谱
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              required: [llmConfig, input]
              properties:
                llmConfig: { $ref: "#/components/schemas/LlmConfig" }
                input: { $ref: "#/components/schemas/ParseRecipeInput" }
      responses:
        "200":
          description: OK
          content:
            application/json:
              schema: { $ref: "#/components/schemas/ParseRecipeOutput" }
        "400": { description: VALIDATION_ERROR / LLM_KEY_MISSING,
                 content: { application/json: { schema: { $ref: "#/components/schemas/ErrorResponse" } } } }
        "401": { description: 未登录,
                 content: { application/json: { schema: { $ref: "#/components/schemas/ErrorResponse" } } } }
        "422": { description: LLM_VALIDATION_FAILED,
                 content: { application/json: { schema: { $ref: "#/components/schemas/ErrorResponse" } } } }
        "429": { description: LLM_RATE_LIMITED,
                 content: { application/json: { schema: { $ref: "#/components/schemas/ErrorResponse" } } } }
        "502": { description: LLM_PROVIDER_ERROR,
                 content: { application/json: { schema: { $ref: "#/components/schemas/ErrorResponse" } } } }
        "504": { description: LLM_TIMEOUT,
                 content: { application/json: { schema: { $ref: "#/components/schemas/ErrorResponse" } } } }

  /recipes/refine:
    post:
      summary: 调整食材后重生成菜谱
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              required: [llmConfig, input]
              properties:
                llmConfig: { $ref: "#/components/schemas/LlmConfig" }
                input: { $ref: "#/components/schemas/RefineRecipeInput" }
      responses:
        "200":
          description: OK
          content:
            application/json:
              schema: { $ref: "#/components/schemas/RefineRecipeOutput" }
        "400": { content: { application/json: { schema: { $ref: "#/components/schemas/ErrorResponse" } } } }
        "401": { content: { application/json: { schema: { $ref: "#/components/schemas/ErrorResponse" } } } }
        "422": { content: { application/json: { schema: { $ref: "#/components/schemas/ErrorResponse" } } } }
        "429": { content: { application/json: { schema: { $ref: "#/components/schemas/ErrorResponse" } } } }
        "502": { content: { application/json: { schema: { $ref: "#/components/schemas/ErrorResponse" } } } }
        "504": { content: { application/json: { schema: { $ref: "#/components/schemas/ErrorResponse" } } } }
```

---

## 11. 基础设施

### 11.1 Nginx 片段（`infra/nginx/smart-cooking.conf`）

> 部署目的地：`/etc/nginx/snippets/apps/smart-cooking.conf`
> 主 server 配置 `/etc/nginx/sites-available/default` 需添加：
> `include /etc/nginx/snippets/apps/*.conf;`
> （部署脚本会提示用户首次手动加这一行）

```nginx
# Smart Cooking PWA - Nginx config snippet

# ====================================================
# 静态前端 (PWA)
# ====================================================
location /smart-cooking/ {
    alias /var/www/html/smart-cooking/;
    index index.html;
    try_files $uri $uri/ /smart-cooking/index.html;

    add_header X-Content-Type-Options "nosniff" always;
    add_header X-Frame-Options "DENY" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;

    location ~* ^/smart-cooking/assets/.*\.(js|css|woff2?|ttf|otf|png|jpg|jpeg|svg|webp|ico)$ {
        alias /var/www/html/smart-cooking/assets/;
        try_files /$1 =404;
        expires 1y;
        add_header Cache-Control "public, immutable";
        add_header X-Content-Type-Options "nosniff" always;
        access_log off;
    }

    location = /smart-cooking/index.html {
        alias /var/www/html/smart-cooking/index.html;
        add_header Cache-Control "no-cache, no-store, must-revalidate";
        expires 0;
    }
    location = /smart-cooking/sw.js {
        alias /var/www/html/smart-cooking/sw.js;
        add_header Cache-Control "no-cache, no-store, must-revalidate";
        expires 0;
    }
    location = /smart-cooking/registerSW.js {
        alias /var/www/html/smart-cooking/registerSW.js;
        add_header Cache-Control "no-cache, no-store, must-revalidate";
        expires 0;
    }
    location = /smart-cooking/manifest.webmanifest {
        alias /var/www/html/smart-cooking/manifest.webmanifest;
        add_header Cache-Control "no-cache";
        expires 0;
    }
}

# ====================================================
# API 反代到 NestJS
# ====================================================
location /smart-cooking/api/ {
    proxy_pass http://127.0.0.1:3001/;

    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto https;
    proxy_set_header X-Forwarded-Host $host;
    proxy_set_header X-Forwarded-Prefix /smart-cooking/api;

    proxy_read_timeout 120s;
    proxy_send_timeout 120s;
    proxy_connect_timeout 10s;
    proxy_buffering off;

    client_max_body_size 1m;

    add_header Cache-Control "no-store" always;
}
```

> **Swagger UI 仅在 dev 挂载，生产无需 nginx 配置。**

### 11.2 服务器初始化（`infra/deploy/server-bootstrap.sh`）

```bash
#!/usr/bin/env bash
# Smart Cooking - Server Bootstrap (Debian 12)
# 一次性初始化, 幂等. 用法: sudo bash server-bootstrap.sh
set -euo pipefail

readonly NODE_VERSION="20"
readonly DEPLOY_USER="${DEPLOY_USER:-$(logname 2>/dev/null || echo "$SUDO_USER")}"
readonly WEB_DIR="/var/www/html/smart-cooking"
readonly API_DIR="/opt/smart-cooking/api"
readonly LOG_DIR="/var/log/smart-cooking"
readonly RELEASES_DIR="/opt/smart-cooking/releases"
readonly NGINX_SNIPPET_DIR="/etc/nginx/snippets/apps"
readonly NGINX_SNIPPET="${NGINX_SNIPPET_DIR}/smart-cooking.conf"
readonly NGINX_DEFAULT="/etc/nginx/sites-available/default"

log()  { echo -e "\033[0;32m[bootstrap]\033[0m $*"; }
warn() { echo -e "\033[0;33m[bootstrap]\033[0m $*"; }

# 1. 系统包
log "Installing system packages..."
apt-get update -qq
apt-get install -y --no-install-recommends curl ca-certificates rsync

# 2. Node.js
if command -v node >/dev/null 2>&1 && node -v | grep -q "v${NODE_VERSION}"; then
  log "Node.js v${NODE_VERSION} already installed: $(node -v)"
else
  log "Installing Node.js v${NODE_VERSION}..."
  curl -fsSL "https://deb.nodesource.com/setup_${NODE_VERSION}.x" | bash -
  apt-get install -y nodejs
fi

# 3. pnpm + pm2
log "Installing pnpm + pm2..."
npm install -g pnpm@9 pm2@latest

# 4. 目录
log "Creating directories..."
mkdir -p "${WEB_DIR}" "${API_DIR}" "${LOG_DIR}" "${RELEASES_DIR}" "${NGINX_SNIPPET_DIR}"
chown -R "${DEPLOY_USER}:${DEPLOY_USER}" "${WEB_DIR}" "${API_DIR}" "${LOG_DIR}" "${RELEASES_DIR}"

# 5. PM2 开机自启
log "Setting up PM2 startup..."
env PATH="$PATH:/usr/bin" pm2 startup systemd \
    -u "${DEPLOY_USER}" --hp "/home/${DEPLOY_USER}" >/dev/null

# 6. Nginx include 提示
if ! grep -q "snippets/apps" "${NGINX_DEFAULT}" 2>/dev/null; then
  warn "═══════════════════════════════════════════════════════════════"
  warn "  ACTION REQUIRED: 编辑 ${NGINX_DEFAULT}"
  warn "  在 server { ... } 块内添加:"
  warn ""
  warn "      include /etc/nginx/snippets/apps/*.conf;"
  warn ""
  warn "  然后执行: sudo nginx -t && sudo systemctl reload nginx"
  warn "═══════════════════════════════════════════════════════════════"
fi

cat <<'EOF'

下一步:
  1. 编辑 /etc/nginx/sites-available/default, 加 include /etc/nginx/snippets/apps/*.conf;
  2. 在 GitHub 仓库 Secrets 配置:
       SSH_HOST, SSH_USER, SSH_PRIVATE_KEY, DEEPSEEK_API_KEY  (你已配置)
       OWNER_USERNAME (自定)
       OWNER_PASSWORD_HASH  → npx argon2-cli hash 'YourPwd'
       JWT_SECRET           → openssl rand -base64 48
  3. push main, GitHub Actions 自动部署

EOF
log "Bootstrap complete."
```

### 11.3 部署脚本

`infra/deploy/deploy.sh`（在 GitHub Actions runner 执行）：

```bash
#!/usr/bin/env bash
set -euo pipefail

readonly REMOTE="${SSH_USER}@${SSH_HOST}"
readonly RELEASE_DIR="/opt/smart-cooking/releases/$(date +%Y%m%d-%H%M%S)"

STAGE=$(mktemp -d)
trap "rm -rf $STAGE" EXIT
mkdir -p "$STAGE/api" "$STAGE/web" "$STAGE/nginx"

# api 产物
cp -r dist/api/dist "$STAGE/api/dist"
cp dist/api/package.json "$STAGE/api/"
cp dist/api/pm2.config.cjs "$STAGE/api/"
cp dist/api/pnpm-lock.yaml "$STAGE/" 2>/dev/null || true

# web 产物
cp -r dist/web/. "$STAGE/web/"

# nginx 与 remote-apply
cp infra/nginx/smart-cooking.conf "$STAGE/nginx/"
cp infra/deploy/remote-apply.sh "$STAGE/"
chmod +x "$STAGE/remote-apply.sh"

# .env
cat > "$STAGE/api/.env" <<EOF
NODE_ENV=production
PORT=3001
JWT_SECRET=${JWT_SECRET}
OWNER_USERNAME=${OWNER_USERNAME}
OWNER_PASSWORD_HASH=${OWNER_PASSWORD_HASH}
DEEPSEEK_API_KEY=${DEEPSEEK_API_KEY}
COOKIE_DOMAIN=www.liranius.com
COOKIE_PATH=/smart-cooking/api
LOG_DIR=/var/log/smart-cooking
EOF
chmod 600 "$STAGE/api/.env"

ssh "$REMOTE" "mkdir -p ${RELEASE_DIR}"
rsync -az --delete "$STAGE/" "${REMOTE}:${RELEASE_DIR}/"
ssh "$REMOTE" "bash ${RELEASE_DIR}/remote-apply.sh '${RELEASE_DIR}'"

echo "Deploy complete: https://www.liranius.com/smart-cooking/"
```

`infra/deploy/remote-apply.sh`（在目标服务器执行）：

```bash
#!/usr/bin/env bash
set -euo pipefail

readonly RELEASE_DIR="$1"
readonly API_DIR="/opt/smart-cooking/api"
readonly API_DIR_PREV="/opt/smart-cooking/api.prev"
readonly WEB_DIR="/var/www/html/smart-cooking"
readonly NGINX_SNIPPET="/etc/nginx/snippets/apps/smart-cooking.conf"
readonly RELEASES_KEEP=3

cd "$RELEASE_DIR/api"
pnpm install --prod --frozen-lockfile --ignore-scripts

# API 切换
if [ -d "$API_DIR" ]; then
  rm -rf "$API_DIR_PREV"
  mv "$API_DIR" "$API_DIR_PREV"
fi
mv "$RELEASE_DIR/api" "$API_DIR"

mkdir -p /var/log/smart-cooking

# PM2 reload
if pm2 describe smart-cooking-api >/dev/null 2>&1; then
  pm2 reload smart-cooking-api --update-env
else
  cd "$API_DIR"
  pm2 start pm2.config.cjs
  pm2 save
fi

# 健康检查
sleep 3
for i in 1 2 3 4 5; do
  if curl -fsS http://127.0.0.1:3001/health >/dev/null; then
    echo "API healthy."; break
  fi
  echo "Waiting... ($i/5)"; sleep 2
  if [ $i -eq 5 ]; then
    echo "Health check failed, rolling back..."
    rm -rf "$API_DIR"; mv "$API_DIR_PREV" "$API_DIR"
    pm2 reload smart-cooking-api --update-env
    exit 1
  fi
done

# Web
rsync -a --delete "$RELEASE_DIR/web/" "$WEB_DIR/"

# Nginx
sudo cp "$RELEASE_DIR/nginx/smart-cooking.conf" "$NGINX_SNIPPET"
sudo nginx -t && sudo systemctl reload nginx

# 清理旧 release
cd /opt/smart-cooking/releases
ls -1t | tail -n +$((RELEASES_KEEP + 1)) | xargs -r rm -rf

echo "Apply complete."
```

> ⚠️ `sudo nginx -t && sudo systemctl reload nginx` 要求部署用户在 sudoers 中无密码执行这两条命令。
> bootstrap 完成后用户需手动运行：
>
> ```bash
> echo "$DEPLOY_USER ALL=(root) NOPASSWD: /usr/sbin/nginx -t, /usr/bin/systemctl reload nginx, /bin/cp /opt/smart-cooking/releases/*/nginx/smart-cooking.conf /etc/nginx/snippets/apps/smart-cooking.conf" | sudo tee /etc/sudoers.d/smart-cooking
> sudo chmod 440 /etc/sudoers.d/smart-cooking
> ```

### 11.4 PM2 配置（`apps/api/pm2.config.cjs`）

```javascript
module.exports = {
  apps: [{
    name: "smart-cooking-api",
    script: "./dist/main.js",
    cwd: "/opt/smart-cooking/api",
    instances: 1,
    exec_mode: "fork",
    max_memory_restart: "200M",
    env: { NODE_ENV: "production" },
    out_file: "/var/log/smart-cooking/api-out.log",
    error_file: "/var/log/smart-cooking/api-err.log",
    merge_logs: true,
    time: true,
    kill_timeout: 5000,
    wait_ready: true,
    listen_timeout: 10000,
  }],
};
```

> NestJS `main.ts` 启动后必须调 `process.send?.("ready")`。

---

## 12. CI / CD（GitHub Actions）

### 12.1 `.github/workflows/ci.yml`

```yaml
name: CI

on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

jobs:
  ci:
    runs-on: ubuntu-latest
    timeout-minutes: 15
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
        with: { version: 9 }
      - uses: actions/setup-node@v4
        with: { node-version: 20, cache: pnpm }
      - run: pnpm install --frozen-lockfile
      - run: pnpm typecheck
      - run: pnpm lint
      - run: pnpm test
      - run: pnpm build

      - if: github.ref == 'refs/heads/main'
        uses: actions/upload-artifact@v4
        with:
          name: web-dist
          path: apps/web/dist
          retention-days: 7
      - if: github.ref == 'refs/heads/main'
        uses: actions/upload-artifact@v4
        with:
          name: api-dist
          path: |
            apps/api/dist
            apps/api/package.json
            apps/api/pm2.config.cjs
            pnpm-lock.yaml
            pnpm-workspace.yaml
            package.json
          retention-days: 7
```

### 12.2 `.github/workflows/deploy.yml`

```yaml
name: Deploy

on:
  workflow_run:
    workflows: ["CI"]
    types: [completed]
    branches: [main]
  workflow_dispatch:

concurrency:
  group: deploy-production
  cancel-in-progress: false

jobs:
  deploy:
    runs-on: ubuntu-latest
    if: ${{ github.event.workflow_run.conclusion == 'success' || github.event_name == 'workflow_dispatch' }}
    timeout-minutes: 15
    steps:
      - uses: actions/checkout@v4

      - uses: actions/download-artifact@v4
        with:
          name: web-dist
          path: dist/web
          run-id: ${{ github.event.workflow_run.id }}
          github-token: ${{ secrets.GITHUB_TOKEN }}

      - uses: actions/download-artifact@v4
        with:
          name: api-dist
          path: dist/api
          run-id: ${{ github.event.workflow_run.id }}
          github-token: ${{ secrets.GITHUB_TOKEN }}

      - name: Setup SSH
        run: |
          mkdir -p ~/.ssh
          echo "${{ secrets.SSH_PRIVATE_KEY }}" > ~/.ssh/id_ed25519
          chmod 600 ~/.ssh/id_ed25519
          ssh-keyscan -H ${{ secrets.SSH_HOST }} >> ~/.ssh/known_hosts

      - name: Deploy
        env:
          SSH_USER: ${{ secrets.SSH_USER }}
          SSH_HOST: ${{ secrets.SSH_HOST }}
          DEEPSEEK_API_KEY: ${{ secrets.DEEPSEEK_API_KEY }}
          OWNER_USERNAME: ${{ secrets.OWNER_USERNAME }}
          OWNER_PASSWORD_HASH: ${{ secrets.OWNER_PASSWORD_HASH }}
          JWT_SECRET: ${{ secrets.JWT_SECRET }}
        run: bash infra/deploy/deploy.sh
```

### 12.3 `docs/SECRETS.md` 内容大纲

````markdown
# GitHub Actions Secrets 配置指引

| Secret | 说明 | 生成方法 |
|---|---|---|
| `SSH_HOST` | 服务器 IP | `203.0.113.10` |
| `SSH_USER` | SSH 登录用户 | （已有） |
| `SSH_PRIVATE_KEY` | SSH 私钥（含开头 `-----BEGIN`） | （已有） |
| `DEEPSEEK_API_KEY` | DeepSeek API Key | （已有） |
| `OWNER_USERNAME` | 后端登录用户名 | 自定，如 `liranius` |
| `OWNER_PASSWORD_HASH` | argon2id 哈希 | 见下方 |
| `JWT_SECRET` | JWT 签名密钥 | `openssl rand -base64 48` |

## 生成 OWNER_PASSWORD_HASH

```bash
npx --yes argon2-cli@latest hash 'your-strong-password'
# 复制 $argon2id$... 整段
````

或在任意机器：

```bash
node -e "import('argon2').then(a => a.hash('your-pwd').then(console.log))"
```

## 生成 JWT_SECRET

```bash
openssl rand -base64 48
```

---

## 13. 编码工作计划（按阶段执行）

> agent **严格按阶段顺序**执行。每阶段完成后必须运行：
>
> ```bash
> pnpm install
> pnpm typecheck && pnpm lint && pnpm test && pnpm build
> ```
>
> 全部绿色才能进入下一阶段。每阶段至少 1 commit。

### 阶段 0：仓库脚手架

**目标**：建立 monorepo 基础结构，所有命令可空跑通过。

任务：

- [ ] 按 §3 创建顶层目录结构（空目录用 `.gitkeep`）
- [ ] 创建 §4.1 - §4.10 所有共享文件
- [ ] 创建空的 `apps/web`、`apps/api` 占位（仅 `package.json` 与最小 `tsconfig.json`，build/lint/test/typecheck 都用 `echo skip` 占位通过）
- [ ] 创建空的 `packages/shared-types`、`packages/recipe-schema`、`packages/scheduler`、`packages/sqlite-schema`、`packages/eslint-config`，每个含 `package.json` + 占位脚本
- [ ] `pnpm install` 成功
- [ ] `pnpm typecheck && pnpm lint && pnpm test && pnpm build` 全绿（可全部 skip）

**退出**：`pnpm install` 跑得通，turbo 可调度全部任务。

### 阶段 1：shared-types

**目标**：完整实现 §5 全部类型。

任务：

- [ ] 按 §5.2 - §5.9 创建所有文件
- [ ] `pnpm --filter @smart-cooking/shared-types typecheck` 通过
- [ ] 写一个简短 `README.md` 说明用途

### 阶段 2：sqlite-schema

**目标**：完整实现 §6。

任务：

- [ ] 按 §6.2 - §6.5 创建所有文件
- [ ] 在 `tsconfig.json` 加 `"resolveJsonModule": true`（用于将来 vite raw import 类型）
- [ ] 注意：本包 typecheck 时 `?raw` 后缀的 import 在裸 tsc 下会报错。**解决方案**：本包 tsconfig 加 `"types": []`，并在 `src/index.ts` 顶部用 `// @ts-expect-error vite raw import` 注解；或将 SQL 暂时以 `string` 字面量内联导入（推荐）：
  ```typescript
  // 推荐做法：让 sqlite-schema 不直接 import sql
  // 而是导出文件相对路径常量 + 由 web 端用 ?raw 引入
  export const v1InitSqlPath = "./migrations/v1__init.sql";
  ```
  > **agent 自行选择实现方式**，但必须保证 `pnpm --filter @smart-cooking/sqlite-schema typecheck` 通过。
- [ ] 写一个简短 `README.md`

### 阶段 3：recipe-schema

**目标**：完整实现 §7。

任务：

- [ ] 按 §7.2 - §7.7 创建所有文件
- [ ] 添加 zod 依赖
- [ ] `pnpm --filter @smart-cooking/recipe-schema typecheck` 通过

### 阶段 4：scheduler 算法 + 单测

**目标**：完整实现 §8，所有用例通过。

任务：

- [ ] 按 §8 创建文件结构
- [ ] 实现 `errors.ts` / `types.ts` / `validators.ts` / `graph.ts` / `resource-pool.ts` / `list-scheduler.ts`
- [ ] `index.ts` 仅导出 §8.8 列出的内容
- [ ] 编写 §8.9 列出的全部测试，**100% 必须通过**
- [ ] `pnpm --filter @smart-cooking/scheduler test` 全绿
- [ ] `pnpm --filter @smart-cooking/scheduler typecheck` 通过

### 阶段 5：API 骨架（auth + health）

**目标**：可启动后端，含登录、健康检查、Swagger UI（dev）。

任务：

- [ ] `apps/api/package.json` 加依赖：
  ```
  @nestjs/common, @nestjs/core, @nestjs/platform-express, @nestjs/jwt,
  @nestjs/passport, @nestjs/swagger, @nestjs/config,
  passport, passport-jwt, argon2, zod, joi, cookie-parser,
  reflect-metadata, rxjs,
  @smart-cooking/shared-types (workspace), @smart-cooking/recipe-schema (workspace)
  ```
  devDeps:
  ```
  @nestjs/cli, @nestjs/testing, @types/node, @types/cookie-parser, @types/passport-jwt,
  typescript, ts-node, vitest, @smart-cooking/eslint-config (workspace)
  ```
- [ ] `nest-cli.json`、`tsconfig.json`、`tsconfig.build.json` 标准 NestJS 配置
- [ ] `src/main.ts`：
  - 全局 `cookie-parser`
  - 全局 `ZodValidationPipe`
  - 全局 `GlobalExceptionFilter`（按 §9.6 错误映射）
  - `NODE_ENV !== 'production'` 时挂 Swagger UI 到 `/docs`
  - 启动后调 `process.send?.("ready")`
- [ ] `src/config/env.schema.ts`：用 Joi 校验 §14 列出的环境变量
- [ ] `src/common/`：
  - `pipes/zod-validation.pipe.ts`
  - `filters/global-exception.filter.ts`
  - `guards/jwt-auth.guard.ts`
- [ ] `modules/health/`：`GET /health` 返回 `{status, version, uptimeSec}`
- [ ] `modules/auth/`：
  - `POST /auth/login`（argon2 校验）
  - `POST /auth/logout`
  - `GET /auth/me`
  - `JwtStrategy` 从 cookie 取 token
  - cookie 属性按 §10 OpenAPI 描述
- [ ] 创建 `apps/api/openapi.yaml`（按 §10 完整内容）
- [ ] `apps/api/.env.example`：
  ```
  NODE_ENV=development
  PORT=3001
  JWT_SECRET=devsecret
  OWNER_USERNAME=admin
  OWNER_PASSWORD_HASH=$argon2id$...
  DEEPSEEK_API_KEY=sk-...
  COOKIE_DOMAIN=localhost
  COOKIE_PATH=/
  LOG_DIR=./logs
  ```

**退出**：本地 `pnpm --filter @smart-cooking/api start:dev` 起，curl /health 200，登录、me、logout 端到端走通。

### 阶段 6：API LLM 模块

**目标**：实现 `/recipes/parse` 和 `/recipes/refine`。

任务：

- [ ] 加依赖 `openai`、`@anthropic-ai/sdk`、`mustache`、`@types/mustache`
- [ ] 按 §9.1 创建 `modules/llm/` 与 `modules/recipe/`
- [ ] `prompts/*.md` 按 §9.4 完整创建
- [ ] `prompt.service.ts`：用 `mustache.render()` 渲染模板
- [ ] `providers/{deepseek,openai,claude}.provider.ts`：实现 §9.1 接口，按 §9.2 配置默认值
- [ ] `llm.service.ts`：实现 §9.3 完整流程（含重试 1 次 + §9.5 拼接）
- [ ] `recipe.controller.ts`：`POST /recipes/parse` 与 `/recipes/refine`，`@UseGuards(JwtAuthGuard)`
- [ ] `GlobalExceptionFilter` 按 §9.6 处理所有 LLM 异常
- [ ] 单测：用 mock provider 测重试机制（构造一次非法响应 → 重试 → 成功 / 仍失败 → 422）

**退出**：登录后 curl `/recipes/parse` 用真实 DeepSeek 跑通，返回合法 JSON；mock 测试覆盖错误路径。

### 阶段 7：Web 骨架

**目标**：可启动 PWA，含路由、暗色模式、登录页。

任务：

- [ ] `apps/web/package.json` 加依赖：
  ```
  react, react-dom, react-router-dom, zustand, @tanstack/react-query,
  react-hook-form, zod, @hookform/resolvers,
  tailwindcss, postcss, autoprefixer,
  class-variance-authority, clsx, tailwind-merge, lucide-react,
  vite-plugin-pwa, workbox-window,
  @sqlite.org/sqlite-wasm, uuid, dayjs,
  @smart-cooking/shared-types (workspace),
  @smart-cooking/recipe-schema (workspace),
  @smart-cooking/scheduler (workspace),
  @smart-cooking/sqlite-schema (workspace)
  ```
- [ ] `vite.config.ts`：
  ```
  base: '/smart-cooking/',
  plugins: [react(), VitePWA({ scope: '/smart-cooking/', ... })],
  resolve: { alias: { '@': '/src' } },
  assetsInclude: ['**/*.sql'],
  server: { proxy: { '/smart-cooking/api': 'http://localhost:3001' } },
  ```
- [ ] Tailwind + shadcn/ui 初始化
  - `darkMode: 'class'`
  - 引入 shadcn/ui CLI 生成基础组件（Button, Input, Dialog, Tabs, Toast 等）
- [ ] 路由 (`createBrowserRouter`，`basename="/smart-cooking"`)：
  - `/login`
  - `/today` (`/` 重定向)
  - `/recipes`
  - `/ingredients`
  - `/history`
  - `/resources`
  - `/settings`
- [ ] `useAuth()` Hook：启动时 `GET /auth/me`，未登录跳 `/login`
- [ ] `<RequireAuth>` Wrapper
- [ ] 暗色模式 Zustand store + `<ThemeProvider>`，持久化 localStorage
- [ ] 共享布局：桌面侧边导航 / 移动底部 tabbar
- [ ] `/login` 页：表单 + `POST /auth/login`，错误 toast

**退出**：dev server 起得来，能登录看到默认 `/today` 占位页，DevTools → Application → Service Worker 看到注册成功。

### 阶段 8：Web 数据层

**目标**：建立可工作的 SQLite 本地数据库。

任务：

- [ ] `src/db/sqlite.worker.ts`：用 SAHPool VFS 初始化 OPFS 数据库 `/smart-cooking.sqlite`，启动跑 migrations
- [ ] `src/db/client.ts`：主线程 client，通过 `Comlink` 桥接 worker（推荐）或自写 postMessage
- [ ] `src/db/repositories/`：
  - `resource.repo.ts`、`device.repo.ts`
  - `ingredient.repo.ts`
  - `recipe.repo.ts`（含 immutable 拦截）
  - `step.repo.ts`
  - `session.repo.ts`（含 `markStaleSessionsImmutable()`，应用启动时调用）
  - `app-setting.repo.ts`
- [ ] `src/db/mappers/`：行类型 ↔ 领域类型转换函数
- [ ] TanStack Query 集成：每个 repo 提供 `useXxxQuery` / `useXxxMutation`
- [ ] 导出/导入：
  - 导出：`sqlite3.capi.sqlite3_serialize` → `Blob` → `<a download>`
  - 导入：File → `sqlite3.capi.sqlite3_deserialize` → "覆盖"提示 → 跑 migration

**退出**：DevTools OPFS 看到 `.sqlite` 文件，刷新仍在；mapper 单测通过。

### 阶段 9：Web 资源配置页

**目标**：用户能管理厨房资源。

任务：

- [ ] `/resources` 页面：
  - 资源列表（按 type 分组）
  - 增删改、关联 device
  - 设备管理（含 exclusive 切换）
- [ ] 首次启动检测 DB 空 → 弹引导对话框 → 预置默认资源：
  ```
  cook (主厨, amount=1)
  stove (燃气灶, amount=2)
  pan (炒锅, amount=1)
  pot (汤锅, amount=1)
  cuttingBoard (砧板, amount=1)
  knife (菜刀, amount=1)
  bowl (碗, amount=4)
  plate (碟, amount=4)
  ```

**退出**：能 CRUD 资源 / 设备，能配置一个微烤一体机（`exclusive=true` + 子资源）。

### 阶段 10：Web 今日烹饪流（核心体验）

**目标**：完成需求 §1.2 的 1-3 项。

任务：

- [ ] `src/api/recipe.api.ts`：封装 `parseRecipe()`、`refineRecipe()`，含 abort、错误转 toast
- [ ] `/today` 页面分阶段：
  1. 菜名输入区：手输 + 多选已存菜谱
  2. 菜谱卡片：每张含食材 Tag 列表（勾选 / 反选 / 添加）+ "重新生成"
  3. 生成工序：调 `@smart-cooking/scheduler.schedule()`
  4. 执行视图：步骤清单 + 甘特图（SVG/div 自绘）
- [ ] CookingSession 状态机：
  - 进入 today → 创建/复用 today session
  - 点"开始烹饪" → status=cooking
  - 点"完成" → status=done
  - 资源快照：session 创建时深拷贝
- [ ] "另存为菜谱"按钮：弹框确认 recipeName + dishName 入库

**退出**：端到端体验：输入两道菜 → 生成菜谱 → 调整食材 → 生成工序 → 执行 → 完成。历史里能看到这次 session。

### 阶段 11：Web 列表管理页

任务：

- [ ] `/recipes`：分组、搜索、多选删除、查看详情（只读）、"导入到今日"
- [ ] `/ingredients`：分类筛选、多选删除（被引用转 archived）
- [ ] `/history`：日期倒序、跨日只读、"复制为今日计划"

**退出**：三页 CRUD 完整，immutable 约束 UI 上正确隐藏编辑按钮。

### 阶段 12：Web 设置页 + 导入导出

任务：

- [ ] `/settings`：
  - LLM provider 切换 + apiKey/model/baseUrl（存 `app_setting`）
  - 暗色模式切换
  - 导出 SQLite 文件
  - 导入 SQLite 文件（覆盖警告）
  - 关于：版本号、后端 health 状态

**退出**：切到 OpenAI 后调 parse 走 OpenAI 链路；导出再导入数据无损。

### 阶段 13：基础设施落地 + 文档

任务：

- [ ] 按 §11 创建 `infra/nginx/smart-cooking.conf`
- [ ] 按 §11.2 - §11.4 创建 `infra/deploy/server-bootstrap.sh`、`deploy.sh`、`remote-apply.sh`、`apps/api/pm2.config.cjs`
- [ ] 按 §12 创建 `.github/workflows/ci.yml`、`deploy.yml`
- [ ] 按 §12.3 创建 `docs/SECRETS.md`
- [ ] 主 `README.md` 按以下大纲：
  - 项目简介
  - 在线访问链接
  - 快速开始（开发）
  - 项目结构
  - 架构概览（链接 BLUEPRINT.md）
  - 部署（链接 docs/SECRETS.md）
  - 故障排查

**退出**：CI 全绿；服务器跑过 server-bootstrap.sh；push main 触发 deploy 成功；浏览器访问生产 URL 可登录使用。

## 14. 后端环境变量

| 变量                  | 用途                         | 必需 |
| --------------------- | ---------------------------- | ---- |
| `NODE_ENV`            | `production` / `development` | 是   |
| `PORT`                | 监听端口（默认 3001）        | 是   |
| `JWT_SECRET`          | JWT 签名密钥                 | 是   |
| `OWNER_USERNAME`      | 唯一登录用户名               | 是   |
| `OWNER_PASSWORD_HASH` | argon2id 哈希                | 是   |
| `DEEPSEEK_API_KEY`    | DeepSeek 服务端 key          | 是   |
| `COOKIE_DOMAIN`       | cookie 作用域                | 是   |
| `COOKIE_PATH`         | cookie 路径                  | 是   |
| `LOG_DIR`             | 日志目录                     | 否   |

---

## 15. 工作纪律（agent 必须遵守）

1. **不擅自修改 `BLUEPRINT.md`**。如发现矛盾或不合理处，**停下并报告**，不要自行假设。
2. **不引入未在 §2.3 列出的依赖**。如确需引入，需在 commit message 说明理由。
3. **每个阶段结束必须执行**：
   ```bash
   pnpm install
   pnpm typecheck && pnpm lint && pnpm test && pnpm build
   ```
   全部绿色才能进入下一阶段。
4. **commit 粒度**：每个阶段至少 1 commit，message 含阶段编号与简述（如 `feat(stage-4): scheduler core algorithm`）。
5. **类型优先**：宁可写 30 行类型也不写 `any`。`any` 仅允许出现在 `*.d.ts` 兼容声明中。
6. **错误处理统一**：后端走 `GlobalExceptionFilter`，前端走 TanStack Query 全局 onError → toast。
7. **测试**：scheduler 必须 100% 覆盖；其他模块覆盖关键路径即可。
8. **文档同步**：每个 package 的 README 在改动接口时同步更新。
9. **运行验证**：阶段 10 完成后必须在浏览器手动跑通端到端流程，截图保留在阶段 commit 描述中。
10. **生产 / 开发分离**：开发期可 mock LLM，但不得在生产代码路径残留 mock 逻辑。

---

## 16. 风险与已知约束

| 风险 / 约束                          | 缓解                                                            |
| ------------------------------------ | --------------------------------------------------------------- |
| 1G 内存可能吃紧                      | PM2 `max_memory_restart 200M`；不开多实例                       |
| OPFS 浏览器兼容（Safari 16.4+）      | 使用 SAHPool VFS 提升兼容性                                     |
| DeepSeek 不支持 json_schema 严格模式 | 用 `json_object` 模式 + Zod 强校验 + 重试 1 次                  |
| LLM 输出延迟可达 60s+                | Nginx `proxy_read_timeout 120s` + 前端不阻塞 UI                 |
| Service Worker 缓存陈旧              | manifest/sw.js 不缓存，资源带 hash                              |
| 单文件 Nginx default 改坏            | 用 snippet include，主文件改动最小                              |
| `?raw` import 与 NestJS 不兼容       | 后端不引用 sqlite-schema；如需 SQL 文本运行时 `fs.readFileSync` |

---

## 17. 附录

### 17.1 命令速查

```bash
# 开发
pnpm dev                                       # 同时启 web + api
pnpm --filter @smart-cooking/web dev
pnpm --filter @smart-cooking/api start:dev

# 类型 / lint / 测试
pnpm typecheck
pnpm lint
pnpm test
pnpm --filter @smart-cooking/scheduler test

# 构建
pnpm build
pnpm --filter @smart-cooking/web build
pnpm --filter @smart-cooking/api build

# 清理
pnpm clean
```

### 17.2 关键路径

| 项            | 路径                                                |
| ------------- | --------------------------------------------------- |
| 前端静态资源  | `/var/www/html/smart-cooking/`                      |
| 后端代码      | `/opt/smart-cooking/api/`                           |
| 后端 .env     | `/opt/smart-cooking/api/.env`                       |
| 后端日志      | `/var/log/smart-cooking/{api-out.log, api-err.log}` |
| Release 历史  | `/opt/smart-cooking/releases/`                      |
| Nginx snippet | `/etc/nginx/snippets/apps/smart-cooking.conf`       |
| PM2 进程名    | `smart-cooking-api`                                 |
| Node 监听     | `127.0.0.1:3001`                                    |
| 公网入口      | `https://www.liranius.com/smart-cooking/`           |
| API 入口      | `https://www.liranius.com/smart-cooking/api/`       |

### 17.3 GitHub Secrets 清单

| Secret                | 已配置    |
| --------------------- | --------- |
| `SSH_HOST`            | ✅        |
| `SSH_USER`            | ✅        |
| `SSH_PRIVATE_KEY`     | ✅        |
| `DEEPSEEK_API_KEY`    | ✅        |
| `OWNER_USERNAME`      | ⚠️ 待生成 |
| `OWNER_PASSWORD_HASH` | ⚠️ 待生成 |
| `JWT_SECRET`          | ⚠️ 待生成 |

详见 `docs/SECRETS.md`（阶段 13 创建）。

---

**蓝图结束。编码 agent 请从阶段 0 开始执行。**
