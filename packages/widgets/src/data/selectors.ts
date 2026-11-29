import {
  globMatches,
  walkPanels,
  type DispatchRule,
  type Workspace,
} from "@openbuddy/core/client";

import type { SelectorContext } from "../widget-types";
import {
  chatMessages,
  dayFixture,
  documentFixture,
  fileFixtures,
  slideFixtures,
  type FileFixture,
} from "./fixtures";
import type {
  AgentRosterData,
  DiffEntryView,
  DiffViewData,
  ChatThreadData,
  DailyBriefingData,
  DayBriefData,
  DispatchBoardData,
  DocumentEditorData,
  FileEntry,
  FileGroup,
  FileListData,
  FileTreeData,
  FileTreeNode,
  InboxGroup,
  NavTabsData,
  RosterAgent,
  RunViewerData,
  SlideEditorData,
  TaskBoardData,
  TaskBoardTasksData,
  TaskCard,
  TaskColumn,
  TaskDisplay,
  TaskGroup,
  TaskProgressData,
  TerminalLineView,
  TerminalViewData,
  TodayInboxData,
} from "./types";

function stringProp(
  props: Record<string, unknown>,
  key: string,
): string | undefined {
  const value = props[key];
  return typeof value === "string" ? value : undefined;
}

function booleanProp(
  props: Record<string, unknown>,
  key: string,
): boolean {
  return props[key] === true;
}

function stringArrayProp(
  props: Record<string, unknown>,
  key: string,
): string[] {
  const value = props[key];
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

function basename(filePath: string): string {
  return filePath.split("/").pop() ?? filePath;
}

function matchesFilter(fixture: FileFixture, pattern: string): boolean {
  if (pattern.includes("/")) {
    return globMatches(pattern, `${fixture.kind}/${basename(fixture.path)}`);
  }
  return globMatches(pattern, basename(fixture.path));
}

function isoWeekLabel(isoTimestamp: string): { key: string; label: string } {
  const date = new Date(isoTimestamp);
  const utc = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
  const dayNumber = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNumber);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const week = Math.ceil(
    ((utc.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7,
  );
  return {
    key: `${utc.getUTCFullYear()}-W${String(week).padStart(2, "0")}`,
    label: `${utc.getUTCFullYear()} 年第 ${week} 周`,
  };
}

export function selectFileListData({ panel }: SelectorContext): FileListData {
  const source = stringProp(panel.props, "source") ?? "";
  const filters = stringArrayProp(panel.props, "filter");
  const groupBy = stringProp(panel.props, "groupBy") === "week" ? "week" : "none";
  const sort = stringProp(panel.props, "defaultSort") === "name" ? "name" : "recent";
  const card = stringProp(panel.props, "card") === "thumbnail" ? "thumbnail" : "row";

  let entries: FileEntry[] = fileFixtures
    .filter((fixture) => fixture.path.startsWith(source))
    .filter(
      (fixture) =>
        filters.length === 0 ||
        filters.some((pattern) => matchesFilter(fixture, pattern)),
    )
    .map((fixture) => ({
      path: fixture.path,
      name: basename(fixture.path),
      kind: fixture.kind,
      modifiedAt: fixture.modifiedAt,
      displayModified: fixture.modifiedAt.slice(0, 10),
      ...(fixture.meta ? { meta: fixture.meta } : {}),
    }));

  entries = entries.sort((left, right) => {
    if (sort === "name") return left.name < right.name ? -1 : 1;
    return right.modifiedAt.localeCompare(left.modifiedAt);
  });

  const groups: FileGroup[] =
    groupBy === "week"
      ? groupByWeek(entries)
      : [{ key: "all", label: "全部", entries }];

  return {
    entries,
    groups,
    empty: entries.length === 0,
    source,
    card,
  };
}

function groupByWeek(entries: FileEntry[]): FileGroup[] {
  const groups = new Map<string, FileGroup>();
  for (const entry of entries) {
    const { key, label } = isoWeekLabel(entry.modifiedAt);
    const existing = groups.get(key);
    if (existing) {
      existing.entries.push(entry);
    } else {
      groups.set(key, { key, label, entries: [entry] });
    }
  }
  return [...groups.values()];
}

export function selectChatThreadData({
  workspace,
  panel,
}: SelectorContext): ChatThreadData {
  const attachTo = stringProp(panel.props, "attachTo");
  const knowledgeIds = stringArrayProp(panel.props, "knowledge");

  const attachedPanelTitle = attachTo
    ? (walkPanels(workspace.views.root).find(
        (visit) => visit.panel.id === attachTo,
      )?.panel.title ?? null)
    : null;

  const knowledge = knowledgeIds
    .map((id) => workspace.knowledge?.find((base) => base.id === id))
    .filter((base): base is NonNullable<typeof base> => base !== undefined)
    .map((base) => ({ id: base.id, name: base.name }));

  return {
    messages: [...chatMessages],
    attachedPanelTitle,
    knowledge,
    readOnlyNote: "M0 只读:渲染零 LLM 调用,输入框不发起请求。",
  };
}

export function selectAgentRosterData({
  workspace,
  panel,
  runtime,
}: SelectorContext): AgentRosterData {
  const knowledgeNames = new Map(
    (workspace.knowledge ?? []).map((base) => [base.id, base.name]),
  );

  const agents = workspace.agents.map((agent): RosterAgent => {
    const model =
      typeof agent.model === "string" ? { primary: agent.model } : agent.model;
    return {
      id: agent.id,
      name: agent.name,
      primaryModel: model.primary,
      ...(model.fallback ? { fallbackModel: model.fallback } : {}),
      approval: agent.limits?.approval ?? "ask",
      tools: agent.tools ?? [],
      knowledgeNames: (agent.knowledge ?? []).map(
        (id) => knowledgeNames.get(id) ?? id,
      ),
      ...(agent.limits?.maxCostPerTask !== undefined
        ? { maxCostPerTask: agent.limits.maxCostPerTask }
        : {}),
      provenance: agent.provenance ?? null,
    };
  });

  const externalAgents = (runtime?.agents ?? [])
    .filter((agent) => agent.kind === "external")
    .map((agent) => ({
      id: agent.id,
      name: agent.name,
      health: agent.health,
      ...(agent.connectorType ? { connectorType: agent.connectorType } : {}),
      capabilities: [...agent.capabilities],
      ...(agent.description ? { description: agent.description } : {}),
    }));

  return {
    agents,
    externalAgents,
    showCost: booleanProp(panel.props, "showCost"),
    showHealth: booleanProp(panel.props, "showHealth"),
  };
}

function cardForRule(rule: DispatchRule): TaskCard {
  return {
    id: rule.id,
    taskType: rule.match.taskType ?? "*",
    ...(rule.match.entity ? { entity: rule.match.entity } : {}),
    mode: rule.assign.mode,
    agents: rule.assign.agents,
    ...(rule.assign.onComplete ? { onComplete: rule.assign.onComplete } : {}),
  };
}

export function selectTaskBoardData({
  workspace,
  panel,
}: SelectorContext): DispatchBoardData {
  const groupBy =
    stringProp(panel.props, "groupBy") === "taskType" ? "taskType" : "agent";
  const rules = workspace.dispatch ?? [];
  if (rules.length === 0) {
    return { mode: "dispatch", columns: [], totalRules: 0, groupBy };
  }
  const columns = new Map<string, TaskColumn>();

  const ensureColumn = (
    id: string,
    label: string,
    unassigned = false,
  ): TaskColumn => {
    const existing = columns.get(id);
    if (existing) return existing;
    const column: TaskColumn = { id, label, unassigned, cards: [] };
    columns.set(id, column);
    return column;
  };

  if (groupBy === "agent") {
    for (const agent of workspace.agents) {
      ensureColumn(agent.id, agent.name);
    }
    const agentNames = new Map(workspace.agents.map((agent) => [agent.id, agent.name]));

    for (const rule of rules) {
      const card = cardForRule(rule);
      if (rule.assign.agents.length === 0) {
        ensureColumn("__unassigned__", "待分派", true).cards.push(card);
        continue;
      }
      for (const agentId of rule.assign.agents) {
        ensureColumn(agentId, agentNames.get(agentId) ?? agentId).cards.push(
          card,
        );
      }
    }
  } else {
    for (const rule of rules) {
      const taskType = rule.match.taskType ?? "*";
      ensureColumn(taskType, taskType).cards.push(cardForRule(rule));
    }
  }

  return {
    mode: "dispatch",
    columns: [...columns.values()].filter(
      (column) => !column.unassigned || column.cards.length > 0,
    ),
    totalRules: rules.length,
    groupBy,
  };
}

export function selectTaskInboxData({
  workspace,
  panel,
  runtime,
}: SelectorContext): TaskBoardTasksData {
  const tasks = runtime?.tasks ?? [];
  // A live workbench's tasks are the person's own record: all of them stay,
  // whatever the sample's "today only" setting says.
  const live = runtime?.mode === "live";
  const showHistory = live || booleanProp(panel.props, "showHistory");
  const period = live ? "all" : stringProp(panel.props, "period") === "all" ? "all" : "today";

  const names = new Map<string, string>();
  for (const agent of workspace.agents) names.set(agent.id, agent.name);
  for (const agent of runtime?.agents ?? []) names.set(agent.id, agent.name);

  const toDisplay = (task: (typeof tasks)[number]): TaskDisplay => ({
    id: task.id,
    title: task.title,
    taskType: task.taskType,
    status: task.status,
    ...(task.assigneeAgentId
      ? {
          assigneeName:
            names.get(task.assigneeAgentId) ?? task.assigneeAgentId,
        }
      : {}),
    unassigned: !task.assigneeAgentId,
    updatedAt: task.updatedAt,
  });

  const byUpdated = (left: TaskDisplay, right: TaskDisplay) =>
    right.updatedAt.localeCompare(left.updatedAt);
  const today = new Date().toISOString().slice(0, 10);

  const groups: TaskGroup[] = [];
  const push = (key: string, label: string, statuses: string[]) => {
    const items = tasks
      .filter((task) => statuses.includes(task.status))
      .map(toDisplay)
      .sort(byUpdated);
    if (items.length > 0) groups.push({ key, label, tasks: items });
  };

  push("running", "进行中", ["running"]);
  push("waiting", "待审批", ["waiting-approval"]);
  push("queued", "未分派", ["queued"]);
  push("assigned", "已分配", ["assigned"]);

  if (showHistory) {
    const history = tasks
      .filter(
        (task) =>
          ["done", "failed", "cancelled"].includes(task.status) &&
          (period === "all" || task.updatedAt.slice(0, 10) === today),
      )
      .map(toDisplay)
      .sort(byUpdated);
    if (history.length > 0) {
      groups.push({ key: "history", label: "历史", tasks: history });
    }
  }

  const total = groups.reduce((sum, group) => sum + group.tasks.length, 0);
  return { mode: "tasks", groups, total };
}

export function selectTaskBoardWidgetData(
  context: SelectorContext,
): TaskBoardData {
  return stringProp(context.panel.props, "mode") === "tasks"
    ? selectTaskInboxData(context)
    : selectTaskBoardData(context);
}

export function selectRunViewerData({
  workspace,
  runtime,
}: SelectorContext): RunViewerData {
  const run = runtime?.run ?? null;
  if (!run) {
    return {
      task: null,
      run: null,
      agentName: null,
      emptyReason: "选择一个执行中的任务,查看它的实时工作记录。",
    };
  }

  const task =
    runtime?.tasks.find((candidate) => candidate.id === run.taskId) ?? null;
  if (!task) {
    return {
      task: null,
      run,
      agentName: null,
      emptyReason: "任务记录已不存在。",
    };
  }

  const agentName =
    runtime?.agents.find((agent) => agent.id === run.agentId)?.name ??
    workspace.agents.find((agent) => agent.id === run.agentId)?.name ??
    run.agentId;

  return { task, run, agentName, emptyReason: null };
}

export function selectNavTabsData({ panel, runtime }: SelectorContext): NavTabsData {
  const fallback = panel.props.activeId;
  return {
    activeId:
      runtime?.navigation.activePanelId ??
      (typeof fallback === "string" ? fallback : null),
  };
}

export function selectTaskProgressData({
  workspace,
  runtime,
}: SelectorContext): TaskProgressData {
  const tasks = runtime?.tasks ?? [];
  const selected = runtime?.selectedTaskId
    ? tasks.find((task) => task.id === runtime.selectedTaskId)
    : undefined;
  const task =
    selected ??
    tasks.find(
      (candidate) =>
        candidate.status === "running" ||
        candidate.status === "waiting-approval",
    ) ??
    null;
  const run =
    task && runtime?.run?.taskId === task.id ? runtime.run : null;
  const agentName =
    (task?.assigneeAgentId &&
      (runtime?.agents.find((agent) => agent.id === task.assigneeAgentId)
        ?.name ??
        workspace.agents.find((agent) => agent.id === task.assigneeAgentId)
          ?.name)) ||
    null;
  return { task, run, agentName };
}

export function selectSlideEditorData(): SlideEditorData {
  return { slides: slideFixtures.map((slide) => structuredClone(slide)) };
}

export function selectDocumentEditorData(): DocumentEditorData {
  return { ...documentFixture };
}

const WEEKDAYS = [
  "周日",
  "周一",
  "周二",
  "周三",
  "周四",
  "周五",
  "周六",
] as const;

const WEEKDAYS_SHORT = ["日", "一", "二", "三", "四", "五", "六"] as const;

function dayParts(iso: string): {
  dateLabel: string;
  weekdayLabel: string;
  dayNumber: string;
  monthLabel: string;
  weekdayShort: string;
} {
  const date = new Date(`${iso}T00:00:00Z`);
  const month = date.getUTCMonth() + 1;
  const day = date.getUTCDate();
  const weekday = date.getUTCDay();
  return {
    dateLabel: `${month} 月 ${day} 日`,
    weekdayLabel: WEEKDAYS[weekday] ?? "",
    weekdayShort: WEEKDAYS_SHORT[weekday] ?? "",
    dayNumber: String(day).padStart(2, "0"),
    monthLabel: `${month} 月`,
  };
}

/** "14:00" → 840 minutes since midnight. */
function minutesOf(hhmm: string): number {
  const [hours, minutes] = hhmm.split(":");
  return Number(hours) * 60 + Number(minutes ?? 0);
}

function clampPercent(value: number): number {
  return Math.min(100, Math.max(0, value));
}

function positionOnTrack(hhmm: string, start: number, end: number): number {
  if (end <= start) return 0;
  return clampPercent(((minutesOf(hhmm) - start) / (end - start)) * 100);
}

function remainingLabel(fromMinute: number, toMinute: number): string {
  const diff = toMinute - fromMinute;
  if (diff <= 0) return "现在";
  const hours = Math.floor(diff / 60);
  const minutes = diff % 60;
  if (hours === 0) return `还有 ${minutes} 分钟`;
  if (minutes === 0) return `还有 ${hours} 小时`;
  return `还有 ${hours} 小时 ${minutes} 分`;
}

function meetingRows() {
  const start = minutesOf(dayFixture.window.start);
  const end = minutesOf(dayFixture.window.end);
  const nowMinute = minutesOf(dayFixture.now);
  let nextAssigned = false;

  return dayFixture.meetings.map((meeting) => {
    const startsAt = minutesOf(meeting.time);
    const endsAt = minutesOf(meeting.end);
    let state: "past" | "live" | "next" | "later";
    if (endsAt <= nowMinute) {
      state = "past";
    } else if (startsAt <= nowMinute) {
      state = "live";
    } else if (!nextAssigned) {
      nextAssigned = true;
      state = "next";
    } else {
      state = "later";
    }
    return {
      id: meeting.id,
      time: meeting.time,
      end: meeting.end,
      title: meeting.title,
      meta: meeting.meta,
      position: positionOnTrack(meeting.time, start, end),
      state,
    };
  });
}

export function selectDayBriefData(): DayBriefData {
  const parts = dayParts(dayFixture.iso);
  const start = minutesOf(dayFixture.window.start);
  const end = minutesOf(dayFixture.window.end);
  const nowMinute = minutesOf(dayFixture.now);
  const meetings = meetingRows();
  const upcoming = meetings.find((meeting) => meeting.state === "next");

  return {
    dateLabel: parts.dateLabel,
    weekdayLabel: parts.weekdayLabel,
    dayNumber: parts.dayNumber,
    monthLabel: parts.monthLabel,
    nowLabel: dayFixture.now,
    nowPosition: positionOnTrack(dayFixture.now, start, end),
    windowStart: dayFixture.window.start,
    windowEnd: dayFixture.window.end,
    meetings,
    meetingCount: meetings.length,
    deadlineCount: dayFixture.deadlines.length,
    decisionCount: dayFixture.decisions.length,
    next: upcoming
      ? {
          time: upcoming.time,
          title: upcoming.title,
          remaining: remainingLabel(nowMinute, minutesOf(upcoming.time)),
        }
      : null,
  };
}

function timeHint(meta: string): string | undefined {
  const match = /(\d{1,2}:\d{2})/.exec(meta);
  return match?.[1];
}

export function selectTodayInboxData({
  workspace,
}: SelectorContext): TodayInboxData {
  const meetings = meetingRows();

  const groups: InboxGroup[] = [
    {
      key: "decisions",
      label: "等你决定",
      items: dayFixture.decisions.map((entry) => ({
        id: entry.id,
        title: entry.title,
        meta: entry.meta,
        tone: entry.tone ?? "neutral",
      })),
    },
    {
      key: "deadlines",
      label: "今天要交",
      items: dayFixture.deadlines.map((entry) => ({
        id: entry.id,
        title: entry.title,
        meta: entry.meta,
        tone: entry.tone ?? "neutral",
        ...(timeHint(entry.meta) ? { hint: timeHint(entry.meta) } : {}),
      })),
    },
  ];

  const sources = [
    ...(workspace.grants?.some((grant) => grant.startsWith("calendar."))
      ? ["日历"]
      : []),
    ...(workspace.grants?.some((grant) => grant.startsWith("mail."))
      ? ["邮件"]
      : []),
  ];

  return {
    agenda: meetings.map((meeting) => ({
      id: meeting.id,
      time: meeting.time,
      title: meeting.title,
      meta: meeting.meta,
      state: meeting.state,
    })),
    groups,
    total:
      groups.reduce((sum, group) => sum + group.items.length, 0) +
      meetings.length,
    openCount: dayFixture.decisions.length + dayFixture.deadlines.length,
    progressPercent: positionOnTrack(
      dayFixture.now,
      minutesOf(dayFixture.window.start),
      minutesOf(dayFixture.window.end),
    ),
    nowLabel: dayFixture.now,
    sources: sources.length > 0 ? sources : ["未接入数据源"],
  };
}

export function selectDailyBriefingData(): DailyBriefingData {
  const parts = dayParts(dayFixture.iso);
  return {
    greeting: dayFixture.briefing.greeting,
    dateLabel: parts.dateLabel,
    weekdayLabel: parts.weekdayLabel,
    dayNumber: parts.dayNumber,
    monthLabel: parts.monthLabel,
    nowLabel: dayFixture.now,
    agenda: meetingRows().map((meeting) => ({
      id: meeting.id,
      time: meeting.time,
      title: meeting.title,
      meta: meeting.meta,
      state: meeting.state,
    })),
    footnote: dayFixture.briefing.footnote,
    meetingCount: dayFixture.meetings.length,
    deadlineCount: dayFixture.deadlines.length,
    decisionCount: dayFixture.decisions.length,
  };
}

export function countWorkspaceWidgets(workspace: Workspace): number {
  return walkPanels(workspace.views.root).length;
}

/** The run a panel follows: the selected one, or the latest that has one. */
function followedRun(runtime: SelectorContext["runtime"]) {
  const run = runtime?.run ?? null;
  const task = run
    ? (runtime?.tasks.find((candidate) => candidate.id === run.taskId) ?? null)
    : null;
  return { run, task };
}

export function selectDiffViewData({
  panel,
  runtime,
}: SelectorContext): DiffViewData {
  const source = stringProp(panel.props, "source") ?? "git";
  const { run, task } = followedRun(runtime);
  if (!run) {
    return {
      taskTitle: null,
      diffs: [],
      empty: true,
      emptyReason: "选择一个执行中的任务,查看它的文件差异。",
    };
  }
  const diffs: DiffEntryView[] = [];
  for (const entry of run.entries) {
    if (entry.type === "diff") {
      diffs.push({ seq: entry.seq, path: entry.path, patch: entry.patch });
    }
  }
  return {
    taskTitle: task?.title ?? null,
    diffs,
    empty: diffs.length === 0,
    emptyReason: `这次运行还没有${source === "revision" ? "版本" : "文件"}差异。`,
  };
}

export function selectTerminalViewData({
  runtime,
}: SelectorContext): TerminalViewData {
  const { run, task } = followedRun(runtime);
  if (!run) {
    return {
      taskTitle: null,
      lines: [],
      empty: true,
      emptyReason: "选择一个执行中的任务,回放它的终端输出。",
    };
  }
  const lines: TerminalLineView[] = [];
  for (const entry of run.entries) {
    if (entry.type === "terminal") {
      lines.push({ seq: entry.seq, stream: entry.stream, text: entry.text });
    }
  }
  return {
    taskTitle: task?.title ?? null,
    lines,
    empty: lines.length === 0,
    emptyReason: "这次运行还没有终端输出。",
  };
}

/** Substring ignore patterns, enough for "leave the archives out". */
function ignored(path: string, patterns: string[]): boolean {
  return patterns.some((pattern) => path.includes(pattern));
}

export function selectFileTreeData({
  panel,
}: SelectorContext): FileTreeData {
  const root = stringProp(panel.props, "root") ?? "";
  const ignore = stringArrayProp(panel.props, "ignore");

  const files = fileFixtures
    .filter((fixture) => fixture.path.startsWith(root))
    .filter((fixture) => !ignored(fixture.path, ignore))
    .sort((left, right) => left.path.localeCompare(right.path));

  const directories = new Map<string, FileTreeNode>();
  const nodes: FileTreeNode[] = [];

  function directoryOf(path: string): FileTreeNode[] {
    if (path === "") return nodes;
    let node = directories.get(path);
    if (!node) {
      const parentPath = path.includes("/")
        ? path.slice(0, path.lastIndexOf("/"))
        : "";
      const name = path.slice(path.lastIndexOf("/") + 1);
      node = { name, path, kind: "dir", children: [] };
      directories.set(path, node);
      directoryOf(parentPath).push(node);
    }
    return node.children!;
  }

  for (const fixture of files) {
    const parentPath = fixture.path.includes("/")
      ? fixture.path.slice(0, fixture.path.lastIndexOf("/"))
      : "";
    const name = fixture.path.slice(fixture.path.lastIndexOf("/") + 1);
    directoryOf(parentPath).push({
      name,
      path: fixture.path,
      kind: "file",
      modifiedAt: fixture.modifiedAt,
      ...(fixture.meta ? { meta: fixture.meta } : {}),
    });
  }

  const sortTree = (list: FileTreeNode[]): FileTreeNode[] =>
    list
      .map((node) =>
        node.children
          ? { ...node, children: sortTree(node.children) }
          : node,
      )
      .sort((left, right) =>
        left.kind === right.kind
          ? left.name.localeCompare(right.name)
          : left.kind === "dir"
            ? -1
            : 1,
      );

  return {
    root,
    nodes: sortTree(nodes),
    fileCount: files.length,
    empty: files.length === 0,
  };
}
