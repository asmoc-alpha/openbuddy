# 04 · Workspace Schema 设计说明

> 位置:OpenBuddy"不变/可变"分层中的**可变层定义**([schema/workspace.schema.json](../schema/workspace.schema.json))。
> 主张:**schema 本身零领域假设**——轻办公、coding、视频工作台都是同一 schema 下的三份不同数据。领域性完全来自三个数据选择:widget 组合、grants 授权、agents 定义。
> 相关:总体架构与 AI 编辑回路见 [02-architecture.md](02-architecture.md);widget 二层校验见 [05-widget-registry.md](05-widget-registry.md)。
> 2026-11 提案:插件启用列表、外部 Agent 引用、连接/任务等加性扩展见 [12-schema-evolution.md](12-schema-evolution.md);当前 schema 暂未改动。

## 1. 分层回顾

```
不变层(内核,代码)
├─ 账号 · 权限 · 数据
├─ Agent 运行时 · 工具网关(MCP)
├─ 界面引擎:widget 注册表 + 确定性渲染器 + 版本/回滚
可变层(数据,本 schema)
└─ workspace.json:布局 / 动作(含右键菜单)/ Agent / 分派 / 工作流
```

## 2. 顶层字段速览

| 字段 | 作用 | 备注 |
|---|---|---|
| `version` / `revision` | 语义版本 / 编辑序号 | `revision` 是回滚单位,每次人或 AI 编辑自动 +1 |
| `baseTemplate` | 来源模板 | "回到默认" = 重置到此模板 |
| `grants` | 能力白名单 | AI 生成的动作只能绑定此处出现过的能力 |
| `knowledge` | 挂载的知识库 | 供 RAG,agent 按 id 引用 |
| `views.root` | 布局树 | split / tabs / panel 三种节点递归组合 |
| `actions` | 动作注册表 | `menus` 决定出现在哪个右键菜单——"菜单可 DIY"的全部机制 |
| `agents` | Agent 定义 | 模型、提示词、工具(最小权限)、审批档位 |
| `dispatch` | 任务路由 | single / fan-out / pipeline;空 agents = 待分派 |
| `workflows` | 触发器 + 步骤 | schedule(cron)或 event(fs.created、pr.opened…) |

## 3. 关键设计决策

### 3.1 AI 是编辑者,不是渲染器
运行时**零 LLM 调用**:渲染器只读 workspace.json 确定性渲染。AI 只在设计时介入,编辑回路是:

```
用户意图(一句话 / 右键"让 AI 定制")
  → AI 产出 patch(JSON Patch 或整份新文档)
  → 校验链:schema 校验 → capability 白名单 → widget props 二层校验
  → 原子应用:revision + 1,写 provenance
  → 失败则拒绝,工作台保持原样
```

校验失败静默回退上一个好版本——生成质量有下限,"一键回到默认"永远可达。

### 3.2 领域性来自数据,不来自结构
schema 里找不到"视频""幻灯片""终端"这类词。三份示例(轻办公/coding/视频)结构同构:

| | 轻办公 | coding | 视频 |
|---|---|---|---|
| 左栏 | `file-list`(文档库) | `file-tree` | `file-list`(素材卡) |
| 主区 | `slide-editor` + `document-editor` | `code-editor` + `terminal` | `video-preview` + `timeline` |
| 右栏 | `agent-roster` | `task-board` + `agent-roster` | `agent-roster` |
| 招牌右键项 | 一键美化排版 | 让 AI 修 lint | 生成抖音拆条 |
| 多 Agent | — | review 双 Agent fan-out | 剪辑 + 字幕 |
| 工作流 | 周五归档 | PR 打开自动评审 | 新素材自动粗剪 |

widget 注册表是跨域词汇表(`slide-editor` 和 `terminal` 并列其中),它是内核的主要扩张面。

### 3.3 安全模型
- **capability 白名单**:动作的 `run.capability` 必须落在 `grants` 内;grants 支持路径限定(`fs.write:docs/**`)与通配(`git.*`)。
- **最小权限 agent**:`agent.tools` 应是 grants 子集;评审类 agent 只给 `fs.read`(见 coding 示例)。
- **审批三档**:`auto`(免审)/ `ask`(产出需人批)/ `forbidden`(只读)。
- 内建能力(`workspace.edit`、`view.request`)无需授予,但受内核自身的确认流程保护。
- `provenance.intent` 记录 AI 添加元素时用户的原话——界面徽章("AI 添加于 11.12")和事后审查都依赖它。

### 3.4 JSON Schema 之外、由内核强制的约束
- 所有 `id` 全文档唯一(actions/agents/dispatch/workflows/knowledge/panel);
- `split.sizes` 数量与 `children` 一致;
- 引用完整性:action→agent、chain steps→action、dispatch.agents→agent、onComplete/workflow steps→action、agent.knowledge→knowledge;
- widget `props` 的二层校验(每个 widget 在注册表中自带 props schema)。

## 4. 示例文件

- `examples/light-office.workspace.json` —— 轻办公(PPT/文档整理),第一等公民示例
- `examples/coding.workspace.json` —— 开发环境,含双 Agent 扇出评审与 chain 动作
- `examples/video.workspace.json` —— 对应此前交互原型里的视频工作台

## 5. 开放问题(下一步要定的)

1. **widget 注册表规范**:每个 widget 的 props schema、事件协议(onSelect/onDrop)、数据依赖如何声明;
2. **模板继承**:baseTemplate 升级后,用户 workspace 如何 rebase(三维合并?还是模板只作为"新建"起点);
3. **schema 自身演进**:widget API 变更时的迁移策略(lifecycle 字段?deprecation 宽限期?);
4. **多人协作**:同一 workspace 的编辑冲突(建议:布局按 panel 粒度加锁,actions/agents 走 CRDT);
5. **能力市场**:grants 的发放与审计界面——这是"平台"区别于"工具"的地方。
