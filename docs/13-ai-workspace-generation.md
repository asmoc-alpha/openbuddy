# 13 · AI 组合工作台(实现说明)

> 状态:已实现。对应 P2:工作台不再由平台选择布局,而是 OpenBuddy 根据用户的工作方式,从插件/布局/Agent 原语中现场组合出草稿,经过校验与修复后交给用户继续改。
> **2026-11 v1 扩展**:组件协议升级为空间-时间表面(placement/presence/navigation/overlay/splash),AI 卡片与生成契约的目标形态见 [14-component-protocol.md](14-component-protocol.md) 与 [15-component-conformance.md](15-component-conformance.md)。`templates/light-office-v1.workspace.json` 已提供一个 v1 最小运行切片;本文描述的是 AI 生成侧当前已实现的"panel 版本"。
> 相关:[08-three-modules.md](08-three-modules.md)、[09-plugin-protocol.md](09-plugin-protocol.md)、[10-agent-connector.md](10-agent-connector.md)、[11-openbuddy-agent.md](11-openbuddy-agent.md)、[12-schema-evolution.md](12-schema-evolution.md)。

## 1. 原则

- 平台只提供不可变原语:插件目录、布局语法(`split / tabs / panel`)、渲染器、事件与能力、Harness、Connector。
- "程序员任务台"只是模型可能生成的一种结果,不是平台模式。生成提示词显式禁止默认任务台。
- 模型不输出权限、动作、连接或系统提示词;这些都由服务端派生或平台提供。
- 生成结果必须通过现有四层校验链;失败回灌给模型自修复,最多 2 次。

## 2. WorkspacePlan

模型返回的结构(结构化输出),用**扁平节点 + 引用**表达布局,避免递归 JSON Schema:

```ts
interface WorkspacePlan {
  title: string;                 // ≤80
  description?: string;
  layout: { rootId: string; nodes: PlanNode[] };
  agents: PlanAgent[];           // ≤4
  theme?: { accentColor?: "#rrggbb"; density?: "compact" | "comfortable" };
}

type PlanNode =
  | { id; type: "panel"; title; plugin; props? }
  | { id; type: "split"; direction: "row" | "column"; sizes?; children: string[] } // 2–3
  | { id; type: "tabs"; active?; children: string[] };                            // 1–4 panel ids

interface PlanAgent {
  id: string; name: string; purpose: string; tools: string[];
}
```

限制(解析后再硬校验):≤12 个 panel、≤18 个节点、深度 ≤4、id 唯一、除 root 外恰好被引用一次、tabs 子节点必须是 panel、split 有 2–3 个子节点。

## 3. 编译器

`compileWorkspacePlan(plan, { base?, manifests, schema, allowStubs, ... })`:

1. 校验 plan 结构;拒绝不可达、环、重复 id。
2. 面板:插件必须在目录中;props 过插件 `propsSchema`;默认 implemented=true,stub 需显式允许并产生警告。
3. 布局:扁平节点 → `views.root`。
4. Agents:
   - 注入唯一内置 OpenBuddy;模型自带的 openbuddy 被忽略。
   - Claude Code / Codex / 远端 Agent 由 Harness 连接提供;同名模型声明被忽略。
   - 内部 Agent 由平台生成默认 model/systemPrompt/approval=ask;tools 只保留已被 grants 覆盖的部分。
5. Grants:**服务端派生**,模型无 grants 字段:
   - 插件 `dataDeps`;
   - `file-list`/`file-tree` 的 `source/root` 派生作用域(如 `fs.read:docs/**`),拒绝绝对路径与 `..`;
   - 其余能力使用 op 级 grants;
   - 新增 grants 单独列出,配置模式保存前需要用户确认。
6. 标准动作:布局包含 `task-board(tasks)` 或 `run-viewer` 时自动加 `assign-task`/`cancel-task`;始终加 `ai-customize-menu`。模型不写 actions/dispatch。
7. 合并(base 存在时):保留 id/revision/knowledge/已有 actions/dispatch/workflows 与用户 Agent;替换 views/title/description/theme。
8. 校验:复用 `validateWorkspace` + `resolveWorkspaceLayout`;失败返回 issues 给修复回路。
9. Diff:对 base 计算 JSON Patch;结构编辑使用 `allowStructuralLayout`,放行 `/views/root`,继续保护 grants/审批。

## 4. 模型调用

- SDK:`@anthropic-ai/sdk`。
- 模型与凭据:三个来源逐字段合并,优先级 **配置文件 > 环境变量 > 默认值**。
  - 配置文件:`.openbuddy/config.json`(`OPENBUDDY_CONFIG` 可指定整份文件位置),字段 `model` / `apiKey` / `authToken` / `baseUrl`;
  - 设置页:`/settings`(`GET`/`PUT /api/settings/ai`)可视化读写这份文件,Key 只回显掩码;**改完立即生效,不需要重启**;
  - 环境变量:`OPENBUDDY_MODEL` / `ANTHROPIC_API_KEY` / `ANTHROPIC_AUTH_TOKEN` / `ANTHROPIC_BASE_URL`;
  - 默认模型 `claude-opus-5`;`apiKey` 与 `authToken` 互斥,有 `apiKey` 时忽略 `authToken`。
- 初始化与自检:
  - 没有任何可用凭据时,`/setup` 服务端直接渲染「首次运行」引导页(不让人先点一次生成再失败);配置模式 `/setup?workspace=x` 只提示不拦;
  - `/settings?next=setup` 的「保存并测试」= 先写配置,再 `POST /api/settings/ai/test` 发一次最小请求(`max_tokens: 16`、`maxRetries: 0`、20s 超时),成功则回跳到 `next`;
  - 失败分类在 `packages/core/src/ai/diagnose.ts`(纯函数,可测):401 auth / 403 permission / 404 model-not-found / 429 rate-limited / 5xx server / 连接失败 unreachable / 超时 timeout,各自带一条可行动建议;生成接口与自检共用这套文案;
  - `mapAiError` 只负责把 SDK 错误子类映射到分类,不再直接把 "HTTP 403" 抛给用户。
- 参数:adaptive thinking、`effort: "high"`、`max_tokens: 16000`、结构化输出(`zodOutputFormat`)。
- 提示词:
  - 系统:平台规则、布局语法、插件目录(JSON)、反默认任务台、外部 Agent 规则、禁止 grants/actions/密钥。
  - 用户:工作方式描述(JSON 数据)、当前 workspace(编辑时);系统/目录前缀使用 cache_control。
- 修复回路:结构/编译/校验失败 → 把 issues 与上一次 plan 回灌,最多 2 次;仍失败返回 `plan-invalid` + 问题列表。
- 服务端:120s 超时、进程内并发 1、usage 记录;API key 只在服务端。

## 5. API

```
GET  /api/setup/catalog
POST /api/setup/generate   {description, currentWorkspace?, workspaceId?}
POST /api/setup/compose    {workspace, operation: add|remove|replace|configure}
POST /api/setup/activate   {draft, workspaceId?, confirmGrants?}

GET  /api/settings/ai          → 生效配置(Key 只回掩码)+ 来源 + 配置文件路径
PUT  /api/settings/ai          {model?,apiKey?,authToken?,baseUrl?}(null/空串 = 清空)
POST /api/settings/ai/test     → {ok, model, latencyMs} | {ok:false, kind, message, hint}
```

- 首次生成与后续对话编辑都返回**整份 plan + 编译后 workspace + diff**。
- 配置模式(传 workspaceId)保存时,新增 grants 会返回 409 `grants-required`,用户确认后写入新 revision。
- 生成实例无模板 lineage:`instance.json` 记录 `origin: "generated"`,id 形如 `ws-<UTC stamp>`。
- AI 相关失败统一返回 `{error:{code,message,hint?}}`,配置类错误(`ai-not-configured` / `ai-model-not-found`)前端会直接给「去配置模型」入口。

## 6. 配置室交互(已实现)

1. **首屏 = 工作方式示例**,不是布局卡片:
   - 「管理代码任务」「整理文档与 PPT」「剪辑视频」+ 自由输入;
   - 示例只是给模型的 prompt,不锁定布局。
2. 点击/输入后调用真实模型;左侧显示生成步骤,完成后同一区域变为**草稿画布**。
3. **画布即配置**:
   - 面板右上「…」→ 配置 props / 更换插件 / 移除;
   - 顶部「＋ 添加面板」打开插件目录(优先 implemented,占位插件有标记);
   - 拖动面板标题,放到另一个面板的边缘(并排或上下)或中央(并入同一组标签)即可重新排布;
   - 拖动面板之间的分隔线调整宽窄;
   - 不设固定插件目录栏;不是自由画布。
4. 右侧对话持续可用:每次修改显示摘要/改动数,支持撤销;「查看改动」展示 JSON Patch。
5. 「启用工作台」:
   - 新建 generated 实例并跳转 `/w/[id]`;
   - 配置模式保存为当前实例的新 revision;
   - 新 grants 需确认。
6. 个人工作台外壳只保留最小 chrome:工作台名、revision、配置、切换、更多菜单;布局完全由数据决定。

## 7. 当前边界

- 生成使用真实 Claude;Harness 与外部 Agent 仍是进程内 mock(任务、transcript、Claude Code/Codex 连接)。
- 文档/视频等领域的若干插件仍是 vocab/stub,会显示「本版本未实现」占位;生成警告会列出。
- 不是自由画布:面板只能落在已有面板的边缘或中央,分栏最多 4 个子面板、标签组最多 4 个;位置不能任意摆放。拖动走组合操作 `arrange` / `resize`(`composeWorkspace`),结果照样过校验链,逻辑在 `packages/core/src/layout/arrange.ts`。
- 草稿只在当前浏览器会话中存在;启用后写入 `.openbuddy/`。
- 模型不能生成 actions/dispatch/workflows/grants/systemPrompt/model/connector;这些由平台或用户决定。

## 8. 测试与验收

- 单元:plan schema/limits、编译器(grants/agents/actions/merge/stub)、修复回路、compose/diff、结构策略。
- 手工/浏览器:
  - 「管理代码任务」→ 任务/运行/Agent 布局;
  - 「整理文档与 PPT」→ 文档布局,不出现任务台(反默认);
  - 对话改布局、面板配置/替换/移除、撤销;
  - 启用 → `/w/[id]`;右键分配任务;运行视图审批;
  - 配置模式保存产生新 revision;新增 grants 返回 409 并要求确认。
- 安全:客户端 bundle 不含 key/Ajv;生成结果必须过校验链。
