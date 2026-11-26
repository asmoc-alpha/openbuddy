# 14 · 组件协议 v1:空间-时间表面

> 状态:v1 **最小运行切片已落地**(`templates/light-office-v1.workspace.json` + `/w/light-office-v1`):区域渲染、header 导航、overlay 任务进度、splash、简单编辑器已可运行;其余组件与完整迁移仍待做。本文把组件从"永久面板"升级为**可被空间与时间自由支配的表面(surface)**:同一组件可以出现在主区、侧栏、顶栏、浮层、启动层,也可以常驻、短暂出现、由任务/事件触发或被撤销。
> 关系:[05-widget-registry.md](05-widget-registry.md)(旧 widget 规范)、[09-plugin-protocol.md](09-plugin-protocol.md)(Plugin v0 草案)、[13-ai-workspace-generation.md](13-ai-workspace-generation.md)(当前 AI 生成实现)。v1 是后续实现与迁移的目标协议。

## 1. 目标与不变量

目标:

1. **一个组件协议覆盖所有表面**:内容展示(视频/图片/代码/文本)、导航(侧栏/头部 tab)、浮层、启动动画、任务进度等。
2. **空间与时间正交**:`placement` 决定"能在哪里出现",`presence` 决定"什么时候存在",两者可以任意组合。
3. **组件可被配置任意支配**:workspace 数据可以自由组合区域、角色、触发器;AI 可以生成这些组合。
4. **运行时仍然受控**:任务/事件可以驱动已声明的表面,但不能绕过协议任意注入 UI。
5. **模型可快速生成**:AI 卡片包含空间/时间能力,props 有严格 schema,生成结果走校验与修复。

不变量:

- 组件不直接调用能力或网络;数据与能力由内核代理。
- 瞬态表面的可见性属于运行态,不写入 workspace revision。
- 任何表面都必须来自注册表,遵守 placement / presence / slots / capabilities。
- 组件 id 稳定;迁移不改变被 workspace 引用的 id。

## 2. 宿主模型:区域与图层

组件不是只存在于 `views.root` 里。宿主提供命名区域/图层:

```
app.shell
├── app.header     顶栏:导航、命令、工作台状态
├── app.sidebar    侧栏:导航、文件/Agent 列表
├── app.main       主区:工作台布局树(split/tabs/panel)
├── app.footer     底栏:状态、任务摘要
├── app.overlay    浮层:模态、提示、任务进度
└── app.splash     启动层:品牌/加载动画
```

- `app.main` 内的 `split / tabs / panel` 是**布局原语**,负责内容表面的空间排列。
- `app.header` / `app.sidebar` / `app.overlay` / `app.splash` 是**宿主层**,由宿主直接渲染,不依赖 split/tabs。
- 区域集合可由宿主能力扩展(例如未来 `app.background`),组件必须声明自己接受的区域。

### 2.1 建议的 workspace 数据形状

当前 workspace 只有 `views.root`。v1 设计建议扩展为:

```ts
interface WorkspaceViews {
  root: LayoutNode;                 // 主区布局(现有)
  regions?: {
    header?: SurfaceNode[];
    sidebar?: SurfaceNode[];
    footer?: SurfaceNode[];
    overlay?: SurfaceNode[];
    splash?: SurfaceNode[];
  };
}

interface SurfaceNode {
  id: string;
  component: string;                // 组件 id
  props?: Record<string, unknown>;
  placement?: Partial<PlacementContract>;
  presence?: PresenceContract;
  slots?: Record<string, SurfaceNode[]>; // 容器/导航组件的子表面
}
```

`app.main` 里的 panel 可以视为"主区 content surface"的特例;迁移时可以保留现有 `views.root`,逐步把 header/overlay/splash 纳入 `regions`。

## 3. ComponentManifest v1

```ts
type ProtocolVersion = "1.0";
type Lifecycle = "draft" | "stable" | "deprecated" | "removed";
type ComponentKind = "viewer" | "editor" | "surface" | "tool";
type ComponentRole = "content" | "navigation" | "chrome" | "overlay" | "transient";
type HostRegion =
  | "app.header" | "app.sidebar" | "app.main"
  | "app.footer" | "app.overlay" | "app.splash";

interface ComponentManifestV1 {
  protocolVersion: "1.0";
  id: string;                 // kebab-case，全局唯一
  name: string;
  publisher?: string;
  version: string;            // semver
  lifecycle: Lifecycle;

  kind: ComponentKind;        // 处理内容的方式
  role: ComponentRole;        // 在宿主中的空间角色
  description: string;        // 一句话
  whenToUse: string[];        // AI 卡片：什么时候选它
  keywords?: string[];

  propsSchema: JSONSchema;    // 严格 schema；默认值/约束
  examples?: ComponentExample[];

  data: DataBinding[];        // 声明式数据依赖
  events: EventDefinition[];  // 组件 → 宿主
  commands?: CommandDefinition[]; // 宿主 → 组件
  capabilities: string[];     // 内核能力，AI 不可自授

  placement: PlacementContract; // 空间契约
  presence: PresenceContract;   // 时间契约
  slots?: SlotDefinition[];     // 容器/导航组件的子表面

  sandbox: SandboxPolicy;
  implementation: ImplementationSpec;
}
```

### 字段表

| 字段 | 必需 | 说明 |
|---|---|---|
| `protocolVersion` | 是 | 当前 `"1.0"`;宿主按版本协商 |
| `id` / `version` | 是 | 全局唯一 kebab-case / 语义版本 |
| `lifecycle` | 是 | draft/stable/deprecated/removed;迁移与下架策略 |
| `kind` | 是 | viewer/editor/surface/tool:如何处理内容 |
| `role` | 是 | content/navigation/chrome/overlay/transient:空间角色 |
| `description` / `whenToUse` / `keywords` | 是/是/否 | AI 卡片;`whenToUse` 不能为空 |
| `propsSchema` | 是 | JSON Schema,`additionalProperties:false`;AI 与运行时共用 |
| `examples` | 建议 | props 示例,必须能通过 propsSchema |
| `data` | 是 | 声明式数据绑定;源必须在宿主允许列表 |
| `events` | 是 | 组件可发出的标准/自定义事件;自定义必须带 payloadSchema |
| `commands` | 否 | 宿主可下发的命令及参数 schema |
| `capabilities` | 是 | 需要的内核能力,必须是 workspace grants 的子集 |
| `placement` | 是 | 允许区域、角色、尺寸/实例数/浮层行为 |
| `presence` | 是 | 常驻/条件/瞬态/定时;触发器与消失规则 |
| `slots` | 否 | 容器/导航组件声明的子表面槽位 |
| `sandbox` / `implementation` | 是 | trusted native 或 remote iframe/worker;来源与摘要 |

## 4. 空间:PlacementContract

```ts
interface PlacementContract {
  regions: HostRegion[];      // 允许出现的区域
  role: ComponentRole;        // 与 manifest.role 一致
  slot?: string;              // 若由容器组件的 slot 承载
  sizing?: {
    minWidth?: number;
    minHeight?: number;
    weight?: number;          // 主区布局默认权重
    maxInstances?: number;    // 同一区域最大实例数
  };
  behavior?: {
    dismissible?: boolean;
    modal?: boolean;
    stacking?: number;        // overlay 层叠顺序
    focusTrap?: boolean;
  };
}
```

规则:

- **role 与区域兼容**:
  - `content` → `app.main`(或容器 slot 内);
  - `navigation` → `app.header` / `app.sidebar`(或 nav 容器的 slot);
  - `chrome` → header/sidebar/footer;
  - `overlay` → `app.overlay`;
  - `transient` → `app.splash` 或 `app.overlay`。
- **主区布局**仍由 `split/tabs/panel` 原语负责;navigation 组件切换主区时,通过路由条件或 `navigate` 事件完成,不直接操作布局树。
- **容器组件**:声明 `slots`,每个 slot 指定接受的 role/kind 数量;容器本身也必须声明自己的 placement。
- **尺寸/实例数**由宿主校验;AI 生成的工作台不能声明宿主不支持的区域。
- `sizing.weight` 是"这块表面上该占多少"的声明:宿主用它分配同一区域内的比例(例如日常办公工作台的侧栏收件箱 1.9 : Agent 名单 1)。

### 4.1 导航与侧边/头部 tab

- 导航不是一种布局节点,而是一种 **role: navigation** 的组件。
- 导航组件接收 `items`(route/label/icon/target)并发出 `navigate` 事件;宿主维护当前 route。
- 主区 surface 可以通过 `presence.showWhen: { type: "route", route }` 与导航联动。
- 局部切换(一个面板内部的编辑器/Diff tab)仍使用 `tabs` 布局原语,不需要导航组件。
- 这样"侧边 tab / 头部 tab"和"面板内 tab"是两种明确不同的东西,不会互相混淆。

## 5. 时间:PresenceContract

```ts
interface PresenceContract {
  mode: "persistent" | "conditional" | "transient" | "scheduled";
  showOn?: Trigger;
  showWhen?: Condition;
  dismissOn?: DismissTrigger;
  repeat?: "once-per-session" | "once-per-day" | "once-per-mount" | "every-mount";
}

type TaskStatus =
  | "queued" | "assigned" | "running" | "waiting-approval"
  | "done" | "failed" | "cancelled";

type Trigger =
  | { type: "app.start" }
  | { type: "workspace.ready" }
  | { type: "event"; event: string; filter?: Record<string, unknown> }
  | { type: "task"; taskType?: string; state?: TaskStatus; scope?: "selected" | "any" }
  | { type: "selection"; accepts?: string[] }
  | { type: "manual" };

type Condition =
  | { type: "route"; route: string }
  | { type: "selection"; accepts?: string[] }
  | { type: "task"; taskType?: string; state?: TaskStatus; scope?: "selected" | "any" };

type DismissTrigger =
  | { type: "ready" }
  | { type: "timeout"; ms: number }
  | { type: "event"; event: string; filter?: Record<string, unknown> }
  | { type: "task"; state: TaskStatus; scope?: "selected" | "any" }
  | { type: "user" }
  | { type: "route"; route: string };
```

语义:

- **persistent**:默认常驻;没有 presence 规则时等价于常驻。
- **conditional**:`showWhen` 成立时显示;条件消失即隐藏(如 route/selection/task)。
- **transient**:由 `showOn` 触发出现,由 `dismissOn` 消失;必须有消失规则。
- **scheduled**:按时间/周期出现(未来实现,字段预留)。

运行态与配置分离:

- workspace 数据保存组件、placement、presence 规则;
- 是否已显示、是否已消失、当前 route、当前选中任务属于**运行态**,不写入 revision;
- "splash 已经播过" 属于 session 状态;`repeat` 控制同一 session 内是否再次出现。
  `once-per-day` 用于"每日简报"这类一天一次的表面:判定键是 `日期 + workspace id`,存放在 local storage(`revision` 不参与),换一天自然重置。

### 5.1 任务支配表面

任务不能直接挂载任意组件;它通过**已声明的 presence 规则**驱动表面:

- 任务进入 `running` 时,overlay 的 task-progress 表面显示;
- 任务 `done` / `failed` 时自动消失;
- 任务事件同时可以作为数据源(`task.run`),供进度组件读取。

这是"任务支配"的安全边界:**任务影响已声明表面的时间,但不能绕过协议注入新的 UI**。开放式"任务任意创建表面"留作未来的显式能力(`surface.present`),需要授权与审计。

### 5.2 启动层

- 放在 `app.splash`,`role: transient`,`presence.showOn: app.start`,`dismissOn: {type:"ready"}` 或 `{type:"timeout",ms:1200}`。
- `repeat: "once-per-session"`;一天一次的内容(如今日简报)用 `once-per-day`。
- 启动层可以是品牌动画,也可以是**今日内容**:`templates/daily-office-v1.workspace.json` 用 `daily-briefing` 在早上第一屏说出"今天几个会 / 要交什么 / 等你决定什么",2.8s 后自己消失。
- splash 组件不应依赖 workspace 数据或能力(宿主需要先加载配置再播放;无 workspace 时使用平台默认 splash)。
- 主区 ready 后宿主淡出 splash,不能阻塞后续交互。

## 6. 运行时契约

```ts
interface ComponentRuntimeProps<P, D> {
  props: P;                         // 已过 propsSchema
  data: D;                          // 内核按 DataBinding 注入
  selection: EntityRef | null;
  emit(event: ComponentEvent): void; // 只允许 manifest 声明的事件
  navigate?(target: NavigationTarget): void; // 仅 navigation role
  command?(name: string, args?: unknown): void; // 仅 manifest.commands
  theme?: ThemeTokens;
}
```

- 组件只读 props/data;不能直接 fetch、调用 `fs.*`/`ffmpeg.run`,也不能访问宿主 DOM/凭据。
- 数据由内核按 `data` 绑定注入;内置可信组件可以用内核侧 selector 实现,远程组件只接收序列化数据。
- 事件由宿主路由:菜单、动作、任务、workflow、导航。
- 宿主负责:
  - 区域/图层注册与渲染;
  - surface 实例的 mount/unmount/可见性;
  - presence 触发器求值(启动、事件、任务、选择、route);
  - 导航状态;
  - 降级:宿主不支持该 region/role/presence 时显示"不支持"占位或隐藏,而不是崩溃。
- 瞬态实例不得写入 workspace revision。

## 7. AI 契约

### 7.1 AI 卡片

目录对模型暴露的是紧凑的 AI 卡片,不是完整实现:

```ts
interface ComponentAiCard {
  id: string;
  kind: ComponentKind;
  role: ComponentRole;
  description: string;
  whenToUse: string[];
  keywords: string[];
  regions: HostRegion[];
  presenceModes: PresenceContract["mode"][];
  dataSources: DataBinding["source"][];
  capabilities: string[];
  implemented: boolean;
  lifecycle: Lifecycle;
  examples?: ComponentExample[];
}
```

- 小目录(当前 13 个)可以直接把 AI 卡片 + propsSchema 一起给模型。
- 大目录分两阶段:先卡片选短名单,再取短名单的完整 propsSchema;或通过 `component.describe` 工具按需读取。
- `whenToUse` / `examples` 是生成质量的关键;描述应写"什么时候用它",而不是重复组件名。

### 7.2 生成 WorkspacePlan

在现有 WorkspacePlan 基础上增加 surfaces:

```ts
interface WorkspacePlan {
  // title / description / layout / agents / theme ...
  surfaces?: PlanSurface[];
}

interface PlanSurface {
  id: string;
  component: string;
  props?: Record<string, unknown>;
  region: HostRegion;
  presence?: PresenceContract;
  slots?: Record<string, PlanSurface[]>;
}
```

编译器新增校验:

- region 被宿主支持;role 与 region 兼容;
- presence 触发器/消失规则是已知类型;transient 必须有 dismissOn;
- splash 只允许 `app.splash` + `app.start`;overlay 需要 placement/behavior 合法;
- navigation 组件必须声明 `navigate` 事件;
- 容器 slot 接受的子表面 role/kind 合法;
- 瞬态 surface 不依赖 revision 级别的持久数据。

模型可以生成:主区内容、sidebar/header 导航、overlay 任务进度/提示、splash 启动动画。模型仍然不能输出 grants/actions/dispatch/systemPrompt/model/connector;presence 规则是 UI 行为数据,不是权限。

## 8. 安全

- **能力不可自授**:`capabilities ⊆ workspace.grants`;splash/overlay 也不例外。
- **数据由内核代理**:DataBinding 的 source 必须在宿主允许列表;远程组件只拿视图模型。
- **任务不能任意造 UI**:任务只能通过已声明的 presence 规则影响表面;开放式 `surface.present` 未实现,未来需要授权与审计。
- **沙箱**:trusted native 仅限内置;第三方走 iframe/worker,postMessage 序列化,能力由内核代执行。
- **瞬态不入 revision**:启动动画/浮层消失不产生 revision;配置变更才产生。
- **provenance**:AI 添加的 surface 仍带 by/at/intent,可在配置历史中回滚。

## 9. 版本化与宿主能力

- `protocolVersion: "1.0"`;组件 semver;`lifecycle` 控制 draft/stable/deprecated/removed。
- 破坏性 props/widget API 变更 → 主版本 + 迁移函数;deprecated 至少保留一个版本周期。
- 宿主能力分级:

```ts
interface HostCapabilities {
  regions: HostRegion[];
  presenceModes: PresenceContract["mode"][];
  navigation: boolean;
  overlay: boolean;
  splash: boolean;
}
```

- 组件声明自己的 placement/presence 需求;宿主不支持时组件不可用/隐藏,而不是报错。
- workspace 对组件版本的锁定属于后续 schema 演进(`plugins: [{id, version}]`),本文只定义原则。

## 10. 示例

### 10.1 file-list(main, persistent)

```json
{
  "protocolVersion": "1.0",
  "id": "file-list",
  "name": "文件列表",
  "version": "1.0.0",
  "lifecycle": "stable",
  "kind": "viewer",
  "role": "content",
  "description": "按目录展示文件/素材,支持过滤与分组。",
  "whenToUse": ["需要浏览目录、选择文件或素材时", "需要按时间/类型分组的列表时"],
  "keywords": ["文件", "素材", "目录", "列表"],
  "propsSchema": { "type": "object", "properties": { "source": { "type": "string" } }, "additionalProperties": false },
  "examples": [{ "title": "文档库", "props": { "source": "docs/" } }],
  "data": [{ "key": "files", "source": "entity.list", "required": true }],
  "events": [
    { "name": "select" },
    { "name": "context" }
  ],
  "capabilities": ["fs.read"],
  "placement": { "regions": ["app.main"], "role": "content", "sizing": { "minWidth": 180 } },
  "presence": { "mode": "persistent" },
  "sandbox": { "level": "trusted" },
  "implementation": { "type": "native", "module": "@openbuddy/plugin-file-list" }
}
```

### 10.2 nav-tabs(sidebar/header, navigation)

```json
{
  "protocolVersion": "1.0",
  "id": "nav-tabs",
  "name": "导航标签",
  "version": "1.0.0",
  "lifecycle": "stable",
  "kind": "surface",
  "role": "navigation",
  "description": "在侧栏或顶栏切换主区 route 的导航标签。",
  "whenToUse": ["需要在侧栏/顶栏提供全局导航时", "主区需要按 route 切换内容时"],
  "keywords": ["导航", "标签", "侧栏", "顶栏", "route"],
  "propsSchema": {
    "type": "object",
    "properties": {
      "orientation": { "enum": ["horizontal", "vertical"] },
      "items": { "type": "array", "items": { "type": "object" } }
    },
    "additionalProperties": false
  },
  "data": [],
  "events": [{ "name": "navigate", "payloadSchema": { "type": "object" } }],
  "capabilities": [],
  "placement": {
    "regions": ["app.sidebar", "app.header"],
    "role": "navigation",
    "behavior": { "dismissible": false }
  },
  "presence": { "mode": "persistent" },
  "sandbox": { "level": "trusted" },
  "implementation": { "type": "native", "module": "@openbuddy/plugin-nav-tabs" }
}
```

### 10.3 splash-brand(splash, app.start)

```json
{
  "protocolVersion": "1.0",
  "id": "splash-brand",
  "name": "启动动画",
  "version": "1.0.0",
  "lifecycle": "stable",
  "kind": "surface",
  "role": "transient",
  "description": "应用启动时的品牌/加载动画,工作台 ready 后消失。",
  "whenToUse": ["需要在应用启动时展示品牌/加载状态时"],
  "keywords": ["启动", "动画", "splash", "加载"],
  "propsSchema": { "type": "object", "properties": { "label": { "type": "string" } }, "additionalProperties": false },
  "data": [],
  "events": [],
  "capabilities": [],
  "placement": { "regions": ["app.splash"], "role": "transient" },
  "presence": {
    "mode": "transient",
    "showOn": { "type": "app.start" },
    "dismissOn": { "type": "ready" },
    "repeat": "once-per-session"
  },
  "sandbox": { "level": "trusted" },
  "implementation": { "type": "native", "module": "@openbuddy/plugin-splash-brand" }
}
```

### 10.4 task-progress(overlay, task-driven)

```json
{
  "protocolVersion": "1.0",
  "id": "task-progress",
  "name": "任务进度",
  "version": "1.0.0",
  "lifecycle": "stable",
  "kind": "surface",
  "role": "overlay",
  "description": "任务执行时在浮层显示进度,完成/失败后自动消失。",
  "whenToUse": ["需要在任务运行时显示进度/状态时", "需要把执行过程带到工作台其他区域时"],
  "keywords": ["任务", "进度", "overlay", "运行"],
  "propsSchema": { "type": "object", "properties": { "compact": { "type": "boolean" } }, "additionalProperties": false },
  "data": [{ "key": "run", "source": "task.run", "required": true }],
  "events": [{ "name": "context" }],
  "capabilities": [],
  "placement": {
    "regions": ["app.overlay"],
    "role": "overlay",
    "behavior": { "modal": false, "dismissible": true, "stacking": 10 }
  },
  "presence": {
    "mode": "conditional",
    "showWhen": { "type": "task", "state": "running", "scope": "selected" },
    "dismissOn": { "type": "task", "state": "done", "scope": "selected" }
  },
  "sandbox": { "level": "trusted" },
  "implementation": { "type": "native", "module": "@openbuddy/plugin-task-progress" }
}
```

### 10.5 video-preview(main, viewer)

```json
{
  "protocolVersion": "1.0",
  "id": "video-preview",
  "name": "视频预览",
  "version": "1.0.0",
  "lifecycle": "stable",
  "kind": "viewer",
  "role": "content",
  "description": "播放视频、逐帧查看与标记。",
  "whenToUse": ["需要播放或逐帧查看视频素材时", "需要把当前选中的视频作为主内容时"],
  "keywords": ["视频", "预览", "播放器", "素材"],
  "propsSchema": { "type": "object", "properties": { "controls": { "type": "boolean" } }, "additionalProperties": false },
  "data": [{ "key": "entity", "source": "selection", "accepts": ["video/*"], "required": true }],
  "events": [
    { "name": "select" },
    { "name": "context" },
    { "name": "intent", "payloadSchema": { "type": "object" } }
  ],
  "commands": [{ "name": "play" }, { "name": "pause" }, { "name": "seek" }],
  "capabilities": ["ffmpeg.run", "fs.read"],
  "placement": { "regions": ["app.main"], "role": "content" },
  "presence": { "mode": "persistent" },
  "sandbox": { "level": "trusted" },
  "implementation": { "type": "native", "module": "@openbuddy/plugin-video-preview" }
}
```

## 11. 当前实现 → v1 差距

| 现状 | v1 目标 |
|---|---|
| `WidgetManifest` 只有 panel 语义 | `ComponentManifestV1` + placement/presence |
| `views.root` 单一布局树 | 宿主 regions(header/sidebar/main/overlay/splash) |
| header 硬编码 | header/sidebar 可作为 navigation/chrome surface |
| 无 overlay/splash | 独立图层 + transient presence |
| `events/slots/dataSources/minSize` 无消费者 | 变为 normative + conformance 检查 |
| `dataDeps` / `dataSources` | `capabilities` / `data: DataBinding[]` |
| 无导航/任务驱动 surface | `navigate` + task triggers |
| 无版本/宿主能力协商 | protocolVersion/lifecycle + HostCapabilities |

现有 13 个组件 id(file-list、chat-thread、agent-roster、task-board、run-viewer、file-tree、slide-editor、document-editor、code-editor、diff-view、terminal、video-preview、timeline)必须保持稳定;迁移是后续独立工作,本轮只交付协议。

## 12. 开放问题

1. 任务/事件能否获得显式的 `surface.present` 能力,而不只是声明式 presence?若开放,需要授权与审计。
2. splash 在 workspace 配置加载前如何播放?平台默认 splash 与 workspace splash 的优先级。
3. 导航 route 表的归属(workspace 数据 vs 宿主路由);多导航区域如何联动。
4. 多 overlay 的层叠、焦点、可访问性与用户关闭策略。
5. 第三方组件进入 header/overlay/splash 的信任等级与沙箱。
6. 组件版本锁定与 workspace schema 的落地时机。
7. 大目录下 AI 卡片的检索、propsSchema 缓存与生成 token 预算。
8. 瞬态表面的 session 状态是否跨设备/跨会话保留。
