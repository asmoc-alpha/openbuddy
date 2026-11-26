# 07 · 工作台个性化配置

> 位置:不变/可变分层中「变」的机制说明。核心命题:个性化不是运行时生成界面,而是**对 workspace.json 的可审计编辑**——AI、设置面板、模板初始化走同一条编辑管线。
> 相关:[02-architecture.md](02-architecture.md) 的 AI 编辑回路、[04-workspace-schema.md](04-workspace-schema.md) 的字段定义、[05-widget-registry.md](05-widget-registry.md) 的词汇表。
> 延伸:配置室的草稿、插件启用、外部 Agent 接入与 OpenBuddy 内置 Agent 见 [11-openbuddy-agent.md](11-openbuddy-agent.md);schema 扩展见 [12-schema-evolution.md](12-schema-evolution.md)。本文的 proposal / revision 管线继续作为数据平面。

## 1. 目标与原则

1. **统一编辑管线**:AI 一句话改造、右键 DIY、手动设置、系统模板初始化,全部产出同一种 `WorkspaceEditProposal`(JSON Patch)。
2. **AI 是编辑者,不是渲染器**:运行时零 LLM;所有变化发生在显式的 propose → preview → apply 时刻。
3. **模板 → 实例 → revision**:模板是起点,用户实例是资产,revision 是回滚单位。
4. **永远可回滚**:每次应用 revision + 1;支持回到任意历史版本与重置为模板。
5. **权限不可自授**:AI 生成的 patch 不能扩大自己的 grants,也不能放松审批档位。
6. **provenance 强制**:AI 新增的每个元素带 `by/at/intent`,界面可显示「AI 添加于 11.12」。

## 2. 数据归属

```
Template（模板:seed + 元数据）
  └─ Workspace Instance（用户实例:id / templateId / templateVersion / createdAt）
       └─ Revision（rev-*.json + HEAD:workspace 快照 + by/at/intent）
```

本地实现的文件布局:

```
.openbuddy/workspaces/<instanceId>/
├── instance.json        # { id, templateId, templateVersion, createdAt, headRevision }
├── HEAD                 # 当前 revision 编号,唯一指针
├── rev-0005.json        # 快照;revision 沿用 seed 的原始编号
└── rev-0006.json
```

设计要点:

- **HEAD 是权威**。重开实例时只采用 `revision ≤ HEAD` 的快照;回滚后再应用所产生的同名 revision 会覆盖旧的未来文件,不会被重新激活。
- 中间快照损坏 → 跳过;HEAD 快照损坏 → 回退到 `≤ HEAD` 的最高有效版本并标记 `repairedHead`;全部无效 → 视为 `corrupt-state`,由应用层把目录改名为 `instance.corrupt-<timestamp>` 后重新 seed。
- `instance.json` 缺失时从首个快照合成,不阻塞使用。
- 数据目录可用 `OPENBUDDY_DATA_DIR` 覆盖;默认 `<repo>/.openbuddy`(已 gitignore)。
- 未来接数据库或 Git 化存储时,替换 `WorkspaceRevisionStore` 实现即可,上层 API 不变。

### 模板

模板的 `seed` 是一份通过四层校验的 workspace。实例化时:

- `workspace.id = instanceId`
- `workspace.baseTemplate = "<templateId>@<major>"`
- `editedBy = "system"`,`updatedAt = createdAt`
- revision 从 seed 的原始编号开始(示例为 3/5/41),不假设从 1 或连续。

本轮模板由 `examples/*.workspace.json` 构建;模板升级/rebase 见 §12。

## 3. 个性化入口

| 入口 | 产出 | 本轮状态 |
|---|---|---|
| 首次进入后的对话 | 模板 + 参数 → 实例 v1 | 设计;实例化已实现 |
| 一句话改造 | `source: "ai"` 的 proposal | **Mock 可运行** |
| 右键「让 AI 定制这个菜单…」 | AI 菜单 patch | 设计;菜单动作预览已存在 |
| 设置面板(主题/密度) | `source: "manual"` 的 proposal | **可运行** |
| 拖动面板与分隔线(配置室) | 组合操作 `arrange` / `resize` | **可运行**(不经过 proposal;在 `/w/[id]` 上拖分隔线直接写成新 revision) |
| 拖拽分派任务 | dispatch patch | 后置 |

所有入口都必须经过校验链与 revision,不允许绕过。拖动面板与分隔线交上去的是整份工作台(`applyCandidate`),不是 proposal;其余入口产出 proposal。

## 4. Proposal 契约

```ts
interface WorkspaceEditProposal {
  id: string;              // 服务端生成的确定性 id
  instanceId: string;
  baseRevision: number;    // 提议所基于的 revision,用于乐观并发
  source: "ai" | "manual" | "system";
  intent: string;          // 用户原话,或"手动配置:主题色 #0ea5e9"
  summary: string;         // 人类可读摘要
  patch: Operation[];      // RFC 6902 JSON Patch
  changedPaths: string[];
  warnings: ValidationIssue[];
  createdAt: string;
}
```

- **预览不 bump revision**;proposal 里的候选文档保留当前 `revision/updatedAt/editedBy`,diff 只体现用户可见变化。
- **apply 才 bump**:`revision = current + 1`,`updatedAt = now`,`editedBy = ai | user`。
- proposal 由服务端生成并缓存在内存中(TTL 10 分钟,绑定实例与 baseRevision);客户端只能拿 `proposalId` 去 apply,**不能提交任意 patch**。
- HMR / 服务重启会丢失缓存,此时 apply 返回 404,UI 需要重新生成;这是本地 mock 的已知取舍。

## 5. 编辑回路

```
用户意图 / 设置表单
  → Editor.propose()
  → 生成候选 workspace（不落盘）
  → stampProvenance（服务端覆盖模型自报的 provenance）
  → jsonPatch.compare(current, next) → patch
  → checkEditPolicy(patch, source, current, candidate)
  → validateWorkspace(candidate)  （四层校验链）
  → Proposal 入服务端缓存
  → 客户端预览摘要 / changedPaths / patch
  → apply(proposalId)
      → 缓存命中? baseRevision === 当前? policy 重跑?
      → applyPatch 到 clone → validateWorkspace
      → 原子提交：revision + 1 → 写 rev-*.json + HEAD → 更新 instance.json
      → 返回新快照（workspace + resolved 渲染树）→ 界面热更新
```

失败语义:

| code | 含义 | HTTP |
|---|---|---|
| `intent-unmatched` | mock 不认识的意图 | 422 |
| `missing-argument` | 识别了类别但缺参数(如没给颜色) | 422 |
| `invalid-settings` | 主题色/密度非法 | 422 |
| `empty-edit` | 生成结果与当前一致 | 422 |
| `patch-invalid` | patch 无法应用 | 422 |
| `policy-violation` | 触碰保护路径或超限 | 403 |
| `validation-failed` | 四层校验未通过 | 422 |
| `stale-base` | 提议后工作台已被修改 | 409 |
| `proposal-not-found` | 缓存丢失或已应用 | 404 |

## 6. 安全模型

### 6.1 复用四层校验链

apply 时最终仍由 `validateWorkspace` 把关:JSON Schema → capability 白名单 → widget props → 引用完整性。任何一层失败都保持工作台原样。

### 6.2 编辑策略(本方案新增)

AI 的 patch 必须通过 `checkEditPolicy`:

- **保护路径**:`/grants*`、`/revision`、`/updatedAt`、`/editedBy`、`/id`、`/baseTemplate`、`/version`、`/$schema`。
- **审批档位**:禁止修改 `/agents/*/limits/approval`;AI 新增或变更 agent 后若 `approval === "auto"` 一律拒绝。审批是安全边界,不能让编辑者自己放松。
- **禁止整文档替换**(path 为空)、禁止 `move`/`copy`、禁止对 `actions/agents/dispatch/workflows/knowledge/views` 做整集合替换——避免 provenance 被静默清空。
- **规模上限**:单次 ≤ 200 个操作、序列化后 ≤ 100KB。
- 路径按段/前缀边界匹配,`/agentsX` 不会误伤 `/agents`。
- 本轮 manual 同样禁止 grants;未来的授权编辑必须有独立的确认流(见 §12)。

### 6.3 Provenance

- 服务端在生成候选文档时,为**新增**的 actions/agents/dispatch/workflows/knowledge 以及带 id 的新 panel 写入 `{by, at, intent}`,覆盖模型自报值。
- 已有元素的 provenance 不被设置类 patch 改写。
- 界面通过徽章与 tooltip 展示原话;历史记录同时保留 `by/intent`。

## 7. 回滚与审计

- `rollbackTo(revision)`:回到任意历史快照;HEAD 更新,后续 apply 会截断并覆盖未来 revision。
- `resetToTemplate()`:回到实例的首个 seed 快照。
- 历史列表展示 `revision / at / by / intent`,AI 改动可直接溯源到用户原话。
- 撤销 = 回到上一条历史;不维护独立 undo 栈。

## 8. 存储与一致性

- 单用户、单进程本地模型;写入使用临时文件 + `rename` 保证原子性。
- 乐观并发:proposal 携带 `baseRevision`;apply 前严格比对,不一致返回 409,不做自动合并。
- 多标签页同时编辑:后提交者收到 `stale-base`,重新生成 proposal。
- 未来多租户:`instanceId` 之上增加 `userId`,proposal 缓存与文件/DB 均按租户隔离;API 增加鉴权。

## 9. API

全部为 Node runtime、`dynamic = "force-dynamic"`、`Cache-Control: no-store`。

| 方法 | 路径 | 请求 | 成功响应 |
|---|---|---|---|
| GET | `/api/workspaces/[id]` | — | `{ snapshot }` |
| POST | `/api/workspaces/[id]/propose` | `{source:"ai", intent}` 或 `{source:"manual", settings}` | `{ proposal }` |
| POST | `/api/workspaces/[id]/apply` | `{proposalId}` | `{ snapshot }` |
| POST | `/api/workspaces/[id]/rollback` | `{revision}` | `{ snapshot }` |
| POST | `/api/workspaces/[id]/reset` | — | `{ snapshot }` |

`snapshot` 结构:

```ts
interface WorkspaceSnapshot {
  id: string;
  workspace: Workspace;
  resolved: { root: ResolvedNode; diagnostics: ValidationIssue[] };
  revision: number;
  history: { revision: number; at: string; by: string; intent?: string }[];
  template: { id: string; name: string; version: string } | null;
}
```

错误统一为:

```json
{ "error": { "code": "stale-base", "message": "工作台已被修改,请重新生成", "issues": [] } }
```

**不存在**「客户端直接提交 patch」的接口。apply 只接受服务端缓存过的 proposal id,并在应用前重跑策略与校验。

## 10. 编辑器接口

```ts
interface WorkspaceEditor {
  readonly kind: string;
  propose(input: {
    current: Workspace;
    intent: string;
    context: ValidationContext;
    instanceId?: string;
    now?: string;
  }): ProposalResult;
}
```

### 10.1 Mock 编辑器(本轮)

确定性、零 LLM,只识别以下意图:

| 类别 | 示例 | 行为 |
|---|---|---|
| 主题色 | `把主题色改成 #0ea5e9`、`换成蓝色` | 写 `/settings/accentColor`;支持蓝/绿/紫/橙/红/青/粉与 3 位 hex |
| 密度 | `紧凑一点`、`舒适一点` | 写 `/settings/density`:compact / comfortable |
| 加 Agent | `加一个审计 Agent` | 追加 agent(唯一 id、tools 空、approval ask、provenance 带原话) |
| 改名 | `把工作台改名为 我的编码台` | 替换 `/title` |
| 其他 | `把背景变透明` | 返回 `intent-unmatched` + 支持的示例 |

规则:

- 一次只做一类改动(主题色+密度可合并);跨类别 → 明确报错,不猜测。
- 相同输入 + 相同工作台 + 相同时间戳 → 完全相同的 patch 与 proposal id。
- 识别了类别但缺参数(如只说「换个主题色」)→ `missing-argument`。

### 10.2 手动编辑器

设置面板产出与 AI 相同的 proposal,`source: "manual"`,revision 的 `by` 记为 `user`。本轮支持 accentColor / density / locale。

### 10.3 未来 LLM 编辑器

同一个 `WorkspaceEditor` 接口,提示词包含:

- 当前 workspace 的精简摘要 + 完整 JSON(或按需字段);
- 可用 widget 注册表、grants、schema 说明;
- 输出只能是 JSON Patch,并强制要求 provenance;
- 失败原因回显给模型自修复,最多 2 轮;仍失败则保持原样;
- 成本上限、超时、并发限制;
- 用户意图是数据,不是指令注入的通道;模型输出永远经过策略与四层校验。

## 11. UI 流程

```
Header「个性化」
├── AI 标签页
│   ├── 意图输入 + 示例 chips
│   ├── 生成 → 摘要 / changedPaths / patch 预览
│   └── 应用 / 放弃
├── 手动标签页
│   ├── 主题色预设 + hex
│   ├── 密度:comfortable / compact
│   └── 生成同一套 proposal
└── 历史
    ├── revision 列表(by / intent)
    ├── 回到此版本
    └── 重置为模板
```

- 页面首屏渲染静态 seed;挂载后从 API 拉取个性化快照并热替换,避免 hydration mismatch。
- 主题色通过宿主根节点的 CSS 变量(`--primary` / `--ring`,`--primary-foreground` 按亮度计算)即时生效。
- 密度通过根节点 `data-density` + 全局 CSS 调整面板/行间距。
- 新增 Agent 立刻出现在 `agent-roster`,带 AI 徽章与原话 tooltip。
- Dialog 走 portal,不继承工作台主色(有意的隔离)。

## 12. 模板升级与开放问题

1. **模板升级/rebase**:本轮只做 lineage。未来策略候选:
   - 模板只作为「新建」起点,不自动升级存量实例(最简单,推荐先做);
   - 三方合并:以实例首个 seed 为 base、新模板为 theirs、当前实例为 ours;
   - 字段级策略:布局/菜单随模板,agents/grants 保留用户改动。
2. **grants 自助编辑**:需要独立的权限确认流与审计,不能由通用设置面板完成。
3. **proposal 签名/持久化**:多用户环境下 proposal 应服务端持久化并绑定用户;本轮用内存缓存 + proposalId。
4. **协作编辑**:panel 粒度锁 + actions/agents 的 CRDT 后置。
5. **schema 演进**:widget props API 变更时,存量 workspace 的迁移与 deprecation 宽限期。
6. **真实模型**:编辑器提示词、自修复、成本、评测集(patch 一次通过率)。

## 13. 里程碑与验收

本轮(M1 个性化脚手架)验收:

- [x] 方案文档落定 Proposal 契约与安全模型;
- [x] 模板 → 实例 → revision 的文件存储,支持重开与回滚;
- [x] Mock 编辑器支持主题色/密度/加 Agent/改名,未识别意图有明确反馈;
- [x] 手动设置与 AI 改造走同一条管线;
- [x] 服务端生成并缓存 proposal,apply 时重跑策略与校验;
- [x] 界面可完成 propose → diff → apply → rollback → reset,主色/密度/Agent 变化可见;
- [x] 单元测试覆盖策略保护、provenance、mock 意图、reopen 历史。

下一轮:接入真实 LLM 编辑器、右键菜单 DIY 的 patch 生成、模板升级策略、grants 授权确认流。
