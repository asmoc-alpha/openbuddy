# 06 · 路线图与风险

> 2026-11 方向修订:新增三模块(Harness / Plugin / Connector)与「配置室 + 对话」首启设计,见 [08-three-modules.md](08-three-modules.md) 至 [13-ai-workspace-generation.md](13-ai-workspace-generation.md)。M0、M1 个性化与 P1 任务作战台已交付;**P2 AI 组合工作台已落地**(真实 Claude 生成 WorkspacePlan、结构化输出 + 校验修复、画布即配置、生成式实例、配置模式与 grants 确认)。真实 Connector 与持久化 Harness 任务仍是下一步。

## 总路线

**协议先行 → 单域楔子 → 验证泛化 → 开放生态。**
每一步的退出条件都围绕同一件事:用户是否真的会 DIY、敢委派、愿分享。

## M0 · 协议与内核竖切(约 3-4 周)

目标:让"工作台是数据"跑起来。

- [ ] workspace.json 加载 → schema 校验 → 渲染器静态渲染(纯函数,零 LLM);
- [ ] revision / 回滚 / 回到 baseTemplate(Git 化存储);
- [ ] 4 个基础 widget:`file-list`、`chat-thread`、`agent-roster`、`task-board`;
- [ ] 能力网关雏形:grants 白名单校验 + 事件总线(`select`/`context`);
- [ ] 一个硬编码 Agent(接入一个模型 + 一个 MCP 工具)走通任务执行。

**退出条件**:换一份 workspace.json,界面随之改变;两份示例(手写)渲染无 diff。

## M1 · 轻办公楔子:验证 DIY 回路(约 4-6 周)

> 当前进度(2026-11):propose → diff → apply → rollback/reset 的零 LLM mock 闭环、手动设置面板、模板 → 实例 → revision 存储、编辑策略与 provenance 已完成;真实 LLM 编辑器、排版/文案 Agent 的模型调用仍待接入。详见 [07-personalization.md](07-personalization.md)。

目标:第一个真实用户群(轻办公)端到端用起来。选轻办公而非 coding:用户基数大、容忍度高、能力面窄(`office.*`),适合验证核心体验。

- [ ] 首次进入:3 个模板 + 一次对话微调生成 v1;
- [ ] **AI 编辑回路端到端**:右键「让 AI 定制这个菜单…」→ patch → 校验链 → diff 预览 → 应用/⌘Z;
- [ ] `slide-editor`、`document-editor` widget;`office.render/export` 能力包;
- [ ] 排版 Agent、文案 Agent(含 ask/auto 审批);
- [ ] dispatch 规则 + 待分派拖拽;`fs.created` 事件触发 workflow(周五归档);
- [ ] provenance 徽章与用量展示。

**退出条件**:10 个种子用户中 ≥6 人一周内 DIY ≥1 次且未回滚;AI 编辑成功率(patch 一次通过率)≥70%。

## M2 · 第二域与模板流通(约 6-8 周)

- [ ] coding 或视频第二域(验证 widget 词汇表泛化,目标是复用 ≥60% 内核 widget);
- [ ] ⌘K 命令栏全局化;
- [ ] 模板导出/导入("分享我的工作台"),模板市场雏形;
- [ ] 多 Agent fan-out / pipeline(coding 评审场景);
- [ ] dispatch 规则增长飞轮:拖拽分派后询问"要固化成规则吗"。

**退出条件**:模板被非作者使用;第二域的 AI 编辑成功率不低于第一域的 80%。

## M3 · 开放生态

- [ ] widget SDK + 第三方注册表(签名沙箱);
- [ ] 能力包市场(MCP 工具的封装与授权界面);
- [ ] 多人协作(panel 粒度锁起步);
- [ ] schema 版本迁移机制上线(deprecated 宽限)。

## 风险清单

| 风险 | 信号 | 对策 |
|---|---|---|
| 生成质量长尾 | patch 一次通过率 < 50% | 收紧 props schema;失败原因回显给编辑 Agent 自修复(最多 2 轮);静默保持原状 |
| 用户不敢变 | DIY 率趋零 | 空状态引导;模板市场"抄别人的";每次 DIY 强制可回滚的仪式感 |
| 冷启动悖论 | 新用户流失在"自由"前 | 模板 → 参数化 → 全自由的梯度;首屏永远是能用的东西 |
| 护城河错位 | 竞品复制表面 | 壁垒在内核(权限/运行时)+ 词汇表质量 + 模板网络效应,不在"能生成" |
| 运行时性能 | 打开工作台 > 1.5s | 渲染零 LLM;workspace 静态缓存;widget 懒加载 |

## 度量(北极星与护栏)

- 北极星:**周有效 DIY 次数**(产生且 7 天后未回滚的 AI 编辑);
- 护栏:任务分派率(任务交给 Agent 的比例)、免审任务采纳率、模板传播系数(每个被分享模板的二级使用数);
- 反指标(要盯着别涨):回滚率、AI 编辑失败率、默认模板逃离时间(太快=模板差,太慢=不敢变)。
