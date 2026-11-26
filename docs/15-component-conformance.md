# 15 · 组件合规检查清单(v1)

> 配套 [14-component-protocol.md](14-component-protocol.md)。本清单用于人工评审、SDK 文档与未来 `pnpm validate:components` CLI。
> 状态:设计稿。v1 最小运行切片(light-office-v1)已按本清单的一部分实现;其余组件仍按旧 `WidgetManifest` 运行,清单先作为协议约束与后续验收标准。

## 1. 使用方式

每个组件提交时逐项检查;每项标记:

- **PASS**:满足;
- **N/A**:协议允许不适用,但必须在 manifest/提交说明中写明理由;
- **FAIL**:必须修复,不得发布 stable。

涉及安全的项(§6)不允许 N/A。

## 2. 身份与生命周期

- [ ] `protocolVersion` 存在且宿主支持。
- [ ] `id` 全局唯一、kebab-case、与 workspace 引用一致。
- [ ] `version` 是 semver;破坏性变更提升主版本。
- [ ] `lifecycle` 为 draft/stable/deprecated/removed 之一。
- [ ] `publisher`/来源可追溯(第三方必需)。
- [ ] 组件 id 与既有 workspace 引用的 id 不变;重命名需迁移映射。

## 3. 内容契约

### 3.1 props

- [ ] `propsSchema` 是合法 JSON Schema,可被 Ajv 编译。
- [ ] 顶层是 object,`additionalProperties: false`。
- [ ] 每个 prop 有类型/枚举/范围;不许开放式 `any` 承担关键行为。
- [ ] 所有 `examples[].props` 通过 `propsSchema`。
- [ ] 默认值/可选值语义明确;不依赖调用方隐含约定。
- [ ] schema 不做跨字段逻辑时,组件在运行时自行校验并给出降级/错误。

### 3.2 data

- [ ] 每个 `DataBinding.key` 唯一,并在运行时 data 对象中存在。
- [ ] `source` 在宿主允许列表内(selection/entity.list/task.list/task.run/agent.list/workspace.summary)。
- [ ] `required` 与降级行为一致;required 数据缺失时有明确占位。
- [ ] `accepts`/`filters`/`limit` 与 source 语义一致。
- [ ] 组件不自行 fetch 数据源;不读取 workspace 内部结构绕过绑定。

### 3.3 events

- [ ] 只声明实现中会发出的标准事件(select/context/drop/navigate/intent)或自定义事件。
- [ ] 自定义事件必须有 `payloadSchema`;标准事件如扩展 payload 也需声明。
- [ ] 事件名不与 `commands` 混淆:组件→宿主是 events,宿主→组件是 commands。
- [ ] 事件 payload 不含凭据、宿主内部对象或超出必要的数据。

### 3.4 commands

- [ ] 声明的 command 在组件中实现。
- [ ] 参数 schema(如有)明确;未知 command 被安全忽略。
- [ ] command 不触发组件直接调用能力;只改变本地交互状态或发事件。

### 3.5 capabilities

- [ ] 每个 capability 都是 workspace grants 的子集(安装/启用时校验)。
- [ ] 只声明真正需要的能力;最小权限。
- [ ] 没有绕过内核的能力调用(无直接 fs/网络/shell)。
- [ ] 能力失败/未授权时有可见降级。

## 4. 空间契约(placement)

- [ ] `role` 为 content/navigation/chrome/overlay/transient 之一。
- [ ] `regions` 非空,且每个 region 都在宿主 `HostCapabilities.regions` 内。
- [ ] role 与 region 兼容:
  - content → main/slot;
  - navigation → header/sidebar/slot;
  - chrome → header/sidebar/footer;
  - overlay → overlay;
  - transient → splash/overlay。
- [ ] `sizing` 合理:minWidth/minHeight 不阻塞最小布局;maxInstances 有上限。
- [ ] overlay 的 `modal`/`dismissible`/`stacking`/`focusTrap` 明确;模态必须有可关闭路径。
- [ ] 容器组件的每个 slot 声明接受的 role/kind 与数量上限。
- [ ] navigation 组件声明 `navigate` 事件与 items 结构;不直接修改布局树。
- [ ] 组件不会假设自己只出现在 panel 中;渲染适配所在区域。

## 5. 时间契约(presence)

- [ ] `mode` 为 persistent/conditional/transient/scheduled 之一。
- [ ] transient 必须有 `dismissOn`;不能出现"出现后无法消失"的表面。
- [ ] `showOn` / `showWhen` / `dismissOn` 使用已知 Trigger/Condition/DismissTrigger 类型。
- [ ] task 触发器声明 `scope`(selected/any)与 taskType/state;不隐式监听所有任务。
- [ ] splash 只允许 `app.splash` + `showOn: app.start`;必须在 ready/timeout 后消失。
- [ ] `repeat` 语义明确;启动动画使用 `once-per-session`。
- [ ] 瞬态可见性不写入 workspace revision;不会因显示/消失产生版本变更。
- [ ] 组件卸载/隐藏时清理定时器、订阅、媒体资源。
- [ ] 任务不能直接创建任意表面;只能通过已声明 presence 规则驱动。

## 6. 运行时红线(不允许 N/A)

- [ ] 组件不直接调用 `fs.*`、`ffmpeg.run`、`shell.run`、`http.fetch` 等能力;一律走内核数据/事件。
- [ ] 组件不访问宿主 DOM、Cookie、localStorage 中的凭据或其他组件的私有状态。
- [ ] 组件只发出 manifest 声明的事件;不伪造系统事件。
- [ ] 组件不根据 `document`/`window` 全局状态做敏感决策。
- [ ] props/data 视为只读;不修改内核对象。
- [ ] 远程组件运行在 iframe/worker 沙箱,不读取宿主凭据;能力由内核代执行。
- [ ] splash/overlay 不要求额外能力;若需要数据,必须声明绑定并通过授权。
- [ ] 组件不通过 presence/placement 绕过 grants 或审批。

## 7. AI 卡片与可生成性

- [ ] `description` 是一句话,说明"它是什么"。
- [ ] `whenToUse` 非空,说明"什么时候选它",不是重复 name。
- [ ] `keywords` 覆盖用户可能使用的自然语言词。
- [ ] `examples` 至少 1 个,props 合法且有代表性。
- [ ] AI 卡片暴露 kind/role/regions/presenceModes/dataSources/capabilities/implemented/lifecycle。
- [ ] 组件不依赖只有作者知道的隐含约定;模型仅凭卡片 + propsSchema 能正确放置。
- [ ] 与现有组件不重复;若功能重叠,说明差异。

## 8. 沙箱与版本

- [ ] `sandbox.level` 与 `implementation.type` 一致:
  - trusted ↔ native(仅内置/官方);
  - iframe/worker ↔ remote。
- [ ] remote 的 `url`/`digest` 可校验;来源可追溯。
- [ ] 版本/依赖声明完整;不隐式依赖未声明的宿主能力。
- [ ] deprecation 有替代组件与迁移说明。

## 9. 降级与可访问性

- [ ] 缺数据、缺授权、未实现、宿主不支持 placement/presence 时有明确占位。
- [ ] 组件在最小尺寸下仍可用;文本不溢出遮挡关键操作。
- [ ] 键盘可操作;焦点顺序合理;模态有焦点陷阱与 Escape 关闭。
- [ ] 图标/颜色之外有文本或 aria 标签;状态不只靠颜色区分。
- [ ] 窄屏/仅移动端时有可用的退化形态。

## 10. 未来可自动化的检查项

建议 `pnpm validate:components` 实现:

1. manifest JSON Schema(protocol v1)校验;
2. id 唯一/semver/lifecycle/role/kind;
3. propsSchema 编译 + examples 校验;
4. data sources 白名单、capabilities 白名单;
5. events/commands payload schema 编译;
6. placement regions 与 host capabilities 对账;
7. transient 必须有 dismissOn;splash 区域/触发规则;
8. slots 接受关系与数量;
9. 远程组件 digest/来源;
10. 生成一次 smoke 测试:用 AI 卡片 + propsSchema 生成一个最小 workspace,必须通过编译。

## 11. 评审记录模板

| 组件 | 版本 | 协议版本 | 身份 | 内容 | 空间 | 时间 | 安全 | AI 卡片 | 结论 | 评审人/日期 |
|---|---|---|---|---|---|---|---|---|---|---|
| file-list | 1.0.0 | 1.0 | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | stable | — |
| nav-tabs | 1.0.0 | 1.0 | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | stable | — |
| splash-brand | 1.0.0 | 1.0 | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | stable | — |

> 表中示例仅表示"按协议可以这样填写",不代表当前代码已迁移。
