# OpenBuddy

> 一个完全 AI 驱动的可塑工作台平台:**不变的内核,每人一份、随时可被 AI 改造的工作台**。
> 用户的日常是轻办公,它就长成 PPT 与文档整理的样子;是写代码,它就长成 IDE 的样子——这不是两套产品,是同一份 schema 下的两份数据。

## 六条核心原则

1. **AI 是编辑者,不是渲染器** —— 界面在运行时确定性地渲染,零 LLM 调用;AI 只在用户主动要求的时刻介入编辑。
2. **工作台是数据,不是代码** —— 布局、右键菜单、Agent、分派规则全部是一份 `workspace.json`,人和 AI 都是它的编辑者。
3. **受约束的生成** —— AI 只能在 widget 注册表、布局语法、能力白名单之内拼装;拼乐高,不画像素。
4. **能力即权限** —— AI 生成的每个动作只能绑定被授予(grants)的内核能力;Agent 遵循最小权限。
5. **变化永远可回滚** —— revision 递增、模板可重置、每个 AI 生成的元素带 provenance(含用户当时的原话)。
6. **平台零领域假设** —— 领域性来自三个数据选择:widget 组合、grants 授权、agents 定义。轻办公、coding、视频都只是示例。

## 仓库结构

```
openbuddy/
├── README.md                  # 本文件
├── docs/
│   ├── 01-vision.md           # 愿景与产品定位
│   ├── 02-architecture.md     # 总体架构与 AI 编辑回路
│   ├── 03-interaction.md      # 交互范式探索与结论
│   ├── 04-workspace-schema.md # Workspace Schema 设计说明
│   ├── 05-widget-registry.md  # Widget 注册表规范(v0 草案)
│   ├── 06-roadmap.md          # 路线图与风险
│   ├── 07-personalization.md  # 工作台个性化配置(proposal/实例/revision)
│   ├── 08-three-modules.md    # Harness / Plugin / Connector 三模块架构
│   ├── 09-plugin-protocol.md  # Plugin 协议(v0 草案)
│   ├── 10-agent-connector.md  # 外部 Agent Connector 协议(v0 草案)
│   ├── 11-openbuddy-agent.md  # OpenBuddy Agent 与配置室
│   ├── 12-schema-evolution.md # Schema 演进提案
│   ├── 13-ai-workspace-generation.md # AI 组合工作台(实现说明)
│   ├── 14-component-protocol.md # 组件协议 v1:空间-时间表面
│   └── 15-component-conformance.md # 组件合规检查清单
├── schema/
│   └── workspace.schema.json  # 可变层 JSON Schema(draft 2020-12)
├── examples/                  # 同一 schema 下的三个领域
│   ├── light-office.workspace.json   # 轻办公(第一等公民示例)
│   ├── coding.workspace.json         # 开发环境
│   └── video.workspace.json          # 视频工作台
└── templates/                 # 可实例化的模板
    ├── coding-war-room.workspace.json # 程序员任务作战台
    ├── light-office-v1.workspace.json # v1 空间-时间轻办公工作台
    └── daily-office-v1.workspace.json # 日常办公工作台(以“今天”为主轴)
```

## 当前状态

- **M0**:workspace.json → 四层校验链 → 确定性渲染器,三份示例在 `apps/web` 中可直接打开;revision store、事件总线、右键菜单与动作预览可用。运行时零 LLM 调用。
- **M1 个性化脚手架**:模板 → 用户实例 → revision 的本地文件存储;AI(确定性 mock)与手动设置走同一条 propose → diff → apply → rollback/reset 管线;编辑策略保护 grants 与审批档位;provenance 自动落章。真实 LLM 编辑器与 Agent 执行仍未接入。
- **P1 配置室 + 任务作战台(mock)**:`/w/[id]` 展示任务收件箱、运行视图与 Agent 名单;支持右键分配、审批、取消,运行数据由 mock Harness 模拟。
- **P2 AI 组合工作台(真实模型)**:`/` 进入配置室;用户选择工作方式或自由描述,OpenBuddy 用 Claude(`claude-opus-5`)从插件/布局/Agent 原语现场生成 **WorkspacePlan**,编译后走完整校验链,失败自动修复。草稿画布可直接配置/替换/移除/添加面板;对话继续改;启用后写入 `/w/[id]`。平台不预设任何个人工作台布局。
- **组件协议 v1 最小运行切片**:`templates/light-office-v1.workspace.json` 使用 header/sidebar/main/overlay/splash 区域,新增 `nav-tabs`、`task-progress`、`splash-brand`,并把 `slide-editor`/`document-editor` 升级为简单编辑器。打开 `/w/light-office-v1` 可直接体验:顶栏导航切换、侧栏文档库与 Agent、任务进度浮层、启动动画。协议与合规清单见 [docs/14](docs/14-component-protocol.md)、[docs/15](docs/15-component-conformance.md);其余组件已全部迁移,**每个注册表里的组件(包括 Agent 生成的面板)都声明协议 v1**——`kind` / `role` / `placement`(可放哪些区域)/ `presence` / `whenToUse` / `keywords` / `examples` 是给 Agent 和生成器选组件用的语义接口。
- **日常办公工作台**:`templates/daily-office-v1.workspace.json` 把主轴从"文件"换成"今天"——顶栏 `day-brief`(日期 + 会议/待交/待批计数 + 下一件)、左栏 `today-inbox`(等你决定 / 今天要交 / 今天的会)、主区只放"手上的这一件"(正文/大纲两个视图)、右栏是这一件要用的料与附着在正文上的助手、启动层 `daily-briefing` 每天一次的今日简报。打开 `/w/daily-office-v1` 体验;`presence.repeat` 为此新增了 `once-per-day`。

- **工作台列表与防护**:首页列出本机已启用的工作台,可打开、配置、重命名、删除(移入回收站);可以把其中一个**设为首页**,下次打开 `/` 直接进入它(完整列表固定在 `/workspaces`);每个工作台的切换菜单里也能找到它们和三个模板。服务默认只监听本机,并拒绝来自别的网站的写请求。
- **接入本机的 Claude Code**:在设置里开放几个目录,给工作台挑一个工作目录,之后就可以把任务交给本机已登录的 Claude Code。它先只读调查、给出方案,人批准后才动手;见[接入本机的 Claude Code](#接入本机的-claude-code)。

- **组件:默认实现 + Agent 动态生成**:词汇表里 `diff-view` / `terminal` / `file-tree` 有了默认实现(读运行记录的真实差异与终端输出);没有的面板可以在配置画布的「添加面板 → AI 生成面板」里一句话让模型生成——生成的是**组件规格(数据)**,不是代码,人看过预览才安装,安装即进入词汇表,所有工作台可用。详见[Agent 生成的面板](#agent-生成的面板)。
- **OpenBuddy 超级 Agent**:平台级常驻 Agent,有**长期记忆**(跨会话持久,人可查可删),能配置工作台、生成面板、把任务派给 Claude Code——在 `/buddy` 控制台对话,每一步动作留痕。详见[OpenBuddy 超级 Agent](#openbuddy-超级-agent)。

设计见 [docs/13-ai-workspace-generation.md](docs/13-ai-workspace-generation.md) 与 [docs/07-personalization.md](docs/07-personalization.md),路线见 [docs/06-roadmap.md](docs/06-roadmap.md)。

## 架构演进

首屏已从「成品工作台」演进为**配置室 + 与 OpenBuddy 的对话**:用户先描述工作方式,AI 生成一版可编辑草稿,再启用成个人工作台。平台拆成三个运行时模块——**Harness**(智能体运行器)、**Plugin System**(通用组件协议)、**Connector Layer**(外部 Agent 接入,如本地 Claude Code)。

**程序员任务作战台**只是生成结果的一个例子:任务收件箱(今天/历史/进行中/未分配)、运行视图(点开执行中任务看 Claude Code/Codex 的实时 transcript)、Agent 名单与右键分配。换成文档、视频或完全不同的布局,都由数据决定。

协议与实现见 [docs/08-three-modules.md](docs/08-three-modules.md) 至 [docs/15-component-conformance.md](docs/15-component-conformance.md);其中 [docs/14-component-protocol.md](docs/14-component-protocol.md) 把组件定义为**空间-时间表面**(可放主区/侧栏/顶栏/浮层/启动层,可常驻/短暂/任务驱动),是后续组件迁移的目标协议。

## 开发

需要 Node ≥ 24 与 pnpm 11。

```bash
pnpm install
pnpm dev        # http://127.0.0.1:3000
pnpm validate   # 校验 examples/ 与 templates/ 下全部工作台
pnpm test       # Vitest:校验链 / 能力匹配 / 引用完整性 / 布局 / 菜单 / revision / 请求防护
pnpm typecheck
pnpm lint       # 整个仓库:应用、每个包、测试和脚本
pnpm build
```

#### 访问范围

服务默认**只监听本机**(`127.0.0.1`),因为工作台里存着你的模型 Key,而它没有登录。进来的请求要先过三道检查(`apps/web/src/proxy.ts`,规则在 `apps/web/src/lib/request-guard.ts`):

- **主机名必须在白名单里**:`localhost`、`127.0.0.1`、`::1`。别的域名解析到本机(DNS 重绑定)也进不来。
- **写请求必须来自应用自己的页面**:别的网站、甚至本机的另一个端口发起的写请求都会被拒绝。
- **JSON 接口只接受 `application/json`**:纯文本类型的请求体不解析。

能连上端口的程序(比如你自己的脚本)拥有全部权限。要在局域网里用别的设备访问,需要显式打开,并把要用的地址加进白名单:

```bash
OPENBUDDY_HOST=0.0.0.0 OPENBUDDY_ALLOWED_HOSTS=192.168.1.204 pnpm dev
```

同一个网络里的任何人都能花你的额度、改你的工作台。不要直接暴露到公网。

主要入口:

| 路径 | 作用 |
|---|---|
| `/` | 默认入口:设了首页就直接进那个工作台;没设(或它打不开)就是工作台列表,一个都没有时跳到 `/setup` |
| `/workspaces` | 我的工作台:完整列表,不受首页影响的固定入口 |
| `/setup` | AI 配置室:工作方式示例 + OpenBuddy 对话 + 草稿画布 |
| `/examples` | 三份数据示例画廊 |
| `/examples/[id]` | 示例工作台 |
| `/w/[id]` | 已生成/已启用的个人工作台 |
| `/w/light-office-v1` | v1 空间-时间轻办公工作台(header 导航 / sidebar / overlay / splash) |
| `/w/daily-office-v1` | 日常办公工作台:今天(header)/ 收件箱(sidebar)/ 手上的这一件 / 今日简报 |
| `/setup?workspace=[id]` | 对已有工作台进入配置模式 |
| `/settings` | 设置:模型、API Key 与 Base URL;本机 Claude Code 的状态与允许开放的目录 |

### AI 配置室(P2)

#### 首次运行:三步接上模型

没有任何可用凭据时,`/setup` **不会**让你先点一次生成再失败,而是直接给一个引导页:

```
启动 pnpm dev → 打开 http://localhost:3000
  ①  /  →  /setup              「首次运行」引导:确认模型 / 填 Key / 保存并测试
  ②  「配置模型」→ /settings?next=setup
        填 API Key(模型默认 claude-opus-5,可改;Base URL 可选)
        点「保存并测试」→ 当场发一个最小请求
             ✅ 已连通 · claude-opus-5 · 1.2s → 自动回到 /setup
             ❌ 说明原因 + 怎么改(见下表),留在原地改
  ③  /setup 描述你的工作方式 → 生成草稿 → 启用工作台 → /w/<id>
```

只用配这一次。之后随时可以从配置室顶栏「模型设置」或任何工作台「更多 → 模型设置」回来改。

`/setup?workspace=x`(配置模式)不会被拦,只在顶部提示「当前没有可用的模型」。

#### 模型与凭据从哪来

三种来源,逐字段生效,优先级 **配置文件 > 环境变量 > 默认值**:

| 来源 | 怎么配 |
|---|---|
| 设置页(推荐) | 打开 `/settings` 填模型、API Key、Base URL;保存即生效,不用重启 |
| 配置文件 | `.openbuddy/config.json`(可用 `OPENBUDDY_DATA_DIR` 改目录,或用 `OPENBUDDY_CONFIG` 指定整份文件),权限 600,已在 `.gitignore` 中 |
| 环境变量 | `ANTHROPIC_API_KEY` / `ANTHROPIC_AUTH_TOKEN`、`OPENBUDDY_MODEL`、`ANTHROPIC_BASE_URL` |

```json
{
  "model": "claude-opus-5",
  "apiKey": "sk-ant-...",
  "baseUrl": "https://api.anthropic.com"
}
```

模型默认 `claude-opus-5`;`baseUrl` 用于自建或第三方兼容网关,也支持只写 `authToken`(Bearer 认证)。设置页对 Key 只回显掩码,响应里不会出现明文。

#### 失败时怎么读错误

生成失败与「测试连接」共用一套分类,文案都指向下一步动作:

| 现象 | 含义 | 怎么办 |
|---|---|---|
| `API Key 无效或已过期`(401) | Key 写错/被吊销 | 重新粘贴 Key(注意别带空格) |
| `API Key 无权访问该模型`(403) | Key 与 Base URL 账号不匹配,或模型未开通 | 核对 Base URL,或换有权限的 Key |
| `模型 xxx 不存在`(404) | 模型名写错 | 改成正确的模型名 |
| `模型限流`(429) / `暂时不可用`(5xx) / `超时` | 服务端临时问题 | 稍后重试,不用改配置 |
| `连不上模型服务` | 网络或自建网关没起来 | 检查 Base URL 与网络 |

打开首页 `/`:

1. 选择「管理代码任务」「整理文档与 PPT」「剪辑视频」,或直接描述你的工作方式;
2. OpenBuddy 调用真实模型生成一版**草稿工作台**;生成失败会自动带着校验问题修复(最多 2 次);
3. 草稿区就是配置界面:
   - 面板右上「…」→ 配置 props / 更换插件 / 移除;
   - 顶部「＋ 添加面板」打开插件目录(未实现插件会标占位);
   - 拖动面板标题可以换位置:放到另一个面板的边缘就是并排或上下,放到中央就是并入同一组标签;
   - 拖动面板之间的分隔线可以调宽窄;
   - 右侧对话可继续改布局、加面板,支持撤销与查看 diff;
4. 点「启用工作台」生成 `/w/<id>` 实例;已有工作台可从顶部「配置」进入配置模式,保存为新 revision;新增 grants 需要确认。

在自己的工作台(`/w/[id]`)上也能直接拖动分隔线:松手即保存成一个新版本,历史里记为「拖动分隔线调整分栏」,可以在「个性化设置」里回到之前的版本。示例页不是任何人的工作台,那里的调整只在这次访问内有效。

在生成的程序员任务台里:

- 点击运行中的任务,运行视图展示归一化的 log / tool-call / terminal / diff / 审批;
- 右键未分派任务 →「分配给…」→ 选择 Agent(显示在线状态与能力);
- 等待审批时直接「批准并写入 / 让它改」;写操作审批由人完成。

**当前边界**:Harness 与外部 Agent 仍是进程内 mock(任务与运行态重启后重置);Claude Code/Codex 是模拟连接;文档/视频等部分插件仍是占位。真实 Connector 与持久化任务队列是下一步。

也可以直接打开 **v1 轻办公工作台**:http://localhost:3000/w/light-office-v1 —— 顶栏导航切换幻灯片/文档/助手,侧栏是文档库与 Agent,任务运行的浮层进度和启动动画都来自 workspace 数据与 presence 规则。

### 我的工作台

打开 `/`(或任何工作台右上角的「OpenBuddy」菜单):

- **我的工作台**:你用对话生成的,以及生成或打开后改动过的。每行写着来源(由对话生成 / 示例「X」的个人版本 / 来自模板「X」)、版本号和最近改动时间。
- **模板**:`templates/` 下的三份,点开即实例化成 `/w/<模板 id>`。
- **未改动过的副本**:实例化过但从未改动的模板副本,折叠在最后,可以清理。

每行右侧:「配置」进入配置模式;「…」里有打开、重命名、设为首页、删除。工作台右上角「…」菜单里也有「设为首页」。

- **重命名**存成一个新的 revision(历史里记为「重命名工作台」)。
- **设为首页**:下一次打开 `/` 直接进入它,列表行的来源前会带「首页」徽标,切换菜单里带小房子标记。同一时刻只有一个首页,设给一个就从另一个上拿走;标记记在实例自己的 `instance.json` 里,删除工作台时跟着走。设了首页之后,完整列表仍固定在 `/workspaces`(切换菜单的「我的工作台」指向这里)。
- **删除**把实例目录移到 `.openbuddy/trash/<id>.<时间戳>`,不是直接抹掉;要找回就把它移回 `.openbuddy/workspaces/`。模板和示例本身不受影响。
- 文件读不出来的实例会标「需要修复」,打开时走原有的修复逻辑;被设了首页的实例打不开时,`/` 回落到列表,不会卡死在重定向里。

```
GET    /api/workspaces            → { instances, templates, examples }   实例带 home 标记
PATCH  /api/workspaces/[id]       {title} 或 {home: boolean},二选一
DELETE /api/workspaces/[id]
```

### 接入本机的 Claude Code

本机装了 Claude Code 并登录之后,可以把任务交给它真的做。哪些目录可以交出去,由你决定;**在你批准之前,它只读不写**。

**三步接上**

1. 终端里 `claude` 能用、已登录。`/settings` 的「Agent 连接与目录」会显示检测到的状态,不对可以点「重新检测」。
2. 在同一张卡片里把目录加进**允许开放的目录**,比如 `~/code/某个项目`。每个目录必须真实存在;整个磁盘、你的主目录、OpenBuddy 自己的数据目录不会被接受。
3. 打开一个工作台 → 右上角「…」→「工作目录…」,从允许的目录里选一个(也可以选它下面的子目录),保存。

设好之后,顶栏多出一枚写着目录的标签,这个工作台就从演示变成了「真实的」:任务面板顶部出现输入框,Agent 名单里的 Claude Code 显示「在线」。没设工作目录的工作台照旧是演示数据,不会启动任何进程——而且名册里**没有** Claude Code:它只在你配置之后才出现,不是预先摆好的模拟角色。

**一个任务怎么走**

```
你在输入框里写下要做什么
  → 调查:只能读文件和搜索,把情况摸清,写出方案(改哪些文件、跑哪些命令、有什么风险)
  → 等你批准
       批准并执行(可以附一句说明)→ 它在这个目录里改文件、跑命令 → 完成,列出改动
       要求修改(必须写意见)    → 回到调查,给出修订后的方案
       取消                    → 立即结束
```

方案是它说的话,审批卡片就紧跟在下面。运行记录会跟着它走:它在干活时停在最新的输出,出了方案就滚到审批卡片。

**边界**

- **调查阶段是真的只读**:给它的工具只有读文件、按名字找文件、搜索,这是硬性的白名单,不是靠它自觉。项目的 hooks 全部禁用,也不加载任何 MCP。
- **它读不到的东西**:OpenBuddy 的数据目录(里面有你的模型 Key)、`~/.ssh`、Claude Code 自己的凭据文件。
- **执行阶段是真正有能力的,批准前请读完方案**。批准之后它能在那台机器上以你的身份运行命令。"不要 `git commit` / `git push`、不要越出工作目录、不要装全局依赖"是写给它的规则,不是沙箱。实测它是遵守的,改动都留在工作区等你看过再决定提不提交,但这靠的是模型听话。
- **它用的是 Claude Code 自己的登录和默认模型**,和 `/settings` 里给 OpenBuddy 生成工作台配的模型是两回事;费用走你 Claude Code 那边的账户。
- 每个工作台同时最多跑 2 个任务;调查最多 10 分钟,执行最多 30 分钟,超时按失败处理。
- 「取消」会结束它的进程。服务重启时,正在运行的任务会被标成失败,等你批准的任务保留下来,重启后还能接着批。

**数据**

- 允许的目录和每个工作台的工作目录存在 `.openbuddy/agents.json`(权限 600)。
- 每个真实工作台的任务和运行记录存在 `.openbuddy/tasks/<工作台 id>.json`,每个任务最多保留 600 条记录。删除工作台时,这个文件跟着进回收站。
- 每次用之前都会重新核对工作目录。目录被删掉,或者从允许的目录里被移除,用到它的工作台就回到演示模式,不会再启动任何进程,直到重新选一个。

```
GET    /api/agents/settings                     → Claude Code 状态 + 允许的目录 + 各工作台的工作目录
PUT    /api/agents/settings                     {allowedDirectories: [...]}   整份替换
GET    /api/workspaces/[id]/directory           → 这个工作台的工作目录
PUT    /api/workspaces/[id]/directory           {path}
DELETE /api/workspaces/[id]/directory
POST   /api/harness/[workspaceId]/tasks                      {title, details?}
POST   /api/harness/[workspaceId]/tasks/[taskId]/approve     {decision:"approve"|"request-change", note?}
POST   /api/harness/[workspaceId]/tasks/[taskId]/cancel
```

### 个性化配置(mock 编辑器)

打开任意工作台 → 顶部「更多」→「个性化设置」:

- **AI 改造(零 LLM mock)**:支持换主题色 / 切换密度 / 加一个 Agent / 给工作台改名;未识别意图会明确报错,不会猜测。
- **手动配置**:主题色、密度产出与 AI 相同形状的 proposal。
- 每次应用都会 revision + 1,可预览 patch、回到任意历史版本或重置为模板;新增 Agent 自动带 AI provenance。

个性化状态存于 `.openbuddy/workspaces/<id>/`(`HEAD` + `rev-*.json` + `history.json` + `instance.json`),可用 `OPENBUDDY_DATA_DIR` 覆盖。删除该目录即可回到模板初始状态。API:

```
GET  /api/workspaces/[id]
POST /api/workspaces/[id]/propose   {source:"ai",intent} | {source:"manual",settings}
POST /api/workspaces/[id]/apply     {proposalId}
POST /api/workspaces/[id]/rollback  {revision}
POST /api/workspaces/[id]/reset
```

服务端生成并缓存 proposal(10 分钟),apply 前重跑编辑策略与四层校验;客户端不能直接提交任意 patch。

### 界面与视觉

视觉不是皮肤,而是 schema 的另一面:信息层级决定组件需要哪些字段,字段决定数据源。整体风格参照 Linear:白色平铺面板、细分隔线、近乎单色的界面,颜色只出现在状态图标、标签圆点和"往前走"的那个动作上。token 集中在 `packages/ui/src/styles/globals.css`:

- **面板而非卡片**:工作台由无缝的白色面板(`.pane`)组成,面板之间只有 1px 细分隔线;顶栏 56px、面板标题栏 44px。只有浮层、弹窗和幻灯片画布才有阴影。
- **近乎单色**:`--primary`(靛蓝)只用于前进动作与选中态;`--urgent` / `--soon` / `--calm` / `--progress` 四个语义色只出现在状态图标和圆点上,文字一律是灰阶。徽章是白底细边的胶囊(`Badge`,默认 `outline`)。
- **字号**:正文 13px、次要信息 12px、分组标签 11.5px(`.ob-overline`),要读而不是扫的内容用 15px。两套字体栈:正文用 PingFang / Noto Sans;`--font-display`(宋体)只出现在今日简报与日期这类"展示时刻"。
- **三个信息层级**:面板(标题栏)→ 分组带(`.band`:状态图标 + 名称 + 数量)→ 行(`.ob-item`:图标或头像 + 主行 + 元信息)。同一个 `.ob-item` 在主区是带细线的通栏行,在侧栏(`[data-rail]`)是圆角行,widget 不用关心自己被放在哪里。行永远至少有"是什么 / 多要紧 / 什么时候"三个信息。
- 密度(`data-density`)、数据驱动的主题色(`settings.accentColor` 写入 `--primary`,所有选中态与色调用 `color-mix` 从它派生)、`placement.sizing.weight`(区域内的比例)都由 workspace 数据驱动,不是写死的样式。

**界面用中文**:任务类型、Agent 的能力和工具、连接类型都显示中文(对照表在 `packages/widgets/src/data/labels.ts`),每个插件有中文名(`displayName`)。产品名和模型名保留原文;没有对照的标识也照原样显示,不做猜测。

共用的界面件在 `packages/widgets/src/renderer/primitives.tsx`(`StatusGlyph`、`Band`、`Dot`、`LabelPill`、`EmptyState` 等),头像在 `packages/ui/src/components/avatar.tsx`。

日常办公工作台因此可以做到:"今天"是一条带 `现在` 刻度的时间脊线,收件箱每行带类型与时间语义,幻灯片是 16:9 画布 + 讲者备注,助手是附着在当前对象上的对话。

### Agent 生成的面板

配置画布 →「添加面板」→ 底部「**AI 生成面板**」:一句话描述(比如"做一个发布检查单,把待审批的任务列出来"),模型产出一份组件规格,预览确认后安装。

**它不是代码**。规格只有四种原语,由一个固定渲染器解释,运行时零 LLM:

- 数据源:`tasks`(按状态、类型过滤)、`agents`(Agent 名单)、`files`(文件库,可限定目录)、`runs`(当前任务运行产生的差异/终端输出);
- 呈现:`list`(行列表)、`stats`(计数块,仅 tasks)、`table`(表格)、`text`(文字模板,支持 {{count}} / {{latest}} / {{byStatus}} 占位)。

```json
{
  "id": "gen-today-delivery",
  "title": "今日交付",
  "description": "运行中和待审批的任务",
  "source": { "kind": "tasks", "status": ["running", "waiting-approval"], "limit": 8 },
  "view": { "type": "list" }
}
```

- 规格存于 `.openbuddy/widgets/<id>.json`;安装前服务端会重新校验(id 必须以 `gen-` 开头,不会与内置插件冲突),渲染前校验链也认得它。模型输出不合规格会带着问题重试,最多三次。
- 安装即生效,无需重启;删除(DELETE `/api/widgets/[id]`)后引用它的面板回落为占位。
- 想要规格表达不了的东西(真正的编辑器、视频播放),那是注册表里下一个手写实现的活,不是让模型现场写代码。

```
POST   /api/widgets/generate   {intent}          → 生成一份规格(供预览,不安装)
GET    /api/widgets            → 已安装的规格
POST   /api/widgets            {spec}            → 安装(重新校验)
DELETE /api/widgets/[id]
```

### OpenBuddy 超级 Agent

工作台右上角「…」→「OpenBuddy 控制台」(或直接开 [/buddy](http://localhost:3000/buddy)):在这里对 OpenBuddy 说一句话,它带着长期记忆干活,每一步都留痕。

**它是什么**:一个平台级 Agent,不属于某个工作台——配置工作台(compose 编辑布局、生成新工作台、设首页)、生成并安装面板、创建任务并派给本机 Claude Code、记住你的偏好与决定。所有动作映射到平台现有的服务端函数,确定性执行。

**长期记忆**:存 `.openbuddy/buddy/memory.json`(种类:事实 / 决定 / 经过 / 偏好;上限 200 条)。跨会话持久,服务重启不丢;控制台右侧可查看与删除;真实任务完成时自动留下经过。它写入走同一套校验,同种类同文本 7 天内去重。

**边界**(工具层就没有,不是口头约定):不改「允许开放的目录」、不删除工作台、不代替人审批任务——这三件事永远是人的决定。

**工作方式**:模型提议(JSON 行动协议),平台确定性执行,结果喂回下一轮,最多四轮;模型输出跑偏会把问题喂回去重试。每个行动都在控制台里留痕,历史对话滚动保留最近 30 条。

```
POST   /api/buddy/chat          {message}      → {say, actions, rounds}
GET    /api/buddy/memory        → 长期记忆
POST   /api/buddy/memory        {kind, text, tags?}
DELETE /api/buddy/memory/[id]
```

暂不做:后台主动守护(定时自己找活干)——它目前只在对话时行动。

### 架构:基于 cordis 的服务容器

服务端架构在 cordis(@cordisjs/core,Context/Service/Plugin 容器)上。
此前所有状态都以模块级单例与 globalThis 挂载散落(工作台服务缓存、真实
任务运行时、AI 客户端缓存、校验上下文戳缓存、提案缓存),生命周期靠手写
戳与懒初始化管理;现在由容器统一持有:

```
根 Context(runtime.server.ts,进程级单例,防 dev HMR 重建)
├── core 插件集(@openbuddy/core/runtime,领域层)
│     paths    路径绑定(dataRoot/repoRoot,OPENBUDDY_DATA_DIR 可覆盖)
│     schema   工作区 JSON Schema
│     validation  合并词汇表的校验上下文(内置 + Agent 安装的面板,按文件戳重建)
│     generatedWidgets  Agent 安装的面板规格存储
│     templates  示例/模板清单
│     instances  实例元数据与首页标记
│     workspaces WorkspaceService 中枢(修订存储、提案缓存)
└── app 插件集(apps/web/src/lib/runtime.server.ts,应用层)
      ai        Anthropic 客户端缓存 + 并发槽
      harness   演示与真实任务的运行时状态(Claude Code 探活缓存;
                stop 时中止运行中的任务并清理计时器)
      memory    长期记忆;监听容器事件 harness.task.completed
      buddy     超级 Agent 执行循环
```

约定:服务用 `static [Service.provide]` 声明名字、`static inject` 声明依赖
(经 `this.ctx.<name>` 访问);`immediate` 只给无依赖的服务。事件解耦:
任务完成由执行层 `ctx.emit("harness.task.completed")` 广播,记忆层自己
监听落笔——执行与记忆互不引用。服务器启动经 instrumentation.ts 预热容器。
packages/core 的纯逻辑(types/validation/layout/compose/diff/解析器)保持
为无状态叶子函数;浏览器入口 client.ts 不引入 cordis。

### 代码结构

```
apps/web/              # Next.js App Router:首页(我的工作台)、画廊、/examples/[id]、/setup、/w/[id]、/settings
  src/lib/ai/          #   Claude 客户端 + 模型/凭据配置(文件 > env > 默认)
  src/lib/harness.server.ts   # 任务入口:没有工作目录的工作台走演示数据,有的交给下面的 Claude Code
  src/lib/agents/       #   本机 Claude Code 连接器(非交互模式、逐行输出)、真实任务存储与审批、允许目录的读写
  src/lib/widgets/      #   Agent 生成面板的存储(<dataRoot>/widgets/)与规格生成(模型 + 校验 + 修复循环)
  src/lib/buddy/        #   超级 Agent:长期记忆的存储与执行循环(JSON 行动协议 → 服务端函数)
  src/lib/runtime.server.ts  # 应用容器:根 Context + 应用插件集(ai/harness/memory/buddy)
  instrumentation.ts         # 服务器启动时预热容器
packages/core/         # @openbuddy/core —— 零 React
  src/validation/      #   四层校验链(schema → grants → widget props → 引用)
  src/layout/          #   workspace.json → ResolvedNode 渲染树(含降级占位);手工排布:移动面板、调整分栏
  src/menus/           #   右键菜单 glob 匹配与 {{entity.*}} 模板
  src/revision/        #   原子 patch、revision 历史、回滚
  src/personalization/ #   proposal / 策略 / mock 编辑器 / 模板
  src/node/            #   仅服务端:加载 schema/examples/templates、文件 revision store
  src/connectors/      #   目录规则(归一化、是否在允许范围内)与 Agent 设置文件的解析
packages/widgets/      # @openbuddy/widgets —— 词汇表、17 个已实现 widget(另 3 个占位)与 Agent 面板的解释器、运行视图、渲染器、可拖动的分隔线与面板拖放
packages/ui/           # @openbuddy/ui —— shadcn 组件、头像与 Tailwind v4 主题
schema/                # 可变层 JSON Schema(运行时唯一真相)
examples/              # 同一 schema 下的三份领域数据
templates/             # 可实例化模板(任务作战台)
scripts/               # validate-examples CLI
```

### 实现澄清

- 示例只授予 `fs.read:<scope>`,因此 `file-list` / `file-tree` 的 `dataDeps` 采用 `fs.read`(而非 `docs/05-widget-registry.md` 中的 `fs.list`)。
- 三份示例引用了 8 个尚未实现的 widget;它们以 `implemented: false` 注册在词汇表中,渲染为「本版本未实现」占位,从而保持「widget 名 ∈ 注册表」的严格校验不放松。
- P1 的 Harness 与外部 Agent 连接是**进程内 mock**:任务、运行 transcript、Claude Code/Codex 连接不持久化,重启 dev server 会重置;workspace 实例仍写入 `.openbuddy/`。
- schema 未对布局槽位做类型标注,因此 category 约束目前只强制「tabs 的直接子面板必须是 content widget」,其余位置约束仅作为元数据。
