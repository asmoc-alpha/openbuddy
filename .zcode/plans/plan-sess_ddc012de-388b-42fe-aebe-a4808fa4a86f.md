## OpenBuddy 超级 Agent（长期记忆 · 跨项目 · 全能力）

### Context
现状:配置室对话只会生成工作台草稿（无记忆、无后续行动）；运行时没有真正的 "OpenBuddy" 执行者——live 任务只有 Claude Code 一个执行体，名单里的 OpenBuddy 是声明；没有任何跨会话记忆。目标:平台级 OpenBuddy 超级 Agent——**长期记忆、跨工作台持久工作、能配置工作台、能派任务、能用全部平台能力**。用户在新的 `/buddy` 控制台与它对话（探查问题未答,按推荐默认执行:独立控制台页;它**不**自动做三件事:改允许目录、删工作台、代替人审批——这三件仍是人的决定,审批本来就只有人能做）。

### 阶段 1 · 长期记忆（数据层）
- `packages/core/src/buddy-memory.ts`:类型 `BuddyMemoryNote { id, at, kind: "fact"|"decision"|"episode"|"preference", text≤400, tags?≤6, workspaceId? }` + `parseBuddyMemoryNotes(input)` 容忍解析（仿 `parseAgentSettings`）。从 `packages/core/src/client.ts` 导出。
- `apps/web/src/lib/buddy/memory.server.ts`:存 `.openbuddy/buddy/memory.json`（原子写,上限 200 条,超限丢最旧 episode）,`appendMemoryNote/listMemoryNotes/deleteMemoryNote`,同 kind 同文本 7 天内去重。
- live 任务完成时自动写 episode（`live-harness.server.ts` 的完成分支调用,"任务《X》在工作台 Y 完成,改动摘要"）。
- API:`GET /api/buddy/memory`、`DELETE /api/buddy/memory/[id]`。
- 测试:core 解析 + server 容量/去重（仿 `generated-widget.test.ts` 模式）。

### 阶段 2 · Agent 执行循环
- `apps/web/src/lib/buddy/buddy.server.ts`:
  - 系统提示:身份 + 边界 + 能力清单 + 平台状态摘要（工作台列表、home、已装组件,来自 `listGeneratedWidgets`/`getHarnessSnapshot`）。
  - **JSON 行动协议**（provider 无关,沿用 generateWidgetSpec 已验证的模式）:模型每轮输出 `{ say, actions: [{tool, args}], remember?: [{kind, text, tags?}] }`,服务端确定性执行。最多 4 轮,每轮最多 5 个动作。
  - 工具（全部映射**现有**服务端函数,不新造通道）:
    - `workbench_list` / `workbench_snapshot`（`getHarnessSnapshot`）
    - `workbench_compose {workspaceId, operation}`（`composeSetupWorkspace`,workspace 从 `getWorkspaceService(id).snapshot()` 取）
    - `workbench_generate {description}`（`generateSetupWorkspace`,建新工作台）
    - `workbench_set_home {workspaceId}`（`markWorkspaceHome`）
    - `widget_generate_install {intent}`（`generateWidgetSpec` + `installGeneratedWidget`）
    - `task_create {workspaceId, title, details?}`（`harness.server.createTask`,demo 工作台如实回复"演示数据不派活"）、`task_status {workspaceId, taskId?}`
    - `memory_write {kind, text, tags?}` / `memory_search {query?}`
  - 边界（写进系统提示,工具层也没有）:不改允许目录、不删工作台、不代审批。
  - 并发:新建 buddy 独立互斥槽（一次一个对话轮）,**不占** AI 全局单槽;工具内部的 generateWidgetSpec/generateSetupWorkspace 自带槽位不受影响。
  - 对话历史滚动存 `.openbuddy/buddy/conversation.json`（最近 30 条）,轮间注入。
- API:`POST /api/buddy/chat {message}` → `{ say, actions: [{tool, summary, ok, detail?}] }`。
- 测试:行动协议解析（合法/非法/未知工具）、记忆注入。

### 阶段 3 · 控制台 UI（/buddy）
- `apps/web/src/app/buddy/page.tsx`（server,读记忆与历史）+ `apps/web/src/components/buddy/buddy-console.tsx`:复用 `setup-chat.tsx` 的气泡/加载态/输入框样式;assistant 消息下挂动作卡片（✓ 安装面板 gen-xxx 等）;右侧记忆列表（kind 徽章 + 删除）。
- 入口:工作台 header「…」菜单加「OpenBuddy 控制台」。

### 阶段 4 · 收尾
- README:当前状态加一条 + 新小节「OpenBuddy 超级 Agent」（能力、记忆、边界、不做 proactive 后台守护）。
- 端到端（生产 3100）:对话"给作战台加一个评审队列面板,再派一个任务把演练场 README 补充用法说明" → 动作全部执行 → 记忆可查 → **重启服务后记忆仍在**（跨会话验证）。
- 全量 test / lint / build;**三个提交**:①记忆层 ②Agent 循环+API ③控制台;dev 分支不推送;完成后重启 3000 dev 服务器。

### 关键文件（复用优先,不新造通道）
复用:`composeSetupWorkspace` / `generateSetupWorkspace`（setup-generation.server.ts）、`generateWidgetSpec` / `installGeneratedWidget` / `listGeneratedWidgets`、harness 全套（harness.server.ts）、`markWorkspaceHome`、`getAnthropicClient` / `getAiSettings`（client/config.server.ts）。
新建:`packages/core/src/buddy-memory.ts`、`apps/web/src/lib/buddy/{memory,buddy}.server.ts`、`apps/web/src/app/api/buddy/{memory,memory/[id],chat}/route.ts`、`apps/web/src/app/buddy/page.tsx`、`apps/web/src/components/buddy/buddy-console.tsx`。
修改:`live-harness.server.ts`（完成时写记忆）、`workspace-header.tsx`（菜单入口）、README。