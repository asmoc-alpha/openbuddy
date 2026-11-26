# 02 · 总体架构

> 2026-11 扩展:在可变层与内核之上明确三个运行时模块——**Harness**(Agent 运行器/任务调度)、**Plugin System**(通用组件协议与沙箱)、**Connector Layer**(外部 Agent 接入)。见 [08-three-modules.md](08-three-modules.md);协议细则见 09–12。本文的「可变层 / 界面引擎 / 内核」分层继续有效。

## 分层

```mermaid
flowchart TB
  U["用户:一句话 / 右键「让 AI 定制」"] -->|"AI 编辑(设计时)"| VAR
  subgraph VAR["可变层 —— 全是数据(workspace.json)"]
    W1["工作台视图与布局"]
    W2["动作与菜单绑定(含右键菜单)"]
    W3["Agent 定义与分派规则"]
    W4["工作流"]
  end
  subgraph ENG["不变层 —— 界面引擎"]
    E1["widget 注册表 + 布局语法(AI 生成的边界)"]
    E2["确定性渲染器"]
    E3["版本 · 回滚 · 模板市场"]
  end
  subgraph KER["不变层 —— 内核"]
    K1["账号 · 权限 · 数据"]
    K2["Agent 运行时 · 工具网关(MCP)"]
    K3["模型接入 · 计量计费"]
  end
  VAR --> E2
  E2 -->|能力调用| K2
  E2 --> K1
  VAR --> E3
```

## 内核职责

| 模块 | 职责 | 关键点 |
|---|---|---|
| 账号 · 权限 · 数据 | 身份、文件/知识库存储、grants 的发放与审计 | 能力白名单是安全边界的第一道 |
| Agent 运行时 | 任务队列、执行、审批(auto/ask/forbidden)、成本归集 | 分派模式:single / fan-out / pipeline |
| 工具网关 | MCP 兼容;能力命名空间 `fs.*`、`http.fetch`、`office.render`… | 每次调用过白名单 |
| 模型接入 | 多模型、fallback、按会话/任务计量 | 模型选择在输入框旁,零成本切换 |
| 界面引擎 | widget 注册表、确定性渲染器、workspace 版本树 | 渲染器只读 workspace.json,零 LLM |
| 事件总线 | `fs.created`、`pr.opened`、任务生命周期事件 | workflow 触发与 UI 更新共用 |

## AI 编辑回路(核心机制)

```
用户意图(一句话 / 右键「让 AI 定制这个菜单…」)
  → 编辑器 Agent 读取当前 workspace.json + 意图
  → 产出 patch(JSON Patch,标注 provenance.intent = 用户原话)
  → 校验链:
      ① workspace.schema.json 校验
      ② capability 白名单:patch 涉及的 run.capability ⊆ grants
      ③ widget 二层校验:widget 名 ∈ 注册表,props 过该 widget 的 props schema
      ④ 引用完整性:agent/action/knowledge 引用存在
  → 原子应用:revision + 1;界面热更新
  → 任一步失败:拒绝应用,工作台保持原样(用户可看失败原因)
```

配套的界面承诺:每次 AI 编辑弹 diff 预览(“AI 改了 14 行”),`⌘Z` 回滚,"回到默认模板"永远一键可达。

## 安全模型

- **grants 白名单**:workspace 级能力授权,支持路径限定(`fs.write:docs/**`)与通配(`git.*`);AI 生成的动作只能绑定已授予能力;
- **最小权限 Agent**:`agent.tools ⊆ grants`;只读型 Agent(如代码评审)仅授予 `fs.read`;
- **审批三档**:`auto`(免审)/ `ask`(产出需人批准,写操作默认)/ `forbidden`(只读);
- **provenance**:每个 AI 生成的元素记录 `by/at/intent`,界面显示“AI 添加于 11.12”,事后可整体审计;
- 内建能力(`workspace.edit`、`view.request`)无需 grants,但走内核自己的确认流。

## 任务分派模型

- 任务是工作单元,携带 `taskType` 与实体引用(`video/*`、`*.pptx`、branch…);
- `dispatch` 规则按 match 路由到 1..n 个 Agent:`single`(择一)、`fan-out`(并行全做、结果并列)、`pipeline`(接力,上游产出即下游输入);
- 空 `agents` = 待分派,由人在界面上拖拽指定(拖给谁,下次可以问用户要不要固化成规则——这是 dispatch 规则的增长飞轮);
- `onComplete` 挂动作,串起“完成后整理归档/通知”类收尾。

## 技术选型建议(初稿)

- 前端:React + Next.js;渲染器为纯函数(workspace.json → 组件树);
- 后端:Node 或 FastAPI;SSE 流式;
- 存储:Postgres(+pgvector 起步,不急着上独立向量库);
- 工具协议:MCP 优先,能力网关在 MCP 之上做命名空间与审计;
- workspace 存储:Git 化存储(每 revision 一个 commit),天然获得 diff/回滚/分享。
