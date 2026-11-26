# 09 · Plugin 协议(v0 草案)

> 状态:草案。Plugin 是工作台的"乐高",必须同时覆盖文件、图片、视频、编辑器、时间轴、终端等形态,并允许第三方接入。
> **2026-11 v1 设计**:组件不再只是 panel,而是**空间-时间表面**(主区/侧栏/顶栏/浮层/启动层;常驻/瞬态/任务驱动),见 [14-component-protocol.md](14-component-protocol.md) 与 [15-component-conformance.md](15-component-conformance.md)。本文保留为 Plugin v0 设计历史。
> 相关:[05-widget-registry.md](05-widget-registry.md)(现有 widget 规范,本协议是其超集)、[08-three-modules.md](08-three-modules.md)、[12-schema-evolution.md](12-schema-evolution.md)。

## 1. 目标

1. **一个协议覆盖所有内容形态**:只读展示、可编辑、带内部状态的交互面、无 UI 的工具。
2. **AI 可安全拼装**:OpenBuddy 只能从目录启用插件、按 props/数据/事件协议放置实例。
3. **能力不落在插件手里**:插件声明依赖、发出事件,读写与执行由内核代理。
4. **第三方可接入**:沙箱运行、能力授权、版本与签名可扩展。
5. **向后兼容**:现有 4 个 widget 可以作为内置插件迁移,不重写渲染器。

## 2. 概念

```
Plugin Catalog（平台/用户可见的插件目录）
  └─ PluginManifest（声明:身份、kind、props、数据、事件、能力、沙箱）
       └─ Plugin Package（实现:原生组件 / 远程 bundle / 工具进程）

Workspace（实例数据）
  ├─ plugins: [ { id, version } ]          # 启用并锁定版本
  └─ views.root: panel { widget, props }   # 插件实例与配置
```

- **Catalog**:决定"平台有什么可用"。可以是内置、用户安装、市场来源。
- **Enablement**:workspace 记录启用了哪些插件及版本;未启用的插件不能被实例引用。
- **Instance**:布局树中的一个 panel,`widget.widget` 指向插件 id,`props` 过插件自己的 propsSchema。
- **Binding**:插件声明的数据/事件契约;渲染器与 Harness 据此注入数据、路由事件。

## 3. PluginManifest v0

```json
{
  "id": "video-preview",
  "name": "视频预览",
  "version": "1.0.0",
  "kind": "viewer",
  "category": "content",
  "description": "播放、逐帧查看与基础标记。",
  "entry": {
    "type": "native",
    "module": "@openbuddy/plugin-video-preview"
  },
  "propsSchema": {
    "type": "object",
    "properties": {
      "deck": { "enum": ["timeline", "player"] },
      "controls": { "type": "boolean" }
    },
    "additionalProperties": false
  },
  "data": [
    {
      "key": "entity",
      "source": "selection",
      "accepts": ["video/*"],
      "required": false
    }
  ],
  "events": ["select", "context", "command"],
  "commands": ["play", "pause", "seek", "mark"],
  "capabilities": ["ffmpeg.run", "fs.read:media/**"],
  "sandbox": { "level": "trusted" },
  "minSize": { "width": 320, "height": 180 },
  "slots": []
}
```

| 字段 | 说明 |
|---|---|
| `id` | 全局唯一、kebab-case;内置插件沿用现有 widget 名(`file-list`、`video-preview`…) |
| `version` | 语义版本;workspace 锁定版本,迁移策略见 §8 |
| `kind` | `viewer` / `editor` / `surface` / `tool` |
| `category` | 布局位置:`content` / `side` / `overlay`(与 kind 正交) |
| `entry` | `native`(可信 React)或 `remote`(iframe/worker bundle URL + digest) |
| `propsSchema` | 二层校验;AI 写的 props 必须通过 |
| `data` | 数据绑定声明,见 §5 |
| `events` | 可发出的事件名;标准事件 + 插件自定义 |
| `commands` | 可接收的内部命令(保存、seek、mark…),由 UI/内核触发 |
| `capabilities` | 运行所需能力;启用插件时要与 workspace grants 对账 |
| `sandbox` | `trusted` / `iframe` / `worker`;远程插件必须非 trusted |
| `minSize` / `slots` | 布局合法性与嵌套能力 |

## 4. 插件种类与现有词汇表

| kind | 现有 widget / 未来插件 | 行为 |
|---|---|---|
| `viewer` | `file-list`、`video-preview`、`chart`、`agent-roster` | 只读;select/context;可订阅 selection |
| `editor` | `slide-editor`、`document-editor`、`code-editor`、`diff-view` | 读写实体;命令回传内核;写操作受审批 |
| `surface` | `timeline`、`terminal`、`freeform-canvas`、`task-board`、`run-viewer` | 有内部状态;可发自定义事件 |
| `tool` | `ffmpeg`、`office.render` 的配置面 | 无 UI 或仅配置;由 Agent 通过能力网关调用 |

### 4.1 任务作战台插件

「程序员任务作战台」是当前最重要的参考场景,它需要三个通用插件:

| 插件 | kind | 数据源 | 动作 |
|---|---|---|---|
| `task-board` | surface | `task.list` | select/context;右键分配、取消、打开运行视图 |
| `run-viewer` | surface | `task.run` | 跟随/暂停/批准/让它改;渲染归一化 transcript |
| `agent-roster` | viewer | `agent.list` | 展示连接状态/能力/健康;重连 |

它们不绑定 Claude Code 或 Codex 的任何细节——外部 Agent 的差异由 Connector 归一化,见 [10-agent-connector.md](10-agent-connector.md)。

设计守则不变:**词汇表小而正交**。新增插件必须回答"它让 AI 拼出的工作台比没有它好在哪"。

## 5. 数据绑定协议

插件**不能**直接调用 `fs.*`、`ffmpeg.run` 或网络。它在 manifest 里声明需要什么,由内核注入只读视图模型。

### 声明

```json
"data": [
  { "key": "entity", "source": "selection", "accepts": ["video/*"], "required": true },
  { "key": "files", "source": "entity.list", "scope": "media/", "limit": 200 },
  { "key": "tasks", "source": "task.events", "taskTypes": ["transcribe"] }
]
```

| `source` | 提供方 | 数据 |
|---|---|---|
| `selection` | Harness | 当前选中的实体(由事件总线维护) |
| `entity.list` | 内核 | 目录/集合的只读列表(内核执行 `fs.read`) |
| `workspace.summary` | 内核 | 当前工作台的规范摘要(插件/Agent/grants 元信息) |
| `task.list` | Harness | 任务列表;支持 `period: today/all`、`status`、`assignee` 过滤 |
| `task.run` | Harness | 某个任务的归一化 **RunTranscript**(实时 + 可回放) |
| `agent.list` | Harness | 内部/外部 Agent 的连接状态、能力、健康 |
| `task.events` | Harness | 任务生命周期事件订阅(低频通知,用于角标/刷新) |
| `plugin.storage` | 内核 | 插件私有、非敏感的本地状态(后续) |

任务/运行数据来自 Harness,不属于 workspace;因此不会进入 workspace revision,也不受 AI 编辑策略影响。

#### 5.1 任务收件箱绑定示例

```json
"data": [
  {
    "key": "tasks",
    "source": "task.list",
    "period": "today",
    "status": ["queued", "running", "waiting-approval"],
    "assignee": "*"
  },
  {
    "key": "history",
    "source": "task.list",
    "period": "all",
    "status": ["done", "failed", "cancelled"],
    "limit": 100
  }
]
```

#### 5.2 运行视图绑定示例

```json
"data": [
  {
    "key": "run",
    "source": "task.run",
    "from": "selection",
    "required": true
  }
],
"commands": ["follow", "pause", "approve", "request-change"]
```

`run` 的结构是 Connector 归一化后的 transcript;见 §6.2。

内核按 `data`/`capabilities` 校验 workspace grants;缺授权时 panel 渲染为"缺权限"占位,而不是让插件自己失败。

### 插件组件契约

```ts
interface PluginViewProps<P, D> {
  props: P;                       // 已通过 propsSchema
  data: D;                        // 内核产出的只读视图模型
  selection: EntityRef | null;
  emit(event: PluginEvent): void; // 只能发事件,不能调能力
  command?(name: string, args?: unknown): void; // 内核→插件
}
```

与现有 `WidgetViewProps` 基本一致;新增 `command` 用于内核向 surface 类型下发播放/定位等指令。

## 6. 事件与命令

### 标准事件

```json
{ "type": "select", "panel": "preview", "payload": { "entity": { "path": "media/demo.mp4", "kind": "video" } } }
{ "type": "context", "panel": "preview", "payload": { "entity": { ... }, "client": { "x": 320, "y": 180 } } }
{ "type": "drop", "panel": "timeline", "payload": { "entity": { ... }, "target": { ... } } }
{ "type": "command", "panel": "timeline", "payload": { "command": "seek", "args": { "ms": 1200 } } }
```

### 自定义事件

manifest 可声明额外事件及 payload schema:

```json
"customEvents": {
  "mark": { "type": "object", "properties": { "atMs": { "type": "number" } } }
}
```

自定义事件由 Harness 路由到动作/workflow;不能直接触发能力。事件是 AI 可编排的"插件输出"。

### 6.1 标准任务动作

任务卡片 / 运行视图通过 context/command 事件触发工作台动作。以下能力为内核内建,不需要 grants:

| 动作 | capability | 参数 | 说明 |
|---|---|---|---|
| 分配任务 | `task.assign` | `{ mode: "pick-agent" }` | 弹出 Agent 选择器;选中后交给 Harness |
| 取消任务 | `task.cancel` | `{ reason? }` | 传播到 Connector |
| 批准 / 让它改 | `task.approve` | `{ decision: "approve" \| "request-change" }` | 仅审批人可调用 |
| 打开运行视图 | `view.request` | `{ target: "task", id }` | 导航/高亮,不产生数据变化 |
| 固化为规则 | `task.persist-dispatch` | `{ agentId }` | 可选;写入 dispatch 规则 |

工作台只需在 `actions` 里声明 `menus: ["context:task/*"]` 等匹配项;任务插件发出 `context` 事件时,内核组装菜单。右键「分配给…」就是 `task.assign + pick-agent`。

### 6.2 RunTranscript 契约

`run-viewer` 只消费归一化后的 transcript,而不是某家 CLI 的原始输出。`ArtifactRef` / `ApprovalRequest` 定义见 [10-agent-connector.md](10-agent-connector.md) §4.2。

```ts
type TaskStatus =
  | "queued" | "assigned" | "running" | "waiting-approval"
  | "done" | "failed" | "cancelled";

type RunEntry =
  | { seq: number; at: string; type: "status"; state: TaskStatus }
  | { seq: number; at: string; type: "message"; role: "assistant" | "user"; text: string }
  | { seq: number; at: string; type: "tool-call"; callId: string; name: string; input?: unknown }
  | { seq: number; at: string; type: "tool-result"; callId: string; ok: boolean; output?: string }
  | { seq: number; at: string; type: "terminal"; stream: "stdout" | "stderr"; text: string }
  | { seq: number; at: string; type: "diff"; path: string; patch: string }
  | { seq: number; at: string; type: "artifact"; artifact: ArtifactRef }
  | { seq: number; at: string; type: "approval"; request: ApprovalRequest }
  | { seq: number; at: string; type: "cost"; amount: number; unit: string }
  | { seq: number; at: string; type: "extension"; connector: string; name: string; payload: unknown };

interface TaskRun {
  taskId: string;
  agentId: string;
  connectorType: string;
  state: "queued" | "assigned" | "running" | "waiting-approval" | "done" | "failed" | "cancelled";
  entries: RunEntry[];            // 可回放
  artifacts: ArtifactRef[];
  lastSeq: number;
}
```

- Connector 负责把 Claude Code / Codex 的 stdout、JSON 事件、终端、git diff 映射到 `RunEntry`。
- 未知/专有事件放 `extension`,运行视图可以忽略或按 connector 渲染。
- `task.run` 支持 `sinceSeq` 增量拉取/SSE;刷新页面后可回放。
- 审批在 transcript 内呈现,但批准动作仍走 `task.approve` 内核能力。

## 7. 组合、槽位与布局

- 布局树仍是 `split / tabs / panel`;panel 是插件实例。
- `slots`:容器型插件(如 `tabs` 容器、`freeform-canvas`)声明可嵌入的子插件类别/kind。
- `minSize` / `maxSize` / `category`:渲染器做合法性判断;非法组合拒绝应用或在预览中标红。
- 拖拽/对话都产出同一个布局 patch;布局变更同样走校验链。

## 8. 安装、启用与版本

### 安装(平台/用户级)

- Catalog 条目来自:内置、用户本地安装、未来市场。
- 第三方安装需展示来源、签名、capabilities、网络/文件访问;用户确认后进入 Catalog。
- 远程插件包必须有 digest;签名与市场信任链后置。

### 启用(workspace 级)

- workspace `plugins` 记录 `{ id, version }`;启用时校验:
  - 插件在 Catalog 中可用;
  - 版本满足 workspace 引用;
  - 新增 capabilities 有对应 grants 或用户确认补授权;
  - 沙箱级别符合平台策略。
- **AI 只能启用已在 Catalog 的插件**,不能安装代码、不能自定义远程 URL、不能绕过用户确认新增能力。

### 版本与迁移

- 插件遵循语义版本;workspace 锁定版本。
- props schema 破坏性变更 → 主版本升级;迁移器 `migrateProps(old, version)` 由插件提供。
- deprecated 宽限一个版本周期;卸载前提示受影响的 panel。

## 9. 信任与沙箱

| 级别 | 运行方式 | 适用 |
|---|---|---|
| `trusted` | 原生 React 组件,同源 | 内置/官方插件 |
| `iframe` | 独立 origin,CSP,postMessage | 第三方 UI 插件 |
| `worker` | Web Worker / 独立进程,无 DOM | 计算型 surface/tool |

沙箱通信信封:

```ts
type HostToPlugin =
  | { type: "init"; props: unknown; data: unknown; theme: ThemeTokens }
  | { type: "data"; key: string; value: unknown }
  | { type: "command"; name: string; args?: unknown }
  | { type: "teardown" };

type PluginToHost =
  | { type: "ready" }
  | { type: "event"; event: PluginEvent }
  | { type: "resize"; height?: number; width?: number }
  | { type: "error"; message: string };
```

- 远程插件不能访问宿主 DOM、Cookie、凭据。
- 能力调用一律通过 Harness 事件;插件无法直接拿到 token。
- 主题 token 以只读数据注入,不暴露内核对象。

## 10. 校验链扩展

在现有四层校验之上增加插件层:

1. `widget.widget` ∈ 已启用插件(不仅是注册表);
2. 插件版本与 workspace 锁定版本一致;
3. props 过该插件 `propsSchema`;
4. `data`/`capabilities` ⊆ workspace grants(或内置能力);
5. `kind/category` 与布局位置兼容;
6. 远程插件的 `sandbox` 与平台信任策略一致;
7. 新增能力需要用户确认记录。

失败仍保持原子性:拒绝整个 patch,工作台不变。

## 11. 当前 widget → 插件映射

| 现有 widget | 插件 kind | 迁移动作 |
|---|---|---|
| `file-list` | viewer | 加 manifest 字段;实现不变 |
| `chat-thread` | surface | 声明 `task.events`/对话数据 |
| `agent-roster` | viewer/side | 读 workspace.summary |
| `task-board` | surface | 订阅 task.events;未来直接操作任务 |
| `slide-editor` / `document-editor` | editor | 声明写能力与命令 |
| `video-preview` / `timeline` | viewer / surface | 声明 selection 与 ffmpeg 能力 |
| `terminal` / `code-editor` / `diff-view` | editor/surface | 沙箱与审批要求更高 |

## 12. 开放问题

1. 远程插件包格式与签名/市场信任链;
2. 插件私有存储与跨会话状态;
3. 插件之间的声明式联动(目前靠 select 事件约定);
4. 编辑器插件的冲突/锁定与多人协作;
5. 插件级计费与成本归属;
6. AI 生成"一次性插件"的边界:是否允许在沙箱内即时生成 bundle,以及如何审计。
