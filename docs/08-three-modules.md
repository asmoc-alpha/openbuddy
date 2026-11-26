# 08 · 三模块架构:Harness / Plugin / Connector

> 2026-11 方向修订。本文描述 OpenBuddy 从「渲染一份工作台」演进为「配置室里由 OpenBuddy 与插件/Agent 生态共同长出工作台」后的总体架构。
> 数据平面(workspace / proposal / revision / 校验链)继续沿用 [04-workspace-schema.md](04-workspace-schema.md) 与 [07-personalization.md](07-personalization.md);本文补充其上的三个运行时模块。
> 协议细则见 [09-plugin-protocol.md](09-plugin-protocol.md)、[10-agent-connector.md](10-agent-connector.md)、[11-openbuddy-agent.md](11-openbuddy-agent.md);schema 演进见 [12-schema-evolution.md](12-schema-evolution.md)。

## 1. 调整了什么

此前的主线是「平台给一个工作台,AI 帮你改」。新的交互把起点提前:

- **首屏是配置室**:一个配置界面 + 与 OpenBuddy 的对话,而不是成品工作台;
- **插件是一等对象**:用户通过对话决定启用哪些插件,插件组合成工作台;
- **Agent 是开放的**:OpenBuddy 自身是一个 Agent,同时可以引入外部 Agent(如本地 Claude Code),任务可以分派过去。

不变的是底层原则:界面确定性渲染、工作台是数据、AI 通过 proposal 编辑、一切可回滚、权限不可自授。

## 2. 总体结构

```
                    配置室 Setup Room
            配置界面(插件目录/预览) + 对话
                          │
        ┌─────────────────▼─────────────────┐
        │ ① Harness                          │
        │   会话 · 工具循环 · 审批 · 调度     │
        │   记忆 · 模型网关 · 任务队列        │
        │   运行 OpenBuddy 与工作台内 Agent   │
        ├───────────────────────────────────┤
        │ ② Plugin System                    │
        │   目录 · Manifest · 数据/事件协议   │
        │   沙箱 · 渲染器 · 布局组合          │
        ├───────────────────────────────────┤
        │ ③ Connector Layer                  │
        │   AgentConnector 适配器             │
        │   Claude Code · MCP · ACP · 远程    │
        └─────────────────┬─────────────────┘
                          │
              Workspace = 数据(单一真相)
        views / plugins / agents / dispatch / grants
              proposal → 校验 → revision
```

## 3. 模块 ①:Harness

Harness 是**智能体运行器**,不是 UI,也不是插件实现。它是 OpenBuddy 与所有 Agent 的宿主。

### 职责

- **会话与上下文**:多会话、消息、附件、记忆;为 Agent 组装上下文。
- **工具循环**:模型调用、工具调用、审批中断、失败重试、流式输出。
- **任务队列与调度**:创建任务、按 dispatch 路由、single / fan-out / pipeline、取消、超时、并发与成本。
- **审批**:`auto / ask / forbidden`;写操作与外部 Agent 默认需要确认。
- **模型网关**:多模型、fallback、计量;模型选择可按会话/任务覆盖。
- **能力网关**:把内核能力(含 MCP 工具)以受控工具形式暴露给 Agent;每次调用过 grants 白名单。
- **事件总线**:任务生命周期、文件事件、外部 Agent 事件,供 workflow 与 UI 订阅。
- **持久化**:任务、会话、审批记录、审计;与 workspace 的 revision 存储分离。

### OpenBuddy 与工作台 Agent 的关系

- OpenBuddy 是 Harness 注入的**内置平台 Agent**(`kind: "builtin"`),不可删除,拥有工作台编辑类工具。
- 工作台内的其他 Agent 可以是:
  - `model`:当前实现,模型 + systemPrompt + tools;
  - `external`:通过 Connector 接入的外部 Agent;
  - 未来可有 `composite`(多 Agent 编排),不在一期。
- 所有 Agent 都通过同一套任务/审批/审计;OpenBuddy 没有绕过校验链的特权。

### 暴露给 OpenBuddy 的工具(概览)

| 工具 | 作用 | 约束 |
|---|---|---|
| `workspace.inspect` | 读取当前/草稿 workspace、注册表、连接器 | 只读 |
| `workspace.propose` | 产出 JSON Patch proposal | 走策略 + 四层校验 |
| `plugin.list` / `plugin.enable` | 查看目录、启用插件 | 启用新能力需用户确认 |
| `connector.list` / `connector.connect` | 查看/建立外部 Agent 连接 | 凭证写入内核,不经模型 |
| `task.dispatch` | 创建任务并分派给内部/外部 Agent | 受 grants 与审批约束 |
| `view.request` | 导航/高亮/打开预览 | 仅界面意图 |
| `ask.user` | 澄清需求 | 不产生副作用 |

详见 [11-openbuddy-agent.md](11-openbuddy-agent.md)。

## 4. 模块 ②:Plugin System

插件是工作台的"乐高",但要覆盖文件、图片、视频、编辑器、时间轴、终端等完全不同的形态,所以协议必须比 widget 更通用。

### 目录 vs 实例

```
Plugin Catalog(平台/用户可见)      Workspace(实例)
├─ video-preview@1.2               plugins: [video-preview@1.2, file-list@1.0]
├─ file-list@1.0                   views.root: panel(widget=file-list, props=...)
└─ timeline@0.9                    agents / dispatch / grants ...
```

- **Catalog**:平台注册表,决定"有什么插件可用";可以是内置、已安装、市场。
- **Workspace**:记录"启用了哪些插件、放在哪里、props 是什么"。用户对话产生的是对 Workspace 的 patch。

### 插件种类

UI 位置(category)与插件形态(kind)分开表达:

| kind | 例子 | 说明 |
|---|---|---|
| `viewer` | 视频预览、图片查看、文件列表 | 只读展示,发出 select/context |
| `editor` | 幻灯片、文档、代码编辑器 | 读写实体,命令回传内核 |
| `surface` | 时间轴、画布、终端 | 有内部交互状态,仍不直接调能力 |
| `tool` | ffmpeg、office.render 封装 | 无 UI 或仅配置 UI,供 Agent 调用 |

**通用性来自协议,不来自硬编码组件**:任何内容形态都通过 `propsSchema + data bindings + events + capabilities` 描述。

### 协议要点

- **数据由内核代理**:插件声明需要的数据(实体、列表、任务事件),Harness 产出只读视图模型;插件不能直接调用 `fs.*`/`ffmpeg.run`。
- **事件回内核**:select/context/drop/command + 插件自定义事件;由 Harness 路由到菜单、任务、dispatch。
- **沙箱**:内置可信插件可以是原生 React;第三方插件运行在 iframe/worker,postMessage 序列化数据,能力由内核代执行。
- **安装即授权**:启用插件时展示其 capabilities;新能力需要用户确认;workspace 只保存已启用的版本锁定。
- **AI 边界**:OpenBuddy 只能从目录启用已有插件、按协议放置实例;不能在运行时执行任意第三方代码,也不能替用户授权新能力。

详见 [09-plugin-protocol.md](09-plugin-protocol.md)。

## 5. 模块 ③:Connector Layer

外部 Agent 是开放生态的关键:用户本地可能有 Claude Code、Cursor、自定义脚本,或远端 Agent。

### 抽象

```ts
interface AgentConnector {
  describe(): Promise<ConnectorDescription>;
  connect(): Promise<void>;
  submit(task: TaskEnvelope): Promise<TaskHandle>;
  events(handle: TaskHandle): AsyncIterable<TaskEvent>;
  cancel(handle: TaskHandle): Promise<void>;
  dispose(): Promise<void>;
}
```

- **ConnectorDescription**:Agent 名称、能力、支持的 taskType、输入/输出模态、并发、健康状态。
- **TaskEnvelope**:任务、实体引用、上下文、grants、审批模式、输出契约。
- **TaskEvent**:accepted / started / log / artifact / approval-required / completed / failed / cancelled。
- 任务生命周期、产物与审批由 Harness 统一管理;外部 Agent 的产物必须显式"采纳"后才写入工作台/文件。

### 适配器(按优先级)

1. **Claude Code 本地适配器**:CLI/ACP;在受限工作目录中执行,输出 diff/文件/日志;取消=终止进程。
2. **MCP**:MCP 服务器是工具提供者;可作为 Agent 的工具集,而不是完整 Agent。
3. **ACP**:若运行环境提供 Agent Client Protocol,直接作为一等连接器。
4. **HTTP/A2A 或远程 Agent**:能力描述 + 任务提交 + 流式事件。
5. **OpenBuddy 对等实例**:另一个实例/工作台作为 Agent。

### 凭证与权限

- 连接配置属于**用户级内核数据**,不写入 workspace.json;凭证用 secretRef 存 OS keychain/密钥服务。
- workspace 只引用 `connectionId`;分派任务时同时检查 workspace grants 与连接自身的权限。
- 外部 Agent 默认只能访问为其准备的沙箱目录;扩大范围需要用户确认并留审计。
- 产物回传带 provenance(`by=external:<connector>/<agent>`)与任务 id。

详见 [10-agent-connector.md](10-agent-connector.md)。

## 6. 数据平面:workspace 仍是单一真相

三个模块都围绕同一份数据工作:

```
用户/OpenBuddy/设置面板
  → proposal(JSON Patch,带 intent/provenance)
  → 策略 + 四层校验
  → apply → revision + 1
  → 渲染器确定性重建界面
```

- 插件启用列表、Agent 引用、layout、props 都属于 workspace(或草稿)。
- 连接凭证、任务运行态、审批记录属于 Harness/内核,不进入 workspace。
- 外部 Agent 对文件的修改不直接改 workspace;通过"产物采纳"进入 revision 或产生新的 artifact。

## 7. 首启:配置室(Setup Room)

```
┌──────────────┬─────────────────────┬───────────────────┐
│ 插件目录      │   工作台实时预览      │ 与 OpenBuddy 对话  │
│ viewer/editor│   (draft workspace)  │                   │
│ surface/tool │                     │ 「我要剪视频」      │
│              │                     │                   │
│ 外部 Agent    │                     │ OpenBuddy 提议:    │
│ Claude Code  │                     │ 加素材库/预览/时间轴 │
└──────────────┴─────────────────────┴───────────────────┘
```

流程:

1. **选模板或空白**:作为 draft 的 seed。
2. **连接外部 Agent(可跳过)**:OpenBuddy 或用户选择连接器;权限与目录范围确认。
3. **挑插件 / 对话**:用户点选目录或直接说需求;OpenBuddy 产出 patch。
4. **预览 diff**:布局、插件、Agent、dispatch 的变化可见;可撤销。
5. **启用工作台**:draft 提交为实例 v1;之后同一入口进入"配置模式"。

配置室不是一次性向导:随时可回来改;正常使用时的主界面仍是配置完成后的工作台。

详见 [11-openbuddy-agent.md](11-openbuddy-agent.md)。

### 7.1 参考形态:程序员任务作战台

这是当前最重要的参考场景,也是判断协议够不够用的试金石。

```
┌─────────────────────────────┬──────────────────────────────┐
│ 任务收件箱                    │ 运行视图                      │
│ ┌─────────────────────────┐ │ 选中「执行中」任务:            │
│ │ 今天 · 进行中 · 未分配    │ │  Claude Code / Codex 实时工作  │
│ │ ─────────────────────── │ │  ┌────────────────────────┐  │
│ │ ▸ 修复 login lint        │ │  │ status / log / tool-call│  │
│ │ ▸ 评审 PR #42            │ │  │ terminal / diff / 审批  │  │
│ │ ▸ 周报整理(未分配)       │ │  └────────────────────────┘  │
│ └─────────────────────────┘ │                              │
│ 历史任务(按日期/状态筛选)     │                              │
├─────────────────────────────┴──────────────────────────────┤
│ Agent 名单:OpenBuddy · Claude Code(在线)· Codex(在线)· 内部评审 │
└────────────────────────────────────────────────────────────┘
```

- **任务收件箱**:今天、进行中、未分配、历史;支持筛选与搜索。
- **运行视图**:点开执行中的任务,实时看到被分配 Agent 的 transcript;等待审批时可直接批准/让它改。
- **右键分配**:未执行任务右键 → 选择本机 Agent(Claude Code / Codex / 内部 Agent);可选「固化为 dispatch 规则」。
- **OpenBuddy**:首启时通过对话把这三块配出来;日常也可继续调整。

数据绑定(都属于 Harness,不属于 workspace):

| 面板 | 数据源 | 说明 |
|---|---|---|
| `task-board` | `task.list` | 按今天/历史/状态/assignee 过滤;发 select/context |
| `run-viewer` | `task.run` | 归一化后的 RunTranscript;命令:follow/pause/approve |
| `agent-roster` | `agent.list` | 连接状态、能力、健康;刷新/重连 |

任务与运行态属于 Harness;workspace 只保存启用插件、布局、Agent 引用、dispatch/actions 与 grants。这样才能做到"任务历史跨会话保留、运行视图可回放",而不把运行时数据塞进可回滚的工作台定义。

## 8. 端到端场景

1. **轻办公首启**:空白/模板 → 对话"我要做 PPT 和文档" → 启用 `file-list`/`slide-editor`/`document-editor`/`chat-thread` → 排版 Agent + 周五归档 workflow → 启用 v1。
2. **加一个视频插件**:已用工作台中对话"把视频预览加进来" → OpenBuddy 从目录启用 `video-preview`(若无则提示不可用) → 放置到主区 tab → diff 预览 → apply。
3. **接入 Claude Code 并观察执行**:配置室"连接我本地的 Claude Code" → 创建连接(目录授权) → Agent 名单出现外部 Agent → 任务板创建"修 lint"任务 → 右键分派给 Claude Code(或匹配 dispatch 规则) → 点开任务,运行视图实时显示归一化的 log/tool-call/terminal/diff → 写操作审批 → 产物采纳 → 带 provenance 的 artifact/revision。
4. **分配未执行任务**:右键一个未分配任务 → Agent 选择器(显示 Claude Code / Codex 的在线状态与能力) → 分配并开始执行;可选「以后同类任务都交给它」固化为 dispatch 规则。
5. **回滚**:任何一步都可用 revision 回退;外部 Agent 的任务产物也保留来源与采纳记录。
4. **回滚**:任何一步都可用 revision 回退;外部 Agent 的任务产物也保留来源与采纳记录。

## 9. 边界与不变量

必须始终成立:

1. **渲染零 LLM**:界面由 workspace 确定性渲染;模型只在执行任务与编辑配置时调用。
2. **AI 不自授权限**:grant、审批档位、连接凭证不可由 AI patch 修改。
3. **插件不直接拿能力**:插件只声明依赖、发事件;能力由内核代执行。
4. **外部 Agent 不静默改数据**:产物需要显式采纳,并带来源。
5. **一切可回滚**:workspace 变化有 revision;草稿有撤销;任务有审计。
6. **平台零领域假设**:三个模块都不硬编码"视频/办公/代码";领域来自插件、grants 与 Agent 定义。

## 10. 与现有实现的关系

| 现有资产 | 去向 |
|---|---|
| `packages/core` 四层校验 / proposal / revision | 保留,作为数据平面 |
| `packages/widgets` 4 个 widget + 渲染器 | 成为第一批内置插件(加 manifest 字段) |
| `packages/ui` | 保留;配置室复用 shadcn 组件 |
| `apps/web` 工作台宿主与个性化面板 | 演进为:配置室 + 工作台双模式 |
| `dispatch` 数据模型 | 由 Harness 真正执行;增加 external agent 目标 |
| 内核能力白名单 / 事件总线 | Harness 的能力网关与事件源 |

## 11. 里程碑(建议)

- **P0 协议冻结**:PluginManifest / AgentConnector / OpenBuddy 工具 / schema v2 提案(本文档组)。
- **P1 任务作战台(已实现,mock)**:`/w/[id]` 任务收件箱、运行视图、右键分配与审批已可运行(任务数据为内存 mock);外部 Agent 用 mock connector。
- **P2 AI 组合工作台(已实现)**:`/setup` 以工作方式示例 + 对话驱动,真实 Claude 生成 WorkspacePlan,编译/校验/修复后形成画布即配置的草稿;启用生成 `/w/[id]`,配置模式走 revision 与 grants 确认。平台不预设个人工作台布局。见 [13-ai-workspace-generation.md](13-ai-workspace-generation.md)。
- **下一步**:真实 Connector(Claude Code/Codex)、持久化任务队列、内部 Agent 模型调用。
- **P3 Connector**:Claude Code 适配器 + MCP 工具 + 产物采纳。
- **P4 插件生态**:第三方沙箱、签名、市场;模板升级与分享。
