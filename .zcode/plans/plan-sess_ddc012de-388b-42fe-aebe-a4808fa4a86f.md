## OpenBuddy 架构迁移:基于 cordis(@cordisjs/core 3.x)

### Context
当前服务端的状态全部以模块级单例 + globalThis 挂载散落:工作台服务缓存(`holder.__openbuddyPersonalization`)、live 任务状态(`globalThis.liveWorkspaces`)、AI 客户端缓存、校验上下文戳缓存、proposal 缓存。生命周期靠手写戳与懒初始化管理——已经实跑出过两个 bug(首页标记被缓存副本抹掉、HMR 后注册表过期)。cordis 的 Context/Service/Plugin 把"谁依赖谁、谁先启动、谁负责清理"交给容器。范围(已确认):`@cordisjs/core` 3.18.1,**服务端全量容器化,core 的服务端部分也进容器**;浏览器入口(`client.ts`)保持零 cordis,不进浏览器包。

### 容器拓扑:一个根 Context,两组插件

**core 插件集**(`packages/core/src/runtime/`,新子路径 `@openbuddy/core/runtime`,服务端专用):
- `paths` — dataRoot(`OPENBUDDY_DATA_DIR` env)与 repoRoot
- `schema` — 工作区 JSON Schema 加载
- `templates` — 示例/模板清单(按文件戳重建,逻辑从 apps/web/templates.server 移入)
- `instances` — instance-meta 读写 + `setInstanceHome`
- `workspaces` — **WorkspaceService 类与 proposal 缓存从 apps/web 移入 core**(`packages/core/src/node/workspace-service.ts`):工作台实例与修订存储是领域逻辑,归 core

**app 插件集**(`apps/web/src/lib/runtime.server.ts`,根 Context + `applyCorePlugins` + `applyAppPlugins`):
- `ai` — 客户端缓存与 invalidate(client.server.ts 的模块缓存迁入)
- `validation` — schema + 合并词汇表(内置清单 + 生成的面板,戳缓存)
- `library` — 实例清单(instances.server)
- `widgets` — 生成的面板规格存储(widgets/generated.server)
- `harness` — live 任务状态/控制器/pump(live-harness 的 globalThis 状态迁入);任务完成时 `ctx.emit('harness.task.completed')`
- `memory` — 长期记忆存储;**监听** task.completed 写经过(替代 live-harness → memory 的直接 import,解耦)
- `buddy` — 超级 Agent 执行循环(requires [memory, ai, harness, widgets])

**启动**:`apps/web/instrumentation.ts`(Next 服务器启动钩子)预热容器;路由经 `getRuntime()` 访问器取服务(以 globalThis 防重复创建,兼容 HMR);`ctx.start()` 幂等。

### 旧状态 → 新家
| 旧单例 | 新 Service |
|---|---|
| `holder.__openbuddyPersonalization.services` | `ctx.workspaces` |
| proposal-cache 的 Map | 随 WorkspaceService 进 core |
| `globalThis.liveWorkspaces` / controllers / running | `ctx.harness` |
| ai client.server.ts 的 cached client | `ctx.ai` |
| templates.server 的 context/registryStamp | `ctx.validation` + core `templates` |
| instances.server 的 React cache | `ctx.library` |
| buddy conversationBusy | `ctx.buddy` 内部 |

**纯函数保持为叶子**(不进容器):core 的 types、validation、layout、compose/diff/arrange、`parseBuddyMemory*`、`parseGeneratedWidget`——无状态,现有单测继续直接测。

### 迁移步骤(每步全量 test/lint/build)
1. **chore: 引入依赖 + 冒烟测试** — 根目录 `pnpm add @cordisjs/core@3.18.1`(packages/core 与 apps/web);先写一个 smoke 测试验证 Service(immediate)/`static inject`/ready 事件在本仓库 vitest + tsconfig 下行为符合预期,再动真模块。
2. **refactor(core): 领域容器** — `packages/core/src/runtime/` 五个服务;WorkspaceService 与 proposal-cache 迁入 `core/src/node/`;package.json exports 加 `"./runtime"`;`client.ts` 不动;新服务用临时 dataRoot 构造 ctx 做单测。
3. **refactor(app): 服务端容器化** — runtime.server.ts(app 插件集)+ 27 条 API 路由改走访问器 + instrumentation.ts 预热 + 退役全部 globalThis holders。
4. **refactor(events): 解耦** — 任务完成与面板安装改为 ctx 事件,memory/validation 监听。

### 关键文件
新建:`packages/core/src/runtime/{index,paths,schema,templates,instances,workspaces}.ts`、`packages/core/src/node/{workspace-service,proposal-cache}.ts`(迁入)、`apps/web/src/lib/runtime.server.ts`、`apps/web/instrumentation.ts`、`apps/web/src/lib/{ai,harness,...}` 各模块改为服务类(状态搬家,函数体基本保留)。
修改:27 条 route.ts 改访问器、`live-harness.server.ts`(emit 事件)、README 架构小节。
依赖:`@cordisjs/core@3.18.1`(仅依赖 cosmokit,MIT)。

### 验证
- 单测:core runtime 服务(临时 dataRoot 构造 ctx)、现有 363 个测试保持绿(状态搬家不改业务逻辑);
- 生产 3100 e2e 关键链路:激活作战台 → buddy 对话 compose 修订(rev +1、home 标记不丢)→ 任务派发与审批 → 记忆跨服务重启持久 → `/` 重定向;
- 全量 build;分四个提交,dev 分支不推送;完成后重启 3000 dev 服务器。