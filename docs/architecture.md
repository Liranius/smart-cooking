# Smart Cooking 项目架构

Smart Cooking 是单用户烹饪规划 PWA。浏览器保存菜谱、食材、厨房资源和烹饪记录，并在本地计算工序。生成或调整菜谱时，Web 将本次请求所需的数据发送给 API，由 API 鉴权并调用模型。服务端不持久化业务数据。

## 独立演示

`pnpm build:demo` 用 Vite 的 `demo` 模式构建到 `apps/web/build/demo/`，入口为 `/demo/`。构建时确定模式，普通版保持 `/smart-cooking/`、启动鉴权和 PWA，网址参数无法切换模式。演示不注册 Service Worker，不调用 API，也不加载登录、模型设置和备份界面。

演示的 SQLite Worker 直接创建内存数据库并运行相同迁移，全程通过 Comlink 访问。[示例菜谱](../apps/web/src/demo/seed.ts)引用当前默认厨房的资源 ID，使用原有菜谱库、调度器和计划快照。页面内导航保留修改，重新加载即恢复初始菜单。下文的持久化和联网规则适用于普通版。

## 技术栈

| 层      | 选型                                   |
| ------- | -------------------------------------- |
| 前端    | React 19 + Vite 8 + TypeScript         |
| 样式    | Tailwind CSS + shadcn/ui               |
| 路由    | React Router v7                        |
| 状态    | Zustand + TanStack Query               |
| 本地 DB | @sqlite.org/sqlite-wasm                |
| PWA     | vite-plugin-pwa (Workbox)              |
| 后端    | NestJS 12 + Node 24                    |
| 鉴权    | JWT (httpOnly cookie) + argon2         |
| LLM     | DeepSeek / OpenAI / Claude             |
| 部署    | Nginx + systemd + PM2 + GitHub Actions |

## 应用与共享包

| 目录                                                    | 职责                                                                                                   |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| [apps/web](../apps/web/src)                             | React + Vite，使用 ESM。Zustand 管理页面状态，TanStack Query 缓存查询结果，数据访问层负责读写 SQLite。 |
| [apps/api](../apps/api/src)                             | NestJS，使用 CommonJS。提供单用户鉴权、模型网关和健康检查。不使用顶层 `await`。                        |
| [packages/shared-types](../packages/shared-types/src)   | 定义跨包共用的领域类型，包括菜谱、步骤、依赖和资源。                                                   |
| [packages/recipe-schema](../packages/recipe-schema/src) | 使用 Zod 校验菜谱生成和调整的输入及模型输出。                                                          |
| [packages/sqlite-schema](../packages/sqlite-schema/src) | 维护浏览器数据库的表结构、行类型和版本迁移。                                                           |
| [packages/scheduler](../packages/scheduler/src)         | 根据步骤和可用资源生成时间轴及警告。只通过 `import type` 引入共享领域类型。                            |

四个共享包中，Web 全部使用，API 只使用 `shared-types` 和 `recipe-schema`。工作区依赖使用 `workspace:*`，通过 `@smart-cooking/*` 包名导入。

## 请求与鉴权

[Vite](../apps/web/vite.config.ts) 的资源基路径和 PWA 作用域为 `/smart-cooking/`，[React Router](../apps/web/src/App.tsx) 的 `basename` 为 `/smart-cooking`。浏览器通过 `/smart-cooking/api` 访问 API。开发时由 Vite 代理，生产环境由 Nginx 代理。

[API](../apps/api/src/main.ts) 默认监听 `127.0.0.1:3001`，只在非生产环境开放 Swagger UI（`/docs`）。Joi 负责校验环境配置。登录时用 Argon2 验证密码，JWT 通过 HttpOnly Cookie 传递。鉴权配置和服务端代填的 DeepSeek 密钥仅由 API 进程读取，配置方式见[生产部署凭据](SECRETS.md)。

## 从菜谱到工序

1. [今日烹饪](../apps/web/src/pages/Today.tsx) 通过 `POST /recipes/parse` 生成菜谱。用户调整食材或填写修改意见后，通过 `POST /recipes/refine` 重新生成。[模型网关](../apps/api/src/modules/llm/llm.service.ts) 校验输入，调用 DeepSeek、OpenAI 或 Claude，再校验模型返回的菜谱。
2. 保存菜谱时，将模型的临时步骤 ID 和所有依赖引用一起映射到持久化 ID。每条依赖包含 `stepId` 和 `tight`，模型输出省略 `tight` 时默认为 `false`。重新生成的菜谱另行保存，不覆盖已保存的菜谱。
3. [今日烹饪](../apps/web/src/pages/Today.tsx)用同一份资源和设备数据排程并保存快照。[记录存储模块](../apps/web/src/db/repositories/session.repo.ts)在一次事务中写入新会话、调整后的菜谱、步骤时间和总时长。生成菜谱或调度失败不会创建空记录。开始或完成烹饪时先写入状态，再更新页面。

### 历史与复制

- 每道菜有独立的快照 ID，快照内保留原料用量、可选标记、步骤、资源及依赖。工序按会话和快照 ID 关联菜谱，步骤 ID 只在对应快照内有效。已存菜谱的来源 ID 仅用于追溯。删除来源菜谱不影响历史，临时菜谱也无需另存入库。
- [日期切换](../apps/web/src/hooks/useCookingDay.ts)采用浏览器本地日历日。在启动、午夜和页面恢复时检查日期，过去的记录只允许查看、复制和显式删除。状态写入同时校验日期、只读标记和原状态。已排程的快照与时间线不提供原地修改接口。
- [历史页](../apps/web/src/pages/History.tsx)把快照复制为新的今日草稿，清空旧进度和时间线。已有计划时先确认，重新排程会另建记录。同一天打开今日烹饪时恢复最近保存的可用计划。

## 调度与资源约束

[调度器](../packages/scheduler/src/list-scheduler.ts) 用关键路径优先的列表调度算法求解资源受限的项目调度问题（RCPSP）。这是一种启发式算法，目标是缩短总耗时，不能保证找到全局最优解。

1. [依赖图](../packages/scheduler/src/graph.ts) 用菜谱 ID 和步骤 ID 共同标识节点。两道菜都可以有步骤 `s1`，各自的依赖只在本菜谱内解析。调度器检查依赖环和单步资源需求，再按逆拓扑序计算每个步骤到终点的最长累计耗时，包含步骤自身。
2. 所有前置步骤完成后，步骤才会就绪。调度器优先考虑剩余路径较长的步骤，能分配资源的步骤可以并行。时钟推进到下一批步骤结束时，先释放资源，再安排后继。
3. 标记为 `tight` 的依赖要求尽量紧邻执行。例如炒好番茄后应紧接着倒回鸡蛋。当前一步完成且后继已满足全部依赖时，调度器先尝试让后继立即开始，再处理普通队列。资源被占用时允许等待，详见[紧邻步骤测试](../packages/scheduler/tests/tight-dependency.test.ts)。

### 资源如何占用

- [资源池](../packages/scheduler/src/resource-pool.ts) 按步骤的 `resources` 扣减可用数量，步骤结束后归还。人手也要显式列为 `cook` 资源，单独设置 `needsAttention` 只提示需要照看。参见[人手冲突测试](../packages/scheduler/tests/attention-conflict.test.ts)。
- 如果资源通过 `deviceId` 关联同一台 `exclusive` 设备，调度器会阻止不同功能并用。同一种功能仍受自身数量限制。参见[互斥设备测试](../packages/scheduler/tests/exclusive-device.test.ts)。
- 同一步骤若需要同一互斥设备的多项功能，调度器会提示拆分步骤。重复申请同一资源时按合计数量校验容量。

### 警告与错误

[资源校验](../packages/scheduler/src/validators.ts)和调度循环将可继续处理的情况写入 `warnings`。无法排程时抛出 `SchedulerError`。今日烹饪页面提示警告或错误，只有调度成功才保存时间轴。

| 代码                             | 触发条件与处理                                                                 |
| -------------------------------- | ------------------------------------------------------------------------------ |
| `snapshotMissingResource`        | 输入资源列表缺少步骤引用的资源。记录警告，该项不限制并行数量。                 |
| `tightConstraintRelaxed`         | 紧邻步骤就绪但所需资源被占用。记录警告，将其放入普通队列等待。                 |
| `CYCLE_DETECTED`                 | 依赖图存在环，停止调度。                                                       |
| `STEP_RESOURCE_EXCEEDS_CAPACITY` | 单步请求量超过已知资源的正容量，停止调度。                                     |
| `STEP_DEVICE_CONFLICT`           | 单步同时请求同一互斥设备的不同功能，停止调度。                                 |
| `DEADLOCK`                       | 就绪队列仍有步骤，但没有步骤能开始，也没有运行中的步骤可以释放资源，停止调度。 |

## 本地存储与恢复

主线程通过 [Comlink 客户端](../apps/web/src/db/client.ts) 调用 [SQLite Worker](../apps/web/src/db/sqlite.worker.ts)。Worker 负责打开数据库、执行迁移、读写和恢复备份。登录 Cookie 只恢复身份，换浏览器或设备时需导出并导入 SQLite 备份。

- 打开数据库时沿用已有的 OPFS 文件、同步访问句柄池（SAH 池）或 IndexedDB 快照。遇到锁冲突、权限错误或数据损坏时，保留原数据并提示重试，禁止切换到空库。
- 如果没有可沿用的 OPFS 数据或恢复日志，且浏览器不支持同步文件句柄，就使用 [IndexedDB 快照](../apps/web/src/db/sqlite-snapshot.ts)。SAH 池和快照均只允许同源的一个页面持有。Worker 在副本上依次执行写入，等 IndexedDB 事务提交后再替换当前连接并确认成功。
- [v3 迁移](../packages/sqlite-schema/src/migrations/v3__session_snapshots.sql)保留旧记录的时间线及已有关联。旧步骤中的菜名和临时编号不足以恢复实际菜谱，缺少快照时禁止复制。
- 恢复备份时，先在独立的内存数据库中检查完整性和版本并执行迁移，再按当前表结构在事务中恢复数据，核对外键、快照格式和步骤引用。无效备份不能覆盖现有数据库。相关用例见[食材恢复](../apps/web/e2e/ingredients.pw.ts)和[存储兼容性](../apps/web/e2e/storage.pw.ts)。

## 断网与重新打开

[本地查询客户端](../apps/web/src/main.tsx)只读写 SQLite，断网时照常执行。登录、生成和重新生成菜谱直接调用 API，恢复网络后不会自动重放模型请求。

启动时先向 API 确认登录状态。明确拒绝时进入登录页，网络或服务异常时保持原路由，等待联网重试或手动验证。即使 Service Worker 已缓存入口和 Wasm，验证成功前也不显示本地数据。参见[登录复测](../apps/web/e2e/login.pw.ts)和[烹饪复测](../apps/web/e2e/cooking.pw.ts)。
