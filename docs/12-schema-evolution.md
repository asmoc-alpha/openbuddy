# 12 · Schema 演进提案:插件、外部 Agent 与配置室

> 状态:提案,不修改当前生效的 [workspace.schema.json](../schema/workspace.schema.json)。目标是让现有 M0/M1 代码继续通过校验,同时为三模块架构留出数据位置。
> **2026-11 v1 组件协议**:组件升级为空间-时间表面后,workspace 还需要表达 `views.regions`(header/sidebar/overlay/splash)与 surface 的 `placement`/`presence`;该数据形状见 [14-component-protocol.md](14-component-protocol.md),本文的 workspace 字段提案暂不包含这部分,等迁移时再合并。
> 相关:[08-three-modules.md](08-three-modules.md)、[09-plugin-protocol.md](09-plugin-protocol.md)、[10-agent-connector.md](10-agent-connector.md)、[11-openbuddy-agent.md](11-openbuddy-agent.md)。

## 1. 原则

1. **加性优先**:先增加可选字段,不改必填项;三份现有示例继续合法。
2. **workspace 只放"用户资产"**:布局、启用的插件、Agent 引用、dispatch、workflow、grants。连接凭证、任务运行态、审批、审计不进来。
3. **平台零领域假设**:插件/Agent/连接都是通用概念,不出现"视频/代码/办公"字段。
4. **安全边界可校验**:插件启用、外部 Agent 引用、审批档位都必须在 schema/校验层可表达。
5. **迁移可逆**:提供 v1 规范化器;不确定的字段拒绝而不是猜测。

## 2. 分两步走

| 阶段 | 内容 | 兼容性 |
|---|---|---|
| **v1.3(加性)** | `plugins` 可选;`agents[].kind` / `connectorId` / `remoteAgentId` 可选;新增 `pluginSettings` | 现有 workspace 原样合法 |
| **v2(语义)** | 插件必须启用才能实例化;外部 Agent 必须引用已存在连接;草稿/实例状态;连接与任务独立 schema | 需要迁移工具与校验器升级 |

本文给出 v1.3 的字段提案与 v2 的语义建议。

## 3. workspace v1.3 字段提案

### 3.1 启用插件

```json
"plugins": {
  "type": "array",
  "items": {
    "type": "object",
    "required": ["id", "version"],
    "properties": {
      "id": { "type": "string", "pattern": "^[a-z][a-z0-9-]*$" },
      "version": { "type": "string", "pattern": "^\\d+\\.\\d+\\.\\d+$" },
      "settings": { "type": "object" }
    },
    "additionalProperties": false
  },
  "description": "本工作台启用并锁定版本的插件;views 中的 widget 必须能在其中解析。"
}
```

示例:

```json
"plugins": [
  { "id": "file-list", "version": "1.0.0" },
  { "id": "video-preview", "version": "1.2.0" },
  { "id": "timeline", "version": "0.9.0" }
]
```

兼容规则:

- 若 `plugins` 缺省,校验器按 views 中出现的 widget 名推断为"内置插件已启用"(v1 行为)。
- v2 起 `plugins` 必填;未启用的 widget 引用报错。
- `widget.widget` 仍指插件 id;panel 实例的 props 留在 `views`。

### 3.2 Agent 判别联合

v1 的 agent 只有"模型 + prompt + tools"。v1.3 增加 `kind`,并允许外部 Agent 不带 `model`:

```json
"agent": {
  "oneOf": [
    { "$ref": "#/$defs/modelAgent" },
    { "$ref": "#/$defs/externalAgent" },
    { "$ref": "#/$defs/builtinAgent" }
  ]
}
```

```json
"modelAgent": {
  "type": "object",
  "required": ["id", "name", "model"],
  "properties": {
    "kind": { "enum": ["model"] },
    "id": { "type": "string", "pattern": "^[a-z][a-z0-9-]*$" },
    "name": { "type": "string" },
    "model": { "$ref": "#/$defs/modelSpec" },
    "systemPrompt": { "type": "string" },
    "tools": { "type": "array", "items": { "type": "string" } },
    "knowledge": { "type": "array", "items": { "type": "string" } },
    "limits": { "$ref": "#/$defs/agentLimits" },
    "provenance": { "$ref": "#/$defs/provenance" }
  },
  "additionalProperties": false
}
```

```json
"externalAgent": {
  "type": "object",
  "required": ["id", "name", "kind", "connectorId"],
  "properties": {
    "kind": { "const": "external" },
    "id": { "type": "string", "pattern": "^[a-z][a-z0-9-]*$" },
    "name": { "type": "string" },
    "connectorId": { "type": "string", "description": "用户级连接 id;凭证不在 workspace 中" },
    "remoteAgentId": { "type": "string", "description": "连接器内的子 Agent id(可选)" },
    "taskTypes": { "type": "array", "items": { "type": "string" }, "description": "允许分派的任务类型" },
    "limits": { "$ref": "#/$defs/agentLimits" },
    "provenance": { "$ref": "#/$defs/provenance" }
  },
  "additionalProperties": false
}
```

```json
"builtinAgent": {
  "type": "object",
  "required": ["id", "name", "kind"],
  "properties": {
    "kind": { "const": "builtin" },
    "id": { "const": "openbuddy" },
    "name": { "type": "string" },
    "model": { "$ref": "#/$defs/modelSpec" },
    "limits": { "type": "object", "properties": { "maxCostPerTask": { "type": "number" } }, "additionalProperties": false }
  },
  "additionalProperties": false
}
```

规则:

- 缺省 `kind` = `"model"`,兼容 v1。
- `builtin` 只允许 `id: "openbuddy"`,由内核校验为不可删除;通常不写入 workspace,渲染时虚拟注入。
- 外部 Agent 的 tools/capabilities 由连接描述,不在 workspace 复制;workspace 只限制 taskTypes 与审批。
- `dispatch.assign.agents` 不变,可引用上述任一 agent id。

### 3.3 dispatch / workflow

无需 schema 改动。Harness 解析目标 Agent 的 kind:

```
internal → 模型运行时
external → Connector + connection
builtin  → OpenBuddy 的工具循环
```

`assign.mode` 与 `onComplete` 语义保持不变;外部 Agent 的产物采纳后才触发 onComplete。

### 3.4 参考 workspace:程序员任务作战台

```json
{
  "id": "coding-war-room",
  "plugins": [
    { "id": "task-board", "version": "1.0.0" },
    { "id": "run-viewer", "version": "1.0.0" },
    { "id": "agent-roster", "version": "1.0.0" }
  ],
  "views": {
    "root": {
      "type": "split",
      "direction": "row",
      "sizes": [22, 52, 26],
      "children": [
        {
          "type": "panel",
          "id": "inbox",
          "title": "任务",
          "widget": {
            "widget": "task-board",
            "props": { "period": "today", "showUnassigned": true }
          }
        },
        {
          "type": "panel",
          "id": "run",
          "title": "运行",
          "widget": { "widget": "run-viewer", "props": { "follow": true } }
        },
        {
          "type": "panel",
          "id": "agents",
          "title": "Agents",
          "widget": { "widget": "agent-roster", "props": { "showHealth": true } }
        }
      ]
    }
  },
  "agents": [
    {
      "id": "openbuddy",
      "name": "OpenBuddy",
      "kind": "builtin",
      "model": { "primary": "claude-sonnet-5", "fallback": "glm-5" }
    },
    {
      "id": "claude-code",
      "name": "Claude Code",
      "kind": "external",
      "connectorId": "local-claude-code",
      "taskTypes": ["code-change", "review"]
    },
    {
      "id": "codex",
      "name": "Codex",
      "kind": "external",
      "connectorId": "local-codex",
      "taskTypes": ["code-change"]
    },
    {
      "id": "reviewer",
      "name": "评审 Agent",
      "model": "glm-5",
      "tools": ["fs.read", "git.diff"],
      "limits": { "approval": "auto" }
    }
  ],
  "actions": [
    {
      "id": "assign-task",
      "label": "分配给…",
      "menus": ["context:task/*"],
      "run": {
        "type": "call-capability",
        "capability": "task.assign",
        "params": { "mode": "pick-agent" }
      }
    },
    {
      "id": "cancel-task",
      "label": "取消任务",
      "menus": ["context:task/*"],
      "confirm": true,
      "run": {
        "type": "call-capability",
        "capability": "task.cancel",
        "params": {}
      }
    }
  ],
  "dispatch": [
    {
      "id": "route-code",
      "match": { "taskType": "code-change" },
      "assign": { "agents": ["claude-code"], "mode": "single" }
    },
    {
      "id": "route-review",
      "match": { "taskType": "review" },
      "assign": { "agents": ["reviewer"], "mode": "single" }
    },
    {
      "id": "route-unmatched",
      "match": { "taskType": "*" },
      "assign": { "agents": [], "mode": "single" }
    }
  ]
}
```

注意:

- `task-board` / `run-viewer` / `agent-roster` 的数据来自 Harness,不在 workspace;上面的 props 只是视图配置。
- `task.assign` / `task.cancel` 是内置能力,不需要 grants;它们打开内核的 Agent 选择器/确认流。
- 任务本体(TaskRecord)、运行 transcript、审批不在这个文件里。

## 4. 独立 schema(不放进 workspace)

### 4.1 AgentConnection(用户级)

```json
{
  "$schema": "https://schemas.aiworkbench.dev/connection-1.json",
  "id": "local-claude-code",
  "name": "本地 Claude Code",
  "connector": {
    "type": "claude-code-cli",
    "config": {
      "command": "claude",
      "workingRoots": ["/Users/me/projects/demo"],
      "permissionMode": "ask"
    }
  },
  "secretRef": null,
  "permissions": {
    "requested": ["fs.read:/Users/me/projects/demo", "shell.run"],
    "approved": ["fs.read:/Users/me/projects/demo"]
  },
  "scope": { "workspaceIds": ["coding"] },
  "createdAt": "2026-11-18T10:00:00Z",
  "updatedAt": "2026-11-18T10:00:00Z"
}
```

- 存储:用户级 DB / OS keychain reference;绝不写入 workspace。
- `secretRef` 只存引用,原文由密钥服务管理。

### 4.2 Task / RunTranscript(运行时)

任务属于 Harness,不属于 workspace。核心结构(完整定义见 [10-agent-connector.md](10-agent-connector.md) §4.4):

```ts
interface TaskRecord {
  id: string;
  workspaceId: string;
  title: string;
  taskType: string;
  status: "queued" | "assigned" | "running" | "waiting-approval" | "done" | "failed" | "cancelled";
  assigneeAgentId?: string;
  entityRefs: EntityRef[];
  createdAt: string;
  updatedAt: string;
  runId?: string;
  provenance: { requestedBy: "user" | "agent" | "workflow"; intent?: string };
}
```

运行视图消费归一化 `RunEntry`(见 [10-agent-connector.md](10-agent-connector.md) §4.3 与 [09-plugin-protocol.md](09-plugin-protocol.md) §6.2):

```
.openbuddy/tasks/<workspaceId>/<taskId>.json          # TaskRecord
.openbuddy/tasks/<workspaceId>/<taskId>.run.jsonl     # RunEntry 流,可回放
```

手动分配不改变 workspace schema;它更新 TaskRecord 并触发 Connector。若用户选择「固化为规则」,则生成一条 workspace dispatch 规则 proposal,走正常编辑管线。

### 4.3 PluginManifest(平台目录)

见 [09-plugin-protocol.md](09-plugin-protocol.md) §3。目录可以是:

```
.openbuddy/catalog/plugins.json        # 本地已安装/内置
.openbuddy/plugins/<id>/<version>/     # 远程 bundle 缓存
```

### 4.4 InstanceMeta 扩展

现有 `instance.json`:

```json
{
  "id": "coding",
  "templateId": "coding",
  "templateVersion": "2.0.1",
  "createdAt": "2026-11-18T10:00:00Z",
  "headRevision": 42
}
```

v2 增加:

```json
{
  "status": "active",
  "setup": {
    "completedSteps": ["template", "plugins", "agents"],
    "draftId": "draft-coding-20261118"
  }
}
```

- `status: "draft" | "active"`;
- 草稿不产生正式 revision;激活时校验并提交为实例 v1。

## 5. 校验链扩展

在现有四层之上增加:

1. **插件层**:`widget.widget` 必须在 `plugins` 中启用且版本匹配;props 过该插件 schema;data/capabilities ⊆ grants。
2. **Agent 层**:external agent 的 `connectorId` 在运行时存在且健康;`taskTypes` 与连接能力有交集;builtin id 合法且唯一。
3. **连接权限**:dispatch/trigger 解析出的外部任务,workspace grants ∩ connection permissions 非空。
4. **平台策略**:
   - OpenBuddy 不可删除、不可改特权工具;
   - AI patch 不能修改 grants、审批档位、连接凭证(沿用 [07-personalization.md](07-personalization.md) 的策略,并扩展到 `plugins` 的新能力);
   - 远端插件必须非 trusted 沙箱。
5. **内置能力扩展**(不需要 grants,受内核确认流保护):
   - `task.create`、`task.assign`、`task.cancel`、`task.approve`、`task.persist-dispatch`;
   - `workspace.edit`、`view.request`;
   - `task.observe` 作为只读数据源,不暴露给插件直接调用。
   审批类能力(`task.approve`)仅用户 UI 可触发;OpenBuddy 没有该工具。
6. **插件 manifest 扩展**:`data.source` 增加 `task.list` / `task.run` / `agent.list`;`commands` 增加 `follow` / `pause` / `approve`。这些属于平台协议,不改 workspace schema。

## 6. 迁移与兼容

### v1 workspace 加载到 v1.3/v2

```
plugins 缺省
  → 扫描 views 中的 widget 名
  → 以内置目录中的版本作为 plugins
agents[].kind 缺省
  → 视作 modelAgent
openbuddy
  → 不写入文件;内核虚拟注入
```

### v2 workspace 回到 v1 工具

- 若包含 `plugins` 或 external agent,旧校验/渲染器无法正确工作 → 拒绝加载并提示升级工具(不要静默降级)。
- 迁移器必须幂等,失败时不写回。

### 示例文件

三份示例在 v1.3 下仍通过校验;后续可选择:

- 自动写入 `plugins`(显式化),或
- 保留 v1 风格,由规范化器补齐(减少 diff 噪音)。

推荐先保留,等插件目录落地后统一显式化。

## 7. 编辑策略扩展

新增保护/确认项:

| 操作 | AI | 手动 | 备注 |
|---|---|---|---|
| 修改 `/plugins`(启用/禁用) | 允许启用目录中已有插件;新增 capability 需用户确认 | 允许,带确认 | 不能安装代码 |
| 新增 external agent 引用 | 允许引用已存在连接;否则拒绝 | 允许 | 连接由用户创建 |
| 修改 connection/secret | 禁止 | 仅专用连接 UI | 不进入 workspace patch |
| 删除 builtin openbuddy | 禁止 | 禁止 | 内核强制 |
| 新增 grants | 禁止(沿用) | 专用授权 UI | 记录审批与审计 |

## 8. 存储布局(建议)

```
.openbuddy/
├── workspaces/<instanceId>/
│   ├── instance.json          # 含 status/setup
│   ├── HEAD
│   ├── rev-*.json
│   └── history.json
├── drafts/<draftId>/
│   ├── workspace.json
│   └── undo.json
├── catalog/
│   ├── plugins.json
│   └── plugins/<id>/<version>/
├── connections/<scope>.json   # 仅 secretRef 与权限
└── tasks/<workspaceId>/
    ├── <taskId>.json          # TaskRecord
    └── <taskId>.run.jsonl     # RunEntry transcript(可回放)
```

未来数据库映射:workspace/revision、draft、catalog、connections、tasks 五组表;文件布局可作为本地实现。

## 9. 开放问题

1. 插件包格式与签名;远程插件源的可信度分级;
2. external agent 的 connection 作用域(用户级 vs workspace 级);
3. 草稿是否与实例共用 revision 存储;
4. 插件版本迁移的自动化程度;
5. 多用户/多租户的 schema 字段(目前单用户);
6. `plugins` 的设置与 props 的边界(插件级 settings vs 实例 props);
7. 是否允许 workspace 内联小型插件配置(而非全部目录引用);
8. 任务归属:任务是 workspace 级还是用户级跨工作台共享(当前提案为 workspace 级 + 用户可见);
9. transcript 的保留策略与脱敏(含终端输出/密钥泄漏风险);
10. 本地 Agent 的自动发现频率与隐私边界。

## 10. 实施顺序(建议)

1. **v1.3 加性 schema**:`plugins` + agent kind;规范化器;现有示例回归测试;
2. **Plugin Catalog**:manifest 加载/校验;渲染器从"注册表"切换为"启用插件";
3. **Connector 接口 + mock**:连接/任务/事件/产物;不接真实 CLI;
4. **配置室薄切片**:目录 + 草稿预览 + OpenBuddy mock + 激活 v1;先用程序员任务作战台做参考布局;
5. **Harness 任务闭环**:任务收件箱、运行视图(RunTranscript)、右键分配、审批与 dispatch 执行;
6. **真实 Connector**:Claude Code CLI/ACP、MCP;产物采纳;
7. **v2 语义迁移**:connections/tasks 独立存储、插件启用强制、模板升级。
