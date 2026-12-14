# Smart Cooking 项目架构

Smart Cooking 是单用户烹饪规划 PWA。浏览器保存菜谱、食材、厨房资源和烹饪记录，并在本地计算工序。生成或调整菜谱时，Web 将本次请求所需的数据发送给 API，由 API 鉴权并调用模型。服务端不持久化业务数据。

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
2. 保存菜谱时，将模型的临时步骤 ID 和所有依赖引用一起映射到持久化 ID。每条依赖包含 `stepId` 和 `tight`，模型输出省略 `tight` 时默认为 `false`。重新生成的菜谱另行保存，不覆盖已保存的菜谱。跨日烹饪记录只读。
3. [调度器](../packages/scheduler/src/list-scheduler.ts) 用菜谱 ID 和步骤 ID 共同标识节点，避免不同菜谱的同名步骤相互干扰。它检查依赖环和资源需求，按关键路径优先级安排就绪步骤。[资源池](../packages/scheduler/src/resource-pool.ts) 按传入的资源容量和设备互斥关系分配资源。
4. 前一步完成时，若标记为 `tight` 的后继已满足全部依赖，调度器优先尝试让它立即开始。例如炒好番茄后，应紧接着倒回鸡蛋。若所需资源仍被占用，调度器记录 `tightConstraintRelaxed` 警告，让该步骤进入普通队列等待。具体行为见[紧邻步骤测试](../packages/scheduler/tests/tight-dependency.test.ts)。
5. 页面在工序和总时长写入当日记录后展示时间轴。开始或完成烹饪时，先保存状态，再切换页面阶段或提示完成。

## 本地存储与恢复

主线程通过 [Comlink 客户端](../apps/web/src/db/client.ts) 调用 [SQLite Worker](../apps/web/src/db/sqlite.worker.ts)。Worker 负责打开数据库、执行迁移、读写和恢复备份。登录 Cookie 只恢复身份，换浏览器或设备时需导出并导入 SQLite 备份。

- 打开数据库时沿用已有的 OPFS 文件、同步访问句柄池（SAH 池）或 IndexedDB 快照。遇到锁冲突、权限错误或数据损坏时，保留原数据并提示重试，禁止切换到空库。
- 如果没有可沿用的 OPFS 数据或恢复日志，且浏览器不支持同步文件句柄，就使用 [IndexedDB 快照](../apps/web/src/db/sqlite-snapshot.ts)。SAH 池和快照均只允许同源的一个页面持有。Worker 在副本上依次执行写入，等 IndexedDB 事务提交后再替换当前连接并确认成功。
- 恢复备份时，先在独立的内存数据库中检查完整性和版本并执行迁移，再按当前表结构在事务中恢复数据。无效备份不能覆盖现有数据库。相关用例见[食材恢复](../apps/web/e2e/ingredients.pw.ts)和[存储兼容性](../apps/web/e2e/storage.pw.ts)。
