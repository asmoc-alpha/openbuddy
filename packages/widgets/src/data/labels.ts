/**
 * Chinese names for the identifiers a workbench shows. Task types and
 * capabilities arrive as ids — `code-change`, `fs.read:docs/**` — because
 * that is what the data, the grants and the agents are written in. People
 * read the label; anything without one is shown as it is, never guessed at.
 */

const TASK_TYPE_LABELS: Record<string, string> = {
  "code-change": "代码变更",
  review: "评审",
  docs: "文档",
  chore: "杂务",
  layout: "排版",
  summarize: "总结",
  transcribe: "转写",
  "rough-cut": "粗剪",
  bug: "缺陷",
  fix: "修复",
  feature: "新功能",
  refactor: "重构",
  design: "设计",
  content: "内容",
  copywriting: "文案",
  marketing: "营销",
  testing: "测试",
  research: "调研",
  video: "视频",
  subtitle: "字幕",
};

const CAPABILITY_LABELS: Record<string, string> = {
  "fs.read": "读取文件",
  "fs.write": "写入文件",
  "fs.move": "移动文件",
  "fs.delete": "删除文件",
  "fs.list": "列出文件",
  "git.diff": "查看差异",
  "git.commit": "提交代码",
  "git.push": "推送代码",
  "shell.run": "运行命令",
  shell: "运行命令",
  "office.render": "文档排版",
  "office.export": "导出文档",
  "workspace.edit": "编辑工作台",
  "view.request": "切换视图",
  "agent.invoke": "调用 Agent",
  "agent.list": "列出 Agent",
  "task.create": "创建任务",
  "task.assign": "分配任务",
  "task.cancel": "取消任务",
  "task.approve": "审批任务",
  "task.list": "列出任务",
  "task.run": "运行任务",
  "task.persist-dispatch": "固化分派规则",
  "calendar.read": "读取日历",
  "mail.read": "读取邮件",
  "ffmpeg.run": "处理音视频",
  "http.fetch": "访问网络",
  // The same words come back as what an agent is able to do.
  "code-change": "代码变更",
  review: "评审",
  docs: "文档",
  layout: "排版",
};

const CONNECTOR_LABELS: Record<string, string> = {
  "claude-code-cli": "本机 Claude Code 命令行",
  "local-cli": "本机命令行",
  "local-codex": "本机 Codex",
  "http-a2a": "远程 A2A 服务",
  internal: "平台内置",
  external: "外部连接",
};

/** `/Users/mo/code/x` reads as `~/code/x`; anything else is left alone. */
export function shortenHome(path: string): string {
  const home = path.match(/^(\/Users\/[^/]+)(\/|$)/);
  return home ? path.replace(home[1]!, "~") : path;
}

export function taskTypeLabel(taskType: string): string {
  return TASK_TYPE_LABELS[taskType] ?? taskType;
}

/** `fs.read:docs/**` reads as "读取文件(docs/**)"; an unknown id is left alone. */
export function capabilityLabel(capability: string): string {
  const colon = capability.indexOf(":");
  const op = colon === -1 ? capability : capability.slice(0, colon);
  const scope = colon === -1 ? "" : capability.slice(colon + 1);
  const label = CAPABILITY_LABELS[op];
  if (!label) return capability;
  return scope ? `${label}(${scope})` : label;
}

export function connectorLabel(connectorType: string | undefined): string {
  if (!connectorType) return "平台内置";
  return CONNECTOR_LABELS[connectorType] ?? connectorType;
}

export function modelLabel(model: {
  primary: string;
  fallback?: string;
}): string {
  return model.fallback
    ? `模型 ${model.primary},备用 ${model.fallback}`
    : `模型 ${model.primary}`;
}

export function costLabel(maxCostPerTask: number): string {
  return `单个任务不超过 $${maxCostPerTask.toFixed(2)}`;
}

/** What a run has spent. Connectors report floats; nobody reads past a hundredth of a cent. */
export function spentLabel(amount: number, unit: string): string {
  return `成本 ${Number(amount.toFixed(4))} ${unit}`;
}

const RISK_LABELS: Record<string, string> = {
  read: "只读",
  write: "写入文件",
  network: "访问网络",
  destructive: "不可撤销的改动",
};

export function riskLabel(risk: string): string {
  return RISK_LABELS[risk] ?? risk;
}

const ARTIFACT_LABELS: Record<string, string> = {
  diff: "差异",
  file: "文件",
  image: "图片",
  video: "视频",
  document: "文档",
};

export function artifactKindLabel(kind: string): string {
  return ARTIFACT_LABELS[kind] ?? kind;
}
