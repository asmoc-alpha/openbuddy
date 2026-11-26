# 05 · Widget 注册表规范(v0 草案)

> 状态:草案。这是开放问题里最紧迫的一份:widget 注册表是内核的主要扩张面,是"AI 拼乐高"的词汇表。词汇表不够,一切 DIY 都是空谈。
> 2026-11 演进:widget 注册表将扩展为更通用的 **Plugin 协议**(kind / 数据绑定 / 沙箱 / 版本),见 [09-plugin-protocol.md](09-plugin-protocol.md);最终目标是 [14-component-protocol.md](14-component-protocol.md) 的**空间-时间表面协议**(placement / presence / navigation / overlay / splash),合规清单见 [15-component-conformance.md](15-component-conformance.md)。本文的 manifest 字段是历史基础。

## 注册表条目

每个 widget 在注册表中是一条声明:

```json
{
  "name": "file-list",
  "version": "1.3.0",
  "category": "content",
  "minSize": { "width": 180 },
  "propsSchema": { ... },
  "events": ["select", "drop", "context"],
  "dataDeps": ["fs.list"],
  "slots": []
}
```

| 字段 | 作用 |
|---|---|
| `name` / `version` | workspace.json 里 `widget.widget` 引用的名字;版本进入迁移策略 |
| `category` | `content`(内容区)/ `side`(侧栏)/ `overlay`(浮层)——约束它可出现的位置 |
| `minSize` | 渲染器做布局合法性的依据之一 |
| `propsSchema` | **二层校验**:AI 写的 props 必须过这份 schema,否则整个 patch 被拒 |
| `events` | 该 widget 会发出的事件(见下) |
| `dataDeps` | 声明需要的能力,渲染器据此校验 grants(用了 `fs.list` 的列表,工作台没授权就渲染为"缺权限"占位) |
| `slots` | 可嵌入子 widget 的槽位(如 tabs 型容器) |

## 事件协议

widget 不直接调能力、不直接发 AI 请求,只发事件,由内核路由:

```json
{ "type": "select", "panel": "assets", "payload": { "entity": { "path": "media/demo.mp4", "kind": "video" } } }
```

- `select`:选中实体 → 其他面板可订阅联动(预览跟随素材列表);
- `drop`:拖放 → 内核翻译成任务创建或分派(素材拖到字幕 Agent 上 = 创建 transcribe 任务并路由);
- `context`:右键 → 内核按 `actions[].menus` 的 match 组装菜单(含 AI 项与「让 AI 定制这个菜单…」);
- `command`:组件内部命令(编辑器保存、播放器 seek)。

事件的 `payload.entity` 就是 action 任务模板里 `{{entity.*}}` 的填充来源——**右键一个 pptx 触发「一键美化排版」,链路是 context 事件 → 菜单 match → invoke-agent → 模板填充**。

## 二层校验流程(AI 编辑回路中的位置)

```
patch 中每个 widgetRef:
  name ∈ 注册表?
  category 与所在布局位置兼容?
  props 过该 widget 的 propsSchema?
  dataDeps ⊆ workspace.grants?
任一失败 → 拒绝整个 patch(原子性)
```

## 初始词汇表(从三份示例归纳)

| widget | category | dataDeps(典型) | 出现于示例 |
|---|---|---|---|
| `file-list` | side | `fs.list` | 轻办公、视频 |
| `file-tree` | side | `fs.list` | coding |
| `slide-editor` | content | `fs.read/write` + `office.render` | 轻办公 |
| `document-editor` | content | `fs.read/write` | 轻办公 |
| `chat-thread` | content | — (内核对话 API) | 轻办公 |
| `agent-roster` | side | — (任务事件) | 三个示例 |
| `task-board` | content | — (任务事件) | coding |
| `code-editor` / `diff-view` / `terminal` | content | `fs.*` / `git.diff` / `shell.run` | coding |
| `video-preview` / `timeline` | content | `ffmpeg.run` | 视频 |
| `log-stream` | side | — | 预留 |
| `chart` | content | — | 预留 |

设计守则:**词汇表小而正交**。宁可 20 个高质 widget,不要 100 个平庸的;每个新 widget 要回答"AI 用它拼出的工作台,比没有它好在哪"。

## 开放问题

1. widget 版本迁移:props schema 变更时,存量 workspace 的自动迁移(lifecycle: `draft → stable → deprecated → removed`,deprecated 宽限一个版本周期);
2. 第三方 widget 的签名与沙箱(远期:widget 市场是不是就是模板市场的下一层);
3. 跨 widget 联动是否需要声明式 wiring(目前靠 select 事件约定)。
