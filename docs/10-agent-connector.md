# 10 · 外部 Agent Connector 协议(v0 草案)

> 状态:草案。OpenBuddy 自身是一个 Agent;用户还可以接入本地或远端的外部 Agent(如 Claude Code),把任务分派过去。
> 相关:[08-three-modules.md](08-three-modules.md)、[11-openbuddy-agent.md](11-openbuddy-agent.md)、[12-schema-evolution.md](12-schema-evolution.md)。

## 1. 目标与术语

| 术语 | 含义 |
|---|---|
| **Internal Agent** | 由 Harness 直接运行的模型 Agent(model + prompt + tools) |
| **External Agent** | 通过 Connector 接入的进程/服务,拥有自己的模型与工具 |
| **Connector** | 适配器:把某个外部运行时统一成 Agent 接口 |
| **Connection** | 用户级连接实例:connector 类型 + 配置 + 凭证引用 + 权限范围 |
| **Task** | Harness 创建的工作单元,可路由到内部/外部 Agent |

目标:

1. 外部 Agent 与内部 Agent 在任务、审批、审计上**同等对待**;
2. 能力由连接声明 + workspace grants 双重约束;
3. 产物必须显式采纳,不静默改工作台;
4. 适配器可插拔,不把 Claude Code/ACP/MCP 写死进内核。

## 2. Connector 接口

```ts
interface AgentConnector {
  readonly type: ConnectorType;

  /** 能力自描述;连接前可调用(可能只返回静态信息)。 */
  describe(): Promise<ConnectorDescription>;

  /** 建立连接/校验凭证/预热进程。 */
  connect(config: ConnectorConfig): Promise<void>;

  /** 提交任务;返回可用于订阅与取消的句柄。 */
  submit(task: TaskEnvelope): Promise<TaskHandle>;

  /** 流式事件;必须最终产出 completed/failed/cancelled 之一。 */
  events(handle: TaskHandle): AsyncIterable<TaskEvent>;

  /** 尽力取消;连接器必须处理后返回终态。 */
  cancel(handle: TaskHandle): Promise<void>;

  /** 释放进程/连接。 */
  dispose(): Promise<void>;
}
```

`ConnectorType` 初值:`claude-code-cli` / `acp` / `mcp` / `http-a2a` / `openbuddy-peer`。

## 3. ConnectorDescription

```ts
interface ConnectorDescription {
  type: ConnectorType;
  name: string;
  version: string;
  /** 可承接的 taskType 与输入模态。 */
  capabilities: {
    taskTypes: string[];            // 如 ["code-change", "review", "shell"]
    inputModalities: ("text" | "file" | "image" | "video" | "diff")[];
    outputModalities: ("text" | "file" | "diff" | "artifact")[];
    tools?: string[];               // 自报工具,用于展示,不授予权限
  };
  /** 运行时信息,连上后才有。 */
  runtime?: {
    models?: string[];
    concurrency?: number;
    health?: "ok" | "degraded" | "offline";
    estimatedCost?: { unit: string; perTask?: number }; // 可选
  };
  /** 连接器要求的最小权限,供用户确认。 */
  requiredPermissions: string[];    // 如 ["fs.read:/path", "shell.run"]
}
```

`tools` 是**声明**,不是授权;任务提交时仍以 workspace grants + connection scope 的交集为准。

### 3.1 本地 Agent 发现

用户说「分配给我电脑里的 Codex」,前提是平台能发现本机可用的 Agent:

```ts
interface DiscoveredAgent {
  connectorType: ConnectorType;
  profile: string;                 // "claude-code" | "codex" | "custom"
  name: string;
  command: string;                 // 可执行文件路径/名称
  version?: string;
  health: "ok" | "degraded" | "offline";
  capabilities: ConnectorDescription["capabilities"];
}

interface ConnectorRegistry {
  discoverLocal(): Promise<DiscoveredAgent[]>;
  describe(connectionId: string): Promise<ConnectorDescription>;
}
```

- 发现只读取本机可执行文件/版本/健康,不自动建立连接,不读取用户目录。
- 用户选中后创建 Connection(目录范围/权限确认);可选择「记住此连接」。
- 健康检查应低成本、可缓存;离线时任务保留 queued 或可切换 Agent。

## 4. TaskEnvelope 与 TaskEvent

### 4.1 TaskEnvelope

```ts
interface TaskEnvelope {
  taskId: string;
  workspaceId: string;
  taskType: string;                 // 与 dispatch.match.taskType 对齐
  title: string;
  instructions: string;             // 任务模板填充后的自然语言
  entityRefs: EntityRef[];          // 文件/分支/视频等
  context?: {
    selection?: string;
    files?: { path: string; mode: "read" | "write"; contentRef?: string }[];
    workspaceSummary?: unknown;
    upstreamArtifacts?: ArtifactRef[]; // pipeline 上游产出
  };
  constraints: {
    grants: string[];               // 生效的能力白名单
    sandboxRoot?: string;           // 外部 Agent 可访问的目录
    approval: "auto" | "ask" | "forbidden";
    deadlineMs?: number;
    outputContract?: string;        // 期望产物格式/验收条件
  };
  provenance: { requestedBy: "user" | "agent" | "workflow"; intent?: string };
}
```

### 4.2 TaskEvent

```ts
type TaskEvent =
  | { type: "assigned"; at: string; agentId: string }
  | { type: "accepted"; at: string }
  | { type: "started"; at: string; detail?: string }
  | { type: "log"; at: string; level: "info" | "warn" | "error"; message: string }
  | { type: "approval-required"; at: string; request: ApprovalRequest }
  | { type: "artifact"; at: string; artifact: ArtifactRef }
  | { type: "completed"; at: string; result: TaskResult }
  | { type: "failed"; at: string; error: { code: string; message: string; retryable?: boolean } }
  | { type: "cancelled"; at: string; reason?: string };
```

`ArtifactRef` 与 `ApprovalRequest` 的最小结构:

```ts
interface ArtifactRef {
  id: string;
  kind: "file" | "diff" | "video" | "text";
  path?: string;
  digest?: string;
  taskId: string;
  provenance: string;              // external:<connector>/<agent>
}

interface ApprovalRequest {
  id: string;
  summary: string;
  risk: "read" | "write" | "execute";
  details?: unknown;
}
```

**采纳**(adopt)是单独的内核动作,决定是否进入 workspace 或工作目录。

### 4.3 RunTranscript 归一化

「点开执行中的任务,看到 Claude Code / Codex 在做什么」要求所有 Connector 产出同一种执行流。`RunEntry` 类型定义见 [09-plugin-protocol.md](09-plugin-protocol.md) §6.2,Connector 的职责是**映射**:

| 外部输出 | RunEntry |
|---|---|
| 进程 stdout/stderr | `terminal`(按行/块,带 stream) |
| 模型消息 / 计划 | `message`(assistant) |
| 工具调用与结果 | `tool-call` / `tool-result`(callId 关联) |
| 文件修改 / `git diff` | `diff`(path + patch) |
| 等待确认 | `approval` + `waiting-approval` 状态 |
| 产物文件/视频 | `artifact` |
| 成本/用量 | `cost` |
| 未知/专有事件 | `extension`(带 connector 名) |

每条 entry 带 `seq/at`;Harness 持久化 transcript,`task.run` 支持 `sinceSeq` 增量订阅与刷新后回放。连接器不保证事件顺序之外的语义,运行视图也不应猜测连接器细节。

### 4.4 TaskRecord 与手动分配

任务属于 Harness,不属于 workspace:

```ts
interface TaskRecord {
  id: string;
  workspaceId: string;
  title: string;
  taskType: string;
  status:
    | "queued"        // 未分配/待分派
    | "assigned"      // 已选 Agent,尚未开始
    | "running"
    | "waiting-approval"
    | "done"
    | "failed"
    | "cancelled";
  assigneeAgentId?: string;
  entityRefs: EntityRef[];
  createdAt: string;
  updatedAt: string;
  runId?: string;
  provenance: { requestedBy: "user" | "agent" | "workflow"; intent?: string };
}
```

手动分配是 Harness 的一等操作:

```ts
assignTask(taskId, agentId, opts?: { persistRule?: boolean }): Promise<TaskRecord>
```

校验:

1. 任务处于 `queued`;
2. Agent 可用(连接健康);
3. `task.taskType ∈ connector.capabilities.taskTypes`;
4. `workspace.grants ∩ connection.permissions` 允许;
5. 外部 Agent 且任务有写操作 → `approval: "ask"`;
6. 分配后发出 `task.assigned` 事件,并调用 `connector.submit`;
7. 若 `persistRule`,生成一条 dispatch 规则提议,由用户确认(沿用"拖给谁后问是否固化"的飞轮)。

UI 上就是:右键任务 →「分配给…」→ Agent 选择器(显示在线状态/能力)→ 确认。未分配任务的任务板列即 `queued`。

## 5. 任务生命周期

```
queued → assigned → accepted → running → (waiting-approval → running)* → done
                                │                                        └→ failed
                                └────────────────────────────────────────→ cancelled
```

- 自动 dispatch 可以 `queued → accepted` 直接开始;手动分配会经过 `assigned`。
- Harness 负责队列、并发、重试(仅 `retryable` 错误)、超时、成本归集。
- 审批中断时,UI 在任务卡片/运行视图上直接"批准 / 让它改";外部 Agent 的写操作默认 `ask`。
- 任务终态与事件写入审计;产物与 provenance 绑定。
- 任务列表(今天/历史/进行中/未分配)由 Harness 提供 `task.list`,支持跨会话与筛选。

## 6. 适配器

### 6.1 Claude Code 本地适配器(`claude-code-cli`)

能力:代码修改、评审、命令执行、代码库问答。接入方式二选一:

1. **CLI 非交互模式**:以受限工作目录为 cwd 调用 `claude -p`,流式解析输出;取消=终止进程树。
2. **ACP**:若本机 Claude Code 提供 Agent Client Protocol,实现 ACP 适配器,复用统一的会话/工具事件。

适配器职责:

- 把 `TaskEnvelope` 映射为子进程参数/环境变量/工作目录;
- 将 stdout/stderr、结构化事件映射为 `TaskEvent`;
- 收集 `git diff`/新文件/输出文件为 `ArtifactRef`;
- 严格限制 cwd 与可写路径;禁止把连接凭证/其他工作台文件暴露给它;
- 退出码、超时、信号处理与取消。

配置示例:

```json
{
  "connector": "claude-code-cli",
  "name": "本地 Claude Code",
  "config": {
    "command": "claude",
    "args": ["-p"],
    "workingRoots": ["/Users/me/projects/demo"],
    "permissionMode": "ask",
    "maxConcurrency": 1
  },
  "secretRef": null,
  "requiredPermissions": ["fs.read:/Users/me/projects/demo", "shell.run"]
}
```

#### 6.1.1 通用 local-cli 与 Codex

Claude Code 与 Codex 的调用形态相似(本机可执行文件 + 非交互任务 + 流式输出),建议共用一个 `local-cli` 适配器,用 **profile** 描述差异:

```json
{
  "connector": "local-cli",
  "name": "本机 Codex",
  "config": {
    "profile": "codex",
    "command": "codex",
    "args": ["exec"],
    "workingRoots": ["/Users/me/projects/demo"],
    "permissionMode": "ask"
  }
}
```

| profile | 用途 | 解析重点 |
|---|---|---|
| `claude-code` | Claude Code CLI/ACP | 结构化消息、工具调用、git diff |
| `codex` | Codex CLI | 任务输出、命令、文件改动 |
| `custom` | 用户自定义 CLI | 由用户提供输出解析规则/包装脚本 |

适配器职责:

- 发现(`discoverLocal`)时探测命令是否存在、版本、健康;
- 执行时把 profile 的 stdout/stderr/JSON 映射为 `RunEntry`;
- 统一收集 diff/artifacts、取消、超时与退出码;
- 不同 profile 的专有事件放 `extension`,运行视图可选择性展示。

### 6.2 MCP

MCP 服务器提供工具,不是完整 Agent。两种用法:

- 作为内部 Agent 的工具集(能力网关);
- 若服务器自带任务执行语义,可包一层 MCP Connector,按 tool 调用序列建模为任务。

### 6.3 ACP

实现 ACP 客户端:能力协商、会话、工具调用、审批转发、取消。优先于 CLI 包装。

### 6.4 HTTP / A2A / 远程 Agent

- 任务提交/流式事件/取消通过 HTTP + SSE;
- 认证以 `secretRef` 注入,不写入 workspace;
- 远程 Agent 的产物下载到沙箱后再采纳。

### 6.5 OpenBuddy Peer

另一个 OpenBuddy 实例作为 Agent:复用同一任务协议,能力/审批/产物在双方内核间传递;用于多设备/团队场景(后置)。

## 7. 连接、凭证与权限

- `Connection` 属于**用户级内核数据**,可在多个 workspace 复用;workspace 只引用 `connectionId` + 允许的 taskType。
- 凭证:优先 OS keychain / 密钥服务;连接记录只存 `secretRef`。模型永远看不到原始密钥。
- 权限交集:`workspace.grants ∩ connection.requiredPermissions ∩ 用户确认范围`。任一层未授予即拒绝任务。
- 外部 Agent 默认沙箱目录;扩大可写范围需要用户显式确认并留审计。
- 连接断开/健康检查失败时,任务保持 queued 或失败可重试,不静默丢弃。

## 8. 安全边界

1. **目录沙箱**:外部 Agent 只能看到 `sandboxRoot`;路径穿越/符号链接检查。
2. **能力代执行**:Agent 自报 tools 不构成授权;所有写/执行仍过 grants。
3. **审批**:外部写操作默认 `ask`;审批请求必须是结构化、可读的。
4. **注入防护**:任务指令中的用户内容与系统指令分离;外部输出不可执行宿主代码。
5. **审计**:连接创建、任务提交、审批、产物采纳、取消全部记录。
6. **账号隔离**:多用户下连接与任务按 user/tenant 隔离。

## 9. 产物采纳(adoption)

外部 Agent 的产出不直接改 workspace:

```
artifact → 预览(diff/文件/视频片段)
        → 用户/审批确认
        → 采纳:写回文件或生成 workspace 元素(带 provenance)
```

- 文件类产物:先落到沙箱,经 diff 预览后写入目标路径(受 grants 约束)。
- 配置类产物:例如"建议加一个 trim 步骤",转成 workspace proposal,走编辑策略与四层校验。
- provenance:`by = "external:<connectorType>/<agentName>"`,附 taskId 与 intent。

## 10. 与 dispatch / workflow 集成

- `dispatch.assign.agents` 可引用内部或外部 Agent id;Harness 解析连接。
- **手动分配绕过匹配规则**:`assignTask` 直接把 `queued` 任务交给选中的 Agent;若用户勾选「固化为规则」,Harness 生成一条 dispatch 规则提案,确认后写入 workspace(走正常编辑管线)。
- `single / fan-out / pipeline` 语义不变:
  - fan-out:多个外部 Agent 并行,结果并列;
  - pipeline:上游 `ArtifactRef` 作为下游 `upstreamArtifacts`。
- `onComplete` 动作在产物采纳后执行;失败不触发。
- workflow 事件触发任务时,同样生成 TaskEnvelope 并记录来源。

### 10.1 任务列表与运行订阅

Harness 提供给 `task-board` / `run-viewer` 的只读接口(实现形式可以是内部 API 或 SSE):

```
GET /api/tasks?workspaceId=...&period=today|all&status=...&assignee=...
GET /api/tasks/:id
GET /api/tasks/:id/run?sinceSeq=...      # 增量 transcript;SSE/轮询均可
POST /api/tasks/:id/assign {agentId, persistRule?}
POST /api/tasks/:id/cancel
POST /api/tasks/:id/approve {decision}
```

这些接口只暴露归一化数据与受控动作;插件不能直接调用 Connector。

## 11. 错误、重试与取消

| 场景 | 处理 |
|---|---|
| 连接不可用 | 任务保持 queued,提示用户;可切换 Agent |
| 瞬时错误 | `retryable` 且未超过上限时重试,保留原 taskId + attempt |
| 审批超时 | 按策略标记 expired,不自动执行 |
| 用户取消 | 传播到 connector;等待终态;已产生产物标记为 orphan |
| 产物冲突 | 不自动覆盖;生成 diff 让用户决定 |

## 12. 开放问题

1. ACP 的标准化程度与版本兼容;
2. 远程 Agent 的信任/签名与计费;
3. 多个外部 Agent 的协作编排(不仅是 fan-out/pipeline);
4. 连接健康检查与自动降级;
5. 外部 Agent 之间共享上下文/文件的隔离模型;
6. 是否允许外部 Agent 反向调用 OpenBuddy 工具(闭环协作)。
