# 11 · OpenBuddy Agent 与配置室

> 状态:草案。描述内置平台 Agent 的身份/工具/权限,以及用户首次进入时的「配置室 + 对话」交互。
> 相关:[08-three-modules.md](08-three-modules.md)、[09-plugin-protocol.md](09-plugin-protocol.md)、[10-agent-connector.md](10-agent-connector.md)、[07-personalization.md](07-personalization.md)。

## 1. OpenBuddy 是谁

OpenBuddy 是 Harness 注入的**内置平台 Agent**(`kind: "builtin"`,保留 id `openbuddy`):

- 不可删除、不可被其他 Agent 替换;用户可调整它的模型/语气/展示,但不能改它的特权工具集。
- 它既是一个普通 Agent(有会话、能接收任务),也是**工作台的配置者**:通过受控工具读工作台、提出 patch、启用插件、连接外部 Agent、分派任务。
- 它没有绕过校验链的特权:所有 workspace 变化仍是 proposal → 策略 → 四层校验 → revision。

```
用户 ⇄ OpenBuddy(内置 Agent)
        ├─ workspace.inspect / propose
        ├─ plugin.list / enable
        ├─ connector.list / connect
        ├─ task.dispatch
        ├─ view.request
        └─ ask.user
             │
          Harness(工具循环/审批/任务队列)
             │
   Workspace(数据) + Catalog + Connections
```

## 2. 职责

1. **理解意图**:把"我想剪个视频""帮我把文档和 PPT 放一起"转成配置计划。
2. **提出变更**:产出带 summary、diff、provenance 的 proposal,而不是直接改状态。
3. **发现能力缺口**:告诉用户"要做到这个,需要启用 `video-preview` 插件 / 连接一个代码 Agent / 授权 `ffmpeg.run`"。
4. **执行任务**:把日常任务分派给内部/外部 Agent,跟踪审批与产物。
5. **解释与教学**:说明为什么某个插件/授权被需要,失败了如何修复。

## 3. 工具契约

所有工具由 Harness 实现并审计;OpenBuddy 只发调用意图。

| 工具 | 输入 | 输出 | 约束 |
|---|---|---|---|
| `workspace.inspect` | `target: "active" \| "draft"`, `sections?` | 规范化摘要 + 可选原文 | 只读;大对象分页 |
| `workspace.propose` | `target`, `intent`, `patch` 或候选变更 | proposal(id/baseRevision/summary/diff) | 走编辑策略 + 四层校验 |
| `plugin.list` | `kind?`, `query?` | catalog 条目(含 capabilities) | 只读 |
| `plugin.enable` | `pluginId`, `version` | proposal(或启用记录) | 新增能力需用户确认;AI 不能安装代码 |
| `connector.list` | `type?` | 连接器/连接(脱敏) | 只读 |
| `connector.connect` | `connectorType`, `config`, `permissions` | connectionId | 凭证由用户输入/内核保存,模型不可见 |
| `task.dispatch` | `taskType`, `entityRefs`, `agentId?`, `instructions?` | taskId | 受 grants/审批/连接权限约束 |
| `task.list` | `period: "today" \| "all"`, `status?`, `assignee?` | TaskRecord[] | 只读 |
| `task.observe` | `taskId`, `sinceSeq?` | RunTranscript 增量 | 只读;敏感输出脱敏 |
| `task.assign` | `taskId`, `agentId`, `persistRule?` | TaskRecord | 仅 queued 任务;外部/写操作需用户确认 |
| `task.cancel` | `taskId`, `reason?` | TaskRecord | 需用户确认或用户发起 |
| `view.request` | `action: "open" \| "highlight" \| "preview"`, `target` | — | 仅界面意图,无副作用 |
| `ask.user` | `question`, `options?` | 用户回答 | 不产生配置变更 |

### 3.1 权限边界

- OpenBuddy **不能**通过 `workspace.propose` 修改 `/grants`、审批档位、连接凭证;这些走独立的人工确认流。
- `plugin.enable` 若引入新 capability,必须弹出"插件需要 X 权限"确认;确认后由内核写入 grants(记为 user 操作)。
- `connector.connect` 的配置与密钥只存在于内核;OpenBuddy 看到的是脱敏后的连接摘要。
- 外部任务的写操作默认 `ask`;OpenBuddy 可以发起,但不能代替用户批准。
- **审批永远由人完成**:OpenBuddy 没有 `task.approve`;它只能说明请求、替用户修改任务描述,或等待用户决定。

### 3.2 计划式交互

复杂请求允许多步计划,但每一步仍是显式 proposal:

```
用户:我想做一个视频工作台
OpenBuddy: 计划
  1) 启用 video-preview / timeline / file-list
  2) 放置:左素材库,中间预览+时间轴,右 Agent 面板
  3) 授权 ffmpeg.run、fs.read:media/**
  4) 加剪辑 Agent(approval=ask)
[预览整体 diff] → 用户确认 → 逐个/整体应用
```

计划内可以包含"需要用户确认"的节点(授权、连接、安装);未确认则不执行该步。

## 4. 配置室(Setup Room)

> 2026-11 实现修订:P2 已落地为「工作方式示例 + 对话生成 + 画布即配置」,没有固定插件目录栏;首屏不预设任何布局。实现说明见 [13-ai-workspace-generation.md](13-ai-workspace-generation.md)。下面保留配置室的原始设计作为参考。

### 4.1 布局

```
┌──────────────┬─────────────────────────┬───────────────────┐
│ 插件目录      │   工作台实时预览          │ OpenBuddy 对话     │
│ ▸ viewer     │   (draft workspace)      │                   │
│ ▸ editor     │                         │  输入 / 计划 / diff │
│ ▸ surface    │   ┌─────┬─────┬─────┐   │                   │
│ ▸ tool       │   │     │     │     │   │                   │
│              │   └─────┴─────┴─────┘   │                   │
│ 外部 Agent    │                         │                   │
│ + 连接        │                         │                   │
└──────────────┴─────────────────────────┴───────────────────┘
```

- 左栏:插件目录(按 kind 分组)、已启用列表、外部 Agent 连接入口。
- 中栏:实时预览;直接操作(拖入插件、调整分栏)也产出 patch。
- 右栏:OpenBuddy 对话;支持示例 chips、计划卡片、审批/授权确认。
- 窄屏:目录与对话退化为抽屉,预览为主。

### 4.2 首启流程

```
进入平台
  → 选择模板 / 空白起步
  → OpenBuddy 打招呼并询问用途(可跳过)
  → 连接外部 Agent(可选)
  → 选择/对话添加插件
  → 授权确认(新 capabilities)
  → 预览整体 diff
  → 「启用工作台」→ 实例 v1
  → 进入正常工作台(配置室随时可回到「配置模式」)
```

关键点:

- **首屏不是成品工作台**,但也不是空表单:有可用的模板与实时预览,避免"自由带来的冷启动"。
- 每一步都可撤销;未"启用"前不产生实例 revision。
- 用户可以直接操作 UI,不强制对话;对话是加速器。

### 4.3 配置室示例:程序员任务作战台

用户:「我是程序员,想要一个任务作战台:能看到今天和历史任务、正在执行的任务,点开能看 Claude Code 或 Codex 在干什么,未执行的可以右键分配。」

OpenBuddy 计划:

1. 启用插件 `task-board`、`run-viewer`、`agent-roster`;
2. 布局:左侧任务收件箱(今天/进行中/未分配/历史),主区运行视图,右侧 Agent 名单;
3. 发现本机 Agent(Claude Code / Codex),由用户确认连接与可访问目录;
4. 声明动作:`assign-task`(匹配 `context:task/*`,内置能力 `task.assign + pick-agent`)、`cancel-task`、`open-run`;
5. dispatch:`code-change → claude-code`,`review → 内部评审 Agent`;保留未分配队列;
6. 新增 Agent 条目:OpenBuddy(builtin)、Claude Code(external)、Codex(external)、内部评审(model);
7. 预览整体 diff → 用户确认 → 启用工作台 v1。

注意:**任务与运行态不在 workspace 里**。工作台配置完成后,任务板从 Harness 的 `task.list` 拉取(初始为空),用户创建任务或 workflow 触发后才出现。

### 4.4 草稿与实例

- **Draft**:`draft/<userId or instanceId>` 的 workspace 草稿,独立存储、支持撤销;不占用正式 revision。
- **Activate**:用户点「启用工作台」时,草稿经过完整校验,提交为实例的 `revision = seed + 1`(或 v1),写入 `.openbuddy`/数据库。
- **Config Mode**:已激活后进入同一界面,编辑作用于当前实例,每次应用产生 revision;保留历史/回滚。
- 草稿与实例复用同一 schema;区别在存储位置与状态(`instance.json.status: draft | active`)。

### 4.5 对话式配置协议

1. 用户说需求(自然语言);
2. OpenBuddy 产出**计划 + 一个或多个 proposal**;
3. UI 展示摘要、影响的插件/布局/授权、diff;
4. 用户确认(或局部拒绝/修改);
5. 内核应用并热更新预览;
6. 每一步记录 intents/provenance。

不允许"静默改":任何布局、插件、授权变化都必须可见、可撤销。

## 5. 启用插件与连接 Agent 的交互

### 5.1 启用插件

- 目录卡片展示:kind、截图/占位、capabilities、来源(内置/第三方)。
- 点击启用:
  - 无新能力 → 直接生成启用 patch;
  - 有新能力 → 弹授权确认("该插件需要读取 media/ 与调用 ffmpeg");
  - 远程/第三方 → 额外展示来源与沙箱级别。
- OpenBuddy 可以建议插件,但确认动作由用户完成。

### 5.2 连接外部 Agent

- 选择连接器类型(Claude Code / MCP / 远程);
- 用户填写凭证/目录范围(模型不可见);
- 展示 requiredPermissions 与沙箱目录;
- 连接成功后 Agent 名单出现,可被 dispatch 规则引用;
- OpenBuddy 可以"提议连接",但不能代替用户授权。

## 6. 正常工作台中的 OpenBuddy

- 作为 Agent 出现在 `agent-roster`;
- 任何时候可打开对话(⌘K / 右下角),上下文是当前工作台;
- 日常任务可以直接交给它,或让它分派给其他内部/外部 Agent;
- 配置类请求自动切到"配置模式"或弹出个性化面板;
- 任务审批在任务卡片上完成,不跳页。

### 6.1 程序员任务作战台的日常

```
任务收件箱                      运行视图
┌──────────────────────────┐   ┌──────────────────────────────┐
│ 今天 · 进行中 · 未分配     │   │ 修复 login lint              │
│ ▸ 修复 login lint (running)│   │ agent: Claude Code · running │
│ ▸ 评审 PR #42   (waiting) │   │ ┌──────────────────────────┐ │
│ ▸ 周报整理      (queued)  │   │ │ 14:02 tool-call: read ...│ │
│ 历史:...                   │   │ │ 14:03 terminal: pnpm test │ │
└──────────────────────────┘   │ │ 14:04 diff: +12 −3        │ │
                                │ │ [批准写入] [让它改]        │ │
                                │ └──────────────────────────┘ │
                                └──────────────────────────────┘
Agent: OpenBuddy · Claude Code(在线)· Codex(在线)· 内部评审
```

- **查看**:点击进行中任务 → `run-viewer` 订阅 `task.run`;刷新后回放 transcript。
- **分配**:右键未执行任务 → Agent 选择器(在线/能力);确认后 `task.assign`;可选「以后同类任务都交给它」→ dispatch 规则提议。
- **干预**:等待审批时在运行视图直接批准/让它改;取消任务传播到 Connector。
- **OpenBuddy**:可以帮你创建任务、分配、解释运行输出;审批仍由人完成。

## 7. 持久化

| 数据 | 位置 | 说明 |
|---|---|---|
| Draft workspace | 内核草稿存储 | 未激活,支持撤销 |
| 实例 workspace | `.openbuddy/workspaces/<id>/` 或 DB | 复用现有 revision 存储 |
| 插件启用 | workspace.plugins | 版本锁定 |
| 连接与凭证 | 用户级内核存储 + secretRef | 不进入 workspace |
| 任务/审批/审计 | Harness | 生命周期与产物 |
| OpenBuddy 的会话 | Harness 会话存储 | 可跨任务延续 |

## 8. 非目标(一期)

- OpenBuddy 自行安装代码或执行任意第三方插件;
- 无确认的批量授权/连接;
- 多用户协作与角色权限(只留接口);
- 真正的语义路由/NLU:配置对话先走确定性计划与显式确认。

## 9. 验收

- 新用户 3 分钟内从空白/模板进入一个可用的工作台;
- 至少 1 次对话式插件添加、1 次外部 Agent 连接(mock 也可)端到端可回滚;
- 程序员参考形态:任务收件箱 / 运行视图 / 右键分配三块可配置出来,并在真实任务上跑通 transcript;
- 任何授权/连接变化都有显式确认;
- 关闭配置室后,工作台仍可正常使用且所有变化可追溯。

## 10. 开放问题

1. OpenBuddy 的默认模型与成本策略;
2. 计划式交互的失败恢复(部分应用?整体回滚?);
3. 草稿存储与多设备同步;
4. 配置模式与正常工作台是否同一路由;
5. 如何向用户解释"插件能力/授权"而不造成恐吓;
6. 第三方插件推荐与排序(市场/信任)。
