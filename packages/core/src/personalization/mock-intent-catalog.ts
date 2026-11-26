export const MOCK_INTENT_EXAMPLES = [
  "把主题色改成 #0ea5e9",
  "换成蓝色",
  "紧凑一点",
  "加一个审计 Agent",
  "把工作台改名为 我的编码台",
] as const;

export const MOCK_INTENT_HELP =
  "支持:换主题色(蓝/绿/紫/橙/红/青/粉或 #hex)、切换密度(紧凑/舒适)、加一个 Agent、给工作台改名。";

export const ACCENT_TRIGGER = /主题色|主色|强调色|accent/i;
export const DENSITY_TRIGGER = /密度|紧凑|宽松|舒适|density/i;

export const AGENT_INTENT_PATTERNS = [
  /(?:增加|添加|新增|加上|加)(?:一个|个)?\s*([^,，。;；\s]{1,20}?)\s*(?:Agent|助手|代理)/i,
  /add\s+(?:an?\s+)?([a-z0-9 _-]{1,30}?)\s+agent/i,
];

export const RENAME_PATTERNS = [
  /改名为\s*[「"“']?([^」"”'。.!！]+?)[」"”']?\s*$/,
  /重命名为\s*[「"“']?([^」"”'。.!！]+?)[」"”']?\s*$/,
  /名字(?:改成|改为)\s*[「"“']?([^」"”'。.!！]+?)[」"”']?\s*$/,
  /叫做\s*[「"“']?([^」"”'。.!！]+?)[」"”']?\s*$/,
];
